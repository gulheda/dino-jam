"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  COLS, PLACES, ROAD_Y, ROWS, START, TREES, doorAt, findPath, step,
  type Dir, type PlaceCard, type PlaceId, type Tile,
} from "@/lib/campus-map";
import { Dino } from "../ui/Dino";
import { HudCard } from "../ui/HudCard";

const PX = 16; // bir karonun piksel sayısı (canvas mantıksal çözünürlüğü)
const STEP_MS = 150;

type Palette = Record<string, string>;
const KEYS = [
  "grass", "grass-light", "concrete", "concrete-dark", "brick", "brick-dark", "brick-light", "beige", "dome", "flag", "window", "window-lit",
  "tower-dark", "pine", "leaf-dark", "maroon", "maroon-light", "trophy", "trophy-dark", "accent-cyan", "accent-neon", "mascot-white", "mascot-ink", "line",
] as const;

/** Karo karo piksel kampüs. Renkler yalnızca CSS tokenlarından gelir. */
function draw(ctx: CanvasRenderingContext2D, c: Palette, blink: boolean) {
  const px = (x: number, y: number, w: number, h: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  // Çimen + benekler (deterministik)
  px(0, 0, COLS * PX, ROWS * PX, c["grass"]!);
  for (let i = 0; i < 260; i++) {
    const x = (i * 73) % (COLS * PX), y = (i * 151 + (i >> 3) * 7) % (ROWS * PX);
    px(x, y, 1, 1, c["grass-light"]!);
  }
  // Ana yol + kesik çizgi
  px(0, ROAD_Y * PX, COLS * PX, PX, c["concrete"]!);
  px(0, ROAD_Y * PX, COLS * PX, 1, c["concrete-dark"]!);
  px(0, ROAD_Y * PX + PX - 1, COLS * PX, 1, c["concrete-dark"]!);
  for (let x = 2; x < COLS * PX; x += 8) px(x, ROAD_Y * PX + 7, 4, 2, c["mascot-white"]!);
  // Ağaçlar
  for (const t of TREES) {
    const X = t.x * PX, Y = t.y * PX;
    px(X + 7, Y + 11, 2, 4, c["brick-dark"]!);
    px(X + 3, Y + 3, 10, 9, c["leaf-dark"]!);
    px(X + 5, Y + 1, 6, 2, c["leaf-dark"]!);
    px(X + 5, Y + 4, 3, 3, c["grass-light"]!);
  }
  for (const p of PLACES) {
    const X = p.rect.x * PX, Y = p.rect.y * PX, W = p.rect.w * PX, H = p.rect.h * PX;
    if (p.id === "kule") {
      px(X + 6, Y + 18, W - 12, H - 18, c["brick"]!);
      for (let y = Y + 22; y < Y + H; y += 6) px(X + 6, y, W - 12, 1, c["brick-dark"]!);
      px(X + 4, Y + 14, W - 8, 6, c["beige"]!);
      px(X + 10, Y + 4, W - 20, 12, c["dome"]!);
      px(X + W / 2 - 1, Y, 2, 5, c["concrete-dark"]!);
      px(X + W / 2 - 6, Y + 26, 12, 12, c["mascot-white"]!);
      px(X + W / 2 - 1, Y + 28, 2, 5, c["mascot-ink"]!);
      px(X + W / 2 - 1, Y + 32, 5, 2, c["mascot-ink"]!);
      px(X + W / 2 - 3, Y + H - 8, 6, 8, c["brick-dark"]!);
    } else if (p.id === "baun") {
      px(X + 2, Y + 6, W - 4, H - 6, c["beige"]!);
      px(X, Y + 4, W, 4, c["concrete-dark"]!);
      for (let y = Y + 12; y < Y + H - 10; y += 10)
        for (let x = X + 6; x < X + W - 8; x += 10) px(x, y, 6, 6, ((x + y) / 10) % 3 === 0 ? c["window-lit"]! : c["window"]!);
      px(X + W / 2 - 5, Y + H - 10, 10, 10, c["brick-dark"]!);
      px(X + W - 12, Y - 8, 1, 12, c["concrete-dark"]!);
      px(X + W - 11, Y - 8, 7, 4, c["flag"]!);
    } else if (p.id === "teknokent") {
      px(X + 2, Y + 2, W - 4, H - 2, c["tower-dark"]!);
      for (let y = Y + 6; y < Y + H - 8; y += 6)
        for (let x = X + 6; x < X + W - 6; x += 6) px(x, y, 4, 3, ((x * 7 + y * 3) % 5) < 2 ? c["window-lit"]! : c["window"]!);
      px(X + 8, Y + 2, W - 16, 3, c["accent-cyan"]!);
      px(X + W / 2 - 5, Y + H - 8, 10, 8, c["accent-cyan"]!);
    } else if (p.id === "park") {
      px(X, Y, W, H, c["grass-light"]!);
      px(X, Y, W, 1, c["leaf-dark"]!);
      // çeşme
      px(X + W / 2 - 8, Y + 14, 16, 12, c["concrete"]!);
      px(X + W / 2 - 6, Y + 16, 12, 8, c["accent-cyan"]!);
      px(X + W / 2 - 1, Y + 10, 2, 6, c["mascot-white"]!);
      // banklar ve çalılar
      px(X + 8, Y + 30, 14, 3, c["brick-dark"]!); px(X + W - 22, Y + 30, 14, 3, c["brick-dark"]!);
      for (const bx of [X + 4, X + 28, X + W - 30, X + W - 10]) { px(bx, Y + 6, 7, 6, c["leaf-dark"]!); px(bx + 2, Y + 7, 2, 2, c["grass"]!); }
    } else if (p.id === "arsiv") {
      px(X + 4, Y + 6, 8, H - 6, c["maroon"]!);
      px(X + W - 12, Y + 6, 8, H - 6, c["maroon"]!);
      px(X + 2, Y + 2, W - 4, 6, c["trophy-dark"]!);
      px(X + 4, Y + 3, W - 8, 3, c["trophy"]!);
      px(X + 12, Y + 10, W - 24, H - 10, c["mascot-ink"]!);
      px(X + W / 2 - 3, Y + 14, 6, 6, c["trophy"]!);
    }
    // Kapı karosu: yol taşı + neon çerçeve (yanıp söner)
    const dx = p.door.x * PX, dy = p.door.y * PX;
    px(dx + 2, dy, PX - 4, PX, c["concrete"]!);
    const glow = p.id === "park" ? c["line"]! : blink ? c["accent-neon"]! : c["accent-cyan"]!;
    px(dx + 1, dy + 1, PX - 2, 1, glow); px(dx + 1, dy + PX - 2, PX - 2, 1, glow);
    px(dx + 1, dy + 1, 1, PX - 2, glow); px(dx + PX - 2, dy + 1, 1, PX - 2, glow);
  }
}

const KEY_DIR: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };

