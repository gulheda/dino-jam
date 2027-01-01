"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dino } from "../ui/Dino";

type Pose = "idle" | "run" | "jump" | "look";
const POSES: Pose[] = ["idle", "run", "jump", "look"];

/** Dino'nun konduğu yerler (DOM sırasıyla). Ana sayfa: şerit, bölüm haritası, dünya kartları, SSS, altbilgi. */
const HOME_STOPS = ".ticker__label, #worlds-title, .worlds__path > .world, #takvim-baslik, #sss-baslik, .footer .eyebrow";
/** Diğer sayfalar: başlıklar. Her sayfada son durak sayfanın dibidir. */
const PAGE_STOPS = "main h1, main h2, footer .eyebrow";
/** Sayfa değişince Dino kaldığı ekran konumundan yeni sayfaya zıplar (kök yerleşimde yaşar). */
let carry: { x: number; vy: number } | null = null;
/** Kaydırınca sırayla beliren öğeler. */
const REVEAL = ".ticker, .worlds .eyebrow, .worlds .section-title, .worlds__path > .world, .faq .eyebrow, .faq .section-title, .faq__item, .footer__grid > *";

/**
 * Sayfa aşağı kaydırıldıkça bölümler arasında gezen Dino; her sayfada, sayfanın dibine kadar (ana sayfada hero'dan sonra).
 * Konumu tamamen kaydırmaya bağlıdır: her durağın bir "kaydırma anahtarı" vardır (öğe okuma çizgisine
 * geldiğinde scrollY); iki durak arasında önce bekler, sonra yay çizerek bir sonrakine zıplar. Yukarı
 * kaydırınca geri gider. Konduğu öğe hafifçe sarsılıp parlar; aktif dünyada sevinir.
 * Ayrıca bölümler kaydırınca sırayla belirir. Hareket kapalıysa Dino görünmez, içerik hep görünür.
 */
