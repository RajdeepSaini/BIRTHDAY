/**
 * The message phase's skip control.
 *
 * From messageStart onwards the shell stops touching the audio altogether:
 * the song plays underneath, uninterrupted, and a Skip press means "next
 * beat of the message" rather than "next part of the song". That decision
 * belongs to the message, so the shell just forwards the press here.
 *
 * This is a stub, because the message sequence isn't built yet. It counts
 * and logs, which is enough to prove the wiring in tests, and it leaves the
 * real sequence one obvious place to take over: register a handler, and
 * skipBeat() will call that instead of logging. Nothing in the shell needs
 * to change when that day comes.
 */

let handler: (() => void) | null = null;
let beatsSkipped = 0;

export const messageController = {
  /** One Skip press during the message. Never seeks, never fades audio. */
  skipBeat(): void {
    beatsSkipped += 1;
    if (handler) {
      handler();
      return;
    }
    console.info(`[message] skipBeat() — stub, beat ${beatsSkipped} (the message sequence isn't built yet)`);
  },

  /**
   * For the real MessageSequence: claim Skip presses while mounted.
   * Returns the unregister function for unmount.
   */
  register(next: () => void): () => void {
    handler = next;
    return () => {
      if (handler === next) handler = null;
    };
  },

  /** A fresh entry into the message starts from its first beat again. */
  reset(): void {
    beatsSkipped = 0;
  },

  get beatsSkipped(): number {
    return beatsSkipped;
  },
};
