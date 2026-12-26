"use client";

import { useEffect, useRef } from "react";
import { DINO_BODY, DINO_LEGS } from "../ui/Dino";

/** Toplam süre (ms): mühür çatlar → kapak açılır → kart yükselir → kamera kartın içine dalar. */
export const INVITE_MS = 7200;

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

/** Kâğıt / keten lifi: açık-koyu gri gürültü; renk malzemeden gelir (map ile çarpılır). */
function fiberCanvas(size: number, seed: number, strands: number, base = 228) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = base + (r() - 0.5) * 22;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < strands; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI, l = 6 + r() * 26;
    g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.14)";
    g.lineWidth = 0.6 + r();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  return c;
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

type Palette = { ink: string; paper: string; gold: string; muted: string; display: string; hud: string; body: string };

/**
 * Davetiye kartı. mode "color": renkli yüz; "metal": varak (altın) maskesi, beyaz = metal.
 * 3:2 oranlı; tüm ölçüler W'ye göre.
 */
function drawCard(g: CanvasRenderingContext2D, W: number, H: number, p: Palette, title: string, mode: "color" | "metal") {
  const metal = mode === "metal";
  const gold = metal ? "#fff" : p.gold;
  if (metal) {
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
  } else {
    // Kâğıt lifi × kâğıt rengi
    g.drawImage(fiberCanvas(512, 7, 1400, 236), 0, 0, W, H);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = p.paper;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
  }

  // Çift çerçeve + köşe pikselleri
  const m = W * 0.04;
  g.strokeStyle = gold;
  g.lineWidth = W * 0.004;
  g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.lineWidth = W * 0.0016;
  g.strokeRect(m * 1.45, m * 1.45, W - 2.9 * m, H - 2.9 * m);
  g.fillStyle = gold;
  const q = W * 0.012;
  for (const [cx, cy] of [[m, m], [W - m, m], [m, H - m], [W - m, H - m]] as const) {
    g.fillRect(cx - q, cy - q, q * 2, q * 2);
    g.fillRect(cx - q * 2.2, cy - q * 0.4, q * 4.4, q * 0.8);
    g.fillRect(cx - q * 0.4, cy - q * 2.2, q * 0.8, q * 4.4);
  }

  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const cx = W / 2;

  // Üst: Dino (varak)
  const px = W * 0.0062;
  drawDino(g, cx - 12 * px, H * 0.12, px, gold, metal ? null : p.paper);

  g.fillStyle = metal ? "#000" : p.muted;
  g.font = `${Math.round(W * 0.017)}px ${p.hud}`;
  g.fillText("BALIKESİR ÜNİVERSİTESİ  ·  DAVETLİSİN", cx, H * 0.43);

  // Başlık (varak)
  g.fillStyle = gold;
  let size = W * 0.1;
  g.font = `700 ${Math.round(size)}px ${p.display}`;
  while (g.measureText(title).width > W * 0.78 && size > 20) { size *= 0.92; g.font = `700 ${Math.round(size)}px ${p.display}`; }
  g.fillText(title, cx, H * 0.6);

  g.fillStyle = metal ? "#000" : p.ink;
  g.font = `${Math.round(W * 0.024)}px ${p.body}`;
  g.fillText("Oyun Geliştirme Kampı ve Game Jam", cx, H * 0.69);

  // Ayraç
  g.fillStyle = gold;
  g.fillRect(cx - W * 0.12, H * 0.745, W * 0.24, W * 0.002);
  g.fillRect(cx - q * 0.5, H * 0.745 - q * 0.5 + W * 0.001, q, q);

  g.fillStyle = metal ? "#000" : p.ink;
  g.font = `${Math.round(W * 0.016)}px ${p.hud}`;
  g.fillText("KAMPÜSE GİRMEK İÇİN  ▶  PRESS START", cx, H * 0.83);
}

