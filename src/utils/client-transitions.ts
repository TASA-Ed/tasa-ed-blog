import type {
  TransitionBeforePreparationEvent,
  TransitionBeforeSwapEvent,
} from "astro:transitions/client";

import {
  backgroundWallpaper,
  displaySettingsConfig,
  expressiveCodeConfig,
  navbarMode,
  siteConfig,
} from "@/config";
import type { WALLPAPER_MODE } from "@/types/config";
import { attachBuildFingerprintCheck } from "@/utils/asset-reload";
import { scheduleContentOverflowEnhancements } from "@/utils/content-overflow-utils";
import { initializeFloatingPanels } from "@/utils/floating-panel-utils";
import {
  syncFullscreenBlur,
  syncFullscreenOverlays,
  updateFullscreenTitleParallax,
} from "@/utils/fullscreen-wallpaper-utils";
import { updateMainGridCols, updateSidebarComponentsVisibility } from "@/utils/grid-layout-utils";
import { scrollFunction } from "@/utils/scroll-utils";
import { syncBannerHomeTextVisibility, updateNavbarTransparency } from "@/utils/setting-utils";
import { pathsEqual, url } from "@/utils/url-utils";

/**
 * 进度条：WAAPI 驱动 transform/opacity（合成线程动画），不强制回流。
 */
function startProgressBar(): void {
  const bar = document.getElementById("progress-bar");
  if (!bar) return;
  bar.getAnimations().forEach((a) => {
    a.cancel();
  });
  bar.animate(
    [
      { transform: "scaleX(0)", opacity: 1 },
      { transform: "scaleX(0.95)", opacity: 1 },
    ],
    {
      duration: 8000,
      easing: "cubic-bezier(0.1, 0.05, 0.1, 1)",
      fill: "forwards",
    },
  );
}

function finishProgressBar(): void {
  const bar = document.getElementById("progress-bar");
  if (!bar) return;
  bar.getAnimations().forEach((a) => {
    a.cancel();
  });
  bar.animate(
    [
      { transform: "scaleX(1)", opacity: 1 },
      { transform: "scaleX(1)", opacity: 0 },
    ],
    { duration: 350, easing: "ease-out", fill: "forwards" },
  );
}

/**
 * 将当前运行时存储在 localStorage / html 上的用户偏好（暗色主题、色相、壁纸模式、
 * 卡片样式等）在 DOM swap 之前同步到 incoming `newDocument`，避免 View Transition
 * 快照捕捉到 SSR 默认状态而闪烁。
 */
