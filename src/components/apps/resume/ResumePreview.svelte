<script>
  /**
   * The paper: draws the chosen template at true size and scales it to fit its
   * box. The page keeps its real size underneath, so measuring and printing
   * never see the scale.
   */
  import { onMount, onDestroy } from "svelte";

  /** The template component from resumeTemplates.js */
  export let template;
  export let model;
  export let colors;
  export let graph = null;
  export let page = null;
  /** True where the preview is off screen (a phone on another tab): it still lays out, for the fit check. */
  export let offstage = false;

  const PAGE_W = 816;
  const PAGE_H = 1056;
  const FRAME_PAD = 16;
  // On a TV the paper may grow past true size, up to this
  const MAX_SCALE = 1.4;

  let frame;
  let scale = 1;
  let observer = null;

  function resize() {
    if (!frame || offstage) return;
    const width = frame.clientWidth - FRAME_PAD * 2;
    const height = frame.clientHeight - FRAME_PAD * 2;
    if (width <= 0 || height <= 0) return;
    scale = Math.min(MAX_SCALE, width / PAGE_W, height / PAGE_H);
  }

  $: offstage, setTimeout(resize, 0);

  onMount(() => {
    resize();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(resize);
      observer.observe(frame);
      return;
    }
    window.addEventListener("resize", resize);
  });

  onDestroy(() => {
    if (observer) observer.disconnect();
    if (typeof window !== "undefined") window.removeEventListener("resize", resize);
  });
</script>

<div class="rs-preview-frame" class:rs-offstage={offstage} bind:this={frame} aria-hidden={offstage}>
  <div class="rs-paper-slot" style:width="{PAGE_W * scale}px" style:height="{PAGE_H * scale}px">
    <div class="rs-paper" style:transform="scale({scale})">
      <svelte:component this={template} {model} {colors} {graph} bind:page />
    </div>
  </div>
</div>
