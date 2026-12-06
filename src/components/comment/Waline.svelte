<script lang="ts">
  import { init, type WalineInstance } from "@waline/client";
  import { onMount, onDestroy } from "svelte";

  import "@waline/client/waline.css";
  import { commentConfig } from "@/config";

  interface Props {
    path: string;
  }

  const { path }: Props = $props();

  let walineInstance: WalineInstance | null;
  let el: Node | null;

  onMount(() => {
    if (commentConfig.type == "waline")
      walineInstance = init({
        ...commentConfig.waline,
        el: "#waline",
        path: path,
        dark: "html.dark",
        ...(commentConfig.waline?.visitorCount ? { pageview: true } : {}),
      });
  });

  onDestroy(() => {
    if (walineInstance) {
      try {
        walineInstance.destroy();
      } catch {
        // 节点已被 ClientRouter 替换时忽略清理错误
      }
    }
    walineInstance = null;
  });
</script>

<div class="relative w-full">
  <div id="waline" class="min-h-24" bind:this={el}></div>
</div>

<style>
  :root {
    --waline-theme-color: var(--primary) !important;
    --waline-active-color: var(--primary) !important;
  }

  :root.dark {
    --waline-bg-color: rgba(0, 0, 0, 0) !important;
    --waline-color: var(--content-meta) !important;
    --waline-info-color: var(--color-neutral-500) !important;
  }

  :global(.wl-editor),
  :global(.wl-link),
  :global(.wl-mail),
  :global(.wl-nick) {
    background: transparent !important;
    border-radius: 10px !important;
    border: var(--waline-border) !important;
    border-color: transparent !important;
  }

  :global(.wl-editor) {
    padding: 0 0 0 4px !important;
  }

  :global(.wl-editor):focus,
  :global(.wl-link):focus,
  :global(.wl-mail):focus,
  :global(.wl-nick):focus {
    background: transparent !important;
    border-color: var(--primary) !important;
  }

  :global(.wl-preview),
  :global(.wl-count),
  :global(.wl-reaction-title) {
    color: var(--btn-content) !important;
  }

  /*:global(html.dark .wl-gif-popup input)::placeholder {*/
  /*	color: var(--color-neutral-100);*/
  /*}*/
</style>
