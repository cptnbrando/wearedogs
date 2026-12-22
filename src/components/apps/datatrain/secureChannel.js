// Data Train protocol v2: every message after the handshake goes through a SecureChannel.
//
// WebCrypto seals and opens asynchronously, but the session sends and receives synchronously and
// the counters in trainCrypto.js only accept packets in order. So each direction is a promise
// chain: packets are sealed and put on the wire in the order send() was called, and opened and
// handed on in the order they arrived. One failure stops the channel for good.
//
// On the wire every packet is binary: one type byte (control or piece), then the sealed message.
// The type is in the clear (a relay can tell the two apart by size anyway) but bound into the seal
// by its label, so changing it fails the check. A control message is the session's JSON text; a
// piece is a transfer chunk exactly as transferPieces.js builds it (its id and offset are inside
// the sealed bytes, and the counter fixes its place).

import { CRYPTO_ERRORS, packetLabel } from "./trainCrypto.js";

const TYPE_CONTROL = 0;
const TYPE_PIECE = 1;
const LABEL_CONTROL = packetLabel();
const LABEL_PIECE = packetLabel("piece", 0);
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder("utf-8", { fatal: true });


export class SecureChannel {
  /**
   * @param {{ send: (data: ArrayBuffer) => void }} connection the open data channel
   * @param {{ sealer: import("./trainCrypto.js").Sealer, opener: import("./trainCrypto.js").Opener }} keys from deriveKeys
   * @param {{ onControl: (text: string) => void, onPiece: (buffer: ArrayBuffer) => void, onFail: (reason: string) => void }} handlers
   */
  constructor(connection, keys, handlers) {
    this.connection = connection;
    this.sealer = keys.sealer;
    this.opener = keys.opener;
    this.handlers = handlers;
    this.outgoing = Promise.resolve();
    this.incoming = Promise.resolve();
    /** Bytes accepted by send() and not yet on the wire: add to bufferedAmount for back pressure. */
    this.pendingBytes = 0;
    this.failed = "";
    this.stopped = false;
  }

  /** Takes nothing more in or out; what send() already accepted still leaves (a goodbye, say). */
  stop() {
    this.stopped = true;
  }

  /**
   * Seals and sends a control message (a string) or a piece (an ArrayBuffer), after everything
   * sent before it. False once the channel has failed.
   * @param {string | ArrayBuffer} message @returns {boolean}
   */
  send(message) {
    if (this.failed || this.stopped) return false;
    const piece = message instanceof ArrayBuffer;
    const body = piece ? new Uint8Array(message) : ENCODER.encode(String(message));
    this.pendingBytes += body.length;
    this.outgoing = this.outgoing.then(async () => {
      if (this.failed) return;
      const sealed = await this.sealer.seal(body, piece ? LABEL_PIECE : LABEL_CONTROL);
      this.pendingBytes -= body.length;
      if (this.failed) return;
      const wire = new Uint8Array(sealed.length + 1);
      wire[0] = piece ? TYPE_PIECE : TYPE_CONTROL;
      wire.set(sealed, 1);
      this.connection.send(wire.buffer);
    }).catch((err) => this._fail(err));
    return true;
  }

  /**
   * One packet from the wire, opened after those that came before it and handed to onControl or
   * onPiece. Anything not binary, out of order or changed fails the channel.
   * @param {unknown} data
   */
  receive(data) {
    if (this.failed || this.stopped) return;
    if (!(data instanceof ArrayBuffer)) {
      this._fail(new Error(CRYPTO_ERRORS.oldPeer));
      return;
    }
    const packet = new Uint8Array(data);
    this.incoming = this.incoming.then(() => this._open(packet)).catch((err) => this._fail(err));
  }

  /** @param {Uint8Array} packet the type byte, then the sealed message */
  async _open(packet) {
    if (this.failed) return;
    const type = packet[0];
    if (type !== TYPE_CONTROL && type !== TYPE_PIECE) throw new Error(CRYPTO_ERRORS.tampered);
    const plain = await this.opener.open(packet.subarray(1), type === TYPE_PIECE ? LABEL_PIECE : LABEL_CONTROL);
    if (this.failed || this.stopped) return;
    if (type === TYPE_PIECE) {
      this.handlers.onPiece(plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength));
      return;
    }
    this.handlers.onControl(DECODER.decode(plain));
  }

  /** @param {unknown} err */
  _fail(err) {
    if (this.failed) return;
    this.failed = err instanceof Error && err.message ? err.message : CRYPTO_ERRORS.tampered;
    if (!this.stopped) this.handlers.onFail(this.failed);
  }
}
