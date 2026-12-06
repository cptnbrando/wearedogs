<script>
  /**
   * Captions: time captions and lyrics to any audio or video, word by word.
   *
   * Two jobs in one editor: captions for a file of your own (exported as .srt
   * and friends for a video editor), and timed lyrics for the songs in the
   * music player, with the breakpoints that choreograph its visualizer. The
   * media and its clock live in captionsMedia.svelte.js, the captions and
   * every edit in captionsProject.svelte.js; this file lays the panels out
   * and owns the keyboard.
   *
   * The layout is the grid in captions.scss. A phone held upright stacks the
   * stage, one panel and the tabs under the thumb; on its side the tabs become
   * a rail and the stage stands beside the panel; bigger screens show more
   * panels at once.
   */
  import { onDestroy } from "svelte";
  import { ListMusic, Hand, AudioLines, FolderOpen, Clapperboard, X } from "lucide-svelte";
  import { CaptionsMedia } from "./captionsMedia.svelte.js";
  import { CaptionsProject } from "./captionsProject.svelte.js";
  import { KIND_FILE, KIND_TRACK } from "./captionsStore.js";
  import { admin } from "../../../lib/admin.svelte.js";
  import { openDogsPage } from "../../../lib/openDogsPage.js";
  import { lyricSongs, takeCaptionsAsk } from "./captionsSongs.js";
  import { lyrics } from "../../../lib/lyrics.svelte.js";
  import { linesFromLyrics } from "./captionsEdit.js";
  import CaptionsStart from "./CaptionsStart.svelte";
  import CaptionsPreview from "./CaptionsPreview.svelte";
  import CaptionsTransport from "./CaptionsTransport.svelte";
  import CaptionsLines from "./CaptionsLines.svelte";
  import CaptionsTap from "./CaptionsTap.svelte";
  import CaptionsBreaks from "./CaptionsBreaks.svelte";
  import CaptionsTranscribe from "./CaptionsTranscribe.svelte";
  import CaptionsOutput from "./CaptionsOutput.svelte";
  import "./captions.scss";

  const TAB_LINES = "lines";
  const TAB_TAP = "tap";
  const TAB_BREAKS = "breaks";
  const TAB_TRANSCRIBE = "transcribe";
  const TAB_FILES = "files";
  /**
   * The tools shown beside the lines. On small screens the lines are a tab too.
   * short: the name under the icon where the tabs are narrow. songOnly: only for a song from the player.
   */
  const TOOLS = [
    { id: TAB_TAP, label: "Tap along", short: "Tap", icon: Hand },
    { id: TAB_BREAKS, label: "Breakpoints", short: "Breaks", icon: Clapperboard, songOnly: true },
    { id: TAB_TRANSCRIBE, label: "Transcribe", short: "Transcribe", icon: AudioLines },
    { id: TAB_FILES, label: "Files", short: "Files", icon: FolderOpen },
  ];
  const NUDGE_S = 0.01;
  const BIG_NUDGE_S = 0.05;
  const TYPING_TAGS = ["INPUT", "TEXTAREA", "SELECT"];
  /** The apps that can hand Captions their work, and what their way-back button says. */
  const RETURN_LABELS = { lyricvideo: "Lyric Video" };
  const BUTTON_TAG = "BUTTON";
  /** CaptionsBreaks.svelte's pad: Space presses it rather than playing. */
  const BREAK_PAD_CLASS = "cap-pad-break";
  const NAV_BUTTON = "cap-nav-btn flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-[0.625rem] sm:min-h-0 sm:text-[0.625rem] md:flex-none md:px-3 md:py-3 md:text-xs xl:text-sm 2xl:px-5 2xl:py-5 2xl:text-lg";
  const CLOSE_TITLE = "Close this and open something else. Your work stays saved on this device.";

  const media = new CaptionsMedia();
  const project = new CaptionsProject();

  let tab = $state(TAB_LINES);
  let tool = $state(TAB_TAP);
  let opening = $state(false);
  /** Breakpoints are a song's: a file of your own has no such tab. */
  let tools = $derived(project.kind === KIND_TRACK ? TOOLS : TOOLS.filter((item) => !item.songOnly));

  function showTab(id) {
    tab = id;
    if (id !== TAB_LINES) tool = id;
  }

  async function openFile(file) {
    opening = true;
    const opened = await media.openBlob(file, file.name);
    opening = false;
    if (opened) project.open({ kind: KIND_FILE, id: file.name, name: file.name });
  }

  /** A song from the player: the owner's job only (CaptionsStart shows it only to them). */
  async function openTrack(track) {
    if (!admin.unlocked) return;
    opening = true;
    const opened = await media.openTrack(track);
    opening = false;
    if (!opened) return;
    project.open({ kind: KIND_TRACK, id: track.id, name: track.title, trackId: track.id });
    if (project.lines.length || project.breaks.length) return;
    // Nothing kept on this device for the song: it starts from the lyrics everyone has
    await lyrics.refreshList();
    const current = await lyrics.fetchStored(track.id);
    const stillEmpty = project.trackId === track.id && !project.lines.length && !project.breaks.length;
    if (current && stillEmpty) project.replaceLines(linesFromLyrics(current), current.b || null);
  }

  function closeProject() {
    project.flush();
    project.stopTap();
    media.close();
    // The next thing opened may be a file, which has no Breakpoints panel
    if (tool === TAB_BREAKS) showTab(TAB_TAP);
    tab = TAB_LINES;
  }

  /**
   * The editor's keys. They are left alone while typing in a field (the
   * toolbox leaves fields alone too). Outside one, the keys that would close
   * the app in the toolbox (Backspace, Escape) always stop here, so work in
   * progress is never thrown out by a stray key.
   */
  function onKeydown(event) {
    if (!media.kind || event.altKey || event.metaKey) return;
    const tag = event.target && event.target.tagName;
    if (TYPING_TAGS.includes(tag) || (event.target && event.target.isContentEditable)) return;
    const handled = keyAction(event, tag);
    if (!handled) return;
    event.preventDefault();
    // The toolbox closes an app on Backspace: a key used here stops with us
    event.stopImmediatePropagation();
  }

  /**
   * The keys that mean something else while a breakpoint is selected: they
   * move it, hear it and take it out, as they do for a selected word.
   * @returns {boolean} whether the key did something here
   */
  function breakKeyAction(event, tag) {
    switch (event.key) {
      case "Backspace":
      case "Delete":
        project.removeBreak();
        return true;
      case "Escape":
        project.selectBreak(-1);
        return true;
      case "ArrowLeft":
        project.selectBreak(Math.max(0, project.breakSel - 1));
        return true;
      case "ArrowRight":
        project.selectBreak(Math.min(project.breaks.length - 1, project.breakSel + 1));
        return true;
      case ",":
        project.nudgeBreak(-NUDGE_S);
        return true;
      case ".":
        project.nudgeBreak(NUDGE_S);
        return true;
      case "<":
        project.nudgeBreak(-BIG_NUDGE_S);
        return true;
      case ">":
        project.nudgeBreak(BIG_NUDGE_S);
        return true;
      case "t":
      case "T":
        project.setBreakTime(media.now());
        return true;
      case "Enter":
        if (tag === BUTTON_TAG) return false;
        media.playFrom(project.breaks[project.breakSel]);
        return true;
      default:
        return false;
    }
  }

  /** @returns {boolean} whether the key did something here */
  function keyAction(event, tag) {
    if (event.ctrlKey) {
      if (event.key.toLowerCase() !== "z") return false;
      project.undo();
      return true;
    }
    if (event.key.toLowerCase() === "b" && project.kind === KIND_TRACK && !project.tapping) {
      // A full list is said in the Breakpoints panel; from the keyboard, the press just does nothing
      project.addBreak(media.now());
      return true;
    }
    if (project.breakSel !== -1 && !project.tapping && breakKeyAction(event, tag)) return true;
    switch (event.key) {
      case " ":
        if (event.repeat) return true;
        if (project.tapping) project.tap(media.now());
        // Space on the focused Breakpoints pad presses it, as Space presses any button
        else if (event.target && event.target.classList && event.target.classList.contains(BREAK_PAD_CLASS)) project.addBreak(media.now());
        else media.toggle();
        return true;
      case "Backspace":
      case "Delete":
        // Tap along: back one tap. Otherwise: the selected word goes (Undo brings it back)
        if (project.tapping) {
          if (event.key === "Backspace") project.tapBack();
        } else if (project.sel) {
          project.removeWord();
        }
        return true;
      case "+":
      case "Insert":
        // A word after the selected one, ready to be typed into the bar
        if (!project.tapping) project.addWord();
        return true;
      case "Escape":
        project.select(null);
        return true;
      case "ArrowLeft":
        project.step(-1);
        return true;
      case "ArrowRight":
        project.step(1);
        return true;
      case ",":
        project.nudge(-NUDGE_S);
        return true;
      case ".":
        project.nudge(NUDGE_S);
        return true;
      case "<":
        project.nudge(-BIG_NUDGE_S);
        return true;
      case ">":
        project.nudge(BIG_NUDGE_S);
        return true;
      case "t":
      case "T":
        project.setTime(media.now());
        return true;
      case "Enter":
        // On a button, Enter presses the button
        if (tag === BUTTON_TAG || !project.selected || project.selected.t === null) return false;
        media.playFrom(project.selected.t);
        return true;
      default:
        return false;
    }
  }

  /** Space belongs to play and tap: it never presses whichever button was clicked last. */
  function onKeyup(event) {
    if (media.kind && event.key === " " && event.target && event.target.tagName === BUTTON_TAG) event.preventDefault();
  }

  // Opened from another app (Admin, the player, Lyric Video) for one song or file: it opens straight away
  const ask = takeCaptionsAsk();
  const askedTrack = ask.trackId && admin.unlocked ? lyricSongs().find((track) => track.id === ask.trackId) : null;
  if (askedTrack) openTrack(askedTrack);
  else if (ask.file) openFile(new File([ask.file.blob], ask.file.name, { type: ask.file.blob.type }));
  /** The app that sent its work here: a button goes back to it, the edits saved on the way. */
  const returnTo = RETURN_LABELS[ask.returnTo] ? ask.returnTo : "";

  function goBack() {
    project.flush();
    openDogsPage({ app: returnTo, force: true });
  }

  window.addEventListener("keydown", onKeydown, true);
  window.addEventListener("keyup", onKeyup, true);
  window.addEventListener("pagehide", closeProject);

  onDestroy(() => {
    window.removeEventListener("keydown", onKeydown, true);
    window.removeEventListener("keyup", onKeyup, true);
    window.removeEventListener("pagehide", closeProject);
    closeProject();
  });
