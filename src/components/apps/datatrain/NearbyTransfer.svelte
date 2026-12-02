<script>
  import { onMount, tick } from 'svelte';
  import QRCode from 'qrcode';
  import { ArrowUpRight, Link, Copy, RefreshCw, Monitor, Smartphone, Check, X, Plus, Send, Radio, ClipboardPaste, Info, Cable, ScrollText } from 'lucide-svelte';
  import { tether } from '../../../lib/tether.svelte.js';
  import { rideBell, ANSWER_YES, ANSWER_NO, ANSWER_BUSY } from '../../../lib/rideBell.svelte.js';
  import { MAX_FILE_BYTES } from './transferSession.js';
  import { nearbyHintShown } from './connectionPath.js';
  import { isBigVideo, videoToMp3 } from './shrinkVideo.js';
  import { listRides, saveRide, forgetRide, openRide, lockRides, unlockRides, resetLockedRides, ridesLocked, canLockRides } from './rides.js';
  import PreviousRides from './PreviousRides.svelte';
  import AirLog from './AirLog.svelte';
  import { formatBytes } from './nearbyShare.js';
  import { createPairingLink, parsePairingLink, takePairingLink } from './pairingLink.js';
  import { copyText } from '../../../lib/clipboard.js';
  import TransferList from './TransferList.svelte';
  import { supportsFileShare, canShareFile, detectShareLimit, shareNearby } from './nearbyShare.js';
  import { supportsImageCopy, isImageItem, isShortTextCandidate, readShortText, copyImage } from './copyItem.js';

  const MAX_TEXT_LENGTH = 16000;
  const COPY_ERROR = 'Copy is unavailable here. Select the text and copy it manually.';
  const TEXT_COPIED = 'Text copied. Paste it anywhere on this device.';
  const IMAGE_COPIED = 'Picture copied. Paste it anywhere on this device.';
  const PASTE_EMPTY ='Your clipboard is empty, or this browser blocked access. Paste into the box instead.';
  const TEXT_PLACEHOLDER = 'Paste or type';
  const WEBRTC_URL = 'https://webrtc.org/';
  const PEERJS_URL = 'https://peerjs.com/';
  const HELP_POINTS = [
    'Works on different networks too. If it won\'t connect, turn on your phone\'s hotspot and join your laptop to it.',
    'Up to 100 MB per file, and 200 MB waiting in your inbox.',
    'You can leave Air Train and come back: the connection and your files stay while this window is open, for up to 10 minutes of nothing happening.',
    'Save files before you close or refresh the page. That ends the session.',
  ];
  const SHRINK_FAILED = 'The sound could not be pulled from that video. Send the video itself, or try another file.';
  const RECONNECT_WAITING = 'Waiting. Now open Air Train on the other device and press Reconnect there too.';
  /** What Reconnect says while it rings the other device (lib/rideBell), by its answer. */
  const RING_NOTICES = {
    calling: (name) => 'Asking ' + name + ' to connect. A request pops up on it, wherever it is on dogs.red.',
    [ANSWER_YES]: (name) => name + ' said yes. Connecting…',
    [ANSWER_NO]: (name) => name + ' said no.',
    [ANSWER_BUSY]: (name) => name + ' is busy with another connection. Try again in a moment.',
    away: (name) => 'No answer from ' + name + '. Open dogs.red on it, or open Air Train there and press Reconnect.',
    joining: (name) => name + ' is already waiting. Joining it…',
  };
  const TETHER_ON = 'Tethered';
  const TETHER_WAITING = 'Tether: turn it on there too';
  const TETHER_ASKED = 'Tether asked for: turn on';
  const TETHER_OFF = 'Tether';
  const TETHER_HINT = 'Tether mode: dogs.red can share more between these two devices, starting with the music player. Play, pause, skip and shuffle stay in step, and this device can work as the remote. It stays on until you close this window, disconnect, or nothing happens for 10 minutes. Both devices have to turn it on.';
  const QR_OPTIONS = { width: 264, margin: 4, errorCorrectionLevel: 'M' };
  // Which way the connection travels (connectionPath.js), shown beside the status once connected.
  const PATH_LABELS = { lan: 'LAN', direct: 'DIRECT', relayed: 'RELAYED' };
  const PATH_HINTS = {
    lan: 'Local: both devices are on the same network.',
    direct: 'Direct: straight between your devices over the internet.',
    relayed: 'Routed through a relay server. Content is end-to-end encrypted.',
  };
  // Relayed, yet both devices share a public address: they are together, so a shared Wi-Fi
  // would link them directly. Shown once per visit to Air Train until closed; nothing is kept.
  const NEARBY_HINT = 'Join the same Wi-Fi on your phone for a direct local link.';
  const NEARBY_HINT_CLOSE = 'Hide this tip';
  const STATUS_LABELS = {
    idle: 'Ready to pair', starting: 'Preparing your connection…', waiting: 'Waiting for your other device',
    connecting: 'Connecting · approve on the other device', pending: 'Device requesting access',
    connected: 'Connected', disconnected: 'Connection ended', reconnecting: 'Reconnecting…',
    error: 'Connection needs attention', unsupported: 'Browser not supported',
  };
  let session;
  let state = { status: 'starting', items: [], code: '', secret: '', peerName: '', busy: false };
  let qrImage = '';
  let pairLink = '';
  let pastedLink = '';
  let draft = '';
  let notice = '';
  /** The notice is about getting connected, so it goes once the devices are. */
  let noticeEndsOnConnect = false;
  /** A ring waiting for this device to be ready on the ride's code: { peerBell, tag, name }. */
  let ringing = null;
  let actionError = '';
  let fileInput;
  let disposed = false;
  let currentQrLink = '';
  let mobilePane = 'sent';
  let canPaste = false;
  let helpOpen = false;
  /** The live log (AirLog.svelte): closed until asked for. */
  let logOpen = false;
  let helpClose;
  let canShareFiles = false;
  const shareLimit = detectShareLimit();
  // Received Blob -> shareable File (or null); weak so removed items are released.
  const shareFiles = new WeakMap();
  let canCopyImages = false;
  // Big videos waiting for a choice: send the sound as an MP3, the video itself, or neither
  let heldVideos = [];
  let heldCount = 0;
  // Devices paired with lately (rides.js), offered on the pairing screen
  let rides = [];
  let savedRideCode = '';
  // An optional four-digit PIN seals the saved rides (lib/pinVault.js)
  let ridesHavePin = false;
  let pinPossible = false;
  // Received text-file Blob -> its text when short enough to copy (or null). Reassigned once a file is read so the list redraws.
  let shortTexts = new WeakMap();
  $: connected = state.status === 'connected';
  let nearbyHintClosed = false;
  $: nearbyHint = nearbyHintShown(state, nearbyHintClosed);
  $: sentItems = state.items.filter(item => item.direction === 'sent');
  $: receivedItems = state.items.filter(item => item.direction === 'received');
  $: pairLink = createPairingLink(state.code, state.secret);
  $: if (pairLink && pairLink !== currentQrLink && state.status === 'waiting') drawQr(pairLink);
  // A pairing that connects becomes a ride, once
  $: if (connected && state.code && state.code !== savedRideCode) rememberRide(state);
  $: if (connected && noticeEndsOnConnect) {
    notice = '';
    noticeEndsOnConnect = false;
  }
  // Ring once this device waits on the ride's code; one that dials instead was beaten to it, and needs no ring
  // state.status is read so this runs again when the session changes sides (session itself is not watched)
  $: if (ringing && state.status && session && session.role === 'guest') {
    notice = RING_NOTICES.joining(ringing.name);
    ringing = null;
  }
  $: if (ringing && state.status === 'waiting' && session && session.role === 'host') ringOtherDevice(ringing);

  onMount(() => {
    canPaste = !!(navigator.clipboard && navigator.clipboard.readText);
    canShareFiles = supportsFileShare();
    canCopyImages = supportsImageCopy();
    refreshRides();
    pinPossible = canLockRides();
    // A ride joined from a ring, or picked up after a reload, is not saved twice
    savedRideCode = tether.rideCode;
    // The session lives in the tether, so leaving Air Train does not hang up
    const held = tether.open(next => { if (!disposed) state = next; });
    session = held.session;
    const invite = takePairingLink() || parsePairingLink(location.hash);
    if (invite) run(() => session.join(invite.code, invite.secret));
    else if (!held.resumed) run(() => session.host());
    window.addEventListener('hashchange', joinUpdatedLink);
    return () => {
      disposed = true;
      window.removeEventListener('hashchange', joinUpdatedLink);
      tether.close();
    };
  });

  function joinUpdatedLink() {
    const invite = parsePairingLink(location.hash);
    if (!invite || connected || state.items.length) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    run(() => session.join(invite.code, invite.secret));
  }

  async function drawQr(link) {
    currentQrLink = link;
    try {
      const image = await QRCode.toDataURL(link, QR_OPTIONS);
      if (!disposed && currentQrLink === link) qrImage = image;
    } catch {
      actionError = 'Could not draw the QR code. Use Copy pairing link instead.';
    }
  }

  /** Keep failures local to the action; connection errors come from the session. */
  async function run(action) {
    actionError = '';
    notice = '';
    try { await action(); }
    catch (error) { if (!disposed) actionError = error.message; }
  }

  async function copy(value, label) {
    await run(async () => {
      if (!(await copyText(value))) throw new Error(COPY_ERROR);
      notice = label;
    });
  }

  function joinLink(event) {
    event.preventDefault();
    const invite = parsePairingLink(pastedLink);
    if (!invite) {
      actionError = 'Paste the complete Air Train pairing link, including the part after #.';
      return;
    }
    run(() => session.join(invite.code, invite.secret));
  }

  async function sendFiles(event) {
    const picked = Array.prototype.slice.call(event.target.files || []);
    event.target.value = '';
    // A big video waits for a choice; everything else goes now
    const files = picked.filter((file) => !isBigVideo(file));
    const big = picked.filter(isBigVideo).map((file) => ({ id: ++heldCount, file, busy: false, progress: 0, error: '' }));
    if (big.length) heldVideos = heldVideos.concat(big);
    if (!files.length) return;
    mobilePane = 'sent';
    await run(() => session.sendFiles(files));
  }

  function patchHeld(id, changes) {
    heldVideos = heldVideos.map((held) => (held.id === id ? Object.assign({}, held, changes) : held));
  }

  function dropHeld(id) {
    heldVideos = heldVideos.filter((held) => held.id !== id);
  }

  /** Pull the sound out of a held video on this device and send that instead. */
  async function sendHeldAsMp3(held) {
    patchHeld(held.id, { busy: true, error: '', progress: 0 });
    try {
      const mp3 = await videoToMp3(held.file, (progress) => patchHeld(held.id, { progress }));
      if (disposed) return;
      mobilePane = 'sent';
      session.sendFiles([mp3]);
      dropHeld(held.id);
    } catch (error) {
      patchHeld(held.id, { busy: false, error: (error && error.message) || SHRINK_FAILED });
    }
  }

  function sendHeldVideo(held) {
    mobilePane = 'sent';
    run(() => session.sendFiles([held.file]));
    dropHeld(held.id);
  }

  function refreshRides() {
    rides = listRides();
    ridesHavePin = ridesLocked();
  }

  async function rememberRide(current) {
    savedRideCode = current.code;
    try {
      await saveRide({ code: current.code, secret: current.secret, role: session.role, peerName: current.peerName });
    } catch (error) {
      // The ride could not be sealed or stored: this pairing still works, it is just not remembered
    }
    rideBell.refresh();
    if (!disposed) refreshRides();
  }

  /**
   * Meet a device from a previous ride again, on the old code: this device
   * waits on it, or dials it when the other one already waits. A ride that
   * knows the other device's bell rings it, wherever it is on dogs.red
   * (lib/rideBell); without one, the other device presses Reconnect too and
   * the waiting side still allows it in.
   */
  async function reconnect(ride, pin) {
    // A sealed ride opens with the PIN; a wrong one is said in the list, and nothing connects
    const opened = await openRide(ride.id, pin);
    actionError = '';
    qrImage = '';
    currentQrLink = '';
    // This pairing is already a ride: connecting must not save it a second time
    savedRideCode = opened.code;
    noticeEndsOnConnect = true;
    ringing = opened.peerBell && opened.tag ? { peerBell: opened.peerBell, tag: opened.tag, name: ride.peerName } : null;
    notice = ringing ? RING_NOTICES.calling(ride.peerName) : RECONNECT_WAITING;
    await session.host(opened.code, opened.secret, { orJoin: true });
  }

  /** Ring the other device; a yes lets it in here without asking again. */
  async function ringOtherDevice(ring) {
    ringing = null;
    const answer = await rideBell.ring(ring.peerBell, ring.tag);
    if (disposed || connected || !noticeEndsOnConnect) return;
    if (answer === ANSWER_YES) session.trustNext();
    notice = (RING_NOTICES[answer] || RING_NOTICES.away)(ring.name);
  }

  function forget(ride) {
    forgetRide(ride.id);
    refreshRides();
  }

  async function setRidesPin(pin) {
    await lockRides(pin);
    refreshRides();
    notice = 'PIN set. Saved rides are encrypted on this device.';
  }

  async function removeRidesPin(pin) {
    await unlockRides(pin);
    refreshRides();
    notice = 'PIN removed.';
  }

  function resetRidesPin() {
    resetLockedRides();
    refreshRides();
  }

  async function sendText(event) {
    event.preventDefault();
    if (!draft.trim() || !connected) return;
    const message = draft;
    await run(async () => {
      const accepted = await session.sendText(message);
      if (!accepted) return;
      if (draft === message) draft = '';
    });
  }

  /** Pull the clipboard into the draft; browsers ask permission on the first tap. */
  async function pasteDraft() {
    await run(async () => {
      const text = await navigator.clipboard.readText();
      if (!text) throw new Error(PASTE_EMPTY);
      draft = text.slice(0, MAX_TEXT_LENGTH);
    });
  }

  /** @param {{blob?: Blob, name: string, mime: string}} item */
  function shareFileFor(item) {
    if (!item.blob || (shareLimit && item.blob.size > shareLimit.bytes)) return null;
    if (!shareFiles.has(item.blob)) {
      const file = new File([item.blob], item.name, { type: item.mime });
      shareFiles.set(item.blob, canShareFile(file) ? file : null);
    }
    return shareFiles.get(item.blob);
  }

  /** Hand a received file on to AirDrop, Quick Share, Photos or any other app. */
  function shareReceived(item) {
    const file = shareFileFor(item);
    if (file) run(() => shareNearby({ files: [file] }));
  }

  /**
   * Whether a received file gets a Copy button: a picture, or a text file under the character limit.
   * A text file is read once, in the background; its button appears when the text turns out short enough.
   * @param {{blob?: Blob, mime: string}} item
   * @param {WeakMap<Blob, string|null>} texts the texts read so far; passed in so the list redraws when one arrives
   */
  function canCopyFile(item, texts) {
    if (isImageItem(item)) return canCopyImages;
    if (!isShortTextCandidate(item)) return false;
    if (texts.has(item.blob)) return texts.get(item.blob) !== null;
    texts.set(item.blob, null);
    readShortText(item.blob).then((text) => {
      if (disposed || text === null) return;
      texts.set(item.blob, text);
      shortTexts = texts;
    });
    return false;
  }

  function copyReceivedFile(item) {
    if (!isImageItem(item)) return copy(shortTexts.get(item.blob), TEXT_COPIED);
    return run(async () => {
      await copyImage(item.url);
      notice = IMAGE_COPIED;
    });
  }

  async function openHelp() {
    helpOpen = true;
    await tick();
    if (helpClose) helpClose.focus();
  }

  function closeHelp() {
    helpOpen = false;
  }

  function restart() {
    qrImage = '';
    currentQrLink = '';
    run(() => session.host());
  }
