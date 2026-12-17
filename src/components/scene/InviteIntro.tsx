"use client";

import { useEffect, useRef } from "react";
import { DINO_BODY, DINO_LEGS } from "../ui/Dino";

/** Toplam süre (ms): rozet kırılır → kapak açılır → kart yükselir → kamera kartın penceresine dalar. */
export const INVITE_MS = 7450;

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3);
const seg = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministik gürültü (dokular her açılışta aynı). */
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

/** Dino sprite satırları (gövde + ayakta bacaklar), piksel kutusu olarak. */
const DINO_ROWS = [...DINO_BODY, ...DINO_LEGS.stand];
function drawDino(g: CanvasRenderingContext2D, x: number, y: number, px: number, color: string, eye: string | null) {
  DINO_ROWS.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === ".") return;
      if (ch === "k") { if (eye) { g.fillStyle = eye; g.fillRect(x + c * px, y + r * px, px, px); } return; }
      g.fillStyle = color;
      g.fillRect(x + c * px, y + r * px, px + 0.5, px + 0.5);
    });
  });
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
  g.fillText("SEZON 2027 · DAVETLİSİN", W - u * 5, top * 0.5 + u * 1.5);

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

/** Kilit rozeti: sekizgen halka + Dino. Siyah zemin, neon çizgiler (emissiveMap). */
function badgeCanvas(neon: string, white: string) {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, S, S);
  g.strokeStyle = neon;
  g.lineWidth = S * 0.022;
  g.beginPath();
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 8 + (i / 8) * Math.PI * 2; const x = S / 2 + Math.cos(a) * S * 0.34, y = S / 2 + Math.sin(a) * S * 0.34; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  g.fillStyle = neon;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.fillRect(S / 2 + Math.cos(a) * S * 0.27 - 5, S / 2 + Math.sin(a) * S * 0.27 - 5, 10, 10); }
  const px = S * 0.017;
  drawDino(g, S / 2 - 12 * px, S / 2 - 13 * px, px, white, "#000");
  return c;
}

/** Zarf yüzeyi: piksel ızgara + devre izleri. mode "glow": yalnızca izler (emissiveMap). */
function circuitCanvas(line: string, neon: string, mode: "color" | "glow") {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const glow = mode === "glow";
  g.fillStyle = glow ? "#000" : "#fff";
  g.fillRect(0, 0, S, S);
  if (!glow) {
    g.fillStyle = line;
    g.globalAlpha = 0.5;
    for (let i = 0; i < S; i += 16) { g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); }
    g.globalAlpha = 1;
  }
  const r = rng(41);
  g.strokeStyle = neon;
  g.fillStyle = neon;
  g.lineWidth = 3;
  for (let k = 0; k < 14; k++) {
    let x = Math.round(r() * 32) * 16, y = Math.round(r() * 32) * 16;
    g.beginPath(); g.moveTo(x, y);
    for (let n = 0; n < 4; n++) {
      if (r() > 0.5) x += (r() > 0.5 ? 1 : -1) * (2 + Math.floor(r() * 5)) * 16; else y += (r() > 0.5 ? 1 : -1) * (2 + Math.floor(r() * 5)) * 16;
      g.lineTo(x, y);
    }
    g.stroke();
    g.fillRect(x - 6, y - 6, 12, 12);
  }
  return c;
}

/**
 * SCR-01 3B davet açılışı (Three.js), oyun dünyasının diliyle: ızgaralı oyun masasında devre desenli
 * neon zarf, piksel Dino kilit rozeti kırılır, kapak açılır, içinden holografik oyuncu kartı yükselir.
 * Kartın penceresinde ana ekranın ilk görüntüsü birebir çizilidir; kamera pencereye dalar ve
 * pencere ekranı doldurduğunda gerçek ana ekrana fark edilmeden geçilir. Renkler CSS tokenlarından okunur.
 * WebGL yoksa hiçbir şey yapmaz: Splash'in piksel açılışı oynar.
 */
