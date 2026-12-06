import { setupAssetReloadRecovery } from "@/utils/asset-reload";
import { setupClientTransitions } from "@/utils/client-transitions";
import {
  registerContentOverflowListeners,
  scheduleContentOverflowEnhancements,
} from "@/utils/content-overflow-utils";
import { initializeFloatingPanels, setClickOutsideToClose } from "@/utils/floating-panel-utils";
import {
  initFullscreenWallpaper,
  syncFullscreenStateAfterInit,
} from "@/utils/fullscreen-wallpaper-utils";
import {
  refreshSidebarStickyState,
  updateMainGridCols,
  updateSidebarComponentsVisibility,
} from "@/utils/grid-layout-utils";
import { initIconLoader } from "@/utils/icon-loader";
import { initImageLoadFadeIn } from "@/utils/lqip-utils";
import { initScroll } from "@/utils/scroll-utils";
import { initThemeListener, initWallpaperMode } from "@/utils/setting-utils";
import { initTouchCodeCopyReveal } from "@/utils/touch-copy-utils";

/** 布局初始化编排（从 Layout.astro 迁出） */
export function initLayout(): void {
  // 防止重复注册全局监听器/钩子（一次性注册；
  // 切页后的页面状态刷新由 ClientRouter 生命周期监听器负责）
  if (window.__fireflyLayoutInit) return;
  window.__fireflyLayoutInit = true;
  setupAssetReloadRecovery();

  initializeFloatingPanels();

  // 全屏导航抽屉由自身遮罩关闭，无需注册 click-outside。
  setClickOutsideToClose("search-panel", ["search-panel", "search-bar", "search-switch"]);
  setClickOutsideToClose("wallpaper-mode-panel", ["wallpaper-mode-panel", "wallpaper-mode-switch"]);
  setClickOutsideToClose("theme-mode-panel", ["theme-mode-panel", "scheme-switch"]);

  setupClientTransitions();
  initFullscreenWallpaper();
  registerContentOverflowListeners();
  // 滚动路径不再读取布局；先在初始化时填充侧边栏 top 容器可见性缓存
  refreshSidebarStickyState();
  initScroll();
  initTouchCodeCopyReveal();

  // 页面加载完成后初始化banner和内容溢出容器
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      scheduleContentOverflowEnhancements();
    });
  } else {
    scheduleContentOverflowEnhancements();
  }

  // Initialize wallpaper mode
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      updateMainGridCols();
      updateSidebarComponentsVisibility();
      initWallpaperMode();
      initThemeListener();
      initIconLoader();
      syncFullscreenStateAfterInit();
    });
  } else {
    updateMainGridCols();
    updateSidebarComponentsVisibility();
    initWallpaperMode();
    initThemeListener();
    initIconLoader();
    syncFullscreenStateAfterInit();
  }

  initImageLoadFadeIn();
  // 切页换入后延到下一帧再重扫 LQIP fade-in，避免 astro:page-load 同帧阻塞换入首帧
  document.addEventListener("astro:page-load", () => {
    requestAnimationFrame(initImageLoadFadeIn);
  });
}
