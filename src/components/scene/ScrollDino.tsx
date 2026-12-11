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

    const target = () => {
      const S = window.scrollY;
      if (!stops.length) return null;
      const first = stops[0]!;
      // İlk duraktan önce: yukarıdan atlayarak gelir
      if (S < first.key - 260) return { x: first.x - 160, y: first.y - 420, air: 1, vis: 0, stop: null as Stop | null, k: 0 };
      if (S < first.key) {
        const f = (S - (first.key - 260)) / 260;
        return { x: first.x - 160 * (1 - f), y: first.y - 420 * (1 - f) - Math.sin(f * Math.PI) * 60, air: f < 1 ? 1 : 0, vis: f, stop: null, k: f };
      }
      let i = stops.length - 1;
      while (i > 0 && stops[i]!.key > S) i--;
      const a = stops[i]!, b = stops[i + 1];
      if (!b) return { x: a.x, y: a.y, air: 0, vis: 1, stop: a, k: 1 };
      const span = b.key - a.key;
      // Aradaki kaydırmanın son kısmında zıplar (en çok 420 px)
      const hop = Math.min(420, span * 0.7);
      const f = Math.max(0, (S - (b.key - hop)) / hop);
      if (f <= 0) return { x: a.x, y: a.y, air: 0, vis: 1, stop: a, k: 0 };
      const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      const dy = b.y - a.y;
      const arc = (70 + Math.min(220, Math.abs(dy) * 0.25)) * Math.sin(f * Math.PI);
      return { x: a.x + (b.x - a.x) * e, y: a.y + dy * e - arc, air: f > 0.02 && f < 0.98 ? 1 : 0, vis: 1, stop: f >= 0.98 ? b : null, k: f };
    };

    let raf = 0, running = false, last = performance.now(), init = false;
    const step = (dt: number) => {
      t += dt;
      const g = target();
      if (!g) return;
      if (!init) { x = g.x; y = g.y; init = true; }
      const k = Math.min(1, dt * 12);
      const dx = g.x - x;
      x += dx * k;
      y += (g.y - y) * k;
      shown += (g.vis - shown) * Math.min(1, dt * 8);
      if (Math.abs(dx) > 1.5) face = dx > 0 ? 1 : -1;
      turn += (face - turn) * Math.min(1, dt * 14);
      if (Math.abs(turn) < 0.15) turn = turn < 0 ? -0.15 : 0.15;
      squash = Math.max(0, squash - dt * 5);

      // Konma
      const settled = !g.air && Math.abs(g.y - y) < 2 && Math.abs(dx) < 2;
      const on = settled ? g.stop?.el ?? null : null;
      if (on && on !== landedOn) { landedOn = on; squash = 1; bump(on); }
      if (!settled && g.air) landedOn = null;

      // Poz: havada zıplar; aktif dünyada sevinç zıplaması; yoksa bekler, arada etrafına bakar
      const activeHere = settled && g.stop?.active;
      const cheer = activeHere ? Math.abs(Math.sin(t * 6)) * 14 : 0;
      if (g.air || cheer > 2) setPose("jump");
      else if (Math.abs(dx) > 3) setPose("run");
      else setPose(Math.floor(t / 3.5) % 3 === 2 ? "look" : "idle");

      const size = el.offsetWidth;
      el.style.opacity = String(shown.toFixed(3));
      el.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size - cheer).toFixed(1)}px, 0)`;
      body.style.transform = `scale(${((1 + squash * 0.18) * turn).toFixed(3)}, ${(1 - squash * 0.2).toFixed(3)})`;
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