export function InviteIntro({ title, onDone }: { title: string; onDone: () => void }) {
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
        return; // WebGL yok: piksel açılış kalır
      }
      // Ana ekranın katman animasyonları dursun ki pencereye çizilen görüntü son hâliyle aynı olsun
      root.dataset.intro3d = "on";
      splash?.setAttribute("data-intro3d", "on");
      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const cs = getComputedStyle(canvas);
      const tok: Tok = (k: string) => cs.getPropertyValue(`--color-${k}`).trim() || "#888";
      const font: Font = (k: string) => cs.getPropertyValue(`--font-${k}`).trim() || "monospace";
      const col = (k: string) => new THREE.Color(tok(k));
      const aniso = renderer.capabilities.getMaxAnisotropy();
      const disposables: { dispose(): void }[] = [];
      const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
      const tex = (c: HTMLCanvasElement, srgb: boolean, repeat = 1) => {
        const t = keep(new THREE.CanvasTexture(c));
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
        return t;
      };

      const scene = new THREE.Scene();
      scene.background = col("bg-night");
      const pmrem = keep(new THREE.PMREMGenerator(renderer));
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      keep(envTex);
      scene.environment = envTex;
      scene.environmentIntensity = 0.32;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);

      // ── Masa: koyu oyun matı (ızgara) ───────────────────
      const matC = document.createElement("canvas");
      matC.width = matC.height = 512;
      {
        const g = matC.getContext("2d")!;
        g.fillStyle = tok("bg-night"); g.fillRect(0, 0, 512, 512);
        g.fillStyle = tok("bg-sky");
        for (let i = 0; i <= 512; i += 32) { g.fillRect(i, 0, 2, 512); g.fillRect(0, i, 512, 2); }
        g.fillStyle = tok("bg-sky-light");
        for (let i = 0; i <= 512; i += 128) { g.fillRect(i, 0, 3, 512); g.fillRect(0, i, 512, 3); }
      }
      const table = new THREE.Mesh(keep(new THREE.PlaneGeometry(220, 220)), keep(new THREE.MeshStandardMaterial({ map: tex(matC, true, 14), roughness: 0.75, metalness: 0.1 })));
      table.receiveShadow = true;
      scene.add(table);

      // ── Zarf ───────────────────────────────────────────
      const vw = window.innerWidth, vh = window.innerHeight, aspect = Math.min(2.4, Math.max(0.45, vw / vh));
      const portrait = aspect < 1;
      const W = portrait ? 11 : 16, H = portrait ? 15 : 11, hw = W / 2, hh = H / 2;
      const circuitMap = tex(circuitCanvas(tok("line"), tok("bg-sky-light"), "color"), true, 2);
      const circuitGlow = tex(circuitCanvas(tok("line"), tok("accent-cyan"), "glow"), true, 2);
      const envMat = (shade: number) => keep(new THREE.MeshPhysicalMaterial({
        color: col("bg-sky").multiplyScalar(shade * 0.55), map: circuitMap, emissiveMap: circuitGlow, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.85,
        roughness: 0.62, metalness: 0.1, clearcoat: 0.25, clearcoatRoughness: 0.45, side: THREE.DoubleSide,
      }));
      const shapeMesh = (pts: [number, number][], m: InstanceType<typeof THREE.Material>, z: number, parent: InstanceType<typeof THREE.Object3D>) => {
        const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const geo = keep(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.03, bevelSegments: 1 }));
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.z = z;
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const envelope = new THREE.Group();
      envelope.rotation.z = -0.06;
      scene.add(envelope);
      // Arka yüz (içi: astar)
      const liner = document.createElement("canvas");
      liner.width = liner.height = 256;
      {
        const g = liner.getContext("2d")!;
        g.fillStyle = tok("bg-night"); g.fillRect(0, 0, 256, 256);
        g.fillStyle = tok("accent-neon");
        for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < 256; x += 32) g.fillRect(x + 12, y + 12, 6, 6);
      }
      const linerMat = keep(new THREE.MeshStandardMaterial({ map: tex(liner, true, 3), roughness: 0.6, metalness: 0.2 }));
      shapeMesh([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], envMat(0.92), 0, envelope);
      const linerMesh = shapeMesh([[-hw + 0.35, -hh + 0.35], [hw - 0.35, -hh + 0.35], [hw - 0.35, hh - 0.2], [-hw + 0.35, hh - 0.2]], linerMat, 0.045, envelope);
      linerMesh.castShadow = false;

      // ── Kart (zarfın içinde): holografik oyuncu kartı; pencere oranı = ekran oranı ──
      const ratio = 0.88 / aspect + 0.26; // CH / CW
      const CW = Math.min(W - 1.4, (H - 0.8) / ratio), CH = CW * ratio;
      const side = CW * 0.06, topBand = CW * 0.14, winW = CW - side * 2, winH = winW / aspect;
      const ppu = (lowPower ? 1400 : 1800) / CW;
      const faceC = document.createElement("canvas");
      faceC.width = Math.round(CW * ppu); faceC.height = Math.round(CH * ppu);
      const win = { x: side * ppu, y: topBand * ppu, w: winW * ppu, h: winH * ppu };
      drawCardFace(faceC.getContext("2d")!, faceC.width, faceC.height, win, tok, font, title, "color");
      const glowC = document.createElement("canvas");
      glowC.width = faceC.width; glowC.height = faceC.height;
      drawCardFace(glowC.getContext("2d")!, glowC.width, glowC.height, win, tok, font, title, "glow");
      const cardFace = keep(new THREE.MeshPhysicalMaterial({
        map: tex(faceC, true), emissiveMap: tex(glowC, true), emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.9,
        roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12,
        iridescence: 0.9, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 720],
      }));
      const cardEdge = keep(new THREE.MeshStandardMaterial({ color: col("accent-cyan"), emissive: col("accent-cyan"), emissiveIntensity: 0.6, roughness: 0.4 }));
      const card = new THREE.Mesh(keep(new THREE.BoxGeometry(CW, CH, 0.06)), [cardEdge, cardEdge, cardEdge, cardEdge, cardFace, cardEdge]);
      card.castShadow = card.receiveShadow = true;
      // Pencere: ışıktan etkilenmeyen ana ekran görüntüsü (gerçek ana ekranla aynı renk)
      const winMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(winW, winH)), keep(new THREE.MeshBasicMaterial({ map: tex(drawHeroShot(tok, vw, vh), true), toneMapped: false })));
      winMesh.position.set(0, CH / 2 - topBand - winH / 2, 0.031);
      card.add(winMesh);
      const cardPivot = new THREE.Group(); // kartın alt kenarı etrafında döner
      envelope.add(cardPivot);
      cardPivot.add(card);
      card.position.y = CH / 2;
      const cardHome = new THREE.Vector3(0, -0.3 - CH / 2, 0.1);

      // Ön cep: yan kanatlar + alt kanat (üstte V açıklık)
      const pocket = new THREE.Group();
      pocket.position.z = 0.16;
      envelope.add(pocket);
      shapeMesh([[-hw, -hh], [-hw, hh], [0.6, 0.1], [0.6, -0.4]], envMat(0.97), 0, pocket);
      shapeMesh([[hw, -hh], [hw, hh], [-0.6, 0.1], [-0.6, -0.4]], envMat(0.97), 0.005, pocket);
      shapeMesh([[-hw, -hh], [hw, -hh], [hw - 0.2, -hh + 0.4], [0.4, 0.6], [-0.4, 0.6], [-hw + 0.2, -hh + 0.4]], envMat(1.02), 0.045, pocket);

      // Üst kapak: üst kenardan menteşeli
      const flapHinge = new THREE.Group();
      flapHinge.position.set(0, hh, 0.26);
      envelope.add(flapHinge);
      const flapD = hh * 1.155;
      shapeMesh([[-hw, 0], [hw, 0], [0.7, -flapD + 0.3], [0, -flapD], [-0.7, -flapD + 0.3]], envMat(1.06), 0, flapHinge);

      // ── Mum mühür: iki yarım (biri kapakta, biri cepte), çatlak çizgisi zikzak ──
      const R = 1.45;
      const wobble = rng(19);
      // Sekizgen rozet kenarı (mum gibi dalgalı değil, keskin)
      const rim = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2 - Math.PI / 8; const sec = Math.PI / 4; const d = ((a % sec) + sec) % sec - sec / 2; return (R * Math.cos(Math.PI / 8)) / Math.cos(d); });
      const crack: [number, number][] = [];
      for (let i = 0; i <= 8; i++) crack.push([-R * 1.1 + (i / 8) * R * 2.2, (i % 2 ? 0.12 : -0.1) + (wobble() - 0.5) * 0.12]);
      const half = (top: boolean) => {
        const s = new THREE.Shape();
        const pts: [number, number][] = [];
        for (let i = 0; i <= 24; i++) {
          const a = top ? (i / 24) * Math.PI : Math.PI + (i / 24) * Math.PI;
          const k = top ? i : i + 24;
          pts.push([Math.cos(a) * rim[k % 48]!, Math.sin(a) * rim[k % 48]!]);
        }
        const line = top ? [...crack].reverse() : crack;
        // yarım dairenin uçlarını çatlak çizgisiyle kapat
        const all = [...pts, ...line.filter(([x]) => Math.abs(x) < R * 0.98)];
        s.moveTo(all[0]![0], all[0]![1]);
        for (const [x, y] of all.slice(1)) s.lineTo(x, y);
        const geo = keep(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 1, curveSegments: 8 }));
        return geo;
      };
      const badgeTex = tex(badgeCanvas(tok("accent-neon"), tok("mascot-white")), true);
      badgeTex.repeat.set(1 / (2 * R), 1 / (2 * R));
      badgeTex.offset.set(0.5, 0.5);
      const waxMat = keep(new THREE.MeshPhysicalMaterial({ color: col("bg-night"), emissiveMap: badgeTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 1.2, roughness: 0.55, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
      const sealY = hh - flapD + 0.3; // zarf koordinatı (kapak ucunun hemen üstü)
      const sealTop = new THREE.Mesh(half(true), waxMat);
      sealTop.position.set(0, sealY - hh, 0.06); // kapak yerel koordinatı
      flapHinge.add(sealTop);
      const sealBottom = new THREE.Mesh(half(false), waxMat);
      sealBottom.position.set(0, sealY, 0.33);
      envelope.add(sealBottom);
      for (const s of [sealTop, sealBottom]) s.castShadow = s.receiveShadow = true;
      // Piksel kırıntıları (rozet kırılınca saçılır)
      const chipMat = keep(new THREE.MeshStandardMaterial({ color: col("accent-neon"), emissive: col("accent-neon"), emissiveIntensity: 0.8 }));
      const chips = Array.from({ length: 14 }, () => {
        const sz = 0.08 + wobble() * 0.1;
        const m = new THREE.Mesh(keep(new THREE.BoxGeometry(sz, sz, sz)), chipMat);
        m.visible = false;
        m.castShadow = true;
        envelope.add(m);
        return { m, vx: (wobble() - 0.5) * 3, vy: (wobble() - 0.5) * 3, vz: 2 + wobble() * 2.5, spin: wobble() * 8 };
      });

      // ── Piksel konfeti (masada + kart çıkınca yağar) ─────
      const confettiCols = ["accent-neon", "accent-cyan", "trophy", "mascot-white", "flag"];
      const confMats = confettiCols.map((k) => keep(new THREE.MeshStandardMaterial({ color: col(k), roughness: 0.5, metalness: k === "trophy" ? 0.8 : 0, emissive: k.startsWith("accent") ? col(k) : new THREE.Color(0), emissiveIntensity: 0.35 })));
      const cube = keep(new THREE.BoxGeometry(0.28, 0.28, 0.28));
      const confetti = Array.from({ length: lowPower ? 40 : 90 }, (_, i) => {
        const m = new THREE.Mesh(cube, confMats[i % confMats.length]!);
        const onTable = i < 26;
        const a = wobble() * Math.PI * 2, d = 10 + wobble() * 14;
        m.position.set(onTable ? Math.cos(a) * d : (wobble() - 0.5) * 30, onTable ? Math.sin(a) * d * 0.8 : (wobble() - 0.5) * 22, onTable ? 0.04 : 30 + wobble() * 20);
        m.rotation.set(onTable ? 0 : wobble() * 6, onTable ? 0 : wobble() * 6, wobble() * 6);
        m.castShadow = true;
        scene.add(m);
        return { m, onTable, fall: 3 + wobble() * 3, spin: (wobble() - 0.5) * 6, drift: (wobble() - 0.5) * 1.2, z0: m.position.z };
      });

      // ── Toz zerrecikleri (ışık huzmesinde) ─────────────
      const dustN = lowPower ? 120 : 260;
      const dustPos = new Float32Array(dustN * 3);
      for (let i = 0; i < dustN; i++) { dustPos[i * 3] = (wobble() - 0.5) * 34; dustPos[i * 3 + 1] = (wobble() - 0.5) * 26; dustPos[i * 3 + 2] = 1 + wobble() * 22; }
      const dustGeo = keep(new THREE.BufferGeometry());
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dustMat = keep(new THREE.PointsMaterial({ color: col("accent-cyan"), size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }));
      scene.add(new THREE.Points(dustGeo, dustMat));

      // ── Işık: sıcak spot (yumuşak gölge) + soğuk dolgu + arka kenar ──
      const key = new THREE.SpotLight(col("paper"), 620, 120, 0.55, 0.75, 1.6);
      key.position.set(-14, 12, 34);
      key.target.position.set(0, 0, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
      key.shadow.radius = 6;
      scene.add(key, key.target);
      const fill = new THREE.HemisphereLight(col("bg-sky-light"), col("bg-night"), 0.55);
      scene.add(fill);
      const rimLight = new THREE.DirectionalLight(col("accent-cyan"), 0.7);
      rimLight.position.set(18, 20, 6);
      scene.add(rimLight);
      const cardGlow = new THREE.PointLight(col("accent-cyan"), 0, 30, 1.5);
      scene.add(cardGlow);

      // ── Kamera kadrajı ──────────────────────────────────
      const fit = (w: number, h: number) => {
        const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        return Math.max(h / (2 * t), w / (2 * t * camera.aspect));
      };
      const resize = () => {
        const w = window.innerWidth, h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener("resize", resize);

      let mx = 0, my = 0, cmx = 0, cmy = 0;
      const onMove = (e: PointerEvent) => { mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; };
      window.addEventListener("pointermove", onMove);

      const look = new THREE.Vector3();
      const camPos = new THREE.Vector3();
      const tmp = new THREE.Vector3();
      const cardWorld = new THREE.Vector3();
      let finished = false;
      let raf = 0;
      let last = performance.now();
      const finish = () => { if (!finished) { finished = true; done.current(); } };

      // Saat ilk çizilen kareden başlar ve kare başına en çok 1/12 sn ilerler:
      // shader derlemesi ya da takılma animasyonu atlatmaz.
      let t = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.max(0, Math.min(1 / 12, (now - last) / 1000)); // rAF zamanı performance.now()'dan önce gelebilir
        last = now;
        t += dt;
        (window as unknown as { __inviteT?: number }).__inviteT = t; // E2E için ilerleme
        cmx += (mx - cmx) * 0.05;
        cmy += (my - cmy) * 0.05;

        // 1) Mühür çatlar (1.5–2.0 sn): küçük sarsıntı, kırıntılar
        const crackT = seg(t, 1.5, 1.9);
        const shake = crackT > 0 && crackT < 1 ? Math.sin(t * 90) * 0.03 * (1 - crackT) : 0;
        sealBottom.position.x = shake;
        sealBottom.rotation.z = crackT * -0.05;
        sealBottom.position.y = sealY - crackT * 0.06;
        for (const c of chips) {
          const ct = t - 1.75;
          c.m.visible = ct > 0 && ct < 2.2;
          if (!c.m.visible) continue;
          c.m.position.set(c.vx * ct, sealY + c.vy * ct * 0.6, Math.max(0.32, 0.45 + c.vz * ct - 4.9 * ct * ct));
          c.m.rotation.set(c.spin * ct, c.spin * ct * 0.7, 0);
        }

        // 2) Kapak açılır (1.9–3.3 sn), hafif geri yaylanma
        const fo = ease(seg(t, 1.9, 3.1));
        const settle = Math.sin(seg(t, 2.9, 3.4) * Math.PI) * 0.06;
        flapHinge.rotation.x = -(fo * Math.PI * 0.97 - settle);

        // 3) Kart kayarak yükselir (3.0–4.6), sonra kameraya döner (4.4–5.6)
        const slide = easeOut(seg(t, 3.0, 4.6));
        const rise = ease(seg(t, 4.5, 5.8));
        // Alt kenar cepte kalırken üst kenar kalkar: kart, açık kapağın üstünden çıkar.
        const tilt = easeOut(seg(t, 2.9, 3.6));
        const D = CH * 1.09;
        cardPivot.position.set(cardHome.x, cardHome.y + slide * D - rise * (D * 0.6 + CH / 2), cardHome.z + slide * 0.3 + easeOut(seg(t, 4.2, 5.0)) * 8.5); // önce yukarı (z), sonra merkeze
        cardPivot.rotation.x = tilt * 0.22 * (1 - rise);
        cardPivot.rotation.z = rise * 0.06;
        // Zarf kart yükselince hafifçe aşağı çekilir
        envelope.position.z = -rise * 0.4;
        envelope.position.y = -rise * 1.6;
        cardGlow.intensity = rise * 40;

        // Konfeti: kart çıkınca yağar
        for (const c of confetti) {
          if (c.onTable) continue;
          const ft = t - 3.6;
          if (ft < 0) { c.m.visible = false; continue; }
          c.m.visible = true;
          c.m.position.z = Math.max(0.05, c.z0 - ft * c.fall * 4);
          c.m.position.x += Math.sin(t * 2 + c.spin) * c.drift * dt;
          if (c.m.position.z > 0.06) { c.m.rotation.x += c.spin * dt; c.m.rotation.y += c.spin * 0.6 * dt; }
          else { c.m.rotation.x = 0; c.m.rotation.y = 0; }
        }

        // Toz yavaşça süzülür
        const p = dustGeo.attributes.position as InstanceType<typeof THREE.BufferAttribute>;
        for (let i = 0; i < dustN; i++) {
          let z = p.getZ(i) + Math.sin(t * 0.7 + i) * 0.004 - 0.006;
          if (z < 0.5) z = 22;
          p.setZ(i, z);
          p.setX(i, p.getX(i) + Math.sin(t * 0.4 + i * 1.3) * 0.004);
        }
        p.needsUpdate = true;

        // ── Kamera: yüksekten zarfa iner → karta yaklaşır → kartın içine dalar ──
        const base = camera.aspect < 1 ? fit(W * 1.12, H * 1.3) : fit(W * 1.35, H * 1.55);
        const dolly = ease(seg(t, 0, 2.2));
        cardPivot.updateMatrixWorld();
        winMesh.getWorldPosition(cardWorld);
        const toCard = ease(seg(t, 4.3, 5.8));
        const dive = ease(seg(t, 5.8, 6.9));
        const cardD = fit(CW * 1.12, CH * 1.12);
        const winD = fit(winW, winH);
        // Zarf çekimi: hafif eğik, yukarıdan
        const ex = lerp(6, 1.2, dolly), ey = lerp(-base * 0.9, -base * 0.42, dolly), ez = lerp(base * 1.6, base * 0.92, dolly);
        camPos.set(ex, ey + slide * 2.5, ez);
        look.set(0, lerp(-1.5, 0.6, dolly) + slide * 2.6, 0);
        // Kart çekimi: tam karşıdan
        tmp.set(cardWorld.x, cardWorld.y - cardD * 0.06 * (1 - dive), cardWorld.z + lerp(cardD, winD, dive));
        camPos.lerp(tmp, toCard);
        look.lerp(cardWorld, toCard);
        camPos.x += cmx * 2.2 * (1 - dive);
        camPos.y -= cmy * 1.6 * (1 - dive);
        camera.position.copy(camPos);
        camera.lookAt(look);

        cardFace.iridescenceThicknessRange = [180 + Math.sin(t * 0.8) * 60, 720];
        // Pencere ekranı doldurunca Splash solar: altında aynı görüntüdeki gerçek ana ekran vardır
        if (splash) splash.style.opacity = String(1 - seg(t, 6.85, 7.4));
        renderer.render(scene, camera);
        if (t * 1000 >= INVITE_MS) finish();
      };

      // İlk kare: shader'lar ve dokular burada derlenip yüklenir; saat sonra başlar.
      cardPivot.position.copy(cardHome);
      camera.position.set(6, -26, 46);
      camera.lookAt(0, -1.5, 0);
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      last = performance.now();
      raf = requestAnimationFrame(frame);
      // Kare gelmiyorsa (sekme arka planda, GPU takıldı) bekletmeden biter
      const watchdog = setInterval(() => { if (performance.now() - last > 2500) finish(); }, 1000);

      const obs = new MutationObserver(() => { if (root.dataset.intro !== "play") cleanup(); });
      obs.observe(root, { attributes: true, attributeFilter: ["data-intro"] });

      cleanup = () => {
        cancelAnimationFrame(raf);
        clearInterval(watchdog);
        obs.disconnect();
        window.removeEventListener("resize", resize);
        window.removeEventListener("pointermove", onMove);
        scene.traverse((o) => { const g = (o as { geometry?: { dispose(): void } }).geometry; g?.dispose(); });
        for (const d of disposables) d.dispose();
        renderer.dispose();
        cleanup = () => {};
      };
    }).catch(() => { /* modül yüklenemedi: piksel açılış kalır */ });

    return () => { disposed = true; cleanup(); };
  }, [title]);

  return <canvas ref={ref} className="intro3d" aria-hidden="true" />;
}