/** Mum mühür kabartması: halka + Dino silueti. Beyaz = yüksek (bumpMap). */
function sealBumpCanvas() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#777";
  g.fillRect(0, 0, S, S);
  const r = rng(11);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},0.05)`; g.fillRect(r() * S, r() * S, 3, 3); }
  // Ezilmiş merkez çukuru
  const grd = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.36);
  grd.addColorStop(0, "#4a4a4a");
  grd.addColorStop(0.9, "#555");
  grd.addColorStop(1, "#888");
  g.fillStyle = grd;
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.36, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#d8d8d8"; g.lineWidth = S * 0.018;
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.33, 0, Math.PI * 2); g.stroke();
  // Halkadaki noktalar
  g.fillStyle = "#cfcfcf";
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.fillRect(S / 2 + Math.cos(a) * S * 0.3 - 4, S / 2 + Math.sin(a) * S * 0.3 - 4, 8, 8);
  }
  const px = S * 0.019;
  drawDino(g, S / 2 - 12 * px, S / 2 - 14 * px, px, "#f2f2f2", "#555");
  return c;
}

/**
 * SCR-01 3B davetiye açılışı (Three.js). Masadaki lacivert zarfın Dino damgalı mum mührü çatlar,
 * kapak açılır, varak yaldızlı kart yükselir, kameraya döner; kamera kartın içine dalar ve
 * kampüs dünyasına (World3D) geçilir. Renkler CSS tokenlarından okunur.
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

    Promise.all([import("three"), import("three/examples/jsm/environments/RoomEnvironment.js"), document.fonts?.ready]).then(([THREE, { RoomEnvironment }]) => {
      if (disposed || root.dataset.intro !== "play") return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      } catch {
        return; // WebGL yok: piksel açılış kalır
      }
      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const cs = getComputedStyle(canvas);
      const tok = (k: string) => cs.getPropertyValue(`--color-${k}`).trim() || "#888";
      const font = (k: string) => cs.getPropertyValue(`--font-${k}`).trim() || "monospace";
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

      // ── Masa: keten doku ───────────────────────────────
      const linen = fiberCanvas(512, 3, 5200, 200);
      const tableMat = keep(new THREE.MeshStandardMaterial({ color: col("bg-sky"), map: tex(linen, true, 6), bumpMap: tex(linen, false, 6), bumpScale: 0.6, roughness: 0.95 }));
      const table = new THREE.Mesh(keep(new THREE.PlaneGeometry(200, 200)), tableMat);
      table.receiveShadow = true;
      scene.add(table);

      // ── Zarf ───────────────────────────────────────────
      const W = 16, H = 11, hw = W / 2, hh = H / 2;
      const paperFiber = fiberCanvas(512, 5, 2600, 232);
      const envMat = (shade: number) => keep(new THREE.MeshStandardMaterial({
        color: col("bg-sky-light").multiplyScalar(shade * 0.62), map: tex(paperFiber, true, 2), bumpMap: tex(paperFiber, false, 2), bumpScale: 0.25, roughness: 0.82, side: THREE.DoubleSide,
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
        g.fillStyle = tok("trophy");
        for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < 256; x += 32) g.fillRect(x + 12, y + 12, 6, 6);
      }
      const linerMat = keep(new THREE.MeshStandardMaterial({ map: tex(liner, true, 3), roughness: 0.6, metalness: 0.2 }));
      shapeMesh([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], envMat(0.92), 0, envelope);
      const linerMesh = shapeMesh([[-hw + 0.35, -hh + 0.35], [hw - 0.35, -hh + 0.35], [hw - 0.35, hh - 0.2], [-hw + 0.35, hh - 0.2]], linerMat, 0.045, envelope);
      linerMesh.castShadow = false;

      // Kart (zarfın içinde)
      const CW = 14.6, CH = CW / 1.5;
      const pal: Palette = { ink: tok("mascot-ink"), paper: tok("paper"), gold: tok("trophy"), muted: tok("trophy-dark"), display: font("display"), hud: font("hud"), body: font("body") };
      const mkCard = (mode: "color" | "metal") => {
        const c = document.createElement("canvas");
        c.width = lowPower ? 1536 : 2048; c.height = Math.round(c.width / 1.5);
        drawCard(c.getContext("2d")!, c.width, c.height, pal, title, mode);
        return c;
      };
      const metalCanvas = mkCard("metal");
      const cardFace = keep(new THREE.MeshPhysicalMaterial({
        map: tex(mkCard("color"), true), metalnessMap: tex(metalCanvas, false), metalness: 1,
        bumpMap: tex(paperFiber, false, 3), bumpScale: 0.15, sheen: 0.4, sheenRoughness: 0.8, sheenColor: col("paper"),
      }));
      // roughnessMap'te beyaz = metal → pürüzsüz olsun diye ters çevrilmiş kopya
      const roughC = document.createElement("canvas");
      roughC.width = metalCanvas.width; roughC.height = metalCanvas.height;
      { const g = roughC.getContext("2d")!; g.filter = "invert(1)"; g.drawImage(metalCanvas, 0, 0); g.filter = "none"; g.globalCompositeOperation = "multiply"; g.fillStyle = "#e0e0e0"; g.fillRect(0, 0, roughC.width, roughC.height); }
      cardFace.roughnessMap = tex(roughC, false);
      cardFace.roughness = 1;
      const cardEdge = keep(new THREE.MeshStandardMaterial({ color: col("paper"), roughness: 0.9 }));
      const card = new THREE.Mesh(keep(new THREE.BoxGeometry(CW, CH, 0.06)), [cardEdge, cardEdge, cardEdge, cardEdge, cardFace, cardEdge]);
      card.castShadow = card.receiveShadow = true;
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
      shapeMesh([[-hw, 0], [hw, 0], [0.7, -6.05], [0, -6.35], [-0.7, -6.05]], envMat(1.06), 0, flapHinge);

      // ── Mum mühür: iki yarım (biri kapakta, biri cepte), çatlak çizgisi zikzak ──
      const R = 1.45;
      const wobble = rng(19);
      const rim = Array.from({ length: 48 }, (_, i) => R * (1 + (wobble() - 0.5) * 0.09 + Math.sin(i * 1.7) * 0.02));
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
        const geo = keep(new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.16, bevelSegments: 5, curveSegments: 24 }));
        return geo;
      };
      const bumpTex = tex(sealBumpCanvas(), false);
      bumpTex.repeat.set(1 / (2 * R), 1 / (2 * R));
      bumpTex.offset.set(0.5, 0.5);
      const waxMat = keep(new THREE.MeshPhysicalMaterial({ color: col("maroon").multiplyScalar(0.5), roughness: 0.46, clearcoat: 0.7, clearcoatRoughness: 0.25, bumpMap: bumpTex, bumpScale: 2.2 }));
      const sealY = -0.55; // zarf koordinatı (kapak ucunun hemen üstü)
      const sealTop = new THREE.Mesh(half(true), waxMat);
      sealTop.position.set(0, sealY - hh, 0.06); // kapak yerel koordinatı
      flapHinge.add(sealTop);
      const sealBottom = new THREE.Mesh(half(false), waxMat);
      sealBottom.position.set(0, sealY, 0.33);
      envelope.add(sealBottom);
      for (const s of [sealTop, sealBottom]) s.castShadow = s.receiveShadow = true;
      // Mum kırıntıları
      const chips = Array.from({ length: 14 }, () => {
        const m = new THREE.Mesh(keep(new THREE.TetrahedronGeometry(0.06 + wobble() * 0.07)), waxMat);
        m.visible = false;
        m.castShadow = true;
        envelope.add(m);
        return { m, vx: (wobble() - 0.5) * 3, vy: (wobble() - 0.5) * 3, vz: 2 + wobble() * 2.5, spin: wobble() * 8 };
      });

      // ── Piksel konfeti (masada + kart çıkınca yağar) ─────
      const confettiCols = ["accent-neon", "accent-cyan", "trophy", "mascot-white", "flag"];
      const confMats = confettiCols.map((k) => keep(new THREE.MeshStandardMaterial({ color: col(k), roughness: 0.5, metalness: k === "trophy" ? 0.8 : 0, emissive: k.startsWith("accent") ? col(k) : new THREE.Color(0), emissiveIntensity: 0.35 })));
      const cube = keep(new THREE.BoxGeometry(0.28, 0.28, 0.06));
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
      const dustMat = keep(new THREE.PointsMaterial({ color: col("paper"), size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }));
      scene.add(new THREE.Points(dustGeo, dustMat));

      // ── Işık: sıcak spot (yumuşak gölge) + soğuk dolgu + arka kenar ──
      const key = new THREE.SpotLight(col("paper"), 900, 120, 0.55, 0.75, 1.6);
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
      const cardGlow = new THREE.PointLight(col("trophy"), 0, 30, 1.5);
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
        cardPivot.position.set(cardHome.x, cardHome.y + slide * 10.6 - rise * (10.6 * 0.6 + CH / 2), cardHome.z + slide * 0.3 + easeOut(seg(t, 4.2, 5.0)) * 8.5); // önce yukarı (z), sonra merkeze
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
        card.getWorldPosition(cardWorld);
        const toCard = ease(seg(t, 4.3, 5.8));
        const dive = ease(seg(t, 5.9, 7.0));
        const cardD = fit(CW * 1.12, CH * 1.12);
        // Zarf çekimi: hafif eğik, yukarıdan
        const ex = lerp(6, 1.2, dolly), ey = lerp(-base * 0.9, -base * 0.42, dolly), ez = lerp(base * 1.6, base * 0.92, dolly);
        camPos.set(ex, ey + slide * 2.5, ez);
        look.set(0, lerp(-1.5, 0.6, dolly) + slide * 2.6, 0);
        // Kart çekimi: tam karşıdan
        tmp.set(cardWorld.x, cardWorld.y - cardD * 0.06, cardWorld.z + lerp(cardD, cardD * 0.18, dive));
        camPos.lerp(tmp, toCard);
        look.lerp(cardWorld, toCard);
        camPos.x += cmx * 2.2 * (1 - dive);
        camPos.y -= cmy * 1.6 * (1 - dive);
        camera.position.copy(camPos);
        camera.lookAt(look);

        // Son: beyaz-ışıklı geçiş (kart parlar), Splash solar
        if (splash) splash.style.opacity = String(1 - seg(t, 6.6, 7.2));
        renderer.render(scene, camera);
        if (t * 1000 >= INVITE_MS) finish();
      };

      splash?.setAttribute("data-intro3d", "on");
      root.dataset.intro3d = "on";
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
