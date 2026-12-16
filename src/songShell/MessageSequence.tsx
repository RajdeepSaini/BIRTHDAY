/**
 * Re-exports the real self-contained MessageSequence from `src/message/`
 * so existing imports of `src/songShell/MessageSequence` stay wired cleanly.
 */
export { default, type MessageSequenceProps } from "../message";
