import { navigate, transitionEnabledOnThisPage } from "astro:transitions/client";

import { url } from "@/utils/url-utils";

/**
 * 导航工具函数
 * 提供统一的页面导航功能，优先使用 Astro ClientRouter 无刷新跳转
 */

/**
 * 导航到指定页面
 * @param targetUrl 目标页面 URL
 * @param options 导航选项
 */
export function navigateToPage(
  targetUrl: string,
  options?: {
    replace?: boolean;
    force?: boolean;
  },
): void {
  if (!targetUrl || typeof targetUrl !== "string") {
    console.warn("navigateToPage: Invalid URL provided");
    return;
  }

  // 外部链接新标签打开
  if (
    targetUrl.startsWith("http://") ||
    targetUrl.startsWith("https://") ||
    targetUrl.startsWith("//")
  ) {
    window.open(targetUrl, "_blank", "noopener,noreferrer");
    return;
  }

  // 锚点链接平滑滚动
  if (targetUrl.startsWith("#")) {
    const element = document.getElementById(targetUrl.slice(1));
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
    return;
  }

  // 优先使用 Astro ClientRouter 的 View Transitions 导航
  if (typeof window !== "undefined" && !options?.force && transitionEnabledOnThisPage()) {
    void navigate(targetUrl, {
      history: options?.replace ? "replace" : "push",
    });
    return;
  }

  fallbackNavigation(targetUrl, options);
}

/**
 * 降级导航函数：普通页面跳转
 */
function fallbackNavigation(
  targetUrl: string,
  options?: {
    replace?: boolean;
    force?: boolean;
  },
): void {
  if (options?.replace) {
    window.location.replace(targetUrl);
  } else {
    window.location.href = targetUrl;
  }
}

/**
 * 获取当前页面路径
 */
export function getCurrentPath(): string {
  return typeof window !== "undefined" ? window.location.pathname : "";
}

/**
 * 检查是否为首页
 */
export function isHomePage(): boolean {
  const path = getCurrentPath();
  return path === url("/") || path === url("");
}

/**
 * 检查是否为文章页面
 */
export function isPostPage(): boolean {
  const path = getCurrentPath();
  return path.startsWith(url("/posts/"));
}

/**
 * 检查两个路径是否相等
 */
export function pathsEqual(path1: string, path2: string): boolean {
  const normalize = (path: string) =>
    path.endsWith("/") && path.length > 1 ? path.slice(0, -1) : path;
  return normalize(path1) === normalize(path2);
}
