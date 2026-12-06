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
    monthNames: string[];
    weekDays: string[];
    yearText: string;
    currentLang: string;
    calendarDataUrl: string;
    postUrlPrefix: string;
    heatmapWeekTemplate: string;
    showHeatmap: boolean;
  }

  const {
    monthNames,
    weekDays,
    yearText,
    currentLang,
    calendarDataUrl,
    postUrlPrefix,
    heatmapWeekTemplate,
    showHeatmap,
  }: Props = $props();

  const today = new Date();
  let displayYear = $state(today.getFullYear());
  let displayMonth = $state(today.getMonth());
  let currentView = $state<"day" | "month" | "year">("day");
  let selectedDateKey = $state<string | null>(null);
  let allPostsData = $state<PostMeta[]>([]);

  // Heatmap floating tooltip state
  let tooltipVisible = $state(false);
  let tooltipText = $state("");
  let tooltipLeft = $state(0);
  let tooltipTop = $state(0);

  const postDateMap = $derived.by(() => {
    const map: Record<string, PostMeta[]> = {};
    for (const post of allPostsData) {
      const date = new Date(post.published);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      if (!map[key]) map[key] = [];
      map[key].push(post);
    }
    return map;
  });

  const availableYears = $derived.by(() => {
    const years = new Set<number>();
    for (const post of allPostsData) {
      years.add(new Date(post.published).getFullYear());
    }
    return Array.from(years).sort((a, b) => b - a);
  });

  const headerText = $derived.by(() => {
    if (currentView === "day") {
      if (currentLang.startsWith("zh") || currentLang.startsWith("ja")) {
        return `${displayYear}${yearText}${monthNames[displayMonth]}`;
      }
      return `${monthNames[displayMonth]} ${displayYear}`;
    }
    if (currentView === "month") {
      return `${displayYear}${yearText}`;
    }
    return yearText;
  });

  const isCurrentMonthYear = $derived(
    displayYear === today.getFullYear() && displayMonth === today.getMonth(),
  );

  const calendarDays = $derived.by(() => {
    const firstDay = new Date(displayYear, displayMonth, 1).getDay();
    const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();
    const days: Array<{
      day: number | null;
      hasPost: boolean;
      count: number;
      dateKey: string;
      isToday: boolean;
    }> = [];

    for (let i = 0; i < firstDay; i++) {
      days.push({ day: null, hasPost: false, count: 0, dateKey: "", isToday: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${displayYear}-${String(displayMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const count = (postDateMap[dateKey] || []).length;
      days.push({
        day,
        hasPost: count > 0,
        count,
        dateKey,
        isToday: isCurrentMonthYear && day === today.getDate(),
      });
    }
    return days;
  });

  const monthsWithPosts = $derived.by(() => {
    const set = new Set<number>();
    for (const post of allPostsData) {
      const d = new Date(post.published);
      if (d.getFullYear() === displayYear) set.add(d.getMonth());
    }
    return set;
  });

  const heatmapCells = $derived.by(() => {
    const counts = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (const post of allPostsData) {
      const date = new Date(post.published);
      if (date.getFullYear() !== displayYear) continue;
      const month = date.getMonth();
      const week = Math.min(Math.floor((date.getDate() - 1) / 7), 3);
      counts[month][week]++;
    }

    const opacityLevels = [0, 0.45, 0.65, 0.85, 1];
    const cells: Array<{
      month: number;
      week: number;
      count: number;
      opacity: number;
      tooltip: string;
    }> = [];

    for (let week = 0; week < 4; week++) {
      for (let month = 0; month < 12; month++) {
        const count = counts[month][week];
        const level = Math.min(count, 4);
        cells.push({
          month,
          week,
          count,
          opacity: opacityLevels[level],
          tooltip: heatmapWeekTemplate
            .replace("{month}", String(month + 1))
            .replace("{week}", String(week + 1))
            .replace("{count}", String(count)),
        });
      }
    }
    return cells;
  });

  const displayedPosts = $derived.by(() => {
    if (selectedDateKey) {
      return postDateMap[selectedDateKey] || [];
    }
    return allPostsData.filter((post) => {
      const date = new Date(post.published);
      return date.getFullYear() === displayYear && date.getMonth() === displayMonth;
    });
  });

  function formatShortDate(iso: string): string {
    const d = new Date(iso);
    return `${d.getMonth() + 1}-${d.getDate()}`;
  }

  function changeMonth(delta: number): void {
    selectedDateKey = null;
    if (currentView === "day") {
      displayMonth += delta;
      if (displayMonth > 11) {
        displayMonth = 0;
        displayYear++;
      } else if (displayMonth < 0) {
        displayMonth = 11;
        displayYear--;
      }
    } else if (currentView === "month") {
      displayYear += delta;
    }
  }

  function resetToToday(): void {
    const now = new Date();
    displayYear = now.getFullYear();
    displayMonth = now.getMonth();
    currentView = "day";
    selectedDateKey = null;
  }

  function cycleView(): void {
    selectedDateKey = null;
    if (currentView === "day") {
      currentView = "month";
    } else if (currentView === "month") {
      currentView = "year";
    }
  }

  function toggleDay(dateKey: string, hasPost: boolean): void {
    if (!hasPost || !dateKey) return;
    selectedDateKey = selectedDateKey === dateKey ? null : dateKey;
  }

  function showCellTooltip(event: MouseEvent, text: string): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    tooltipText = text;
    tooltipLeft = rect.left + rect.width / 2;
    tooltipTop = rect.top - 6;
    tooltipVisible = true;
  }

  function hideCellTooltip(): void {
    tooltipVisible = false;
  }

  onMount(async () => {
    const win = window as Window & { __allPostMetaCache?: PostMeta[] };
    if (win.__allPostMetaCache) {
      allPostsData = win.__allPostMetaCache;
      return;
    }
    try {
      const response = await fetch(calendarDataUrl);
      const data = (await response.json()) as PostMeta[];
      win.__allPostMetaCache = data;
      allPostsData = data;
    } catch (error) {
      console.error("Failed to fetch calendar data", error);
    }
  });
</script>

<div class="calendar-container">
  <div class="flex justify-between items-center mb-2">
    <button
      type="button"
      class="btn-plain rounded-lg w-8 h-8 flex items-center justify-center hover:bg-(--btn-plain-bg-hover) transition-colors"
      class:invisible={currentView === "year"}
      aria-label="Previous Month"
      onclick={() => changeMonth(-1)}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="1em"
        height="1em"
        viewBox="0 0 320 512"
        class="text-sm"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M9.4 233.4c-12.5 12.5-12.5 32.8 0 45.3l192 192c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L77.3 256L246.6 86.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0l-192 192z"
        />
      </svg>
    </button>

    <button
      type="button"
      class="text-lg font-bold text-neutral-900 dark:text-neutral-100 cursor-pointer hover:text-(--primary) transition-colors select-none"
      onclick={cycleView}
    >
      {headerText}
    </button>

    <div class="flex gap-2">
      {#if !(currentView === "day" && isCurrentMonthYear)}
        <button
          type="button"
          class="btn-plain rounded-lg w-8 h-8 flex items-center justify-center hover:bg-(--btn-plain-bg-hover) transition-colors"
          aria-label="Back to Today"
          onclick={resetToToday}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="1em"
            height="1em"
            viewBox="0 0 512 512"
            class="text-sm"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M48.5 224H40c-13.3 0-24-10.7-24-24V72c0-9.7 5.8-18.5 14.8-22.2S49.5 48.1 56.4 55l41.3 41.3C139.8 55.9 197.4 32 260 32c123.7 0 224 100.3 224 224S383.7 480 260 480c-56.2 0-107.6-20.7-147-54.9c-10-8.7-11.1-23.8-2.4-33.8s23.8-11.1 33.8-2.4c30.7 26.6 70.7 42.8 115.6 42.8c97.2 0 176-78.8 176-176s-78.8-176-176-176c-49.3 0-93.8 20.3-125.7 53l40.7 40.7c6.9 6.9 8.9 17.2 5.2 26.2S161.7 224 152 224z"
            />
          </svg>
        </button>
      {/if}
      <button
        type="button"
        class="btn-plain rounded-lg w-8 h-8 flex items-center justify-center hover:bg-(--btn-plain-bg-hover) transition-colors"
        class:invisible={currentView === "year"}
        aria-label="Next Month"
        onclick={() => changeMonth(1)}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="1em"
          height="1em"
          viewBox="0 0 320 512"
          class="text-sm"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M310.6 233.4c12.5 12.5 12.5 32.8 0 45.3l-192 192c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3L242.7 256L73.4 86.6c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0l192 192z"
          />
        </svg>
      </button>
    </div>
  </div>

  {#if currentView === "day"}
    <div>
      <div class="weekdays grid grid-cols-7 gap-1 mb-2">
        {#each weekDays as day}
          <div class="text-center text-xs text-neutral-500 dark:text-neutral-400 font-medium">
            {day}
          </div>
        {/each}
      </div>

      <div class="calendar-grid grid grid-cols-7 gap-1 pb-1">
        {#each calendarDays as cell}
          <button
            type="button"
            disabled={!cell.hasPost}
            class="calendar-day aspect-square flex items-center justify-center rounded-sm text-sm relative"
            class:cursor-pointer={cell.hasPost}
            class:text-neutral-400={!cell.day}
            class:dark:text-neutral-600={!cell.day}
            class:text-neutral-700={Boolean(cell.day) && !cell.hasPost}
            class:dark:text-neutral-300={Boolean(cell.day) && !cell.hasPost}
            class:text-neutral-900={cell.hasPost}
            class:dark:text-neutral-100={cell.hasPost}
            class:font-bold={cell.hasPost}
            class:ring-2={cell.isToday}
            class:ring-(--primary)={cell.isToday}
            class:calendar-day-selected={selectedDateKey !== null &&
              selectedDateKey === cell.dateKey}
            data-has-post={cell.hasPost}
            onclick={() => toggleDay(cell.dateKey, cell.hasPost)}
          >
            {cell.day ?? ""}
            {#if cell.hasPost}
              <span
                class="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-(--primary)"
              ></span>
            {/if}
            {#if cell.hasPost && cell.count > 1}
              <span class="absolute top-0 right-0 text-[10px] text-(--primary) font-bold"
                >{cell.count}</span
              >
            {/if}
          </button>
        {/each}
      </div>
    </div>

    {#if showHeatmap}
      <div class="mb-2">
        <div
          class="heatmap-months grid gap-0.5 mb-1"
          style="grid-template-columns: repeat(12, 1fr);"
        >
          {#each Array.from({ length: 12 }, (_, i) => i + 1) as m}
            <span class="text-[10px] text-neutral-400 dark:text-neutral-500 text-center">{m}</span>
          {/each}
        </div>
        <div
          class="heatmap-grid grid"
          style="grid-template-columns: repeat(12, 1fr); grid-template-rows: repeat(4, 1fr); row-gap: 0.125rem;"
        >
          {#each heatmapCells as cell}
            <button
              type="button"
              aria-label={cell.tooltip}
              class="heatmap-cell rounded-sm"
              style={cell.count === 0
                ? "background-color: var(--btn-plain-bg-hover)"
                : `background-color: var(--primary); opacity: ${cell.opacity}`}
              onclick={() => {
                displayMonth = cell.month;
                currentView = "day";
                selectedDateKey = null;
              }}
              onmouseenter={(e) => showCellTooltip(e, cell.tooltip)}
              onmouseleave={hideCellTooltip}
            ></button>
          {/each}
        </div>
      </div>
    {/if}

    {#if displayedPosts.length > 0}
      <div class="mt-3">
        <div class="border-t border-neutral-200 dark:border-neutral-700 mb-2"></div>
        <div class="flex flex-col gap-1 max-h-48 overflow-y-auto custom-scrollbar">
          {#each displayedPosts as post (post.id)}
            <a
              href={`${postUrlPrefix}${post.id}/`}
              class="flex justify-between items-center text-sm text-neutral-700 dark:text-neutral-300 hover:text-(--primary) dark:hover:text-(--primary) transition-colors px-2 py-1 rounded-sm hover:bg-(--btn-plain-bg-hover)"
            >
              <span class="truncate">{post.title}</span>
              <span class="text-xs text-neutral-500 dark:text-neutral-400 ml-2 whitespace-nowrap">
                {formatShortDate(post.published)}
              </span>
            </a>
          {/each}
        </div>
      </div>
    {/if}
  {:else if currentView === "month"}
    <div class="grid grid-cols-3 gap-2">
      {#each monthNames as name, index}
        <button
          type="button"
          class="p-2 text-center text-sm rounded-sm cursor-pointer hover:bg-(--btn-plain-bg-hover) transition-colors relative"
          class:text-(--primary)={index === displayMonth}
          class:font-bold={index === displayMonth}
          class:bg-(--btn-plain-bg-hover)={index === displayMonth}
          class:text-neutral-700={index !== displayMonth}
          class:dark:text-neutral-300={index !== displayMonth}
          onclick={() => {
            displayMonth = index;
            currentView = "day";
          }}
        >
          {name}
          {#if monthsWithPosts.has(index)}
            <span
              class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-(--primary)"
            ></span>
          {/if}
        </button>
      {/each}
    </div>
  {:else}
    <div class="grid grid-cols-3 gap-2">
      {#each availableYears as year}
        <button
          type="button"
          class="p-2 text-center text-sm rounded-sm cursor-pointer hover:bg-(--btn-plain-bg-hover) transition-colors relative"
          class:text-(--primary)={year === displayYear}
          class:font-bold={year === displayYear}
          class:bg-(--btn-plain-bg-hover)={year === displayYear}
          class:text-neutral-700={year !== displayYear}
          class:dark:text-neutral-300={year !== displayYear}
          onclick={() => {
            displayYear = year;
            currentView = "month";
          }}
        >
          {year}
          <span
            class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-(--primary)"
          ></span>
        </button>
      {/each}
    </div>
  {/if}
</div>

{#if tooltipVisible}
  <div class="heatmap-tooltip" style={`left: ${tooltipLeft}px; top: ${tooltipTop}px;`}>
    {tooltipText}
  </div>
{/if}

<style>
  .calendar-day {
    transition: all 0.2s ease;
    min-height: 32px;
  }

  .calendar-day[data-has-post="true"]:hover {
    transform: translateY(-2px);
  }

  .calendar-day-selected {
    background-color: var(--btn-regular-bg);
    border-radius: 0.25rem;
  }

  .heatmap-cell {
    cursor: pointer;
    min-width: 0;
    width: 85%;
    aspect-ratio: 1;
    margin: auto;
    transition: box-shadow 0.15s ease;
  }

  .heatmap-cell:hover {
    box-shadow: 0 0 1px 1.5px var(--primary, oklch(0.55 0.15 250));
  }

  .heatmap-tooltip {
    position: fixed;
    transform: translate(-50%, -100%);
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 0.75rem;
    line-height: 1.2;
    background: rgba(0, 0, 0, 0.8);
    color: #fff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    pointer-events: none;
    z-index: 9999;
    white-space: nowrap;
  }
</style>
