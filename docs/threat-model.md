# Data Train: threat model

What Data Train (Air Train, Drop Train, QR Train) protects, what it does not, and what it
assumes. Written in December 2026 and updated for protocol v2 (Data Train security ticket 1:
end-to-end encryption keyed from the QR secret).

Code: `src/components/apps/datatrain/` (`transferSession.js`, `transferPieces.js`,
`pairingLink.js`, `rides.js`, and for v2 `trainCrypto.js`, `secureChannel.js`,
`secureHandshake.js`), `src/lib/rideBell.svelte.js`, `src/lib/tether.svelte.js`,
`src/lib/pinVault.js`.

## Who is in the path

| Party | Run by | What it sees |
|---|---|---|
| Your two devices | you | Everything you send. |
| PeerJS signaling server (`0.peerjs.com`) | PeerJS, a free public service | The meeting id (`dogs-train-` plus the 24 hex code), both devices' IP addresses, when they meet and for how long, and the connection offers they swap (which hold each side's network addresses and the encryption fingerprints). It never sees files, notes or the invitation secret. |
| STUN (`stun.l.google.com`) | Google | Each device's public IP address, when it asks. |
| TURN relay (`eu-0` / `us-0.turn.peerjs.com`) | PeerJS, shared public login | Used only when a network blocks the straight way (Air Train shows RELAYED). Sees both IP addresses, timing and how many bytes pass. The bytes are encrypted twice (WebRTC's DTLS, and sealed with a key from the QR secret); the relay cannot read them. |
| DOGS servers | us | Nothing. No file, note or log of a ride goes to a DOGS server. The page itself is loaded from dogs.red like any page. |

## What is protected

- **Content in transit.** Files, notes, music player messages and heartbeats travel over a
  WebRTC data channel, encrypted with DTLS between the two browsers, and inside that every
  message is sealed again with AES-GCM under keys drawn from the QR secret (HKDF, fresh
  nonces from both sides each time). Each sealed packet carries a counter that only goes
  up: a changed, dropped, replayed or reordered packet stops the connection. A relay,
  anyone on the network, or the signaling server sees only encrypted bytes.
- **The invitation secret.** A pairing link carries `#train=<code>.<secret>` in the URL
  fragment, which browsers never send to any server. The secret is never sent at all: the
  two devices each prove they hold it (an HMAC over both nonces and both DTLS fingerprints)
  and the joining device checks the host's proof before it answers.
- **Who gets in.** A device that joins is shown to the host first ("Allow connection");
  nothing is received until the host allows it. Two cases skip the question: a dropped
  connection coming back with the resume key the host handed over the approved connection
  (it lives in the two pages' memory and nowhere else), and a saved ride where this device
  rang the other's bell and the other said yes (the joiner still has to prove it holds the
  ride's secret).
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

- **The QR code or link reaches the other device without being seen.** The secret in it is
  what everything is keyed from. A dishonest or hijacked PeerJS server could still swap
  the DTLS fingerprints it passes on, but without the secret it cannot make a proof that
  matches them, so pairing fails instead of being read. (Before protocol v2 this rested on
  the signaling server being honest.)
- The two devices and their browsers are not compromised.
- The person who scans the QR code or opens the link is the one the host means to let in;
  the host still has to allow the connection.

## Known limits

- A malicious signaling server can stop two devices from meeting, and sees the metadata
  above, but cannot read or change what they send.
- A device from before protocol v2 cannot pair with a current one; it is told to reload.
- A four digit PIN is short: someone with a copy of the device's storage can try all
  10,000 in reasonable time despite the stretching. It guards against a casual look, not a
  determined attacker with the device.
- Saved rides without a PIN keep their secret in plain localStorage.
- A device that has been let in can send anything within the limits; files are not scanned.
- QR Train (screen to camera) uses no network at all; anyone who can film the screen while
  it plays gets what it shows.

## Checklist for the app's wording

Every sentence Data Train shows about security must be true against this page. Checked
in December 2026, for protocol v2:

- [x] "Sealed end to end with a key from your QR code, which never leaves your devices"
  (AirLog): true.
- [x] "The free PeerJS server only introduces the two devices: it sees who met and when,
  never what you send" (AirLog): true; the metadata it sees is listed above.
- [x] "Through a free relay server ... cannot read it" (AirLog, NearbyTransfer): true.
- [x] "Nothing is stored on DOGS servers" (NearbyTransfer): true.
- [x] PeerJS servers "see who met and when, never your data" (NearbyTransfer): true.
