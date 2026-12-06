<script lang="ts">
  import { onMount } from "svelte";

  interface PostMeta {
    id: string;
    title: string;
    published: string;
    category?: string;
    description?: string;
    password?: boolean;
  }

  interface Props {
    apiUrl: string;
    currentPostId: string;
    relatedIds: string[];
    noRandomPostsText: string;
  }

  const { apiUrl, currentPostId, relatedIds, noRandomPostsText }: Props = $props();

  let picked = $state<PostMeta[]>([]);
  let loaded = $state(false);

  const basePrefix = $derived(apiUrl.replace(/\/api\/allPostMeta\.json$/, ""));

  function pickRandom(allPosts: PostMeta[]): PostMeta[] {
    const exclude = new Set<string>([currentPostId, ...relatedIds]);
    const candidates = allPosts.filter((p) => !exclude.has(p.id) && !p.password);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return candidates.slice(0, 5);
  }

  onMount(async () => {
    const win = window as Window & { __allPostMetaCache?: PostMeta[] };
    try {
      let data = win.__allPostMetaCache;
      if (!data) {
        const res = await fetch(apiUrl);
        data = (await res.json()) as PostMeta[];
        win.__allPostMetaCache = data;
      }
      picked = pickRandom(data);
    } catch (error) {
      console.error("Failed to fetch random posts", error);
      picked = [];
    } finally {
      loaded = true;
    }
  });
</script>

{#if loaded && picked.length === 0}
  <div
    class="flex-1 flex flex-col items-center justify-center min-h-40 text-black/30 dark:text-white/30 transition"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      class="text-4xl mb-3 opacity-50"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M7 17h7v-2H7zm0-4h10v-2H7zm0-4h10V7H7zM5 21q-.825 0-1.412-.587T3 19V5q0-.825.588-1.412T5 3h14q.825 0 1.413.588T21 5v14q0 .825-.587 1.413T19 21zm0-2h14V5H5zM5 5v14z"
      />
    </svg>
    <span class="text-sm">{noRandomPostsText}</span>
  </div>
{:else if !loaded}
  <div
    class="flex-1 min-h-40 flex items-center justify-center text-black/30 dark:text-white/30 text-sm"
  >
    &nbsp;
  </div>
{:else}
  <div class="flex-1">
    {#each picked as post, idx (post.id)}
      <a
        href={`${basePrefix}/posts/${post.id}/`}
        class="group flex items-center gap-3 px-3 py-3 -mx-1 rounded-lg transition-all hover:bg-black/5 dark:hover:bg-white/5 active:scale-[0.98]"
        class:border-b={idx < picked.length - 1}
        class:border-dashed={idx < picked.length - 1}
        class:border-(--line-divider)={idx < picked.length - 1}
      >
        <div
          class="shrink-0 w-6 h-6 rounded-md bg-(--enter-btn-bg) text-(--primary) flex items-center justify-center text-sm font-bold transition"
        >
          {idx + 1}
        </div>
        <div class="flex-1 min-w-0">
          <div
            class="font-bold text-sm text-black/75 dark:text-white/75 truncate transition group-hover:text-(--primary)"
          >
            {post.title}
          </div>
          <div
            class="flex items-center gap-1.5 text-xs text-black/30 dark:text-white/30 transition mt-0.5"
          >
            {#if post.category}
              <span
                class="shrink-0 px-1.5 py-0.5 rounded-sm bg-black/5 dark:bg-white/10 text-black/40 dark:text-white/40"
              >
                {post.category}
              </span>
            {/if}
            <span class="truncate">
              {post.description || new Date(post.published).toISOString().substring(0, 10)}
            </span>
          </div>
        </div>
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          class="shrink-0 text-xl text-black/15 dark:text-white/15 transition group-hover:text-(--primary) group-hover:translate-x-0.5"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M9.29 6.71a1 1 0 0 0 0 1.41L13.17 12l-3.88 3.88a1 1 0 1 0 1.41 1.41l4.59-4.59a1 1 0 0 0 0-1.41L10.7 6.7a1 1 0 0 0-1.41.01z"
          />
        </svg>
      </a>
    {/each}
  </div>
{/if}
