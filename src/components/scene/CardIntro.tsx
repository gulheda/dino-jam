"use client";

import { useEffect, useRef } from "react";
import { DINO_BODY, DINO_LEGS } from "../ui/Dino";

/** Toplam süre (ms): kart düşer → ışık geçer → kamera kartın penceresine dalar → ana ekrana erir. */
export const CARD_MS = 6200;

const clamp01 = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
const smooth = (a: number, b: number, t: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const ease = (t: number) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DINO_ROWS = [...DINO_BODY, ...DINO_LEGS.stand];
function drawDino(g: CanvasRenderingContext2D, x: number, y: number, px: number, body: string, eye: string) {
  DINO_ROWS.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === ".") return;
    g.fillStyle = ch === "k" ? eye : body;
    g.fillRect(x + c * px, y + r * px, px + 0.5, px + 0.5);
  }));
}

/** Kesik köşeli dikdörtgen yolu (HUD kartları gibi). */
function chamfer(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number) {
  g.beginPath();
  g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath();
}

type Tok = (k: string) => string;
type Font = (k: string) => string;

/**
 * Ana ekranın ilk görüntüsünü (gökyüzü + piksel katmanlar) bir tuvale çizer: katmanların ekrandaki
 * gerçek konumları okunur, böylece kartın penceresi ana ekranla birebir aynı olur ve geçiş fark edilmez.
 */
function drawHeroShot(tok: Tok, w: number, h: number) {
  const scale = 1600 / w;
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = tok("bg-night");
  g.fillRect(0, 0, c.width, c.height);
  const box = (el: Element | null) => { const r = el?.getBoundingClientRect(); return r ? { x: r.left * scale, y: r.top * scale, w: r.width * scale, h: r.height * scale } : null; };
  const sky = box(document.querySelector(".hero .layer--sky"));
  if (sky) {
    const grd = g.createLinearGradient(0, sky.y, 0, sky.y + sky.h);
    grd.addColorStop(0, tok("bg-night")); grd.addColorStop(0.6, tok("bg-sky")); grd.addColorStop(1, tok("bg-sky-light"));
    g.fillStyle = grd;
    g.fillRect(sky.x, sky.y, sky.w, sky.h);
  }
  for (const img of document.querySelectorAll<HTMLImageElement>(".hero .layer--back img, .hero .layer--front img, .hero .layer--floor img")) {
    const b = box(img);
    if (!b || !img.complete || !img.naturalWidth) continue;
    // CSS: object-fit: cover; object-position: center bottom → kaynaktan aynı kırpmayı al
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const k = Math.max(b.w / nw, b.h / nh);
    const sw = b.w / k, sh = b.h / k;
    g.drawImage(img, (nw - sw) / 2, nh - sh, sw, sh, b.x, b.y, b.w, b.h);
  }
  return c;
}

