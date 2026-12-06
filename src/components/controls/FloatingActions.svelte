<script lang="ts">
  import { onMount } from "svelte";

  import { navigateToPage } from "@/utils/navigation-utils";

  interface Props {
    homeUrl: string;
    backToHomeLabel: string;
    backToTopLabel: string;
    scrollToCommentsLabel?: string;
  }

  const {
    homeUrl,
    backToHomeLabel,
    backToTopLabel,
    scrollToCommentsLabel = "Scroll to comments",
  }: Props = $props();

  let showComment = $state(false);
  let showHome = $state(false);
  let showTop = $state(false);

  function normalizePath(path: string): string {
    return path.replace(/\/$/, "") || "/";
  }

  function syncRouteVisibility(): void {
    showComment = Boolean(document.getElementById("post-comments"));
    showHome = normalizePath(window.location.pathname) !== normalizePath(homeUrl);
  }

  function syncScrollVisibility(): void {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    showTop = scrollTop > 200;
  }

  function scrollToCommentSection(): void {
    document.getElementById("post-comments")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function backToHome(): void {
    navigateToPage(homeUrl);
  }

  function backToTop(): void {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  onMount(() => {
    syncRouteVisibility();
    syncScrollVisibility();

    const onPageLoad = () => {
      syncRouteVisibility();
      syncScrollVisibility();
    };

    window.addEventListener("scroll", syncScrollVisibility, { passive: true });
    document.addEventListener("astro:page-load", onPageLoad);

    return () => {
      window.removeEventListener("scroll", syncScrollVisibility);
      document.removeEventListener("astro:page-load", onPageLoad);
    };
  });
</script>

<!-- Back to Comment -->
<div
  id="back-to-comment-btn"
  title={scrollToCommentsLabel}
  class="floating-btn card-base flex items-center rounded-2xl overflow-hidden transition"
  class:hide={!showComment}
  style:display={showComment ? undefined : "none"}
>
  <button
    type="button"
    title={scrollToCommentsLabel}
    aria-label={scrollToCommentsLabel}
    class="h-full w-full rounded-2xl flex items-center justify-center"
    onclick={scrollToCommentSection}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      class="mx-auto"
      aria-hidden="true"
    >
      <path
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
        d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
      />
    </svg>
  </button>
</div>

<!-- Back to Home -->
<div
  id="back-to-home-btn"
  title={backToHomeLabel}
  class="floating-btn card-base flex items-center rounded-2xl overflow-hidden transition"
  class:hide={!showHome}
>
  <button
    type="button"
    title={backToHomeLabel}
    aria-label={backToHomeLabel}
    class="h-full w-full rounded-2xl flex items-center justify-center"
    onclick={backToHome}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      class="mx-auto"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M6 19h3v-5q0-.425.288-.712T10 13h4q.425 0 .713.288T15 14v5h3v-9l-6-4.5L6 10zm-2 0v-9q0-.475.213-.9t.587-.7l6-4.5q.525-.4 1.2-.4t1.2.4l6 4.5q.375.275.588.7T20 10v9q0 .825-.588 1.413T18 21h-4q-.425 0-.712-.288T13 20v-5h-2v5q0 .425-.288.713T10 21H6q-.825 0-1.412-.587T4 19m8-6.75"
      />
    </svg>
  </button>
</div>

<!-- Back to Top -->
<div
  id="back-to-top-btn"
  title={backToTopLabel}
  class="floating-btn card-base flex items-center rounded-2xl overflow-hidden transition"
  class:hide={!showTop}
>
  <button
    type="button"
    title={backToTopLabel}
    aria-label={backToTopLabel}
    class="h-full w-full rounded-2xl flex items-center justify-center"
    onclick={backToTop}
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      class="mx-auto"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="m12 10.8l-3.9 3.9q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7l4.6-4.6q.3-.3.7-.3t.7.3l4.6 4.6q.275.275.275.7t-.275.7t-.7.275t-.7-.275z"
      />
    </svg>
  </button>
</div>

<style>
  .floating-btn {
    color: var(--primary);
    font-size: 1.5rem;
    font-weight: bold;
    width: 3rem;
    height: 3rem;
    opacity: 1;
    cursor: pointer;
    pointer-events: auto;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    border-radius: 1rem !important;
    backdrop-filter: blur(12px);
    background-color: var(--card-bg);
    border: 1px solid rgba(0, 0, 0, 0.1);
    flex-shrink: 0;
    overflow: hidden;
    min-width: 0;
    min-height: 0;
    padding: 0.25rem;
  }

  .floating-btn svg {
    font-size: 1.6rem;
    opacity: 1;
    transition: opacity 0.2s ease 0.1s;
  }

  .floating-btn.hide {
    transform: scale(0.5);
    opacity: 0;
    pointer-events: none;
    height: 0 !important;
    width: 0 !important;
    margin: 0 !important;
    border-width: 0 !important;
    padding: 0 !important;
  }

  .floating-btn.hide svg {
    opacity: 0;
    transition: opacity 0.1s ease;
  }

  .floating-btn:active {
    transform: scale(0.9);
  }

  .floating-btn:hover {
    background-color: var(--btn-card-bg-hover);
    color: var(--primary);
    box-shadow: var(--shadow-button);
  }

  :global(.dark) .floating-btn {
    background-color: var(--card-bg);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: var(--primary, #60a5fa);
  }

  :global(.dark) .floating-btn:hover {
    background-color: var(--btn-card-bg-hover);
    color: var(--primary);
    box-shadow: var(--shadow-button-dark);
  }

  @media (max-width: 768px) {
    .floating-btn {
      width: 3rem;
      height: 3rem;
      font-size: 1.5rem;
    }
    .floating-btn svg {
      font-size: 1.5rem;
    }
  }

  @media (max-width: 480px) {
    .floating-btn {
      width: 2.5rem;
      height: 2.5rem;
      font-size: 1.25rem;
    }
    .floating-btn svg {
      font-size: 1.2rem;
    }
  }

  @media (max-width: 360px) {
    .floating-btn {
      width: 2rem;
      height: 2rem;
      font-size: 1rem;
    }
    .floating-btn svg {
      font-size: 1rem;
    }
  }

  @media (max-width: 320px) {
    .floating-btn {
      width: 1.75rem;
      height: 1.75rem;
      font-size: 0.875rem;
    }
    .floating-btn svg {
      font-size: 0.875rem;
    }
  }
</style>