function syncClientPreferencesToDocument(targetDoc: Document): void {
  const targetHtml = targetDoc.documentElement;
  const targetBody = targetDoc.body;

  // 1. Theme (light/dark/system) + Expressive Code data-theme
  const defaultMode = siteConfig.themeColor.defaultMode ?? "light";
  const storedTheme = localStorage.getItem("theme") || defaultMode;
  const isDark =
    storedTheme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : storedTheme === "dark";
  targetHtml.classList.toggle("dark", isDark);
  targetHtml.setAttribute(
    "data-theme",
    isDark ? expressiveCodeConfig.darkTheme : expressiveCodeConfig.lightTheme,
  );

  // 2. Hue & card transparent opacity
  const hue = localStorage.getItem("hue") || String(siteConfig.themeColor.hue);
  targetHtml.style.setProperty("--hue", hue);

  const defaultOpacity = backgroundWallpaper.overlay?.cardOpacity ?? 0.6;
  const storedOpacity = localStorage.getItem("overlayCardOpacity");
  const parsedOpacity = storedOpacity === null ? Number.NaN : Number.parseFloat(storedOpacity);
  const resolvedOpacity = Number.isFinite(parsedOpacity)
    ? Math.min(1, Math.max(0, parsedOpacity))
    : defaultOpacity;
  targetHtml.style.setProperty("--card-transparent-opacity", String(resolvedOpacity));

  // 3. Fullscreen layout & wallpaper mode
  const defaultFullscreenLayout = backgroundWallpaper.fullscreen?.layout ?? "classic";
  const storedFsLayout = displaySettingsConfig.fullscreenLayoutSwitchable
    ? localStorage.getItem("fullscreenLayout")
    : null;
  const resolvedFsLayout =
    storedFsLayout === "hero" || storedFsLayout === "classic"
      ? storedFsLayout
      : defaultFullscreenLayout;
  targetHtml.setAttribute("data-fullscreen-layout", resolvedFsLayout);

  const wallpaperMode = displaySettingsConfig.wallpaperModeSwitchable
    ? localStorage.getItem("wallpaperMode") || backgroundWallpaper.mode
    : backgroundWallpaper.mode;
  targetHtml.setAttribute("data-wallpaper-mode", wallpaperMode);

  // 4. Waves / Gradient / Banner title toggles
  for (const [key, attr] of [
    ["wavesEnabled", "data-waves-enabled"],
    ["gradientEnabled", "data-gradient-enabled"],
    ["bannerTitleEnabled", "data-banner-title-enabled"],
  ] as const) {
    const val = localStorage.getItem(key);
    if (val !== null) {
      targetHtml.setAttribute(attr, val);
    }
  }

  // 5. Card border & follow-theme classes
  const storedBorder = localStorage.getItem("cardBorderEnabled");
  const border =
    storedBorder !== null ? storedBorder === "true" : (siteConfig.card?.border ?? false);
  targetHtml.classList.toggle("enable-card-border", border);

  if (targetBody) {
    const storedFollow = localStorage.getItem("cardFollowThemeEnabled");
    const follow =
      storedFollow !== null ? storedFollow === "true" : (siteConfig.card?.followTheme ?? false);
    targetBody.classList.toggle("card-follow-theme-hue", follow);

    targetBody.classList.toggle(
      "wallpaper-transparent",
      wallpaperMode === "overlay" ||
        (wallpaperMode === "fullscreen" && resolvedFsLayout === "hero"),
    );

    // 保留沉浸阅读态与设备类
    if (document.body.classList.contains("immersive-reading")) {
      targetBody.classList.add("immersive-reading");
    }
  }

  // 标记已完成客户端导航，阻止新 DOM 上的 .onload-animation 再次从 opacity:0 播放导致闪烁
  targetHtml.classList.add("is-client-navigated");

  // 过渡期间透传 is-page-transitioning 保护类
  if (document.documentElement.classList.contains("is-page-transitioning")) {
    targetHtml.classList.add("is-page-transitioning");
  }
}

/**
 * 切页后将焦点交给页面标题，保留读屏上下文与后续 Tab 顺序，避免整块内容出现默认焦点外框。
 */
function routeAccessibleFocus(): void {
  const heading = document.querySelector<HTMLElement>("#main-content > h1");
  if (!heading) return;
  // 仅在当前焦点丢失（回退到 body）或指向已移除元素时转移，避免打断主动交互（如搜索框）
  const active = document.activeElement;
  if (!active || active === document.body || !document.body.contains(active)) {
    heading.focus({ preventScroll: true });
  }
}

let hasCompletedInitialLoad = false;

/**
 * 注册 Astro ClientRouter + Web View Transitions API 生命周期编排。
 */
