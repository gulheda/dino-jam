/** Afişteki turkuaz/neon dijital yağmur. Deterministik üretilir (SSR ile istemci aynı). */
function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

export function PixelRain({ columns = 28, seed = 7 }: { columns?: number; seed?: number }) {
  const r = rand(seed);
  const cols = Array.from({ length: columns }, (_, i) => ({
    left: (i / columns) * 100 + r() * 2,
    top: 8 + r() * 30,
    len: 4 + Math.floor(r() * 10),
    neon: r() > 0.55,
    delay: -r() * 4,
    dur: 2 + r() * 3,
  }));
  return (
    <div className="pixel-rain" aria-hidden="true">
      {cols.map((col, i) => (
        <span key={i} className={`pixel-rain__col ${col.neon ? "is-neon" : ""}`}
          style={{ left: `${col.left}%`, top: `${col.top}%`, ["--len" as string]: col.len, animationDelay: `${col.delay}s`, animationDuration: `${col.dur}s` }} />
      ))}
    </div>
  );
}

export function StarField() {
  const r = rand(42);
  return (
    <div className="stars" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="star" style={{ left: `${r() * 96}%`, top: `${4 + r() * 40}%`, animationDelay: `${-r() * 3}s` }}>+</span>
      ))}
    </div>
  );
}