/** SCR-02: Dino ok tuşları, WASD ya da tıklamayla kampüste yürür; kapıda kart açılır, Enter ile gider. */
export function CampusMap({ cards }: { cards: PlaceCard[] }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pos, setPos] = useState<Tile>(START);
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [say, setSay] = useState("");
  const route = useRef<Tile[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const card = (id: PlaceId | undefined) => cards.find((c) => c.id === id);
  const here = doorAt(pos);
  const open = card(here?.id);

  // Canvas çizimi + kapı işaretinin yanıp sönmesi (hareket kapalıysa sabit)
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    const cs = getComputedStyle(cv);
    const pal = Object.fromEntries(KEYS.map((k) => [k, cs.getPropertyValue(`--color-${k}`).trim() || "#808080"])) as Palette;
    let on = false;
    draw(ctx, pal, on);
    if (document.documentElement.dataset.motion !== "on") return;
    const id = setInterval(() => { on = !on; draw(ctx, pal, on); }, 600);
    return () => clearInterval(id);
  }, []);

  const arrive = useCallback((t: Tile) => {
    const d = doorAt(t);
    const c = cards.find((x) => x.id === d?.id);
    // "Arşiv kapısı" → "Arşiv kapısındasın"; diğerleri → "Saat Kulesi kapısındasın"
    const where = c ? (c.name.endsWith(" kapısı") ? `${c.name.slice(0, -1)}ındasın` : `${c.name} kapısındasın`) : "";
    setSay(c ? `${where}. ${c.locked ? c.info : "Enter ile git."}` : "");
  }, [cards]);

  const moveTo = useCallback((t: Tile, from: Tile) => {
    if (t.x !== from.x) setFacing(t.x < from.x ? -1 : 1);
    setPos(t);
  }, []);

  const stopWalk = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; route.current = []; setWalking(false); };
  useEffect(() => () => stopWalk(), []);

  const walk = useCallback((path: Tile[], from: Tile) => {
    stopWalk();
    if (!path.length) return;
    if (document.documentElement.dataset.motion !== "on") { moveTo(path.at(-1)!, from); arrive(path.at(-1)!); return; }
    route.current = [...path];
    setWalking(true);
    let cur = from;
    const tick = () => {
      const next = route.current.shift();
      if (!next) { setWalking(false); arrive(cur); return; }
      moveTo(next, cur); cur = next;
      timer.current = setTimeout(tick, STEP_MS);
    };
    tick();
  }, [arrive, moveTo]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = KEY_DIR[e.key];
    if (dir) {
      e.preventDefault();
      stopWalk();
      const n = step(pos, dir);
      if (dir === "left") setFacing(-1); else if (dir === "right") setFacing(1);
      if (n !== pos) { setPos(n); arrive(n); }
      return;
    }
    if (e.key === "Enter" && open && !open.locked && open.links[0]) { e.preventDefault(); router.push(open.links[0].href); }
  };

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a, button, .campus__card")) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = { x: Math.floor(((e.clientX - r.left) / r.width) * COLS), y: Math.floor(((e.clientY - r.top) / r.height) * ROWS) };
    walk(findPath(pos, t), pos);
    e.currentTarget.focus({ preventScroll: true });
  };

  const pad = (dir: Dir) => { stopWalk(); const n = step(pos, dir); if (dir === "left") setFacing(-1); if (dir === "right") setFacing(1); setPos(n); arrive(n); };

  // Kart konumu: kapı haritanın sağ yarısındaysa sola açılır, alt yarısındaysa yukarı
  const cardStyle = open ? {
    left: `${((here!.door.x + 0.5) / COLS) * 100}%`, top: `${(here!.door.y / ROWS) * 100}%`,
  } : undefined;

  return (
    <div className="campus">
      <div
        className="campus__map" tabIndex={0} role="application" aria-roledescription="kampüs haritası"
        aria-label="Piksel kampüs haritası" aria-describedby="campus-help" onKeyDown={onKey} onPointerDown={onPointer}
      >
        <canvas ref={canvasRef} className="campus__canvas" width={COLS * PX} height={ROWS * PX} aria-hidden="true" />
        {PLACES.map((p) => (
          <span key={p.id} className="campus__label" style={{ left: `${((p.rect.x + p.rect.w / 2) / COLS) * 100}%`, top: `${(p.rect.y / ROWS) * 100}%` }} aria-hidden="true">{p.name}</span>
        ))}
        <span
          className="campus__dino" aria-hidden="true"
          style={{ left: `${(pos.x / COLS) * 100}%`, top: `${(pos.y / ROWS) * 100}%`, ["--face" as string]: facing }}
        >
          <Dino pose={walking ? "run" : "idle"} size={56} label="" />
        </span>
        {open && (
          <div className={`campus__card${here!.door.x > COLS / 2 ? " campus__card--left" : ""}${here!.door.y > ROWS / 2 ? " campus__card--up" : ""}`} style={cardStyle}>
            <HudCard active={!open.locked} title={open.name} badge={open.locked ? <span className="badge">YAKINDA</span> : <span className="badge badge--cyan">ENTER</span>}>
              <p className="campus__blurb">{open.blurb}</p>
              <p className="campus__info">{open.info}</p>
              {open.links.length > 0 && (
                <ul className="campus__links">
                  {open.links.map((l) => <li key={l.href}><Link href={l.href} tabIndex={-1}>{l.label}</Link>{l.login && <span className="campus__login"> · giriş gerekir</span>}</li>)}
                </ul>
              )}
            </HudCard>
          </div>
        )}
      </div>
      <p id="campus-help" className="campus__help">Haritaya tıkla ya da odaklan; ok tuşları veya WASD ile yürü, bir kapıda Enter&apos;a bas. Aynı bağlantılar “Haritasız gezin” listesinde de var.</p>
      <div className="campus__pad" aria-label="Yön düğmeleri">
        <button type="button" onClick={() => pad("up")} aria-label="Yukarı">▲</button>
        <button type="button" onClick={() => pad("left")} aria-label="Sola">◀</button>
        <button type="button" onClick={() => pad("down")} aria-label="Aşağı">▼</button>
        <button type="button" onClick={() => pad("right")} aria-label="Sağa">▶</button>
      </div>
      <p className="sr-only" aria-live="polite">{say}</p>
    </div>
  );
}
