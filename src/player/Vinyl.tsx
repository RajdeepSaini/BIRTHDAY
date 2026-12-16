import { forwardRef } from "react";
import { LabelSun } from "./icons";

/**
 * THE RECORD — grooves, a fixed curved light reflection, a thin lighter rim,
 * and the gold centre label with its little sun. The disc (grooves + label)
 * is the rotating part; the sheen stays put because the light source does.
 */
export const Vinyl = forwardRef<HTMLDivElement, { className?: string; sunSize?: number }>(
  function Vinyl({ className = "", sunSize }, ref) {
    return (
      <div className={`vinyl ${className}`} ref={ref} aria-hidden="true">
        <div className="vinyl-disc">
          <div className="vinyl-label">
            <LabelSun size={sunSize} />
          </div>
        </div>
        <div className="vinyl-sheen" />
        <div className="vinyl-rim" />
      </div>
    );
  },
);