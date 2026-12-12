"use client";

import { useEffect, useRef } from "react";
import { Dino } from "../ui/Dino";

type Pose = "idle" | "run" | "jump" | "look";
const POSES: Pose[] = ["idle", "run", "jump", "look"];

/** Dino'nun konduğu yerler (DOM sırasıyla): şerit, bölüm haritası, dünya kartları, SSS, arşiv kapısı. */
const STOPS = ".ticker__label, #worlds-title, .worlds__path > .world, #sss-baslik, .footer .eyebrow";
/** Kaydırınca sırayla beliren öğeler. */
const REVEAL = ".ticker, .worlds .eyebrow, .worlds .section-title, .worlds__path > .world, .faq .eyebrow, .faq .section-title, .faq__item, .footer__grid > *";

/**
 * Sayfa aşağı kaydırıldıkça bölümler arasında gezen Dino (hero'dan sonra).
 * Konumu tamamen kaydırmaya bağlıdır: her durağın bir "kaydırma anahtarı" vardır (öğe okuma çizgisine
 * geldiğinde scrollY); iki durak arasında önce bekler, sonra yay çizerek bir sonrakine zıplar. Yukarı
 * kaydırınca geri gider. Konduğu öğe hafifçe sarsılıp parlar; aktif dünyada sevinir.
 * Ayrıca bölümler kaydırınca sırayla belirir. Hareket kapalıysa Dino görünmez, içerik hep görünür.
 */