</script>

<svelte:window onkeydown={(event) => { if (helpOpen && event.key === 'Escape') closeHelp(); }} />

<section class="dt-air w-full flex flex-col sm:flex-col md:flex-col lg:flex-col xl:flex-col 2xl:flex-col" aria-label="Air Train">
  <header class="dt-air-header">
    <div class="dt-heading"><Radio size={19} aria-hidden="true" /><h2>Air Train</h2><span>Files & text. Both ways.</span></div>
    <div class="dt-connection" class:dt-online={connected} class:dt-connection-up={connected} role="status"><i></i>{STATUS_LABELS[state.status] || state.status}</div>
    {#if connected && PATH_LABELS[state.path]}<span class="dt-path dt-path-{state.path}" role="status" title={PATH_HINTS[state.path]} aria-label={PATH_HINTS[state.path]}>{PATH_LABELS[state.path]}</span>{/if}
    {#if connected && tether.available}<button type="button" class="dt-tether" class:dt-tether-on={tether.linked} class:dt-tether-asking={tether.on !== tether.peerOn} aria-pressed={tether.on} title={TETHER_HINT} aria-label={TETHER_HINT} onclick={() => tether.setOn(!tether.on)}><Cable size={15} aria-hidden="true" /><span>{tether.on && tether.peerOn ? TETHER_ON : tether.on ? TETHER_WAITING : tether.peerOn ? TETHER_ASKED : TETHER_OFF}</span></button>{/if}
    {#if connected}<button class="dt-quiet dt-disconnect" onclick={() => session.disconnect()}>Disconnect</button>{/if}
    {#if !connected && state.items.length}<button class="dt-quiet dt-disconnect" onclick={restart}>Clear session & reconnect</button>{/if}
  </header>
  {#if nearbyHint}<p class="dt-nearby-hint w-full text-sm 2xl:text-base" role="note"><Info size={14} aria-hidden="true" /><span>{NEARBY_HINT}</span><button type="button" class="dt-nearby-close" title={NEARBY_HINT_CLOSE} aria-label={NEARBY_HINT_CLOSE} onclick={() => (nearbyHintClosed = true)}><X size={14} aria-hidden="true" /></button></p>{/if}

  {#if state.error || actionError}
    <p class="dt-error" role="alert">{actionError || state.error}</p>
  {/if}
  {#if notice}<p class="dt-notice" role="status">{notice}</p>{/if}

  {#if !connected && !state.items.length}
    <div class="dt-pair-grid">
      <div class="dt-pair-intro">
        <div class="dt-device-symbols" aria-hidden="true"><Monitor size={34} /><span>↔</span><Smartphone size={28} /></div>
        <h3>Your devices.<br />One connection.</h3>
        <p class="dt-lead">That photo on your phone. That track on your laptop. Get them where you want them.</p>
        <ol class="dt-steps">
          <li><span>1</span>Scan with your phone's camera.</li>
          <li><span>2</span>Open the link. Approve on this device.</li>
          <li><span>3</span>Send files or paste text, either way.</li>
        </ol>
        <p class="dt-pair-help">Keep both pages open. Use the same Wi-Fi for the best connection.</p>
        <p class="dt-tech">Runs on <a href={WEBRTC_URL} target="_blank" rel="noopener noreferrer">WebRTC</a> and the free public <a href={PEERJS_URL} target="_blank" rel="noopener noreferrer">PeerJS</a> servers. Your data stays encrypted, even when it passes through them.</p>
      </div>
      <div class="dt-pair-action">
        {#if state.status === 'reconnecting'}
          <div class="dt-pair-message"><RefreshCw size={40} /><h3>Finding {state.peerName || 'your other device'} again.</h3><p>The connection dropped: a screen turned off, or the network changed. It comes back by itself once both pages are awake. Nothing to scan.</p><button class="dt-quiet" onclick={() => session.disconnect()}>Stop trying</button></div>
        {:else if state.status === 'waiting'}
          {#if qrImage}<img class="dt-qr" src={qrImage} width="264" height="264" alt="Scan this pairing QR code with your other device's camera" />{/if}
          <p class="dt-qr-caption">Scan to connect to this device</p>
          <button class="dt-primary" onclick={() => copy(pairLink, 'Pairing link copied. Open it on your other device.')}><Copy size={16} />Copy pairing link</button>
          {#if rides.length}
            <PreviousRides {rides} locked={ridesHavePin} canLock={pinPossible} onReconnect={reconnect} onForget={forget} onLock={setRidesPin} onUnlock={removeRidesPin} onReset={resetRidesPin} />
          {/if}
          <details class="dt-join"><summary>Already have a pairing link?</summary>
            <form onsubmit={joinLink}>
              <label for="train-link">Pairing link from your other device</label>
              <div class="dt-input-row"><input id="train-link" bind:value={pastedLink} placeholder="Paste the full link" autocomplete="off" spellcheck="false" /><button class="dt-secondary" type="submit">Connect</button></div>
            </form>
          </details>
        {:else if state.status === 'pending'}
          <div class="dt-pair-message"><Smartphone size={40} /><h3>Let this device aboard?</h3><p>{state.pendingName || 'Another device'} has your pairing link. Approve only if you just scanned it.</p>
            <div class="dt-input-row"><button class="dt-primary" onclick={() => run(() => session.acceptPeer())}><Check size={17} />Allow connection</button><button class="dt-secondary" onclick={() => run(() => session.rejectPeer())}><X size={17} />Decline</button></div>
          </div>
        {:else if state.status === 'starting' || state.status === 'connecting' || state.status === 'waiting'}
          <div class="dt-pair-message"><Radio size={42} /><h3>{state.status === 'connecting' ? 'Almost there.' : 'Making a connection.'}</h3><p>{state.status === 'connecting' ? 'Look for the connection request on your other device and choose Allow connection.' : 'Preparing a private pairing link for your other device.'}</p><button class="dt-quiet" onclick={restart}>Start over</button></div>
        {:else}
          <div class="dt-pair-message"><Link size={40} /><h3>{state.status === 'unsupported' ? 'A newer browser is needed.' : 'Ready for another connection?'}</h3><p>{state.status === 'unsupported' ? 'This browser cannot create a secure device connection. Try a current browser on both devices, or use QR Train for small offline transfers.' : 'Make a fresh link, then scan it on your other device. Previous links will no longer work.'}</p>
            {#if state.status !== 'unsupported'}<button class="dt-primary" onclick={restart}><RefreshCw size={16} />New connection</button>{/if}
          </div>
        {/if}
      </div>
    </div>
  {:else}
    <div class="dt-workspace">
      <nav class="dt-pane-switch" aria-label="Transfer lists"><button class:dt-selected={mobilePane === 'sent'} aria-pressed={mobilePane === 'sent'} onclick={() => mobilePane = 'sent'}>Sending · {sentItems.length}</button><button class:dt-selected={mobilePane === 'received'} aria-pressed={mobilePane === 'received'} onclick={() => mobilePane = 'received'}>Received · {receivedItems.length}</button></nav>
      <div class="dt-panes">
        <section class="dt-pane" class:dt-mobile-hidden={mobilePane !== 'sent'} aria-label="Outgoing transfers">
          <div class="dt-pane-title"><div><Monitor size={18} /><h3>This device</h3>{#if connected}<i class="dt-pane-dot" title={STATUS_LABELS.connected} aria-label={STATUS_LABELS.connected}></i>{/if}</div><span>{sentItems.length} sent / queued</span></div>
          <TransferList items={sentItems} direction="sent" canRetry={(item) => connected && session.canRetry(item.id)} onRetry={(id) => run(() => session.retryTransfer(id))} onCopy={(text) => copy(text, 'Text copied.')} onCancel={(id) => run(() => session.cancelTransfer(id))} onRemove={(id) => session.removeItem(id)} />
        </section>
        <section class="dt-pane" class:dt-mobile-hidden={mobilePane !== 'received'} aria-label="Incoming transfers">
          <div class="dt-pane-title"><div><Smartphone size={18} /><h3>{state.peerName || 'Other device'}</h3></div><span>{receivedItems.length} received</span></div>
          <TransferList items={receivedItems} direction="received" canShare={canShareFiles ? (item) => !!shareFileFor(item) : null} onShare={shareReceived} canCopyFile={(item) => canCopyFile(item, shortTexts)} onCopyFile={copyReceivedFile} onCopy={(text) => copy(text, TEXT_COPIED)} onCancel={(id) => run(() => session.cancelTransfer(id))} onRemove={(id) => session.removeItem(id)} />
        </section>
      </div>
      {#if heldVideos.length}
        <div class="dt-held" role="group" aria-label="Large videos waiting">
          {#each heldVideos as held (held.id)}
            <div class="dt-held-item">
              <p><strong title={held.file.name}>{held.file.name}</strong> is {formatBytes(held.file.size)}{held.file.size > MAX_FILE_BYTES ? ', over the 100 MB limit' : ', a long ride'}. Its sound alone, as an MP3, is a fraction of that.</p>
              {#if held.busy}<progress value={held.progress} max="100" aria-label={'Making an MP3 from ' + held.file.name}></progress>{/if}
              {#if held.error}<p class="dt-item-error" role="alert">{held.error}</p>{/if}
              <div class="dt-held-actions">
                <button type="button" class="dt-save" disabled={held.busy || !connected} onclick={() => sendHeldAsMp3(held)}>{held.busy ? 'Making the MP3… ' + held.progress + '%' : 'Send as MP3'}</button>
                {#if held.file.size <= MAX_FILE_BYTES}<button type="button" class="dt-save" disabled={held.busy || !connected} onclick={() => sendHeldVideo(held)}>Send the video</button>{/if}
                <button type="button" class="dt-quiet" disabled={held.busy} onclick={() => dropHeld(held.id)}>Skip</button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
      <div class="dt-send-dock">
        <div class="dt-file-action"><button class="dt-primary" disabled={!connected} onclick={() => fileInput.click()}><Plus size={18} />Send files</button><span>Photos, audio, anything.<br />Up to 100 MB per file.</span><input class="dt-file-input" bind:this={fileInput} type="file" multiple aria-label="Choose files to send" onchange={sendFiles} /></div>
        <form class="dt-text-form" onsubmit={sendText}><label for="train-text">Send text to your other device</label><div class="dt-input-row"><textarea id="train-text" bind:value={draft} maxlength={MAX_TEXT_LENGTH} rows="2" placeholder={TEXT_PLACEHOLDER}></textarea>{#if canPaste}<button class="dt-secondary" type="button" disabled={!connected} onclick={pasteDraft} aria-label="Paste from clipboard"><ClipboardPaste size={18} /><span>Paste</span></button>{/if}<button class="dt-secondary" type="submit" disabled={!connected || !draft.trim()} aria-label="Send text"><Send size={18} /><span>Send</span></button></div></form>
      </div>
    </div>
  {/if}
  {#if logOpen}<AirLog onClose={() => (logOpen = false)} />{/if}
  <footer class="dt-footnote"><span><ArrowUpRight size={13} />{connected ? 'Encrypted device connection · save received files before leaving.' : 'Internet needed to pair · no account needed.'}</span><span class="dt-footnote-links"><button type="button" class="dt-help-open" aria-expanded={logOpen} onclick={() => (logOpen = !logOpen)}><ScrollText size={13} />{logOpen ? 'Hide the log' : 'Log'}</button><button type="button" class="dt-help-open" onclick={openHelp}><Info size={13} />How sharing works</button></span></footer>
  {#if helpOpen}
    <div class="dt-help-layer">
      <button type="button" class="dt-help-scrim" tabindex="-1" aria-label="Close how sharing works" onclick={closeHelp}></button>
      <div class="dt-help" role="dialog" aria-modal="true" aria-labelledby="dt-help-title">
        <div class="dt-help-head"><h3 id="dt-help-title">How sharing works</h3><button type="button" class="dt-icon-button" bind:this={helpClose} onclick={closeHelp} aria-label="Close"><X size={16} /></button></div>
        <ul>
          <li>Air Train runs on <a href={WEBRTC_URL} target="_blank" rel="noopener noreferrer">WebRTC</a>, the browser standard for device-to-device connections. Your browsers find each other through the free public <a href={PEERJS_URL} target="_blank" rel="noopener noreferrer">PeerJS</a> servers.</li>
          <li>Files and text are encrypted between your two devices. When your networks allow it, they go straight across. When a network blocks that, the encrypted data passes through a PeerJS relay server, which cannot read it. Nothing is stored on DOGS servers.</li>
          {#each HELP_POINTS as point}<li>{point}</li>{/each}</ul>
      </div>
    </div>
  {/if}
</section>
