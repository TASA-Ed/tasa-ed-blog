import { navbarMode } from "@/config";
import { BANNER_HEIGHT, BANNER_HEIGHT_HOME, BANNER_HEIGHT_NON_HOME } from "@/constants/constants";
import { isBannerMode, isFullscreenMode } from "@/utils/banner-utils";
import { updateSidebarStickySpacing } from "@/utils/grid-layout-utils";

// 动态导航栏：记录上一次滚动位置，用于判断滚动方向（下滑隐藏 / 上滑显示）
let lastScrollTop = 0;

/** 优化的滚动处理函数（从 Layout.astro 迁出；切页后也会调用） */
export function scrollFunction(): void {
  if (document.documentElement.classList.contains("is-page-transitioning")) {
    return;
  }

  const backToTopBtn = document.getElementById("back-to-top-btn");
  const toc = document.getElementById("toc-wrapper");
  const navbar = document.getElementById("navbar-wrapper");
  const scrollTop = document.documentElement.scrollTop;
  const bannerHeight = window.innerHeight * (BANNER_HEIGHT / 100);
  const navbarElement = document.getElementById("navbar");

  // 根据滚动位置动态更新侧边栏 sticky 间距
  updateSidebarStickySpacing();

  // 使用批量DOM操作优化性能
  const operations: (() => void)[] = [];

  if (backToTopBtn) {
    operations.push(() => {
      if (scrollTop > bannerHeight) {
        backToTopBtn.classList.remove("hide");
      } else {
        backToTopBtn.classList.add("hide");
      }
    });
  }

  if (isBannerMode() && toc) {
    operations.push(() => {
      if (scrollTop > bannerHeight) {
        toc.classList.remove("toc-hide");
      } else {
        toc.classList.add("toc-hide");
      }
    });
  }

  if (navbarMode === "fixed" && navbar) {
    operations.push(() => {
      navbar.classList.remove("navbar-hidden");
    });
  } else if (navbarMode === "dynamic" && navbar) {
    // 动态：越过壁纸后下滑隐藏，上滑或滚回顶部时显示。
    const delta = scrollTop - lastScrollTop;
    lastScrollTop = scrollTop;
    operations.push(() => {
      const isHome = document.body.classList.contains("is-home");
      const heroBoundary = isFullscreenMode()
        ? isHome
          ? window.innerHeight
          : 0
        : isBannerMode()
          ? window.innerHeight * ((isHome ? BANNER_HEIGHT_HOME : BANNER_HEIGHT_NON_HOME) / 100)
          : 0;
      if (scrollTop < heroBoundary || delta < 0 || scrollTop <= 80) {
        navbar.classList.remove("navbar-hidden");
      } else if (delta > 0 && scrollTop > 150) {
        navbar.classList.add("navbar-hidden");
      }
      document.body.classList.toggle(
        "dynamic-navbar-hidden",
        navbar.classList.contains("navbar-hidden"),
      );
    });
  } else if (navbar && (isBannerMode() || isFullscreenMode())) {
    // static + banner / fullscreen：跨壁纸保持，滚到内容区才释放。
    operations.push(() => {
      const isHome = document.body.classList.contains("is-home");
      const threshold = isFullscreenMode()
        ? window.innerHeight - 88
        : window.innerHeight * ((isHome ? BANNER_HEIGHT_HOME : BANNER_HEIGHT_NON_HOME) / 100) - 88;

      if (scrollTop >= threshold) {
        navbar.classList.add("navbar-hidden");
      } else {
        navbar.classList.remove("navbar-hidden");
      }
    });
  }

  if (navbarElement) {
    operations.push(() => {
      if (scrollTop > 8) {
        navbarElement.classList.add("navbar-sticky-shadow");
      } else {
        navbarElement.classList.remove("navbar-sticky-shadow");
      }
    });
  }

  // 批量执行DOM操作
  if (operations.length > 0) {
    requestAnimationFrame(() => {
      operations.forEach((op) => {
        op();
      });
    });
  }
}

let scrollTimeout: number;

/** 注册滚动 / 窗口尺寸监听并初始化滚动状态（从 Layout.astro 迁出） */
export function initScroll(): void {
  // 使用优化的滚动性能处理
  window.addEventListener(
    "scroll",
    () => {
      if (scrollTimeout) {
        cancelAnimationFrame(scrollTimeout);
      }
      scrollTimeout = requestAnimationFrame(scrollFunction);
    },
    { passive: true },
  );

  // 初始化滚动状态（例如从历史位置恢复时）
  scrollFunction();
}