export function ScrollDino() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!el || !page) return;
    const root = document.documentElement;
    const body = el.querySelector<HTMLElement>(".scroll-dino__body")!;
    const motion = () => root.dataset.motion === "on";

    // ── Sırayla belirme ────────────────────────────────
    const revealEls = [...page.querySelectorAll<HTMLElement>(REVEAL)];
    revealEls.forEach((r) => {
      const sib = r.parentElement ? [...r.parentElement.children].indexOf(r) : 0;
      r.style.setProperty("--reveal-i", String(Math.min(sib, 8)));
      r.dataset.reveal = "";
    });
    page.dataset.revealReady = "";
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -4% 0px" });
    revealEls.forEach((r) => io.observe(r));
    // Sayfanın dibine gelindiyse gözlem çizgisine hiç ulaşamayacak öğeler de belirsin
    const revealRest = () => {
      if (window.scrollY + window.innerHeight < root.scrollHeight - 4) return;
      for (const r of revealEls) if (!("in" in r.dataset)) { r.dataset.in = ""; io.unobserve(r); }
    };
    window.addEventListener("scroll", revealRest, { passive: true });

    // ── Duraklar ───────────────────────────────────────
    type Stop = { el: HTMLElement; x: number; y: number; key: number; active: boolean };
    let stops: Stop[] = [];
    // Sayfaya göre konum: offset zinciri (belirme animasyonunun transform'u ölçümü bozmasın)
    const pos = (n: HTMLElement) => {
      let px = 0, py = 0;
      for (let c: HTMLElement | null = n; c && c !== page; c = c.offsetParent as HTMLElement | null) { px += c.offsetLeft; py += c.offsetTop; }
      return { px, py };
    };
    const measure = () => {
      const top = page.getBoundingClientRect().top + window.scrollY;
      const vh = window.innerHeight;
      let prev = -Infinity;
      stops = [...page.querySelectorAll<HTMLElement>(STOPS)].map((s) => {
        const { px, py } = pos(s);
        const card = s.classList.contains("world");
        const x = card ? px + s.offsetWidth / 2 : px + Math.min(s.offsetWidth - 30, 70);
        const y = py;
        // Aynı satırdaki kartlar sırayla gelsin: her durak en az 110 px kaydırma sonra
        const key = Math.max(y + top - vh * 0.6, prev + 110);
        prev = key;
        return { el: s, x, y, key, active: card && s.classList.contains("hud-card--active") };
      });
      // Kısa sayfada son duraklar en fazla kaydırmanın ötesinde kalmasın: anahtarları sığdır
      const maxS = Math.max(0, root.scrollHeight - vh);
      const k0 = Math.max(0, stops[0]?.key ?? 0);
      const kn = stops[stops.length - 1]?.key ?? 0;
      if (kn > maxS && stops.length > 1) {
        const end = Math.max(k0 + 1, maxS);
        for (const st of stops) st.key = k0 + ((st.key - k0) * (end - k0)) / (kn - k0);
      }
    };

    // ── Durum ──────────────────────────────────────────
    let x = 0, y = 0, face = 1, turn = 1, squash = 0, shown = 0;
    let landedOn: HTMLElement | null = null;
    let lastPose: Pose = "idle";
    let raf = 0, running = false, last = performance.now(), init = false;
    let t = 0;
    const setPose = (p: Pose) => { if (lastPose !== p) { lastPose = p; el.dataset.pose = p; } };
    const bump = (s: HTMLElement) => {
      s.classList.remove("is-stomped");
      void s.offsetWidth;
      s.classList.add("is-stomped");
      el.classList.remove("is-landing");
      void el.offsetWidth;
      el.classList.add("is-landing");
    };

    // ── Kontrollü hareket ──────────────────────────────
    // Kaydırma yalnızca hedef durağı seçer; Dino oraya kendi temposunda, durak durak gider:
    // kısa çömelme → yay çizen zıplama → konma (sarsıntı + toz) → kısa bekleme. Hızlı kaydırmada
    // atlar biraz hızlanır ama hiçbir zaman ışınlanmaz.
    const ENTRY = { dx: -160, dy: -420 };
    const want = () => {
      const S = window.scrollY;
      let i = -1;
      for (let k = 0; k < stops.length; k++) if (stops[k]!.key <= S) i = k;
      return i;
    };
    const spot = (i: number) => {
      const first = stops[0];
      if (i < 0 || !stops[i]) return first ? { x: first.x + ENTRY.dx, y: first.y + ENTRY.dy } : { x: 0, y: 0 };
      return { x: stops[i]!.x, y: stops[i]!.y };
    };
    let cur = -1; // üzerinde durduğu durak (-1: sahnede değil)
    let hop: { from: { x: number; y: number }; to: number; t: number; dur: number; prep: number } | null = null;
    let rest = 0; // konduktan sonraki kısa bekleme
    let cheerT = 0;

    const step = (dt: number) => {
      t += dt;
      if (!stops.length) return;
      if (!init) { const p0 = spot(cur); x = p0.x; y = p0.y; init = true; }
      const goal = want();
      squash = Math.max(0, squash - dt * 4);
      rest = Math.max(0, rest - dt);

      if (!hop && rest <= 0 && goal !== cur) {
        const next = cur + Math.sign(goal - cur);
        const from = { x, y };
        const a = spot(cur), b = spot(next);
        const far = Math.abs(goal - cur) > 2;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        hop = { from, to: next, t: 0, prep: far ? 0.06 : 0.14, dur: Math.min(far ? 0.55 : 0.95, Math.max(0.5, 0.45 + dist / 1400)) };
        if (b.x - a.x) face = b.x > a.x ? 1 : -1;
        landedOn = null;
      }

      let air = false;
      if (hop) {
        hop.t += dt;
        const b = spot(hop.to);
        if (hop.t < hop.prep) {
          // çömelme
          x = hop.from.x; y = hop.from.y;
          squash = Math.min(1, hop.t / hop.prep) * 0.7;
        } else {
          const f = Math.min(1, (hop.t - hop.prep) / hop.dur);
          const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
          const dy = b.y - hop.from.y;
          const arc = (50 + Math.min(150, Math.abs(dy) * 0.2)) * Math.sin(f * Math.PI);
          x = hop.from.x + (b.x - hop.from.x) * e;
          y = hop.from.y + dy * e - arc;
          air = f < 1;
          if (f >= 1) {
            cur = hop.to;
            hop = null;
            rest = 0.18;
            if (cur >= 0) { squash = 1; landedOn = stops[cur]!.el; bump(landedOn); }
          }
        }
      } else {
        // durakta: yerleşim değişirse (yeniden ölçüm) yumuşakça izle
        const p = spot(cur);
        x += (p.x - x) * Math.min(1, dt * 6);
        y += (p.y - y) * Math.min(1, dt * 6);
      }
      const visTarget = cur >= 0 || (hop && hop.to >= 0) ? 1 : 0;
      shown += (visTarget - shown) * Math.min(1, dt * 5);

      turn += (face - turn) * Math.min(1, dt * 10);
      if (Math.abs(turn) < 0.15) turn = turn < 0 ? -0.15 : 0.15;

      // Poz: havada zıplar; aktif dünyada arada bir sevinir; yoksa bekler, arada etrafına bakar
      const activeHere = !hop && cur >= 0 && stops[cur]?.active;
      cheerT = activeHere ? cheerT + dt : 0;
      const cheer = activeHere ? Math.max(0, Math.sin(cheerT * 3.2)) * 10 : 0;
      if (air || cheer > 2) setPose("jump");
      else setPose(Math.floor(t / 3.5) % 3 === 2 ? "look" : "idle");

      const size = el.offsetWidth;
      el.style.opacity = String(shown.toFixed(3));
      el.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size - cheer).toFixed(1)}px, 0)`;
      body.style.transform = `scale(${((1 + squash * 0.16) * turn).toFixed(3)}, ${(1 - squash * 0.18).toFixed(3)})`;
    };
    const loop = (now: number) => {
      if (!running) return;
      step(Math.max(0, Math.min(0.05, (now - last) / 1000)));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    // Dino yalnızca hero ekrandan çıkmaya başlayınca çalışır
    const hero = document.querySelector<HTMLElement>(".hero");
    let pastHero = !hero;
    const sync = () => {
      const should = motion() && !document.hidden && pastHero;
      el.hidden = !motion();
      if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
      if (!should && running) { running = false; cancelAnimationFrame(raf); }
    };
    const heroIo = new IntersectionObserver(([e]) => { pastHero = !e || e.intersectionRatio < 0.6; sync(); }, { threshold: [0, 0.6, 1] });
    if (hero) heroIo.observe(hero);

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(page);
    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    const mo = new MutationObserver(() => sync());
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    page.dataset.scrollDino = "";
    el.dataset.pose = "idle";
    sync();

    return () => {
      running = false; cancelAnimationFrame(raf);
      window.removeEventListener("scroll", revealRest);
      io.disconnect(); heroIo.disconnect(); ro.disconnect(); mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      delete page.dataset.scrollDino;
      delete page.dataset.revealReady;
    };
  }, []);

  return (
    <div ref={ref} className="scroll-dino" aria-hidden="true">
      <div className="scroll-dino__body">
        {POSES.map((p) => <Dino key={p} pose={p} size={56} label="" />)}
      </div>
      <span className="hero-dino__dust"><i /><i /><i /><i /></span>
    </div>
  );
}
