import { GOLDEN_BROWN as GB } from "./config";
import { clamp } from "./engine/rng";

/**
 * GENTLE INTERACTION (never required)
 *  - drag (or device tilt, where permitted) shifts the parallax camera ±6 %
 *  - tap releases a small burst of petals/pollen at the tap point
 * iOS asks for motion permission on the first touch; if it is refused or
 * unavailable, drag keeps working.
 */
export class Interaction {
  /** Look offset in [-1, 1] on each axis (eased). */
  readonly look = { x: 0, y: 0 };
  private target = { x: 0, y: 0 };
  private drag: { id: number; x: number; y: number; t: number; bx: number; by: number; moved: boolean } | null = null;
  private tilt = { on: false, x: 0, y: 0, g0: NaN, b0: NaN };
  private asked = false;
  private listening = false;

  constructor(
    private el: HTMLElement,
    private onTap: (x: number, y: number) => void,
  ) {
    el.addEventListener("pointerdown", this.down);
    el.addEventListener("pointermove", this.move);
    el.addEventListener("pointerup", this.up);
    el.addEventListener("pointercancel", this.cancel);
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission !== "function") this.listenTilt();
  }

  private listenTilt() {
    if (this.listening) return;
    this.listening = true;
    window.addEventListener("deviceorientation", this.orient);
  }

  private askTilt() {
    if (this.asked) return;
    this.asked = true;
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === "function") {
      DOE.requestPermission()
        .then((state) => {
          if (state === "granted") this.listenTilt();
        })
        .catch(() => {
          /* refused or unsupported: drag still works */
        });
    }
  }

  private orient = (e: DeviceOrientationEvent) => {
    if (e.gamma == null || e.beta == null) return;
    if (Number.isNaN(this.tilt.g0)) {
      this.tilt.g0 = e.gamma;
      this.tilt.b0 = e.beta;
    }
    this.tilt.on = true;
    this.tilt.x = clamp((e.gamma - this.tilt.g0) * GB.interaction.tiltGain, -1, 1);
    this.tilt.y = clamp((e.beta - this.tilt.b0) * GB.interaction.tiltGain, -1, 1);
  };

  private down = (e: PointerEvent) => {
    this.askTilt();
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), bx: this.target.x, by: this.target.y, moved: false };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const r = this.el.getBoundingClientRect();
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true;
    this.target.x = clamp(d.bx - ((e.clientX - d.x) / Math.max(1, r.width)) * 2.4, -1, 1);
    this.target.y = clamp(d.by - ((e.clientY - d.y) / Math.max(1, r.height)) * 2.4, -1, 1);
  };

  private up = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && performance.now() - d.t < 450) {
      const r = this.el.getBoundingClientRect();
      this.onTap(e.clientX - r.left, e.clientY - r.top);
    }
    this.drag = null;
  };

  private cancel = () => {
    this.drag = null;
  };

  update(dt: number, enabled: boolean) {
    let tx = this.target.x;
    let ty = this.target.y;
    if (!this.drag) {
      if (this.tilt.on) {
        tx = this.tilt.x;
        ty = this.tilt.y;
      } else {
        const k = Math.min(1, (dt / Math.max(0.2, GB.interaction.lookReturnSec)) * 2.5);
        this.target.x -= this.target.x * k;
        this.target.y -= this.target.y * k;
        tx = this.target.x;
        ty = this.target.y;
      }
    }
    if (!enabled) {
      tx = 0;
      ty = 0;
    }
    const e = Math.min(1, GB.interaction.lookEase * (dt * 60));
    this.look.x += (tx - this.look.x) * e;
    this.look.y += (ty - this.look.y) * e;
  }

  dispose() {
    this.el.removeEventListener("pointerdown", this.down);
    this.el.removeEventListener("pointermove", this.move);
    this.el.removeEventListener("pointerup", this.up);
    this.el.removeEventListener("pointercancel", this.cancel);
    window.removeEventListener("deviceorientation", this.orient);
  }
}
