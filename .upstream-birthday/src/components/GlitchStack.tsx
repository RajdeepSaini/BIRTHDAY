import type { ReactNode } from "react";
import { SLICE_COUNT } from "../engine/glitch";

interface Props {
  children: ReactNode;
  className?: string;
  fontFamily?: string;
  [dataAttr: `data-${string}`]: string | undefined;
}

/**
 * Renders a text block as a glitch stack: a visible base layer plus slice
 * layers and RGB-split layers. Layers are hidden until engine/glitch.ts paints
 * them, so the React output is static and the animation stays imperative.
 */
export function GlitchStack({ children, className = "", fontFamily, ...rest }: Props) {
  return (
    <div className={`gs ${className}`} style={fontFamily ? { fontFamily } : undefined} {...rest}>
      <div className="gs-base">{children}</div>
      <div className="gs-layer gs-rgb gs-rgb-a" aria-hidden="true">
        {children}
      </div>
      <div className="gs-layer gs-rgb gs-rgb-b" aria-hidden="true">
        {children}
      </div>
      {Array.from({ length: SLICE_COUNT }, (_, i) => (
        <div key={i} className="gs-layer gs-slice" aria-hidden="true">
          {children}
        </div>
      ))}
    </div>
  );
}
