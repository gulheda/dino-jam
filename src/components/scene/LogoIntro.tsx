"use client";

import { useEffect, useRef } from "react";
import { DINO_BODY, DINO_LEGS } from "../ui/Dino";

/** Toplam süre (ms): küpler toplanır → Dino koşar ve zıplar → kamera önden kadraja oturur → ana ekrana erir. */
export const LOGO_MS = 5600;

const clamp01 = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
const smooth = (a: number, b: number, t: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const easeInOut = (t: number) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const easeOutBack = (t: number) => { const x = clamp01(t), c = 1.4; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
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

/** Dünya birimi: 10 CSS pikseli = 1 birim. Son kamerada z=0 düzlemi ekranla birebir örtüşür. */
const PX = 10;

/**
 * Ana ekran başlığının (h1) piksellerini ölçer: her harfin ekrandaki gerçek kutusu Range ile okunur,
 * harf aynı fontla tuvale çizilir ve kare ızgarayla örneklenir. Dönen hücreler CSS piksel merkezleridir.
 */
function sampleTitle(h1: HTMLElement) {
  const node = [...h1.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
  if (!node || !node.textContent) return null;
  const cs = getComputedStyle(h1);
  const fontSize = parseFloat(cs.fontSize);
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const range = document.createRange();
  const glyphs: { ch: string; x: number; y: number; w: number; h: number }[] = [];
  const text = node.textContent;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (!ch.trim()) continue;
    range.setStart(node, i); range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    if (r.width && r.height) glyphs.push({ ch, x: r.left, y: r.top, w: r.width, h: r.height });
  }
  if (!glyphs.length) return null;
  const x0 = Math.floor(Math.min(...glyphs.map((g) => g.x))) - 2, y0 = Math.floor(Math.min(...glyphs.map((g) => g.y))) - 2;
  const x1 = Math.ceil(Math.max(...glyphs.map((g) => g.x + g.w))) + 2, y1 = Math.ceil(Math.max(...glyphs.map((g) => g.y + g.h))) + 2;
  const S = 2; // örnekleme hassasiyeti
  const c = document.createElement("canvas");
  c.width = (x1 - x0) * S; c.height = (y1 - y0) * S;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(S, S);
  g.font = font;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  const ascent = g.measureText(text).fontBoundingBoxAscent || fontSize * 0.8;
  for (const gl of glyphs) g.fillText(gl.ch, gl.x - x0, gl.y - y0 + ascent);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const cell = Math.max(3, fontSize / 15);
  const cells: { x: number; y: number }[] = [];
  for (let y = y0 + cell / 2; y < y1; y += cell) {
    for (let x = x0 + cell / 2; x < x1; x += cell) {
      const px = Math.round((x - x0) * S), py = Math.round((y - y0) * S);
      if (data[(py * c.width + px) * 4 + 3]! > 120) cells.push({ x, y });
    }
  }
  return { cells, cell, color: cs.color, box: { x0, y0, x1, y1 } };
}

/** Ana ekranın ilk görüntüsü (gökyüzü + piksel katmanlar), katmanların gerçek ekran konumlarıyla. */
function drawHeroShot(tok: (k: string) => string, w: number, h: number) {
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
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const k = Math.max(b.w / nw, b.h / nh);
    const sw = b.w / k, sh = b.h / k;
    g.drawImage(img, (nw - sw) / 2, nh - sh, sw, sh, b.x, b.y, b.w, b.h);
  }
  return c;
}

/**
 * SCR-01 açılışı: oyun stüdyosu logo açılışı (Three.js). Uzaydan gelen yüzlerce piksel küp, ana ekran
 * başlığının harflerini kurar; voksel Dino başlığın altından koşup üstünden atlar. Kamera eğik çekimden
 * önden kadraja döner: bu anda küp başlık, ana ekrandaki gerçek başlıkla aynı konum ve boyuttadır, arkada
 * kampüs belirir. Açılış söner ve sayfa olduğu gibi kalır (geçiş fark edilmez).
 * Renkler CSS tokenlarından okunur. WebGL yoksa hiçbir şey yapmaz: Splash'in piksel açılışı oynar.
 */
export function LogoIntro({ onDone }: { onDone: () => void }) {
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
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js"),
      document.fonts?.ready,
      ...imgs.map((i) => i.decode().catch(() => undefined)),
    ]).then(([THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }]) => {
      if (disposed || root.dataset.intro !== "play") return;
      const h1 = document.getElementById("hero-title");
      const title = h1 ? sampleTitle(h1) : null;
      if (!title || !title.cells.length) return; // başlık yoksa piksel açılış kalır
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      } catch {
        return;
      }
      // Ana ekranın katman animasyonları dursun ki arkaya çizilen görüntü son hâliyle aynı olsun
      root.dataset.intro3d = "on";
      splash?.setAttribute("data-intro3d", "on");

      const vw = window.innerWidth, vh = window.innerHeight;
      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
      renderer.setSize(vw, vh, false);
      renderer.toneMapping = THREE.NoToneMapping; // son karede renkler CSS ile birebir
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const cs = getComputedStyle(canvas);
      const tok = (k: string) => cs.getPropertyValue(`--color-${k}`).trim() || "#888";
      const col = (k: string) => new THREE.Color(tok(k));
      const trash: { dispose(): void }[] = [];
      const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
      const R = rng(2027);

      const scene = new THREE.Scene();
      scene.background = col("bg-night");
      const camera = new THREE.PerspectiveCamera(30, vw / vh, 0.5, 2000);
      const tanH = Math.tan(THREE.MathUtils.degToRad(15));
      const D = vh / PX / (2 * tanH); // bu uzaklıktan z=0 düzlemi tam ekran
      const toWorld = (x: number, y: number) => new THREE.Vector3((x - vw / 2) / PX, -(y - vh / 2) / PX, 0);

      // ── Başlık küpleri ─────────────────────────────────
      const cellW = title.cell / PX;
      const depth = cellW * 2.2;
      const N = title.cells.length;
      const cubeGeo = keep(new THREE.BoxGeometry(cellW * 0.94, cellW * 0.94, depth));
      cubeGeo.translate(0, 0, -depth / 2); // ön yüz z=0 düzleminde
      const titleCol = new THREE.Color(title.color);
      const cubeMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.1, emissive: titleCol, emissiveIntensity: 0 }));
      const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, N);
      scene.add(cubes);
      const neon = [col("accent-neon"), col("accent-cyan"), col("trophy"), col("accent-glow")];
      const boxMid = toWorld((title.box.x0 + title.box.x1) / 2, (title.box.y0 + title.box.y1) / 2);
      const boxW = (title.box.x1 - title.box.x0) / PX, boxH = (title.box.y1 - title.box.y0) / PX;
      const parts = title.cells.map((c) => {
        const home = toWorld(c.x, c.y);
        const u = (home.x - (boxMid.x - boxW / 2)) / boxW; // 0..1 soldan sağa
        const dir = new THREE.Vector3(R() - 0.5, R() - 0.5, -0.4 - R()).normalize();
        const from = home.clone().addScaledVector(dir, 60 + R() * 90);
        return {
          home, from, delay: 0.25 + u * 1.15 + R() * 0.35, dur: 0.75 + R() * 0.3,
          spin: new THREE.Euler(R() * 6, R() * 6, R() * 6), tint: neon[Math.floor(R() * neon.length)]!,
        };
      });
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), tmpC = new THREE.Color();

      // ── Voksel Dino: gövde + bacak kareleri ─────────────
      const dinoPx = boxH / 40;
      const dinoGeo = keep(new THREE.BoxGeometry(dinoPx * 0.96, dinoPx * 0.96, dinoPx * 3));
      const dinoMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 }));
      const dinoColor = (ch: string) => (ch === "k" ? col("mascot-ink") : ch === "s" ? col("mascot-shade") : ch === "h" ? new THREE.Color(0xffffff) : col("mascot-white"));
      const voxels = (rows: string[], y0: number) => {
        const cells: { x: number; y: number; ch: string }[] = [];
        rows.forEach((row, r) => [...row].forEach((ch, x) => { if (ch !== ".") cells.push({ x, y: y0 + r, ch }); }));
        const mesh = new THREE.InstancedMesh(dinoGeo, dinoMat, Math.max(1, cells.length));
        cells.forEach((c, i) => {
          m4.makeTranslation((c.x - 12) * dinoPx, -(c.y) * dinoPx, 0);
          mesh.setMatrixAt(i, m4);
          mesh.setColorAt(i, dinoColor(c.ch));
        });
        mesh.count = cells.length;
        return mesh;
      };
      const dino = new THREE.Group();
      dino.add(voxels(DINO_BODY, 0));
      const legs = {
        runA: voxels(DINO_LEGS.runA, DINO_BODY.length),
        runB: voxels(DINO_LEGS.runB, DINO_BODY.length),
        jump: voxels(DINO_LEGS.jump, DINO_BODY.length),
      };
      for (const l of Object.values(legs)) dino.add(l);
      const dinoH = (DINO_BODY.length + 4) * dinoPx;
      scene.add(dino);
      const baseY = boxMid.y - boxH / 2 - 1.2; // başlığın hemen altı (Dino'nun ayak hizası)
      const topY = boxMid.y + boxH / 2 + 0.4;

      // ── Uzay: yıldızlar + ufukta ızgara zemin ───────────
      const starN = lowPower ? 500 : 1200;
      const starPos = new Float32Array(starN * 3);
      for (let i = 0; i < starN; i++) { starPos[i * 3] = (R() - 0.5) * 900; starPos[i * 3 + 1] = (R() - 0.5) * 600; starPos[i * 3 + 2] = -80 - R() * 700; }
      const starGeo = keep(new THREE.BufferGeometry());
      starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
      const starMat = keep(new THREE.PointsMaterial({ color: col("mascot-white"), size: 1.4, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false }));
      scene.add(new THREE.Points(starGeo, starMat));
      const grid = new THREE.GridHelper(900, 90, col("accent-cyan"), col("bg-sky-light"));
      grid.position.set(0, -vh / PX / 2 - 6, -120);
      const gridMats = (Array.isArray(grid.material) ? grid.material : [grid.material]) as InstanceType<typeof THREE.Material>[];
      for (const gm of gridMats) { gm.transparent = true; gm.opacity = 0.35; trash.push(gm); }
      scene.add(grid);

      // ── Kampüs: son kadrajda ekranı tam kaplayan arka plan (ana ekranın görüntüsü) ──
      const BG_Z = -60;
      const bgScale = (D - BG_Z) / D;
      const bgMat = keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(drawHeroShot(tok, vw, vh))), transparent: true, opacity: 0, depthWrite: false }));
      (bgMat.map as InstanceType<typeof THREE.Texture>).colorSpace = THREE.SRGBColorSpace;
      const bg = new THREE.Mesh(keep(new THREE.PlaneGeometry((vw / PX) * bgScale, (vh / PX) * bgScale)), bgMat);
      bg.position.z = BG_Z;
      scene.add(bg);

      // ── Işık ──────────────────────────────────────────
      const hemi = new THREE.HemisphereLight(col("bg-sky-light"), col("bg-night"), 1.2);
      const key = new THREE.DirectionalLight(col("mascot-white"), 2.4);
      key.position.set(-40, 60, 90);
      const rim = new THREE.DirectionalLight(col("accent-cyan"), 1.6);
      rim.position.set(80, -20, -40);
      const sweep = new THREE.PointLight(col("accent-neon"), 0, 120, 1.2);
      scene.add(hemi, key, rim, sweep);

      // ── Son işlem: hafif parıltı (küpler uçarken), sonda kapanır ──
      const composer = new EffectComposer(renderer);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(vw, vh);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(vw, vh), 0.45, 0.35, 0.85);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());

      // ── Zaman çizelgesi ────────────────────────────────
      const RUN0 = 1.5, JUMP0 = 2.55, JUMP1 = 3.25, OFF = 3.9;
      const left = -vw / PX / 2 - dinoH * 1.5, right = vw / PX / 2 + dinoH * 1.5;
      const jumpX0 = boxMid.x - boxW * 0.22, jumpX1 = boxMid.x + boxW * 0.22;
      const finalCam = new THREE.Vector3(0, 0, D);
      const cam = new THREE.Vector3(), look = new THREE.Vector3();
      let t = 0, last = performance.now(), raf = 0, finished = false;
      const finish = () => { if (!finished) { finished = true; done.current(); } };

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.max(0, Math.min(1 / 12, (now - last) / 1000)); // rAF zaman damgası performance.now()'dan önce olabilir
        last = now;
        t += dt;
        (window as unknown as { __logoT?: number }).__logoT = t; // E2E için ilerleme

        // Küpler: uzaydan gelip harflere oturur; inişte neon renkten başlık rengine döner
        const stomp = Math.max(0, 1 - Math.abs(t - JUMP1) / 0.25); // Dino'nun inişinde başlık hafifçe sarsılır
        for (let i = 0; i < N; i++) {
          const pt = parts[i]!;
          const k = clamp01((t - pt.delay) / pt.dur);
          const f = easeOutBack(k);
          p.lerpVectors(pt.from, pt.home, f);
          if (stomp > 0) p.y += Math.sin((pt.home.x - jumpX1) * 0.6 + t * 30) * 0.08 * stomp;
          const r = 1 - easeInOut(k);
          e.set(pt.spin.x * r, pt.spin.y * r, pt.spin.z * r);
          q.setFromEuler(e);
          m4.compose(p, q, sc);
          cubes.setMatrixAt(i, m4);
          const glow = 1 - smooth(0.6, 1, k);
          tmpC.copy(titleCol).lerp(pt.tint, glow).multiplyScalar(1 + glow * 0.5);
          cubes.setColorAt(i, tmpC);
        }
        cubes.instanceMatrix.needsUpdate = true;
        if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;

        // Dino: soldan koşar, başlığın üstünden atlar, sağdan çıkar
        let dx: number, dy = baseY + dinoH, pose: "runA" | "runB" | "jump";
        if (t < JUMP0) { dx = lerp(left, jumpX0, clamp01((t - RUN0) / (JUMP0 - RUN0))); pose = Math.floor(t * 12) % 2 ? "runA" : "runB"; }
        else if (t < JUMP1) {
          const j = (t - JUMP0) / (JUMP1 - JUMP0);
          dx = lerp(jumpX0, jumpX1, j);
          dy = baseY + dinoH + Math.sin(j * Math.PI) * (topY - baseY + dinoH * 0.35);
          pose = "jump";
        } else { dx = lerp(jumpX1, right, clamp01((t - JUMP1) / (OFF - JUMP1))); pose = Math.floor(t * 12) % 2 ? "runA" : "runB"; }
        dino.position.set(dx, dy, depth * 0.2);
        dino.visible = t > RUN0 && t < OFF;
        for (const [k, l] of Object.entries(legs)) l.visible = k === pose;

        // Işık taraması: başlık kurulurken soldan sağa geçer
        const sw = smooth(0.4, 2.6, t);
        sweep.position.set(lerp(boxMid.x - boxW, boxMid.x + boxW, sw), boxMid.y + 6, 14);
        sweep.intensity = Math.sin(sw * Math.PI) * 1800;

        // Kamera: eğik, yavaş dönen çekim → önden tam kadraj (başlık gerçek yerine oturur)
        const settle = easeInOut(clamp01((t - 3.5) / 1.1));
        const orbit = lerp(-0.42, -0.12, easeInOut(clamp01(t / 3.5)));
        const dist = D * lerp(0.62, 0.78, easeInOut(clamp01(t / 3.5)));
        cam.set(boxMid.x + Math.sin(orbit) * dist, boxMid.y - dist * 0.22, Math.cos(orbit) * dist);
        look.set(boxMid.x, boxMid.y, -depth);
        cam.lerp(finalCam, settle);
        look.lerp(new THREE.Vector3(0, 0, 0), settle);
        camera.position.copy(cam);
        camera.lookAt(look);

        // Son: ışıklar söner, küpler başlık rengini düz alır (CSS ile aynı), kampüs belirir, parıltı kapanır
        const flat = smooth(3.9, 4.6, t);
        cubeMat.emissiveIntensity = flat;
        hemi.intensity = 1.2 * (1 - flat); key.intensity = 2.4 * (1 - flat); rim.intensity = 1.6 * (1 - flat);
        bgMat.opacity = smooth(3.8, 4.6, t);
        starMat.opacity = 0.8 * (1 - bgMat.opacity);
        for (const gm of gridMats) gm.opacity = 0.35 * (1 - bgMat.opacity);
        bloom.strength = 0.45 * (1 - flat);
        if (splash) splash.style.opacity = String(1 - smooth(4.75, 5.4, t));

        composer.render();
        if (t * 1000 >= LOGO_MS) finish();
      };

      // İlk kare: shader'lar burada derlenir; saat ilk kareden sonra başlar
      camera.position.set(boxMid.x, boxMid.y, D);
      camera.lookAt(boxMid);
      renderer.compile(scene, camera);
      composer.render();
      last = performance.now();
      raf = requestAnimationFrame(frame);
      // Bekçi: kareler durursa (sekme arka planda) açılış yine biter; yavaş makinede kesmez
      const watchdog = setInterval(() => { if (performance.now() - last > 2500) finish(); }, 1000);
      // Pencere boyutu değişirse başlık başka yere kayar: açılışı bitir
      const onResize = () => finish();
      window.addEventListener("resize", onResize);
      const obs = new MutationObserver(() => { if (root.dataset.intro !== "play") cleanup(); });
      obs.observe(root, { attributes: true, attributeFilter: ["data-intro"] });

      cleanup = () => {
        cancelAnimationFrame(raf);
        clearInterval(watchdog);
        window.removeEventListener("resize", onResize);
        obs.disconnect();
        scene.traverse((o) => { const g = (o as { geometry?: { dispose(): void } }).geometry; g?.dispose(); });
        for (const d of trash) d.dispose();
        composer.dispose();
        renderer.dispose();
        cleanup = () => {};
      };
    }).catch(() => { /* modül yüklenemedi: piksel açılış kalır */ });

    return () => { disposed = true; cleanup(); };
  }, []);

  return <canvas ref={ref} className="intro3d" aria-hidden="true" />;
}
