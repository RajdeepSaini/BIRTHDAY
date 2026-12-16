import raw from "./lyrics.txt?raw";

export type LineId = `LINE_${number}`;

const rows = raw.trim().split(/\r?\n/);
const valid = Boolean(raw.trim()) && !/\[PASTE (?:LINE|LYRICS) HERE\]|LYRICS \(paste/i.test(raw);
if (!valid) console.warn("[golden-brown] lyrics.txt is empty or still contains the paste marker. Showing numbered placeholders.");

export const lyricRows: readonly string[] = valid ? rows : [];
export const lineId = (row: number): LineId => `LINE_${row}`;
export const lineText = (id: LineId): string => lyricRows[Number(id.slice(5)) - 1] || id.replace("_", " ");