import { useState } from "react";
import type { SongModule } from "./contract";
import { publicMedia } from "../utils/publicMedia";
import { WaxSealIcon } from "./icons";

/**
 * A record sleeve: engraved-botanical art, an inset hairline border, a hint
 * of board texture. If the art ever fails to load, the contract's fallback
 * (flat colour + inset border + title) takes over — never a broken image.
 */
export function Sleeve({ song, locked }: { song: SongModule; locked: boolean }) {
  const [failed, setFailed] = useState(false);
  const { palette, title, sleeveArt } = song.meta;
  return (
    <div className={`sleeve${locked ? " is-locked" : ""}`}>
      {failed || !sleeveArt ? (
        <div className="sleeve-fallback" style={{ background: palette.bg }}>
          <span>{title}</span>
        </div>
      ) : (
        <img
          className="sleeve-art"
          src={publicMedia(sleeveArt)}
          alt={`${title} — sleeve art`}
          draggable={false}
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      <div className="sleeve-sheen" />
      <div className="sleeve-inset" style={{ borderColor: `${palette.accent}55` }} />
      {locked && (
        <div className="sleeve-seal">
          <WaxSealIcon />
        </div>
      )}
    </div>
  );
}