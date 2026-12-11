"use client";

import { useEffect, useRef } from "react";
import { Dino } from "../ui/Dino";

type Pose = "idle" | "run" | "jump" | "look" | "scratch";
const POSES: Pose[] = ["idle", "run", "jump", "look", "scratch"];

/**
 * SCR-01 hero Dino'su: piksel sahnenin zemininde yaşayan maskot.
 * Davranışlar (zamana bağlı, kare hızından bağımsız):
 * - Açılış bitince gökten düşer, zemine konar (ezilme + toz).
 * - Rastgele bir noktaya yürür, yön değiştirirken döner; durunca bekler, etrafına bakar, başını kaşır, zıplar.
 * - Yürürken ara sıra sekerek atlar. Sayfa kaydırılırken koşar.
 * - [data-dino-cheer] öğesinin (PRESS START) üstüne gelince oraya koşar ve sevinçle zıplar.
 * - Tıklayınca zıplar.
 * Hareket kapalıysa ortada sabit durur. Ekran dışındayken döngü durur.
 */
export function HeroDino() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const hero = el?.closest<HTMLElement>(".hero");
    if (!el || !hero) return;
    const root = document.documentElement;
    const body = el.querySelector<HTMLElement>(".hero-dino__body")!;
    const shadow = el.querySelector<HTMLElement>(".hero__shadow")!;
    const motion = () => root.dataset.motion === "on";
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    // ── Durum ──────────────────────────────────────────
    let x = 0.5; // zemin genişliğinin oranı (0–1), Dino'nun ortası
    let y = 0; // zeminden yükseklik (Dino boyu cinsinden)
    let vy = 0;
    let face = 1; // 1: sağa, -1: sola
    let turn = 1; // dönüş animasyonu (-1…1, scaleX)
    let squash = 0; // iniş ezilmesi (0–1)
    let state: "wait" | "drop" | "idle" | "walk" | "look" | "scratch" | "hop" = "wait";
    let until = 0; // durumun bitiş zamanı (sn)
    let target = 0.5;
    let gait: "walk" | "run" = "walk";
    let cheer = false;
    let scrolling = false;
    let t = 0;
    let phase = 0; // adım fazı (sekme)

    const range = (): [number, number] => (window.innerWidth > 900 ? [0.3, 0.68] : [0.14, 0.86]);
    const setPose = (p: Pose) => { if (el.dataset.pose !== p) el.dataset.pose = p; };
    const setGait = (g: "walk" | "run") => { gait = g; el.dataset.gait = g; };
    const dust = () => {
      el.classList.remove("is-landing");
      void el.offsetWidth; // animasyonu yeniden başlat
      el.classList.add("is-landing");
    };
    const jump = (power = 1) => { if (y <= 0.001) { vy = 3.4 * power; } };
    const go = (to: number, g: "walk" | "run" = "walk") => {
      target = Math.min(range()[1], Math.max(range()[0], to));
      setGait(g);
      state = "walk";
    };
    const next = () => {
      const r = Math.random();
      if (r < 0.5) {
        const [a, b] = range();
        // Bulunduğu yerden en az biraz uzağa yürü
        let to = rand(a, b);
        if (Math.abs(to - x) < 0.12) to = x < (a + b) / 2 ? Math.min(b, x + rand(0.15, 0.3)) : Math.max(a, x - rand(0.15, 0.3));
        go(to);
      } else if (r < 0.68) { state = "look"; until = t + rand(2.2, 3.4); }
      else if (r < 0.8) { state = "scratch"; until = t + rand(1.2, 1.8); }
      else if (r < 0.9) { state = "hop"; until = t + 0.9; jump(0.8); }
      else { state = "idle"; until = t + rand(1.4, 2.6); }
    };

    // ── Çizim ──────────────────────────────────────────
    const place = () => {
      const w = hero.clientWidth;
      const size = el.offsetWidth;
      const px = x * w - size / 2;
      const lift = y * size;
      // Yürürken hafif sekme
      const bob = state === "walk" && y <= 0.001 ? Math.abs(Math.sin(phase)) * size * (gait === "run" ? 0.05 : 0.03) : 0;
      const sx = (1 + squash * 0.18) * turn;
      const sy = 1 - squash * 0.2;
      el.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`;
      body.style.transform = `translate3d(0, ${(-lift - bob).toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      const k = Math.max(0.35, 1 - y * 0.9);
      shadow.style.transform = `scale(${k.toFixed(3)}, 1)`;
      shadow.style.opacity = String((0.7 * k).toFixed(2));
    };

    let last = performance.now();
    const step = (dt: number) => {
      t += dt;
      if (state === "drop" && t < until) { y = 6; vy = 0; place(); return; }
      // Yerçekimi (Dino boyu / sn²)
      if (y > 0 || vy > 0) {
        vy -= 11 * dt;
        y = Math.max(0, y + vy * dt);
        if (y === 0 && vy < 0) {
          const hard = vy < -4;
          vy = 0;
          squash = hard ? 1 : 0.55;
          if (hard) dust();
          if (state === "drop") { state = "idle"; until = t + 0.9; }
        }
      }
      squash = Math.max(0, squash - dt * 5);
      // Dönüş: yüz yönüne doğru yumuşak scaleX
      turn += (face - turn) * Math.min(1, dt * 14);
      if (Math.abs(turn) < 0.15) turn = turn < 0 ? -0.15 : 0.15; // çok incelmesin

      if (state === "wait") { place(); return; }

      // Sevinç: PRESS START'ın altına koş, orada zıpla
      if (cheer && state !== "drop") {
        const btn = document.querySelector<HTMLElement>("[data-dino-cheer]");
        if (btn) {
          const hr = hero.getBoundingClientRect(), br = btn.getBoundingClientRect();
          const to = (br.left + br.width / 2 - hr.left) / hero.clientWidth;
          if (Math.abs(to - x) > 0.02 && state !== "walk") go(to, "run");
          else if (Math.abs(to - x) > 0.02) { target = to; setGait("run"); }
        }
      }
      if (scrolling && state !== "drop" && state !== "walk") {
        const [a, b] = range();
        go(face > 0 ? b : a, "run");
      }

      if (state === "walk") {
        const dir = Math.sign(target - x);
        if (dir !== 0) face = dir;
        const speed = (gait === "run" ? 0.33 : 0.13) * Math.min(1.4, 1100 / Math.max(500, hero.clientWidth));
        phase += dt * (gait === "run" ? 16 : 9);
        x += dir * speed * dt;
        // Yürürken ara sıra sek
        if (y === 0 && Math.random() < dt * 0.25) jump(0.55);
        if ((dir > 0 && x >= target) || (dir < 0 && x <= target) || dir === 0) {
          x = target;
          if (scrolling) { const [a, b] = range(); go(face > 0 ? a : b, "run"); }
          else if (cheer) { state = "hop"; until = t + 0.1; }
          else { state = "idle"; until = t + rand(1.2, 2.6); }
        }
      } else if (state === "hop" && cheer) {
        jump(1.05);
        until = t + 0.2;
      } else if (state !== "drop" && t >= until) {
        next();
      }

      // Poz
      if (y > 0.02) setPose("jump");
      else if (state === "walk") setPose("run");
      else if (state === "look") setPose("look");
      else if (state === "scratch") setPose("scratch");
      else setPose("idle");
      place();
    };

    let raf = 0, running = false, visible = true;
    const loop = (now: number) => {
      if (!running) return;
      step(Math.max(0, Math.min(0.05, (now - last) / 1000)));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      const should = visible && !document.hidden && motion();
      if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
      if (!should && running) { running = false; cancelAnimationFrame(raf); }
      if (!motion()) { x = 0.5; y = 0; vy = 0; face = 1; turn = 1; squash = 0; state = "idle"; setPose("idle"); place(); }
    };

    // Açılış: davetiye (3B) oynadıysa Dino gökten düşer; piksel açılışta CSS düşüşü zaten oynar.
    const begin = () => {
      if (state !== "wait" || root.dataset.intro === "play") return;
      if (root.dataset.reveal && motion()) {
        state = "drop";
        y = 6; vy = 0;
        x = 0.5;
        setPose("jump");
        until = t + 0.85; // sahne katmanları önce gelir
      } else {
        state = "idle";
        until = t + 1.5;
      }
    };

    // Etkileşim
    const isCheer = (e: Event) => !!(e.target as Element | null)?.closest?.("[data-dino-cheer]");
    const onOver = (e: Event) => { if (isCheer(e)) cheer = true; };
    const onOut = (e: Event) => { if (isCheer(e)) { cheer = false; if (state === "hop") { state = "idle"; until = t + 1.2; } } };
    const onClick = () => { if (state !== "drop" && state !== "wait") { jump(1.1); if (state !== "walk") { state = "look"; until = t + 2; } } };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onOver);
    document.addEventListener("focusout", onOut);
    body.addEventListener("click", onClick);
    const parallax = hero.querySelector<HTMLElement>(".parallax");
    const scrollObs = new MutationObserver(() => {
      const s = parallax?.dataset.scrolling === "true";
      if (s !== scrolling) {
        scrolling = s;
        if (!s && state === "walk" && gait === "run" && !cheer) { state = "idle"; until = t + 0.8; }
      }
    });
    if (parallax) scrollObs.observe(parallax, { attributes: true, attributeFilter: ["data-scrolling"] });
    const rootObs = new MutationObserver(() => { begin(); sync(); });
    rootObs.observe(root, { attributes: true, attributeFilter: ["data-intro", "data-motion", "data-reveal"] });
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); });
    io.observe(hero);
    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    const onResize = () => { const [a, b] = range(); x = Math.min(b, Math.max(a, x)); target = Math.min(b, Math.max(a, target)); place(); };
    window.addEventListener("resize", onResize);

    el.dataset.live = "true";
    setGait("walk");
    setPose("idle");
    place();
    begin();
    sync();

    return () => {
      running = false; cancelAnimationFrame(raf);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onOver);
      document.removeEventListener("focusout", onOut);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      body.removeEventListener("click", onClick);
      scrollObs.disconnect(); rootObs.disconnect(); io.disconnect();
      delete el.dataset.live;
    };
  }, []);

  return (
    <div ref={ref} className="hero__dino hero-dino" data-pose="idle">
      <div className="hero-dino__body">
        {POSES.map((p) => <Dino key={p} pose={p} size={168} label={p === "idle" ? "Dino" : ""} />)}
      </div>
      <span className="hero__shadow" aria-hidden="true" />
      <span className="hero-dino__dust" aria-hidden="true"><i /><i /><i /><i /></span>
    </div>
  );
}
