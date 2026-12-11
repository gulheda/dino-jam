/**
 * Dino — DINO JAM maskotu. 24×24 piksel ızgarasından SVG üretilir.
 * Katmanlar: beyaz gövde + gri gölge (s), lacivert kontür (otomatik), turkuaz dış halka (afişteki parıltı).
 * Rengi değişmez; dış halka ve parıltı tema vurgusunu (--color-accent-glow) alır.
 */
type Pose = "idle" | "run" | "jump" | "look" | "scratch";

// w = gövde, s = gölge tonu, h = parlak kenar, k = göz. Her satır 24 karakter, sağa bakar.
export const DINO_BODY = [
  "............hhhhhhhhh...",
  "...........hwwwwwwwwwww.",
  "...........hwwwwwwwwwwww",
  "...........hwwkkwwwwwwww",
  "...........hwwkkwwwwwwww",
  "...........hwwwwwwwwwwww",
  "...........hwwwwwwwwwwww",
  "...........hwwwwwwssssss",
  "...........hwwwwww......",
  "..........hwwwwwwwwww...",
  "h........hwwwwwwwww.....",
  "h.......hwwwwwwwwwwww...",
  "hw.....hwwwwwwwwwws.ws..",
  "hww...hwwwwwwwwwww......",
  "hwww.hwwwwwwwwwwws......",
  "wwwwwwwwwwwwwwwwss......",
  ".wwwwwwwwwwwwwwsss......",
  "..sswwwwwwwwwwsss.......",
  "....sssswwwwwsss........",
  "......sswwwwss..........",
];
export const DINO_LEGS: Record<"stand" | "runA" | "runB" | "jump", string[]> = {
  stand: ["......sss...ww..........", "......ss....ww..........", "......ss....ww..........", "......ssss..wwww........"],
  runA: ["......sss...ww..........", ".....ss......ww.........", "....ss........ww........", "....sss.......www......."],
  runB: ["......sss...ww..........", ".......ss..ww...........", "........s.ww............", "........sswww..........."],
  jump: ["......sss..www..........", ".......ss...ww..........", "........................", "........................"],
};

function frame(legs: string[], opts: { blink?: boolean; flip?: boolean } = {}) {
  let rows = [...DINO_BODY, ...legs];
  if (opts.blink) rows = rows.map((r, i) => (i === 3 ? r.replace("kk", "ww") : r));
  if (opts.flip) rows = rows.map((r) => [...r].reverse().join(""));
  return rows;
}

const FRAMES: Record<Pose, string[][]> = {
  idle: [frame(DINO_LEGS.stand!), frame(DINO_LEGS.stand!, { blink: true })],
  run: [frame(DINO_LEGS.runA!), frame(DINO_LEGS.runB!)],
  jump: [frame(DINO_LEGS.jump!)],
  look: [frame(DINO_LEGS.stand!), frame(DINO_LEGS.stand!, { flip: true })],
  scratch: [frame(DINO_LEGS.stand!, { blink: true }), frame(DINO_LEGS.stand!)],
};

const PAD = 2; // kontür + dış halka
const N = 24 + PAD * 2;

type Cell = "white" | "shade" | "hi" | "ink" | "ring";

function rasterize(rows: string[]): Cell[][] {
  const grid: (Cell | null)[][] = Array.from({ length: N }, () => Array<Cell | null>(N).fill(null));
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    grid[y + PAD]![x + PAD] = ch === "k" ? "ink" : ch === "s" ? "shade" : ch === "h" ? "hi" : "white";
  }));
  const ring = (from: (c: Cell | null) => boolean, as: Cell) => {
    const add: [number, number][] = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (grid[y]![x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => from(grid[y + dy!]?.[x + dx!] ?? null))) add.push([x, y]);
    }
    add.forEach(([x, y]) => (grid[y]![x] = as));
  };
  ring((c) => c === "white" || c === "shade" || c === "hi" || c === "ink", "ink");
  ring((c) => c === "ink", "ring");
  return grid as Cell[][];
}

function toRuns(grid: Cell[][]) {
  const runs: { x: number; y: number; w: number; c: Cell }[] = [];
  grid.forEach((row, y) => row.forEach((c, x) => {
    if (!c) return;
    const last = runs[runs.length - 1];
    if (last && last.y === y && last.c === c && last.x + last.w === x) last.w++;
    else runs.push({ x, y, w: 1, c });
  }));
  return runs;
}

const FILL: Record<Cell, string> = {
  white: "var(--color-mascot-white)",
  shade: "var(--color-mascot-shade)",
  hi: "#FFFFFF",
  ink: "var(--color-mascot-ink)",
  ring: "var(--color-accent-glow)",
};

const CACHE = new Map<string, ReturnType<typeof toRuns>>();
function runsFor(pose: Pose, i: number) {
  const key = `${pose}:${i}`;
  if (!CACHE.has(key)) CACHE.set(key, toRuns(rasterize(FRAMES[pose][i]!)));
  return CACHE.get(key)!;
}

export function Dino({ pose = "idle", size = 56, label = "Dino", className = "" }: {
  pose?: Pose; size?: 28 | 56 | 112 | 168 | 224; label?: string; className?: string;
}) {
  const frames = FRAMES[pose];
  return (
    <span className={`dino dino--${pose} ${className}`} style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true}>
      {frames.map((_, i) => (
        <svg key={i} className="dino__frame" viewBox={`0 0 ${N} ${N}`} width={size} height={size} shapeRendering="crispEdges" aria-hidden="true" style={{ ["--i" as string]: i }}>
          {runsFor(pose, i).map((r) => (
            <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={FILL[r.c]} opacity={r.c === "ring" ? 0.85 : undefined} />
          ))}
        </svg>
      ))}
    </span>
  );
}