/** Kartın yüzü. mode "color": renkli; "glow": yalnızca neon öğeler (emissiveMap). Pencere boş bırakılır. */
function drawCardFace(g: CanvasRenderingContext2D, W: number, H: number, win: { x: number; y: number; w: number; h: number }, tok: Tok, font: Font, title: string, mode: "color" | "glow") {
  const glow = mode === "glow";
  const u = W / 100; // ölçü birimi
  g.fillStyle = glow ? "#000" : tok("bg-night");
  g.fillRect(0, 0, W, H);
  if (!glow) {
    // ince piksel ızgara
    g.fillStyle = tok("line");
    g.globalAlpha = 0.35;
    for (let x = 0; x < W; x += u * 2) g.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += u * 2) g.fillRect(0, y, W, 1);
    g.globalAlpha = 1;
  }
  // Çerçeve: kesik köşe, neon
  g.lineWidth = u * 0.55;
  g.strokeStyle = tok("accent-cyan");
  chamfer(g, u * 1.6, u * 1.6, W - u * 3.2, H - u * 3.2, u * 3);
  g.stroke();
  g.lineWidth = u * 0.18;
  g.strokeStyle = glow ? tok("accent-cyan") : tok("line");
  chamfer(g, u * 2.6, u * 2.6, W - u * 5.2, H - u * 5.2, u * 2.4);
  g.stroke();

  // Üst şerit: Dino + başlık + kart türü
  const top = win.y;
  const px = u * 0.28;
  if (!glow) drawDino(g, u * 4.2, top * 0.5 - 12 * px, px, tok("mascot-white"), tok("mascot-ink"));
  else drawDino(g, u * 4.2, top * 0.5 - 12 * px, px, tok("accent-glow"), "#000");
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillStyle = glow ? "#000" : tok("mascot-white");
  let size = u * 5;
  g.font = `700 ${size}px ${font("display")}`;
  while (g.measureText(title).width > W * 0.52 && size > 10) { size *= 0.92; g.font = `700 ${size}px ${font("display")}`; }
  g.fillText(title, u * 12.5, top * 0.5);
  g.textAlign = "right";
  g.font = `${u * 1.7}px ${font("hud")}`;
  g.fillStyle = tok("accent-neon");
  g.fillText("OYUNCU GİRİŞ KARTI", W - u * 5, top * 0.5 - u * 1.3);
  g.fillStyle = glow ? "#000" : tok("text-muted");
  g.fillText("SEZON 2027 · LV. 01", W - u * 5, top * 0.5 + u * 1.5);

  // Pencere çerçevesi + köşe parantezleri
  g.lineWidth = u * 0.3;
  g.strokeStyle = tok("accent-cyan");
  g.strokeRect(win.x - u * 0.4, win.y - u * 0.4, win.w + u * 0.8, win.h + u * 0.8);
  g.fillStyle = tok("accent-neon");
  const k = u * 2.2, t2 = u * 0.5;
  for (const [cx, cy, sx, sy] of [[win.x, win.y, 1, 1], [win.x + win.w, win.y, -1, 1], [win.x, win.y + win.h, 1, -1], [win.x + win.w, win.y + win.h, -1, -1]] as const) {
    const ox = cx - sx * u * 1.1, oy = cy - sy * u * 1.1;
    g.fillRect(sx > 0 ? ox : ox - k, sy > 0 ? oy : oy - t2, k, t2);
    g.fillRect(sx > 0 ? ox : ox - t2, sy > 0 ? oy : oy - k, t2, k);
  }

  // Alt şerit: açıklama + numara + barkod + PRESS START
  const by = win.y + win.h + (H - win.y - win.h) / 2;
  g.textAlign = "left";
  g.font = `${u * 1.5}px ${font("hud")}`;
  g.fillStyle = glow ? "#000" : tok("text-muted");
  g.fillText("BAÜN · OYUN GELİŞTİRME KAMPI + GAME JAM", u * 5, by - u * 1.3);
  g.fillStyle = glow ? "#000" : tok("accent-cyan");
  g.font = `${u * 1.5}px ${font("hud")}`;
  g.fillText("NO. DJ27-0001", u * 5, by + u * 1.5);
  // barkod
  const r = rng(27);
  g.fillStyle = glow ? "#000" : tok("mascot-white");
  for (let x = W * 0.42; x < W * 0.62; x += u * 0.5) if (r() > 0.35) g.fillRect(x, by - u * 1.8, u * (r() > 0.7 ? 0.45 : 0.22), u * 3.6);
  g.textAlign = "right";
  g.font = `${u * 2.3}px ${font("hud")}`;
  g.fillStyle = tok("accent-neon");
  g.fillText("▶ PRESS START", W - u * 5, by);
}

/** Kartın arkası: büyük piksel Dino ve tekrar eden logo deseni. */
function drawCardBack(g: CanvasRenderingContext2D, W: number, H: number, tok: Tok, font: Font) {
  const u = W / 100;
  g.fillStyle = tok("bg-sky");
  g.fillRect(0, 0, W, H);
  g.font = `${u * 2}px ${font("hud")}`;
  g.fillStyle = tok("bg-sky-light");
  g.globalAlpha = 0.5;
  for (let y = u * 4; y < H; y += u * 5) for (let x = (y / (u * 5)) % 2 ? 0 : u * 8; x < W; x += u * 16) g.fillText("DINO JAM", x, y);
  g.globalAlpha = 1;
  const px = u * 1.1;
  drawDino(g, W / 2 - 12 * px, H / 2 - 12 * px, px, tok("mascot-white"), tok("mascot-ink"));
  g.lineWidth = u * 0.55;
  g.strokeStyle = tok("accent-cyan");
  chamfer(g, u * 1.6, u * 1.6, W - u * 3.2, H - u * 3.2, u * 3);
  g.stroke();
}

/**
 * SCR-01 açılışı: holografik "oyuncu giriş kartı" (Three.js). Kart dönerek masaya düşer, ışık geçtikçe
 * yüzeyi gökkuşağı gibi yanar (iridescence); kamera kartın penceresine dalar. Pencerede ana ekranın
 * ilk görüntüsü birebir çizili olduğundan, pencere ekranı doldurduğunda gerçek ana ekrana fark edilmeden erir.
 * Renkler CSS tokenlarından okunur. WebGL yoksa hiçbir şey yapmaz: Splash'in piksel açılışı oynar.
 */
