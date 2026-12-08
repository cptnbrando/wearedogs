# Data Train: threat model

What Data Train (Air Train, Drop Train, QR Train) protects, what it does not, and what it
assumes. Written against the code on master in December 2026, before Data Train security
ticket 1 (end-to-end encryption keyed from the QR secret). When that lands, update the
sections marked **changes with ticket 1**.

Code: `src/components/apps/datatrain/` (`transferSession.js`, `transferPieces.js`,
`pairingLink.js`, `rides.js`), `src/lib/rideBell.svelte.js`, `src/lib/tether.svelte.js`,
`src/lib/pinVault.js`.

## Who is in the path

| Party | Run by | What it sees |
|---|---|---|
| Your two devices | you | Everything you send. |
| PeerJS signaling server (`0.peerjs.com`) | PeerJS, a free public service | The meeting id (`dogs-train-` plus the 24 hex code), both devices' IP addresses, when they meet and for how long, and the connection offers they swap (which hold each side's network addresses and the encryption fingerprints). It never sees files or notes. |
| STUN (`stun.l.google.com`) | Google | Each device's public IP address, when it asks. |
| TURN relay (`eu-0` / `us-0.turn.peerjs.com`) | PeerJS, shared public login | Used only when a network blocks the straight way (Air Train shows RELAYED). Sees both IP addresses, timing and how many bytes pass. The bytes are WebRTC encrypted (DTLS); the relay cannot read them. |
| DOGS servers | us | Nothing. No file, note or log of a ride goes to a DOGS server. The page itself is loaded from dogs.red like any page. |

## What is protected

- **Content in transit.** Files, notes, music player messages and heartbeats travel over a
  WebRTC data channel, encrypted with DTLS between the two browsers. A relay or anyone on
  the network sees only encrypted bytes.
- **The invitation secret.** A pairing link carries `#train=<code>.<secret>` in the URL
  fragment, which browsers never send to any server. The secret itself is sent only over
  the already encrypted channel, after it opens.
- **Who gets in.** A device that joins is shown to the host first ("Allow connection");
  nothing is received until the host allows it. Two cases skip the question: a dropped
  connection coming back with the resume key the host handed over the approved connection
  (it lives in the two pages' memory and nowhere else), and a saved ride where this device
  rang the other's bell and the other said yes (the joiner still has to show the ride's
  secret).
- **Limits.** 100 MB per file, 200 MB held per inbox, 200 items, 16,000 characters per
  note. A device that sends more is refused, so a peer cannot fill the other's memory.
- **Saved rides.** Kept on the device only (localStorage). With a PIN set, each ride's code
  and secret are sealed with AES-GCM under a key stretched from the PIN (PBKDF2-SHA256).

## What leaks (metadata)

- To PeerJS: that two devices met, when, from which IP addresses, and the meeting id.
  With a saved ride, the ride bell keeps a listening id open on PeerJS while a dogs.red
  page is open, so PeerJS can see when that device is online.
- To Google (STUN): the device's public IP address.
- To the TURN relay, when used: IP addresses, timing and the size of what passed.
- On the screen and in the QR code: the code and secret, to anyone who sees them before
  they are used.

## Assumptions

- **The signaling server is honest.** This is the important one. WebRTC's DTLS proves each
  side by a fingerprint that is swapped through the signaling server. A dishonest or
  hijacked PeerJS server could swap in its own fingerprints, sit in the middle and read
  everything, and the invitation secret sent after the channel opens would then reach it
  too. **Changes with ticket 1:** content encrypted with a key from the QR secret, which
  never passes the signaling server, closes this.
- The two devices and their browsers are not compromised.
- The person who scans the QR code or opens the link is the one the host means to let in;
  the host still has to allow the connection.

## Known limits

- No protection against a malicious signaling server today (see Assumptions).
- A four digit PIN is short: someone with a copy of the device's storage can try all
  10,000 in reasonable time despite the stretching. It guards against a casual look, not a
  determined attacker with the device.
- Saved rides without a PIN keep their secret in plain localStorage.
- A device that has been let in can send anything within the limits; files are not scanned.
- QR Train (screen to camera) uses no network at all; anyone who can film the screen while
  it plays gets what it shows.

## Checklist for the app's wording

Every sentence Data Train shows about security must be true against this page. Checked
in December 2026:

- [x] "Encrypted end to end between your devices (WebRTC, DTLS)" (AirLog): true for the
  channel, given the signaling assumption above.
- [x] "The free PeerJS server only introduces the two devices; after that it sees nothing"
  (AirLog): true for content; it does see the metadata listed above.
- [x] "Through a free relay server ... cannot read it" (AirLog, NearbyTransfer): true.
- [x] "Nothing is stored on DOGS servers" (NearbyTransfer): true.
- [ ] Say plainly that PeerJS sees who met and when, and that the encryption relies on
  PeerJS being honest until ticket 1 lands (rewrite the copy then, per ticket 6).