</script>

<div class="cap-app h-full min-h-0 w-full">
  {#if !media.kind}
    <CaptionsStart onFile={openFile} onTrack={openTrack} loading={opening || media.loading} error={media.error} />
  {:else}
    <div class="cap-editor h-full min-h-0 gap-2 p-2 md:gap-3 md:p-3 xl:mx-auto xl:max-w-7xl 2xl:max-w-none 2xl:gap-5 2xl:p-5" class:is-lines={tab === TAB_LINES}>
      <nav class="cap-nav flex flex-row gap-1 md:flex-col md:gap-2 2xl:gap-3" aria-label="Captions">
        <button type="button" class="{NAV_BUTTON} cap-nav-lines" class:is-on={tab === TAB_LINES} aria-pressed={tab === TAB_LINES} onclick={() => showTab(TAB_LINES)}>
          <ListMusic size={20} /> Lines
        </button>
        {#each tools as item (item.id)}
          {@const Icon = item.icon}
          <button type="button" class={NAV_BUTTON} class:is-on={tab === item.id} class:is-tool={tool === item.id} aria-pressed={tab === item.id} aria-label={item.label} onclick={() => showTab(item.id)}>
            <Icon size={20} />
            <span class="cap-nav-short md:hidden">{item.short}</span>
            <span class="cap-nav-long hidden md:inline">{item.label}</span>
          </button>
        {/each}
        {#if returnTo}
          <button type="button" class="{NAV_BUTTON} cap-nav-back md:mt-auto" title="Back to {RETURN_LABELS[returnTo]}, with these edits." onclick={goBack}>
            <Clapperboard size={20} /> {RETURN_LABELS[returnTo]}
          </button>
        {/if}
        <button type="button" class="{NAV_BUTTON} cap-nav-close {returnTo ? '' : 'md:mt-auto'}" title={CLOSE_TITLE} onclick={closeProject}>
          <X size={20} /> Close
        </button>
      </nav>

      <section class="cap-stage flex min-h-0 min-w-0 flex-col gap-2 md:gap-3 2xl:gap-5">
        <!-- What is open and, on a phone held upright, the way out of it (elsewhere Close is with the tabs) -->
        <header class="cap-head flex flex-row items-center gap-2">
          <h2 class="cap-name min-w-0 flex-1 truncate text-xs md:text-sm xl:text-base 2xl:text-2xl">{project.name}</h2>
          <button type="button" class="cap-btn cap-head-close h-8 shrink-0 px-2 text-xs" title={CLOSE_TITLE} onclick={closeProject}>
            <X size={14} /> Close
          </button>
        </header>
        <CaptionsPreview {media} {project} />
        <CaptionsTransport {media} {project} breakMode={tool === TAB_BREAKS} />
      </section>

      <section class="cap-tools min-h-0 min-w-0 p-2 md:p-3 2xl:p-5">
        {#if tool === TAB_TAP}
          <CaptionsTap {media} {project} />
        {:else if tool === TAB_BREAKS}
          <CaptionsBreaks {media} {project} />
        {:else if tool === TAB_TRANSCRIBE}
          <CaptionsTranscribe {media} {project} />
        {:else}
          <CaptionsOutput {project} />
        {/if}
      </section>

      <section class="cap-lines min-h-0 min-w-0">
        <CaptionsLines {media} {project} />
      </section>
    </div>
  {/if}
</div>