export function CardIntro({ title, onDone }: { title: string; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const canvas = ref.current;
    const root = document.documentElement;
    if (!canvas || root.dataset.intro !== "play") return;
    const splash = canvas.closest<HTMLElement>(".splash");
    let disposed = false;
    let cleanup = () => {};

    const imgs = [...document.querySelectorAll<HTMLImageElement>(".hero .layer img")];
    Promise.all([
      import("three"),
      import("three/examples/jsm/environments/RoomEnvironment.js"),
      document.fonts?.ready,
      ...imgs.map((i) => i.decode().catch(() => undefined)),
    ]).then(([THREE, { RoomEnvironment }]) => {
      if (disposed || root.dataset.intro !== "play") return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      } catch {
        return;
      }
      // Ana ekranın katman animasyonları dursun ki pencereye çizilen görüntü son hâliyle aynı olsun
      root.dataset.intro3d = "on";
      splash?.setAttribute("data-intro3d", "on");

      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const cs = getComputedStyle(canvas);
      const tok: Tok = (k) => cs.getPropertyValue(`--color-${k}`).trim() || "#888";
      const font: Font = (k) => cs.getPropertyValue(`--font-${k}`).trim() || "monospace";
      const col = (k: string) => new THREE.Color(tok(k));
      const trash: { dispose(): void }[] = [];
      const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
      const aniso = renderer.capabilities.getMaxAnisotropy();
      const tex = (c: HTMLCanvasElement, srgb = true) => {
        const t = keep(new THREE.CanvasTexture(c));
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        return t;
      };
      const R = rng(2027);

      const scene = new THREE.Scene();
      scene.background = col("bg-night");
      const pmrem = keep(new THREE.PMREMGenerator(renderer));
      scene.environment = keep(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
      scene.environmentIntensity = 0.45;
      const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 300);

      // ── Masa: koyu kesim matı (ızgara) ─────────────────
      const mat = document.createElement("canvas");
      mat.width = mat.height = 512;
      {
        const g = mat.getContext("2d")!;
        g.fillStyle = tok("bg-night"); g.fillRect(0, 0, 512, 512);
        g.fillStyle = tok("bg-sky");
        for (let i = 0; i <= 512; i += 32) { g.fillRect(i, 0, 2, 512); g.fillRect(0, i, 512, 2); }
        g.fillStyle = tok("bg-sky-light");
        for (let i = 0; i <= 512; i += 128) { g.fillRect(i, 0, 3, 512); g.fillRect(0, i, 512, 3); }
      }
      const matTex = tex(mat);
      matTex.wrapS = matTex.wrapT = THREE.RepeatWrapping;
      matTex.repeat.set(14, 14);
      const table = new THREE.Mesh(keep(new THREE.PlaneGeometry(220, 220)), keep(new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.75, metalness: 0.1 })));
      table.receiveShadow = true;
      scene.add(table);

      // ── Kart: ölçüler ekran oranına göre (pencere = ekran) ──
      const vw = window.innerWidth, vh = window.innerHeight, aspect = Math.min(2.4, Math.max(0.45, vw / vh));
      const CW = 16, side = 1.05, topBand = aspect < 1 ? 2.6 : 2.2, botBand = aspect < 1 ? 2.3 : 2.0;
      const winW = CW - side * 2, winH = winW / aspect;
      const CH = winH + topBand + botBand;
      const ppu = 1800 / CW; // tuval pikseli / birim
      const faceC = document.createElement("canvas");
      faceC.width = Math.round(CW * ppu); faceC.height = Math.round(CH * ppu);
      const win = { x: side * ppu, y: topBand * ppu, w: winW * ppu, h: winH * ppu };
      drawCardFace(faceC.getContext("2d")!, faceC.width, faceC.height, win, tok, font, title, "color");
      const glowC = document.createElement("canvas");
      glowC.width = faceC.width; glowC.height = faceC.height;
      drawCardFace(glowC.getContext("2d")!, glowC.width, glowC.height, win, tok, font, title, "glow");
      const backC = document.createElement("canvas");
      backC.width = faceC.width; backC.height = faceC.height;
      drawCardBack(backC.getContext("2d")!, backC.width, backC.height, tok, font);

      const faceMat = keep(new THREE.MeshPhysicalMaterial({
        map: tex(faceC), emissiveMap: tex(glowC), emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9,
        roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12,
        iridescence: 0.9, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 720],
      }));
      const backMat = keep(new THREE.MeshPhysicalMaterial({ map: tex(backC), roughness: 0.4, clearcoat: 0.8, iridescence: 0.6, iridescenceIOR: 1.5 }));
      const edgeMat = keep(new THREE.MeshStandardMaterial({ color: col("accent-cyan"), emissive: col("accent-cyan"), emissiveIntensity: 0.6, roughness: 0.4 }));
      const card = new THREE.Group(); // kartın merkezi
      const slab = new THREE.Mesh(keep(new THREE.BoxGeometry(CW, CH, 0.08)), [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, backMat]);
      slab.castShadow = slab.receiveShadow = true;
      card.add(slab);
      // Pencere: ışıktan etkilenmeyen (ana ekranla aynı renk) ana ekran görüntüsü
      const shot = drawHeroShot(tok, vw, vh);
      const winMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(winW, winH)), keep(new THREE.MeshBasicMaterial({ map: tex(shot), toneMapped: false })));
      winMesh.position.set(0, CH / 2 - topBand - winH / 2, 0.041);
      card.add(winMesh);
      scene.add(card);
      const winCenter = new THREE.Vector3();

      // ── Piksel konfeti (masada + kart düşünce sıçrar) ────
      const confCols = ["accent-neon", "accent-cyan", "trophy", "mascot-white", "flag"];
      const confMats = confCols.map((k) => keep(new THREE.MeshStandardMaterial({ color: col(k), emissive: k.startsWith("accent") ? col(k) : new THREE.Color(0), emissiveIntensity: 0.4, roughness: 0.5 })));
      const cube = keep(new THREE.BoxGeometry(0.3, 0.3, 0.3));
      const confetti = Array.from({ length: lowPower ? 36 : 70 }, (_, i) => {
        const m = new THREE.Mesh(cube, confMats[i % confMats.length]!);
        const a = R() * Math.PI * 2, d = 11 + R() * 16;
        const home = new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d * 0.75, 0.15);
        m.position.copy(home);
        m.rotation.z = R() * 6;
        m.castShadow = true;
        scene.add(m);
        return { m, home, vz: 0, hop: 0.4 + R() * 0.8, spin: (R() - 0.5) * 10, delay: d / 40 };
      });

      // ── Toz ─────────────────────────────────────────────
      const dustN = lowPower ? 120 : 260;
      const dustPos = new Float32Array(dustN * 3);
      for (let i = 0; i < dustN; i++) { dustPos[i * 3] = (R() - 0.5) * 40; dustPos[i * 3 + 1] = (R() - 0.5) * 30; dustPos[i * 3 + 2] = 1 + R() * 24; }
      const dustGeo = keep(new THREE.BufferGeometry());
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      scene.add(new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ color: col("paper"), size: 0.07, transparent: true, opacity: 0.5, depthWrite: false }))));

      // ── Işık: tepe spot (yumuşak gölge) + gezen tarama ışığı + neon dolgu ──
      scene.add(new THREE.HemisphereLight(col("bg-sky-light"), col("bg-night"), 0.6));
      const key = new THREE.SpotLight(col("paper"), 600, 140, 0.5, 0.8, 1.5);
      key.position.set(-12, 10, 36);
      key.castShadow = true;
      key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
      key.shadow.radius = 6;
      key.shadow.bias = -0.0004;
      scene.add(key, key.target);
      const sweep = new THREE.PointLight(col("accent-cyan"), 0, 40, 1.4);
      scene.add(sweep);
      const rim = new THREE.DirectionalLight(col("accent-neon"), 0.5);
      rim.position.set(20, 30, 8);
      scene.add(rim);

      // ── Kamera kadrajı ─────────────────────────────────
      const fitDist = (w: number, h: number) => {
        const tn = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        return Math.max(h / (2 * tn), w / (2 * tn * camera.aspect));
      };
      const resize = () => {
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener("resize", resize);

      let mx = 0, my = 0, cmx = 0, cmy = 0;
      const onMove = (e: PointerEvent) => { mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; };
      window.addEventListener("pointermove", onMove);

      // ── Zaman çizelgesi ────────────────────────────────
      const LAND = 1.15;
      const cam = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3();
      let t = 0, last = performance.now(), raf = 0, finished = false;
      const finish = () => { if (!finished) { finished = true; done.current(); } };

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.max(0, Math.min(1 / 12, (now - last) / 1000)); // rAF zaman damgası performance.now()'dan önce olabilir
        last = now;
        t += dt;
        (window as unknown as { __cardT?: number }).__cardT = t; // E2E için ilerleme
        cmx += (mx - cmx) * 0.05; cmy += (my - cmy) * 0.05;

        // Kart: yukarıdan dönerek düşer, masaya konar, küçük sekme
        const fall = clamp01(t / LAND);
        const fe = 1 - (1 - fall) ** 2;
        const bounce = t > LAND ? Math.sin(clamp01((t - LAND) / 0.35) * Math.PI) * 0.35 * (1 - clamp01((t - LAND) / 0.35)) : 0;
        card.position.set(lerp(-6, 0, fe), lerp(4, 0, fe), lerp(26, 0.06, fe) + bounce);
        card.rotation.set(lerp(0.5, 0, fe), lerp(Math.PI * 3, 0, ease(fall)), lerp(-0.6, -0.04, fe) * (1 - smooth(3.0, 4.2, t)));

        // Konfeti: kart konunca dalga halinde sıçrar
        for (const c of confetti) {
          const lt = t - LAND - c.delay;
          if (lt > 0 && lt < 0.6) { c.m.position.z = c.home.z + Math.sin((lt / 0.6) * Math.PI) * c.hop; c.m.rotation.x = lt * c.spin; }
          else { c.m.position.z = c.home.z; c.m.rotation.x = 0; }
        }

        // Tarama ışığı kartın üstünden geçer (holografik parıltı)
        const sw = smooth(1.3, 2.9, t);
        sweep.position.set(lerp(-14, 14, sw), lerp(-6, 6, sw), 4);
        sweep.intensity = Math.sin(sw * Math.PI) * 260;
        faceMat.iridescenceThicknessRange = [180 + Math.sin(t * 0.8) * 60, 720];

        // Toz
        const p = dustGeo.attributes.position as InstanceType<typeof THREE.BufferAttribute>;
        for (let i = 0; i < dustN; i++) { let z = p.getZ(i) - 0.15 * dt; if (z < 0.5) z = 24; p.setZ(i, z); }
        p.needsUpdate = true;

        // Kamera: eğik çekim → kartın tam üstü → pencereye dalış (pencere ekranı tam doldurur)
        card.updateMatrixWorld();
        winMesh.getWorldPosition(winCenter);
        const fitCard = fitDist(CW * 1.25, CH * 1.25);
        const fitWin = fitDist(winW, winH);
        const intro = ease(clamp01(t / 2.6));
        cam.set(lerp(9, 3, intro), lerp(-fitCard * 1.1, -fitCard * 0.55, intro), lerp(fitCard * 1.7, fitCard * 1.05, intro));
        look.set(0, lerp(-1, 0, intro), 0);
        const over = ease(clamp01((t - 2.6) / 1.5));
        const dive = ease(clamp01((t - 4.1) / 1.4));
        cam.lerp(new THREE.Vector3(winCenter.x, winCenter.y, winCenter.z + lerp(fitCard, fitWin, dive)), over);
        look.lerp(winCenter, over);
        const sway = 1 - over;
        cam.x += cmx * 2.5 * sway; cam.y -= cmy * 2 * sway;
        camera.position.copy(cam);
        up.set(0, 1, 0);
        camera.up.copy(up);
        camera.lookAt(look);

        // Ana ekrana erime: pencere ekranı doldurunca Splash solar
        if (splash) splash.style.opacity = String(1 - smooth(5.5, 6.15, t));
        renderer.render(scene, camera);
        if (t * 1000 >= CARD_MS) finish();
      };

      card.position.set(-6, 4, 26);
      camera.position.set(9, -20, 34);
      camera.lookAt(0, -1, 0);
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      last = performance.now();
      raf = requestAnimationFrame(frame);
      // Bekçi: kareler durursa (sekme arka planda) açılış yine biter; yavaş makinede kesmez
      const watchdog = setInterval(() => { if (performance.now() - last > 2500) finish(); }, 1000);
      const obs = new MutationObserver(() => { if (root.dataset.intro !== "play") cleanup(); });
      obs.observe(root, { attributes: true, attributeFilter: ["data-intro"] });

      cleanup = () => {
        cancelAnimationFrame(raf);
        clearInterval(watchdog);
        obs.disconnect();
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onMove);
        scene.traverse((o) => { (o as { geometry?: { dispose(): void } }).geometry?.dispose(); });
        for (const d of trash) d.dispose();
        renderer.dispose();
        cleanup = () => {};
      };
    }).catch(() => { /* modül yüklenemedi: piksel açılış kalır */ });

    return () => { disposed = true; cleanup(); };
  }, [title]);

  return <canvas ref={ref} className="intro3d" aria-hidden="true" />;
}