export function setupClientTransitions(): void {
  document.addEventListener("astro:before-preparation", (event) => {
    const prepEvent = event as TransitionBeforePreparationEvent;
    attachBuildFingerprintCheck(prepEvent);
    document.documentElement.style.setProperty("--content-delay", "0ms");
    // 关闭持久抽屉以释放背景滚动锁
    document.getElementById("nav-menu-panel")?.classList.add("float-panel-closed");

    const isSamePage = pathsEqual(prepEvent.to.pathname, window.location.pathname);
    if (!isSamePage) {
      document.documentElement.classList.add("is-client-navigated");
    }
    document.documentElement.classList.toggle("is-page-transitioning", !isSamePage);

    const navbarWrapper = document.getElementById("navbar-wrapper");
    if (navbarWrapper) {
      navbarWrapper.classList.remove("navbar-hidden");
      if (navbarMode === "dynamic") {
        document.body.classList.remove("dynamic-navbar-hidden");
      }
    }

    // 启动合成线程进度条
    startProgressBar();

    // 标记 TOC 过渡中
    const toc = document.getElementById("toc-wrapper");
    if (toc) {
      toc.classList.add("toc-not-ready");
    }
  });

  document.addEventListener("astro:before-swap", (event) => {
    const swapEvent = event as TransitionBeforeSwapEvent;
    // 在 View Transition 捕获新快照前，将运行时偏好与状态同步到 incoming document
    syncClientPreferencesToDocument(swapEvent.newDocument);
    // 用户关闭系统动画时直接跳过 ViewTransition 快照合成，避免整页重建快照造成的背景闪烁
    const transition = swapEvent.viewTransition;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches && transition) {
      // skipTransition() 会拒绝 ready；仅处理主动跳过产生的 AbortError。
      void transition.ready.catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          throw error;
        }
      });
      transition.skipTransition();
    }
  });

  document.addEventListener("astro:after-swap", () => {
    const isHome = pathsEqual(window.location.pathname, url("/"));

    // 更新持久导航栏的首页状态与透明模式
    const navbar = document.getElementById("navbar");
    if (navbar) {
      navbar.setAttribute("data-is-home", isHome.toString());
    }

    // 立即同步壁纸透明模式、全屏覆盖层与标题可见性，避免首帧闪烁
    updateNavbarTransparency(
      document.documentElement.getAttribute("data-wallpaper-mode") as WALLPAPER_MODE,
    );
    syncBannerHomeTextVisibility();
    syncFullscreenOverlays();
    syncFullscreenBlur();
    updateFullscreenTitleParallax();

    // 更新网格列数与侧边栏可见性
    updateMainGridCols();
    updateSidebarComponentsVisibility();
  });

  document.addEventListener("astro:page-load", () => {
    const isInitialLoad = !hasCompletedInitialLoad;
    hasCompletedInitialLoad = true;

    if (isInitialLoad) {
      // 首次加载的同步初始化已由 initLayout 完成
      return;
    }

    finishProgressBar();

    // 浮层面板与内容溢出增强
    initializeFloatingPanels();
    scheduleContentOverflowEnhancements();

    // 重新初始化图标加载器
    import("@/utils/icon-loader").then(({ initIconLoader }) => {
      initIconLoader();
    });

    // 重新初始化桌面端 TOC 组件
    const tocWrapper = document.getElementById("toc-wrapper");
    if (tocWrapper) {
      const tocElement = document.querySelector("table-of-contents");
      const tocInit = tocElement?.init;
      if (tocElement && typeof tocInit === "function") {
        setTimeout(() => {
          tocInit();
        }, 60);
      }
    }

    // 重新初始化 semifull 模式滚动检测（非 fullscreen）
    const navbar = document.getElementById("navbar");
    if (navbar) {
      const transparentMode = navbar.getAttribute("data-transparent-mode");
      const navWallpaperMode = document.documentElement.getAttribute("data-wallpaper-mode");
      if (transparentMode === "semifull" && navWallpaperMode !== "fullscreen") {
        window.initSemifullScrollDetection?.();
      }
    }

    // 过渡完成后补测一次侧边栏吸顶高度并解除过渡保护
    window.setTimeout(() => {
      updateSidebarComponentsVisibility();
      const toc = document.getElementById("toc-wrapper");
      if (toc) {
        toc.classList.remove("toc-not-ready");
      }
      document.documentElement.classList.remove("is-page-transitioning");
      scrollFunction();
      routeAccessibleFocus();
    }, 180);

    // 通知评论系统页面已加载完成（兼容 Twikoo 等监听器）
    if (document.getElementById("tcomment")) {
      setTimeout(() => {
        document.dispatchEvent(
          new CustomEvent("firefly:page:loaded", {
            detail: {
              path: window.location.pathname,
              timestamp: Date.now(),
            },
          }),
        );
      }, 120);
    }
  });
}
