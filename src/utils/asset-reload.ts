/**
 * 静态部署热更新兜底：
 * 1. 客户端切页时比对当前文档与目标文档的构建指纹（`<meta name="firefly-build-id">`），
 *    若站点已发布新版本，则中断软导航并整页跳转到目标 URL，避免旧 JS/CSS 与新 HTML 错配。
 * 2. 监听 Vite chunk 预加载失败、Astro island 水合失败、动态导入失败以及同源 `_astro/`
 *    脚本/样式表加载失败，并在防死循环保护下自动整页重载，拉取最新资源。
 */

import type { TransitionBeforePreparationEvent } from "astro:transitions/client";

export const BUILD_ID_META_NAME = "firefly-build-id";

const RELOAD_STORAGE_KEY = "firefly:asset-reload";
/** 同一 URL 在冷却窗口内最多自动重载一次，防止服务端持续 404/离线导致无限刷新 */
const RELOAD_COOLDOWN_MS = 15_000;

interface ReloadGuardRecord {
  url: string;
  at: number;
}

const DYNAMIC_IMPORT_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS for/i;

function getBuildId(doc: Document): string | null {
  return (
    doc.querySelector<HTMLMetaElement>(`meta[name="${BUILD_ID_META_NAME}"]`)?.content.trim() || null
  );
}

function getBuildAssetPrefix(): string {
  const base = import.meta.env.BASE_URL || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}_astro/`;
}

function isSameOriginBuildAsset(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const resolved = new URL(rawUrl, window.location.href);
    return (
      resolved.origin === window.location.origin &&
      resolved.pathname.startsWith(getBuildAssetPrefix())
    );
  } catch {
    return false;
  }
}

function isChunkLoadError(reason: unknown): boolean {
  if (!reason) return false;
  const message =
    typeof reason === "string"
      ? reason
      : reason instanceof Error
        ? `${reason.name}: ${reason.message}`
        : typeof reason === "object" && "message" in reason && typeof reason.message === "string"
          ? reason.message
          : "";
  return DYNAMIC_IMPORT_ERROR_RE.test(message);
}

function readReloadRecord(): ReloadGuardRecord | null {
  try {
    const raw = sessionStorage.getItem(RELOAD_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "url" in parsed &&
      "at" in parsed &&
      typeof parsed.url === "string" &&
      typeof parsed.at === "number"
    ) {
      return { url: parsed.url, at: parsed.at };
    }
    return null;
  } catch {
    return null;
  }
}

function writeReloadRecord(record: ReloadGuardRecord): void {
  try {
    sessionStorage.setItem(RELOAD_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // 隐私模式或禁用 storage 时退化为内存级单次守卫
  }
}

function clearReloadRecord(): void {
  try {
    sessionStorage.removeItem(RELOAD_STORAGE_KEY);
  } catch {
    // ignore
  }
}

let hasTriggeredReload = false;

/**
 * 触发一次受冷却窗口保护的整页重载/跳转。
 * - `targetUrl` 未传入时重载当前页；
 * - 若同一 URL 在 `RELOAD_COOLDOWN_MS` 内已触发过自动重载，则放弃避免死循环。
 */
export function triggerSafeReload(targetUrl?: string): boolean {
  if (hasTriggeredReload) return false;

  const destination = targetUrl
    ? new URL(targetUrl, window.location.href).href
    : window.location.href;
  const now = Date.now();
  const prev = readReloadRecord();
  if (prev && prev.url === destination && now - prev.at < RELOAD_COOLDOWN_MS) {
    return false;
  }

  hasTriggeredReload = true;
  writeReloadRecord({ url: destination, at: now });

  if (targetUrl) {
    window.location.assign(destination);
  } else {
    window.location.reload();
  }
  return true;
}

/**
 * 在 `astro:before-preparation` 中包装 `event.loader`：
 * 等 Astro 默认 loader 解析出 `newDocument` 后，比对两份文档的构建指纹。
 * 若指纹不一致，调用 `preventDefault()` 取消软切页，让 ClientRouter 直接按 MPA
 * 整页跳转到目标地址（表单提交除外，避免重复 POST 产生副作用）。
 */
export function attachBuildFingerprintCheck(prepEvent: TransitionBeforePreparationEvent): void {
  if (import.meta.env.DEV) return;
  if (prepEvent.formData) return;

  const currentBuildId = getBuildId(document);
  if (!currentBuildId) return;

  const originalLoader = prepEvent.loader;
  prepEvent.loader = async () => {
    await originalLoader();
    if (prepEvent.defaultPrevented || prepEvent.signal.aborted) return;

    const incomingBuildId = getBuildId(prepEvent.newDocument);
    if (incomingBuildId && incomingBuildId !== currentBuildId) {
      // 指纹已变化，取消本次 View Transition；router.js 会执行 `location.href = to.href` 完成整页刷新
      prepEvent.preventDefault();
    }
  };
}

/**
 * 注册 Chunk / 构建静态资源加载失败自动重载监听器（一次性注册）。
 */
export function setupAssetReloadRecovery(): void {
  if (import.meta.env.DEV) return;
  if (window.__fireflyAssetReloadInit) return;
  window.__fireflyAssetReloadInit = true;

  // 若上次自动重载后页面成功稳定运行超过冷却窗口，清除记录
  const prev = readReloadRecord();
  if (prev && Date.now() - prev.at >= RELOAD_COOLDOWN_MS) {
    clearReloadRecord();
  }

  // 1. Vite / Rolldown 动态导入 chunk 或预加载 CSS 失败
  window.addEventListener("vite:preloadError", (event) => {
    if (triggerSafeReload()) {
      event.preventDefault();
    }
  });

  // 2. Astro island 水合加载组件/渲染器 chunk 失败
  window.addEventListener("astro:hydration-error", (event) => {
    const customEvent = event as CustomEvent<{ error?: unknown; componentUrl?: string | null }>;
    const detail = customEvent.detail;
    if (
      isChunkLoadError(detail?.error) ||
      (isSameOriginBuildAsset(detail?.componentUrl) && detail?.error instanceof TypeError)
    ) {
      if (triggerSafeReload()) {
        event.preventDefault();
      }
    }
  });

  // 3. 未被 Vite preload-helper 拦截的动态 import() 拒绝（如原生动态导入）
  window.addEventListener("unhandledrejection", (event) => {
    if (isChunkLoadError(event.reason)) {
      if (triggerSafeReload()) {
        event.preventDefault();
      }
    }
  });

  // 4. 捕获阶段监听 `<script>` / `<link>` 资源加载失败（若内联早期监听未注册，例如无 Layout 场景时兜底）
  if (!window.__fireflyEarlyAssetErrorInit) {
    window.addEventListener(
      "error",
      (event) => {
        const target = event.target;
        if (target instanceof HTMLScriptElement) {
          if (isSameOriginBuildAsset(target.src)) {
            triggerSafeReload();
          }
          return;
        }
        if (target instanceof HTMLLinkElement) {
          const rel = target.rel.toLowerCase();
          if (
            (rel === "stylesheet" || rel === "modulepreload") &&
            isSameOriginBuildAsset(target.href)
          ) {
            triggerSafeReload();
          }
        }
      },
      true,
    );
  }
}
