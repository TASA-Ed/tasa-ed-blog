import { expressiveCodeConfig, navbarMode, siteConfig } from "@/config";
import type { WALLPAPER_MODE } from "@/types/config";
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
 * 进度条：WAAPI 驱动 transform/opacity（合成线程动画）。
 * 替代原 width 关键帧 + `void offsetWidth` 强制回流方案——后者在大型文章 DOM 上
 * 会触发整棵布局树同步重排，正是切页卡顿来源之一。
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
    { duration: 500, easing: "ease-out", fill: "forwards" },
  );
}

/**
 * Swup 页面切换编排（从 Layout.astro 迁出）。
 * 注册 link:click / content:replace / visit:start / page:view / visit:end 钩子。
 */
function registerSwupHooks(): void {
  // 非首页全屏模式与 overlay 一致（内容在最上面），首页 hero 结构回顶即可，
  // 均无需自定义 swup 回顶行为，保留默认滚动到顶部
  // TODO: temp solution to change the height of the banner
  window.swup.hooks.on("link:click", (_visit: unknown, { el }: { el: HTMLAnchorElement }) => {
    // Remove the delay for the first time page load
    document.documentElement.style.setProperty("--content-delay", "0ms");
    // 抽屉位于持久布局中，导航时关闭以释放背景滚动锁。
    document.getElementById("nav-menu-panel")?.classList.add("float-panel-closed");

    // 同页链接点击不需要过渡保护
    const targetHref = el.getAttribute("href") || "";
    const targetPathname = (() => {
      try {
        return new URL(targetHref, window.location.href).pathname;
      } catch {
        return targetHref;
      }
    })();
    const isSamePage = pathsEqual(targetPathname, window.location.pathname);
    if (isSamePage) {
      document.documentElement.classList.remove("is-page-transitioning");
    }
    if (!isSamePage) {
      // 添加页面切换保护，防止导航栏闪烁
      document.documentElement.classList.add("is-page-transitioning");
    }

    const navbar = document.getElementById("navbar-wrapper");
    if (navbar) {
      // 切页从显示态开始，避免上一页隐藏状态残留。
      navbar.classList.remove("navbar-hidden");
      if (navbarMode === "dynamic") {
        document.body.classList.remove("dynamic-navbar-hidden");
      }
    }
  });
  window.swup.hooks.on("content:replace", () => {
    initializeFloatingPanels();

    // 侧边栏组件可见性由 page:view 统一更新（含 refreshSidebarStickyState 的
    // offsetHeight 布局读取），content:replace 不重复执行，避免每趟切页强制布局两次

    // 只处理katex元素的容器，使用浏览器原生滚动条
    scheduleContentOverflowEnhancements();

    // 重新初始化图标加载器
    import("@/utils/icon-loader").then(({ initIconLoader }) => {
      initIconLoader();
    });

    // 检查当前页面是否为文章页面（有TOC元素）
    const tocWrapper = document.getElementById("toc-wrapper");
    const isArticlePage = tocWrapper !== null;

    // 只在文章页面重新初始化桌面端 TOC 组件
    if (isArticlePage) {
      const tocElement = document.querySelector("table-of-contents");
      const tocInit = tocElement?.init;
      if (tocElement && typeof tocInit === "function") {
        setTimeout(() => {
          tocInit();
        }, 100);
      }
    }

    // 重新初始化semifull模式的滚动检测
    // （全屏模式跳过：导航栏状态由 updateNavbarTransparency 统一管理，
    //   避免切换页面时 initSemifullScrollDetection 重置 scrolled 导致背景闪烁）
    const navbar = document.getElementById("navbar");
    if (navbar) {
      const transparentMode = navbar.getAttribute("data-transparent-mode");
      const navWallpaperMode = document.documentElement.getAttribute("data-wallpaper-mode");

      if (transparentMode === "semifull" && navWallpaperMode !== "fullscreen") {
        // 重新调用初始化函数来重新绑定滚动事件
        if (typeof window.initSemifullScrollDetection === "function") {
          window.initSemifullScrollDetection();
        }
      }
    }
  });
  window.swup.hooks.on("visit:start", (visit: { to: { url: string } }) => {
    // Start progress bar（WAAPI 合成线程动画，不强制回流）
    startProgressBar();

    // 在 FLIP 前即时回顶，避免平滑滚动与内容位移叠加；移动端由 Swup 接管。
    if (window.innerWidth >= 768) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    // 更新首页状态（body.is-home 驱动 CSS --content-top 等）。
    const bodyElement = document.querySelector("body") as HTMLElement;
    const isHomePage = pathsEqual(visit.to.url, url("/"));
    const wasHome = bodyElement.classList.contains("is-home");
    const contentPanel = document.querySelector(".content-panel") as HTMLElement | null;
    // 同类页面之间没有位移，避免无谓的布局读取。
    if (isHomePage !== wasHome && contentPanel) {
      const oldTop = contentPanel.getBoundingClientRect().top;
      bodyElement.classList.toggle("is-home", isHomePage);
      const newTop = contentPanel.getBoundingClientRect().top;
      const delta = oldTop - newTop;
      // 全屏首页允许整屏位移，其余模式保留超大位移保护。
      const isFullscreen =
        document.documentElement.getAttribute("data-wallpaper-mode") === "fullscreen";
      if (delta !== 0 && (isFullscreen || Math.abs(delta) <= window.innerHeight * 0.75)) {
        contentPanel.style.willChange = "transform";
        contentPanel.style.transition = "none";
        contentPanel.style.transform = `translateY(${delta}px)`;
        void contentPanel.offsetWidth;
        contentPanel.style.transition = "";
        contentPanel.style.transform = "";
        window.setTimeout(() => contentPanel.style.removeProperty("will-change"), 260);
      }
    }

    // Control navbar transparency based on page
    const navbar = document.getElementById("navbar");
    if (navbar) {
      navbar.setAttribute("data-is-home", isHomePage.toString());

      // 重新初始化semifull模式的滚动检测
      // （全屏模式跳过：导航栏状态由 updateNavbarTransparency 统一管理，
      //   避免切换页面时 initSemifullScrollDetection 重置 scrolled 导致背景闪烁）
      const transparentMode = navbar.getAttribute("data-transparent-mode");
      const navWallpaperMode = document.documentElement.getAttribute("data-wallpaper-mode");
      if (transparentMode === "semifull" && navWallpaperMode !== "fullscreen") {
        // 重新调用初始化函数来重新绑定滚动事件
        if (typeof window.initSemifullScrollDetection === "function") {
          window.initSemifullScrollDetection();
        }
      }
    }

    // 在移动端禁用文章列表容器的过渡动画，防止与主内容区位置变化冲突
    if (window.innerWidth < 1024) {
      const postListContainer = document.getElementById("post-list-container");
      if (postListContainer) {
        postListContainer.style.transition = "none";
      }
    }

    // increase the page height during page transition to prevent the scrolling animation from jumping
    const heightExtend = document.getElementById("page-height-extend");
    if (heightExtend) {
      heightExtend.classList.remove("hidden");
    }

    // Hide the TOC while scrolling back to top
    const toc = document.getElementById("toc-wrapper");
    if (toc) {
      toc.classList.add("toc-not-ready");
    }
  });
  window.swup.hooks.on("page:view", () => {
    // 更新网格列数和侧边栏组件可见性
    updateMainGridCols();
    updateSidebarComponentsVisibility();

    // hide the temp high element when the transition is done
    const heightExtend = document.getElementById("page-height-extend");
    if (heightExtend) {
      heightExtend.classList.remove("hidden");
    }

    // 页面切换完成后，同步全屏模式的标题视差位移（Swup 已替换容器内容）
    updateFullscreenTitleParallax();
    syncFullscreenOverlays();
    syncFullscreenBlur();
    // 页面切换后同步首页标题显隐（body.is-home 已更新，按新页面重算 hidden 类）
    syncBannerHomeTextVisibility();
    // 页面切换后刷新透明状态（首页可动态透明，非首页半透明）。
    updateNavbarTransparency(
      document.documentElement.getAttribute("data-wallpaper-mode") as WALLPAPER_MODE,
    );

    // 在移动端恢复文章列表容器的过渡动画（在主内容区位置动画完成后）
    const isMobile = window.innerWidth < 1024;
    if (isMobile) {
      setTimeout(() => {
        const postListContainer = document.getElementById("post-list-container");
        if (postListContainer) {
          postListContainer.style.transition = "";
        }
      }, 600); // 等待主内容区动画完成（0.4s + 0.1s delay + 100ms buffer）
    }

    // 同步主题状态 - 解决从首页进入文章页面时代码块渲染问题
    const storedTheme =
      localStorage.getItem("theme") || siteConfig.themeColor.defaultMode || "light";
    let isDark = false;

    // 处理 system 模式
    if (storedTheme === "system") {
      isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    } else {
      isDark = storedTheme === "dark";
    }

    const expectedTheme = isDark ? expressiveCodeConfig.darkTheme : expressiveCodeConfig.lightTheme;
    const currentTheme = document.documentElement.getAttribute("data-theme");

    // 如果主题不匹配，静默更新（不触发事件，避免重新加载效果）
    if (currentTheme !== expectedTheme) {
      document.documentElement.setAttribute("data-theme", expectedTheme);
    }

    // 检查当前页面是否为文章页面，如果是则触发自定义事件用于初始化评论系统
    setTimeout(() => {
      if (document.getElementById("tcomment")) {
        // 触发自定义事件，通知评论系统页面已完全加载
        const pageLoadedEvent = new CustomEvent("firefly:page:loaded", {
          detail: {
            path: window.location.pathname,
            timestamp: Date.now(),
          },
        });
        document.dispatchEvent(pageLoadedEvent);
        console.log("Layout: 触发 firefly:page:loaded 事件，路径:", window.location.pathname);
      }
    }, 300);
  });
  window.swup.hooks.on("visit:end", (_visit: { to: { url: string } }) => {
    // Finish progress bar（WAAPI：快速填满后淡出）
    finishProgressBar();

    setTimeout(() => {
      const heightExtend = document.getElementById("page-height-extend");
      if (heightExtend) {
        heightExtend.classList.add("hidden");
      }

      // Just make the transition looks better
      const toc = document.getElementById("toc-wrapper");
      if (toc) {
        toc.classList.remove("toc-not-ready");
      }

      // 移除页面切换保护，恢复过渡动画
      document.documentElement.classList.remove("is-page-transitioning");
      scrollFunction();
    }, 200);
  });
}

/** 注册 Swup 钩子（swup 就绪时立即执行，否则等待 swup:enable 事件） */
export function setupSwupTransitions(): void {
  if (window?.swup?.hooks) {
    registerSwupHooks();
  } else {
    document.addEventListener("swup:enable", registerSwupHooks);
  }
}
