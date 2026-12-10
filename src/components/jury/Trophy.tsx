/** Piksel kupa (SCR-16). Renkler token: dolgu --color-trophy, gölge --color-trophy-dark. */
const ROWS = [
  "XX.XXXXXX.XX",
  "X..XXXXXX..X",
  "X..XXXXXX..X",
  ".X.XXXXXX.X.",
  "..XXXXXXXX..",
  "....XXXX....",
  ".....XX.....",
  ".....XX.....",
  "....SSSS....",
  "...XXXXXX...",
];

export function Trophy({ size = 48, label }: { size?: number; label?: string }) {
  const w = ROWS[0]!.length;
  return (
    <svg className="trophy" width={size} height={(size * ROWS.length) / w} viewBox={`0 0 ${w} ${ROWS.length}`} shapeRendering="crispEdges" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ROWS.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} className={c === "S" ? "trophy__shade" : "trophy__fill"} />)))}
    </svg>
  );
}
