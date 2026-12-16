import { createRoot, type Root } from "react-dom/client";
import { PlayerRoot } from "./PlayerRoot";

/**
 * PLAYER MOUNT — the imperative seam the rest of the site calls.
 *
 * The Wish master mounts this from the song shell's existing onComplete
 * hook (the moment the Golden Brown message finishes). It takes the whole
 * viewport above the wish stage; everything below it is already torn down.
 */
let active: { host: HTMLDivElement; root: Root } | null = null;

export function mountPlayer(): void {
  if (active) return;
  const host = document.createElement("div");
  host.dataset.playerShell = "";
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<PlayerRoot />);
  active = { host, root };
}

export function unmountPlayer(): void {
  if (!active) return;
  const { host, root } = active;
  active = null;
  root.unmount();
  host.remove();
}