export function ScrollDino() {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  // Yükleme ekranı bitince duraklar yeniden kurulur (asıl sayfa gelmeden hedef seçilmesin)
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    const el = ref.current;
    const page = document.body;
    if (!el) return;
    const landing = document.querySelector<HTMLElement>(".landing");
    // Tam sayfa yüklemesinde (çıkış, yenileme) de kaldığı yerden devam etsin
    if (!carry) { try { carry = JSON.parse(sessionStorage.getItem("dinoCarry") ?? "null"); } catch { carry = null; } }
    sessionStorage.removeItem("dinoCarry");
    // Başka sayfadan gelindiyse ana sayfada önce hero başlığına konar (gökyüzünde asılı kalmasın)
    const carried = !!carry;
    const STOPS = landing ? (carried ? "#hero-title, " : "") + HOME_STOPS : PAGE_STOPS;
    const root = document.documentElement;
    const loading = !!document.querySelector(".page-loading");
    const loadMo = new MutationObserver(() => { if (!document.querySelector(".page-loading")) { loadMo.disconnect(); setLoaded((n) => n + 1); } });
    if (loading) loadMo.observe(document.body, { childList: true, subtree: true });
    const body = el.querySelector<HTMLElement>(".scroll-dino__body")!;
    const motion = () => root.dataset.motion === "on";

    // ── Sırayla belirme ────────────────────────────────
    const revealEls = landing ? [...landing.querySelectorAll<HTMLElement>(REVEAL)] : [];
    revealEls.forEach((r) => {
      const sib = r.parentElement ? [...r.parentElement.children].indexOf(r) : 0;
      r.style.setProperty("--reveal-i", String(Math.min(sib, 8)));
      r.dataset.reveal = "";
    });
    if (landing) landing.dataset.revealReady = "";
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
    type Stop = { el: HTMLElement | null; x: number; y: number; key: number; active: boolean };
    let stops: Stop[] = [];
    // Sayfaya göre konum: offset zinciri (belirme animasyonunun transform'u ölçümü bozmasın)
    const pos = (n: HTMLElement) => {
      let px = 0, py = 0;
      for (let c: HTMLElement | null = n; c && c !== page; c = c.offsetParent as HTMLElement | null) { px += c.offsetLeft; py += c.offsetTop; }
      return { px, py };
    };
    const measure = () => {
      if (loading) {
        // Yükleme ekranında ortadaki koşan Dino'nun yanına zıplar; asıl sayfa gelince duraklar yeniden kurulur
        const pl = document.querySelector<HTMLElement>(".page-loading");
        const r = pl?.getBoundingClientRect(), p0 = page.getBoundingClientRect();
        stops = r ? [{ el: null, x: Math.min(r.left - p0.left + r.width / 2 + 64, page.clientWidth - 30), y: r.top - p0.top + r.height / 2 + 28, key: -Infinity, active: false }] : [];
        return;
      }
      const top = page.getBoundingClientRect().top + window.scrollY;
      const vh = window.innerHeight;
      let prev = -Infinity;
      const found = [...page.querySelectorAll<HTMLElement>(STOPS)].filter((s) => s.offsetParent && !s.closest(".splash, [hidden]"));
      const pr = page.getBoundingClientRect();
      stops = found.map((s) => {
        // Hero başlığı transform ile ortalanıyor: offset zinciri bunu görmez, ekrandaki kutusu esas
        const hr = s.id === "hero-title" ? s.getBoundingClientRect() : null;
        const { px, py } = hr ? { px: hr.left - pr.left, py: hr.top - pr.top } : pos(s);
        const card = s.classList.contains("world");
        const side = (!landing || s.id === "hero-title") && !card;
        let x = card ? px + s.offsetWidth / 2 : px + Math.min(s.offsetWidth - 30, 70);
        let onTop = !side;
        if (side) {
          // Diğer sayfalar: başlık yazısının hemen sağına kon (üstteki küçük etiketi kapatmasın)
          const r = document.createRange(); r.selectNodeContents(s);
          const textEnd = px + (r.getBoundingClientRect().right - s.getBoundingClientRect().left);
          x = hr ? textEnd + 44 : Math.min(textEnd + 40, px + s.offsetWidth - 30);
          // Hero başlığının yanına sığmıyorsa (dar ekran) başlığın üstüne, son harfin üzerine konar
          if (hr && x > page.clientWidth - 30) { x = textEnd - 30; onTop = true; }
        }
        x = Math.min(x, page.clientWidth - 30); // dar ekranda sağdan taşmasın
        // Diğer sayfalarda başlığın yanında, yazının taban çizgisinde durur
        const y = onTop ? py : py + s.offsetHeight;
        // Aynı satırdaki kartlar sırayla gelsin: her durak en az 110 px kaydırma sonra
        const key = Math.max(y + top - vh * 0.6, prev + 110);
        prev = key;
        return { el: s as HTMLElement | null, x, y, key, active: card && s.classList.contains("hud-card--active") };
      });
      // Son durak: sayfanın dibi (alt orta; sağ altta rehber Dino durur); en aşağı kaydırınca Dino da en aşağıda
      const bottom = root.scrollHeight - 8;
      if (!stops.length || bottom - stops[stops.length - 1]!.y > 80) {
        stops.push({ el: null, x: page.clientWidth / 2, y: bottom, key: Math.max(bottom - vh, prev + 110), active: false });
      }
      const maxS = Math.max(0, root.scrollHeight - vh);
      if (!landing) {
        // Diğer sayfalar: konum kaydırma oranına bağlı; en üstte ilk başlıkta, en altta sayfanın dibinde
        stops.sort((p, q) => p.y - q.y);
        const y0 = stops[0]!.y, span = stops[stops.length - 1]!.y - y0;
        stops.forEach((st, i) => { st.key = maxS < 1 ? (i === 0 ? 0 : Infinity) : span > 0 ? (maxS * (st.y - y0)) / span : 0; });
        return;
      }
      // Kısa sayfada son duraklar en fazla kaydırmanın ötesinde kalmasın: anahtarları sığdır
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
    // Ana sayfada Dino hero'dan sonra her zamanki gibi yukarıdan girer; diğer sayfalarda eski konumundan zıplar
    let from = carry; carry = null;
    const want = () => {
      const S = window.scrollY;
      let i = -1;
      for (let k = 0; k < stops.length; k++) if (stops[k]!.key <= S) i = k;
      return i;
    };
    const LEAD = -99; // tıklanan bağlantı
    let lead: { x: number; y: number } | null = null;
    const spot = (i: number) => {
      if (i === LEAD && lead) return lead;
      const first = stops[0];
      if (i < 0 || !stops[i]) {
        if (from) return { x: from.x, y: from.vy + window.scrollY };
        return first ? { x: first.x + ENTRY.dx, y: first.y + ENTRY.dy } : { x: 0, y: 0 };
      }
      return { x: stops[i]!.x, y: stops[i]!.y };
    };
    let cur = -1; // üzerinde durduğu durak (-1: sahnede değil)
    let hop: { from: { x: number; y: number }; to: number; t: number; dur: number; prep: number; bx?: number; by?: number } | null = null;
    let rest = 0; // konduktan sonraki kısa bekleme
    let cheerT = 0;

    const step = (dt: number) => {
      t += dt;
      if (!stops.length && !from) return;
      if (!init) { const p0 = spot(cur); x = p0.x; y = p0.y; init = true; }
      const goal = want();
      squash = Math.max(0, squash - dt * 4);
      rest = Math.max(0, rest - dt);

      if (!hop && !lead && rest <= 0 && goal !== cur) {
        // Hızlı kaydırmada aradaki durakları atlar, doğrudan hedefe zıplar (geride kalmasın)
        const far = Math.abs(goal - cur) > 2;
        const next = far ? goal : cur + Math.sign(goal - cur);
        const a = spot(cur), b = spot(next);
        if (Math.hypot(b.x - x, b.y - y) < 12) { cur = next; from = null; } // zaten orada (yenileme): yerinde zıplamasın
        else {
          const dist = Math.hypot(b.x - a.x, b.y - a.y);
          // Başka sayfadan gelirken (cur < 0) çömelmeden hemen zıplar: takip gecikmesiz görünsün
          hop = { from: { x, y }, to: next, t: 0, prep: far || cur < 0 ? 0.03 : 0.14, dur: far ? Math.min(0.75, 0.4 + dist / 2400) : cur < 0 ? Math.min(0.5, 0.3 + dist / 2000) : Math.min(0.95, Math.max(0.5, 0.45 + dist / 1400)) };
          if (b.x - a.x) face = b.x > a.x ? 1 : -1;
          landedOn = null;
        }
      }

      let air = false;
      if (hop) {
        hop.t += dt;
        const b = spot(hop.to);
        // Hedef zıplarken yer değiştirdiyse (sayfa içeriği yükleme ekranından sonra geldi) ışınlanmasın:
        // ilerleme korunur, başlangıç noktası Dino şu an nerdeyse oradan devam edecek şekilde kaydırılır
        if (hop.bx !== undefined && hop.by !== undefined && hop.t > hop.prep && (b.x !== hop.bx || b.y !== hop.by)) {
          const f = Math.min(1, (hop.t - hop.prep) / hop.dur);
          const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
          const moved = Math.hypot(b.x - hop.bx, b.y - hop.by);
          if (moved > 40) {
            // büyük kayma (asıl sayfa geldi): olduğu yerden, mesafeye göre yeni süreyle baştan zıpla
            hop.from = { x, y }; hop.t = hop.prep; hop.dur = Math.max(0.4, Math.min(0.8, 0.4 + Math.hypot(b.x - x, b.y - y) / 1400));
          } else if (e < 0.98) {
            const arc = (50 + Math.min(150, Math.abs(b.y - hop.from.y) * 0.2)) * Math.sin(f * Math.PI);
            hop.from = { x: (x - b.x * e) / (1 - e), y: (y + arc - b.y * e) / (1 - e) };
          }
        }
        hop.bx = b.x; hop.by = b.y;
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
            if (cur >= 0) { from = null; squash = 1; landedOn = stops[cur]!.el; if (landedOn) bump(landedOn); }
          }
        }
      } else {
        // durakta: yerleşim değişirse (yeniden ölçüm) yumuşakça izle
        const p = spot(cur);
        x += (p.x - x) * Math.min(1, dt * 6);
        y += (p.y - y) * Math.min(1, dt * 6);
      }
      const visTarget = cur >= 0 || (hop && hop.to >= 0) || from || lead ? 1 : 0;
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
      el.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size - cheer - window.scrollY).toFixed(1)}px, 0)`;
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
      const should = motion() && !document.hidden && (pastHero || carried);
      el.hidden = !motion();
      if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
      if (!should && running) { running = false; cancelAnimationFrame(raf); if (!pastHero) el.style.opacity = "0"; } // fixed: hero'da ekranda asılı kalmasın
    };
    const heroIo = new IntersectionObserver(([e]) => { pastHero = !e || e.intersectionRatio < 0.6; sync(); }, { threshold: [0, 0.6, 1] });
    if (hero) heroIo.observe(hero);
    if (from) shown = 1; else el.style.opacity = "0";

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(page);
    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    const mo = new MutationObserver(() => sync());
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    if (landing) landing.dataset.scrollDino = "";
    el.dataset.pose = "idle";
    sync();

    // Bağlantıya tıklanınca Dino beklemeden ona zıplar; yeni sayfa gelince oradan devam eder (takip eder gibi)
    let leadTimer = 0;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.target || a.origin !== location.origin || a.pathname === location.pathname || !running || shown < 0.5) return;
      const r = a.getBoundingClientRect();
      lead = { x: r.left + r.width / 2, y: r.bottom + window.scrollY };
      face = lead.x >= x ? 1 : -1;
      hop = { from: { x, y }, to: LEAD, t: 0, prep: 0.02, dur: 0.32 };
      landedOn = null;
      clearTimeout(leadTimer);
      // Geçiş olmazsa (iptal, indirme) kaldığı yerden duraklarına döner
      leadTimer = window.setTimeout(() => { from = { x, vy: y - window.scrollY }; lead = null; hop = null; cur = -1; }, 4000);
    };
    document.addEventListener("click", onClick, true);
    const saveCarry = () => { if (shown > 0.5 && motion()) sessionStorage.setItem("dinoCarry", JSON.stringify({ x, vy: y - window.scrollY })); };
    window.addEventListener("pagehide", saveCarry);

    return () => {
      if (shown > 0.5 && motion()) carry = { x, vy: y - window.scrollY };
      running = false; cancelAnimationFrame(raf); clearTimeout(leadTimer);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pagehide", saveCarry);
      window.removeEventListener("scroll", revealRest);
      io.disconnect(); heroIo.disconnect(); ro.disconnect(); mo.disconnect(); loadMo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (landing) { delete landing.dataset.scrollDino; delete landing.dataset.revealReady; }
    };
  }, [pathname, loaded]);

  return (
    <div ref={ref} className="scroll-dino" aria-hidden="true">
      <div className="scroll-dino__body">
        {POSES.map((p) => <Dino key={p} pose={p} size={56} label="" />)}
      </div>
      <span className="hero-dino__dust"><i /><i /><i /><i /></span>
    </div>
  );
}
