"use client";

import { useEffect, useRef } from "react";

/** Dünya birimi: 10 CSS pikseli = 1 birim. Kamera dinlenirken z=0 düzlemi tuvalle birebir örtüşür. */
const PX = 10;
/** Katman derinlikleri (birim). Zemin z=0'da sabit kalır; Dino da zeminde olduğu için kaymaz. */
const DEPTH = { back: -60, front: -25, floor: 0 } as const;
/** Pencere renkleri (sanattaki tam değerler, sRGB): sönük ve yanık. */
const DARK = [32, 58, 104], LIT = [[150, 200, 238], [86, 132, 190]];
/** Bayrak kutusu (arka katman, 720×330 sanat pikseli): x0, y0, x1, y1. */
const FLAG = [291, 82, 313, 98];

const rnd = (() => { let s = 27; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

/**
 * Pencere haritası: sanattaki her pencereyi (aynı renkli küçük bağlı bölge) bulur ve ona rastgele bir
 * faz, hız ve tür (sönük/yanık) yazar. Gölgelendirici bunu okuyup pencereleri tek tek yakıp söndürür.
 */
function windowMap(img: HTMLImageElement) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, W, H).data;
  const cls = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = src[i * 4]!, gg = src[i * 4 + 1]!, b = src[i * 4 + 2]!, a = src[i * 4 + 3]!;
    if (a < 250) continue;
    if (r === DARK[0] && gg === DARK[1] && b === DARK[2]) cls[i] = 1;
    else if (LIT.some((l) => l[0] === r && l[1] === gg && l[2] === b)) cls[i] = 2;
  }
  const seen = new Uint8Array(W * H);
  const stack: number[] = [];
  type Comp = { px: number[]; k: number; x0: number; y0: number; x1: number; y1: number };
  const comps: Comp[] = [];
  for (let i = 0; i < W * H; i++) {
    if (!cls[i] || seen[i]) continue;
    const k = cls[i]!, comp: Comp = { px: [], k, x0: W, y0: H, x1: 0, y1: 0 };
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      comp.px.push(j);
      const x = j % W, y = (j / W) | 0;
      comp.x0 = Math.min(comp.x0, x); comp.x1 = Math.max(comp.x1, x); comp.y0 = Math.min(comp.y0, y); comp.y1 = Math.max(comp.y1, y);
      for (const n of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1]) {
        if (n >= 0 && !seen[n] && cls[n] === k) { seen[n] = 1; stack.push(n); }
      }
    }
    if (comp.px.length <= 90 && comp.x1 - comp.x0 <= 12 && comp.y1 - comp.y0 <= 14) comps.push(comp);
  }
  // Yansıma çizgisiyle bölünmüş pencere: kutuları 1 px içinde değen ve birlikte hâlâ pencere boyunda
  // kalan parçalar tek pencere sayılır (birlikte yanar, birlikte söner)
  const parent = comps.map((_, i) => i);
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a]!)));
  for (let a = 0; a < comps.length; a++) {
    for (let b = a + 1; b < comps.length; b++) {
      const A = comps[a]!, B = comps[b]!;
      if (A.x0 > B.x1 + 2 || B.x0 > A.x1 + 2 || A.y0 > B.y1 + 2 || B.y0 > A.y1 + 2) continue;
      if (Math.max(A.x1, B.x1) - Math.min(A.x0, B.x0) > 12 || Math.max(A.y1, B.y1) - Math.min(A.y0, B.y0) > 14) continue;
      parent[find(a)] = find(b);
    }
  }
  const groups = new Map<number, Comp[]>();
  comps.forEach((c, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), c]); });
  const out = g.createImageData(W, H);
  for (const grp of groups.values()) {
    const area = grp.reduce((n, c) => n + c.px.length, 0);
    if (area < 4) continue;
    const phase = Math.floor(rnd() * 255), speed = Math.floor(rnd() * 255);
    // Yanık sayılması: pencerenin çoğu yanık renkteyse
    const litArea = grp.filter((c) => c.k === 2).reduce((n, c) => n + c.px.length, 0);
    const type = litArea * 2 > area ? 255 : 128;
    for (const c of grp) for (const j of c.px) { out.data[j * 4] = phase; out.data[j * 4 + 1] = type; out.data[j * 4 + 2] = speed; out.data[j * 4 + 3] = c.k === 2 ? 255 : 254; }
  }
  g.putImageData(out, 0, 0);
  return c;
}

/**
 * SCR-01 hero dioraması (Three.js). Ana ekranın piksel çizimi değişmeden gerçek 3B derinliğe taşınır:
 * arka (Saat Kulesi, rektörlük), ön (Teknokent, ağaçlar) ve zemin katmanları farklı derinlikte
 * düzlemlerdir. Kamera dinlenirken görüntü CSS'teki çizimle piksel piksel aynıdır. İmleç ve kaydırma
 * kamerayı kaydırır (merceği kaydırarak zemin sabit kalır), katmanlar derinliklerine göre ayrışır.
 * Gece hayatı: pencereler tek tek yanıp söner, bayrak dalgalanır, katmanlar arasında ateş böcekleri
 * uçar, gökte arada bir yıldız kayar. Hareket kapalıysa, WebGL yoksa ya da "sade" düzende hiç çalışmaz:
 * CSS katmanları olduğu gibi görünür.
 */
export function HeroDiorama() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const parallax = canvas?.closest<HTMLElement>(".parallax");
    const root = document.documentElement;
    if (!canvas || !parallax || root.dataset.motion !== "on") return;
    let disposed = false;
    let cleanup = () => {};

    const imgOf = (k: string) => parallax.querySelector<HTMLImageElement>(`.layer--${k} img`);
    const imgs = (["back", "front", "floor"] as const).map((k) => imgOf(k));
    if (imgs.some((i) => !i)) return;

    Promise.all([import("three"), ...imgs.map((i) => i!.decode().catch(() => undefined))]).then(([THREE]) => {
      if (disposed || root.dataset.motion !== "on") return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "high-performance" });
      } catch {
        return;
      }
      parallax.dataset.diorama = "measure"; // CSS katman dönüşümleri kapanır: ölçüm dinlenme hâlinde yapılır
      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const cs = getComputedStyle(canvas);
      const tok = (k: string) => cs.getPropertyValue(`--color-${k}`).trim() || "#888";
      const col = (k: string) => new THREE.Color(tok(k));
      const trash: { dispose(): void }[] = [];
      const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
      const tanH = Math.tan(THREE.MathUtils.degToRad(15));
      const lin = (rgb: number[]) => new THREE.Color().setRGB(rgb[0]! / 255, rgb[1]! / 255, rgb[2]! / 255, THREE.SRGBColorSpace);

      // ── Katman gölgelendiricisi: kırpma (object-fit: cover, alt orta), pencereler, bayrak ──
      const layerMat = (img: HTMLImageElement, withFlag: boolean) => {
        const map = keep(new THREE.Texture(img));
        map.colorSpace = THREE.SRGBColorSpace;
        map.magFilter = map.minFilter = THREE.NearestFilter;
        map.generateMipmaps = false;
        map.needsUpdate = true;
        const ids = keep(new THREE.CanvasTexture(windowMap(img)));
        ids.magFilter = ids.minFilter = THREE.NearestFilter;
        ids.generateMipmaps = false;
        return keep(new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: {
            map: { value: map }, ids: { value: ids }, uTime: { value: 0 }, uOn: { value: 0 },
            texSize: { value: new THREE.Vector2(img.naturalWidth, img.naturalHeight) },
            uvRepeat: { value: new THREE.Vector2(1, 1) }, uvOffset: { value: new THREE.Vector2(0, 0) },
            flag: { value: withFlag ? new THREE.Vector4(...FLAG) : new THREE.Vector4(-1, -1, -1, -1) },
            dark: { value: lin(DARK) }, lit: { value: lin(LIT[0]!) },
          },
          vertexShader: /* glsl */ `
            uniform vec2 uvRepeat, uvOffset;
            varying vec2 vUv;
            void main() { vUv = uv * uvRepeat + uvOffset; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: /* glsl */ `
            uniform sampler2D map, ids;
            uniform float uTime, uOn;
            uniform vec2 texSize;
            uniform vec4 flag;
            uniform vec3 dark, lit;
            varying vec2 vUv;
            void main() {
              vec2 px = vec2(vUv.x * texSize.x, (1.0 - vUv.y) * texSize.y);
              // Bayrak: direkten uzaklaştıkça artan, piksel adımlı dalga
              if (flag.x >= 0.0 && px.x > flag.x + 1.0 && px.x < flag.z && px.y > flag.y - 2.0 && px.y < flag.w + 2.0) {
                float k = (px.x - flag.x) / (flag.z - flag.x);
                px.y += floor(sin(uTime * 5.0 - px.x * 0.55) * 1.6 * k + 0.5);
              }
              vec2 uv = vec2((floor(px.x) + 0.5) / texSize.x, 1.0 - (floor(px.y) + 0.5) / texSize.y);
              vec4 c = texture2D(map, uv);
              vec4 id = texture2D(ids, uv);
              if (id.a > 0.5) {
                float lit0 = step(0.75, id.g);
                float ph = fract(id.r * 7.0 + uTime * (0.012 + id.b * 0.03));
                float flip = step(ph, lit0 > 0.5 ? 0.08 : 0.07) * uOn;
                float on = abs(lit0 - flip);
                bool litPx = id.a > 0.999;
                if (flip > 0.5) c.rgb = on > 0.5 ? (litPx ? c.rgb : lit) : dark;
              }
              gl_FragColor = c;
              #include <colorspace_fragment>
            }`,
        }));
      };
      const layers = (["back", "front", "floor"] as const).map((k, i) => {
        const mat = layerMat(imgs[i]!, k === "back");
        const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), mat);
        mesh.renderOrder = i;
        scene.add(mesh);
        return { k, img: imgs[i]!, mat, mesh, z: DEPTH[k] };
      });

      // ── Ateş böcekleri: katmanlar arasında süzülen parlak pikseller ──
      const flyN = lowPower ? 32 : 70;
      const flyGeo = keep(new THREE.BufferGeometry());
      const flyPos = new Float32Array(flyN * 3), flySeed = new Float32Array(flyN), flyCol = new Float32Array(flyN * 3);
      const flyPalette = [col("accent-neon"), col("trophy"), col("accent-cyan")];
      for (let i = 0; i < flyN; i++) {
        flySeed[i] = rnd();
        const c = flyPalette[i % flyPalette.length]!;
        flyCol[i * 3] = c.r; flyCol[i * 3 + 1] = c.g; flyCol[i * 3 + 2] = c.b;
      }
      flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
      flyGeo.setAttribute("aSeed", new THREE.BufferAttribute(flySeed, 1));
      flyGeo.setAttribute("color", new THREE.BufferAttribute(flyCol, 3));
      const flyMat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
        uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime, uScale;
          varying float vA; varying vec3 vC;
          void main() {
            vec3 p = position;
            p.x += sin(uTime * 0.21 + aSeed * 40.0) * 3.0 + sin(uTime * 0.53 + aSeed * 9.0) * 1.2;
            p.y += sin(uTime * 0.37 + aSeed * 23.0) * 1.6;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = uScale * (0.9 + fract(aSeed * 13.0) * 0.8) / -mv.z;
            vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.2 + aSeed) + aSeed * 60.0), 3.0);
            vC = color;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA; varying vec3 vC;
          void main() {
            vec2 d = gl_PointCoord - 0.5;
            float core = step(max(abs(d.x), abs(d.y)), 0.14);
            float glow = smoothstep(0.5, 0.0, length(d)) * 0.45;
            gl_FragColor = vec4(vC, (core + glow) * vA); // eklemeli: rgb × alfa eklenir
            #include <colorspace_fragment>
          }`,
      }));
      const flies = new THREE.Points(flyGeo, flyMat);
      flies.renderOrder = 3;
      scene.add(flies);

      // ── Kayan yıldız (en arkada) ──
      const starMat = keep(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: 0 }, uCol: { value: col("mascot-white") } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uA; uniform vec3 uCol; varying vec2 vUv;
          void main() { float a = pow(vUv.x, 2.5) * (1.0 - abs(vUv.y - 0.5) * 2.0) * uA; gl_FragColor = vec4(uCol, a);
          #include <colorspace_fragment>
          }`,
      }));
      const star = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), starMat);
      star.renderOrder = -1;
      scene.add(star);
      const STAR_Z = -400;
      let starT = -1, nextStar = 3 + rnd() * 4;
      const starFrom = new THREE.Vector3(), starDir = new THREE.Vector3();

      // ── Ölçüm: her katmanın ekrandaki dikdörtgeni → aynı yere izdüşen derin düzlem ──
      let cw = 1, ch = 1, D = 1;
      const measure = () => {
        const cr = canvas.getBoundingClientRect();
        cw = Math.max(1, cr.width); ch = Math.max(1, cr.height);
        renderer.setSize(cw, ch, false);
        camera.aspect = cw / ch;
        D = ch / PX / (2 * tanH);
        camera.near = 1; camera.far = D + 1000;
        for (const l of layers) {
          const r = l.img.getBoundingClientRect();
          const bx = r.left - cr.left, by = r.top - cr.top, bw = r.width, bh = r.height;
          const s = (D - l.z) / D;
          l.mesh.position.set(((bx + bw / 2 - cw / 2) / PX) * s, (-(by + bh / 2 - ch / 2) / PX) * s, l.z);
          l.mesh.scale.set((bw / PX) * s, (bh / PX) * s, 1);
          // object-fit: cover; object-position: center bottom
          const nw = l.img.naturalWidth, nh = l.img.naturalHeight, k = Math.max(bw / nw, bh / nh);
          const sw = bw / k, sh = bh / k;
          l.mat.uniforms.uvRepeat!.value.set(sw / nw, sh / nh);
          l.mat.uniforms.uvOffset!.value.set((nw - sw) / 2 / nw, 0);
        }
        // Ateş böcekleri: zeminin üstünde, arka katmanla ön katman arası ve biraz önü
        const floorTop = layers[2]!.img.getBoundingClientRect().top - cr.top;
        for (let i = 0; i < flyN; i++) {
          const z = -68 + rnd() * 62, s = (D - z) / D;
          const sx = (rnd() - 0.5) * cw, sy = floorTop - 20 - rnd() * (floorTop * 0.55);
          flyPos[i * 3] = (sx / PX) * s; flyPos[i * 3 + 1] = (-(sy - ch / 2) / PX) * s; flyPos[i * 3 + 2] = z;
        }
        flyGeo.attributes.position!.needsUpdate = true;
        flyMat.uniforms.uScale!.value = 9 * renderer.getPixelRatio() * D;
      };
      measure();

      // ── Kamera: imleç + kaydırma + nefes; mercek kaydırmasıyla z=0 sabit ──
      const fine = matchMedia("(pointer: fine)").matches;
      let tx = 0, ty = 0, mx = 0, my = 0;
      const onMove = (e: PointerEvent) => { tx = (e.clientX / window.innerWidth) * 2 - 1; ty = (e.clientY / window.innerHeight) * 2 - 1; };
      const onLeave = () => { tx = 0; ty = 0; };
      if (fine) { window.addEventListener("pointermove", onMove, { passive: true }); root.addEventListener("pointerleave", onLeave); }
      // Arka katmanın imleçle kayması (px) ve kaydırmadaki derinlik katsayısı (CSS'teki --depth ile aynı his)
      const backShift = (px: number) => px / PX / (-DEPTH.back / (D - DEPTH.back));

      let t = 0, last = performance.now(), raf = 0, running = false, ready = false;
      const frame = (now: number) => {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
        last = now;
        t += dt;
        const playing = root.dataset.intro === "play";
        mx += (tx - mx) * Math.min(1, dt * 4); my += (ty - my) * Math.min(1, dt * 4);
        const still = (window as unknown as { __dioramaStill?: boolean }).__dioramaStill; // E2E: dinlenme karşılaştırması
        const breathe = playing || still ? 0 : 1;
        const bx = mx * 24 + Math.sin(t * 0.23) * 6 * breathe;
        const by = my * 12 + Math.sin(t * 0.31) * 3 * breathe;
        const scroll = Math.min(window.scrollY, ch * 1.2);
        const cx = -backShift(bx), cy = backShift(by) - backShift(scroll * 0.22);
        camera.position.set(cx, cy, D);
        camera.setViewOffset(cw, ch, -cx * PX, cy * PX, cw, ch);
        camera.lookAt(cx, cy, 0);

        const fade = Math.min(1, Math.max(0, (t - 1.5) / 2)); // pencereler ilk anda çizimle aynı, sonra canlanır
        for (const l of layers) { l.mat.uniforms.uTime!.value = t; l.mat.uniforms.uOn!.value = playing || still ? 0 : fade; }
        flyMat.uniforms.uTime!.value = t;
        flies.visible = !playing && !still;

        // Kayan yıldız
        if (!playing && starT < 0 && t > nextStar) {
          starT = 0;
          const s = (D - STAR_Z) / D;
          starFrom.set(((rnd() - 0.2) * cw * 0.5 / PX) * s, ((ch * 0.5 - rnd() * ch * 0.18) / PX) * s, STAR_Z);
          starDir.set(-1, -0.42, 0).normalize();
          star.rotation.z = Math.atan2(starDir.y, starDir.x); // parlak baş hareket yönünde
          star.scale.set(((cw * 0.14) / PX) * s, 0.35 * s, 1);
        }
        if (starT >= 0) {
          starT += dt;
          const k = starT / 0.9, s = (D - STAR_Z) / D;
          star.position.copy(starFrom).addScaledVector(starDir, ((cw * 0.35) / PX) * s * k);
          starMat.uniforms.uA!.value = Math.sin(Math.min(1, k) * Math.PI);
          if (k >= 1) { starT = -1; nextStar = t + 4 + rnd() * 7; starMat.uniforms.uA!.value = 0; }
        }

        renderer.render(scene, camera);
        if (!ready) { ready = true; parallax.dataset.diorama = "on"; }
      };

      // Yalnızca hero görünürken ve sekme öndeyken çizer
      let visible = true;
      const sync = () => {
        const should = visible && !document.hidden && root.dataset.motion === "on";
        if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
        if (!should && running) { running = false; cancelAnimationFrame(raf); }
        if (root.dataset.motion !== "on") { delete parallax.dataset.diorama; ready = false; }
      };
      const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); });
      io.observe(parallax);
      const ro = new ResizeObserver(() => measure());
      ro.observe(canvas);
      const mo = new MutationObserver(() => sync());
      mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
      document.addEventListener("visibilitychange", sync);
      sync();

      cleanup = () => {
        running = false; cancelAnimationFrame(raf);
        io.disconnect(); ro.disconnect(); mo.disconnect();
        document.removeEventListener("visibilitychange", sync);
        window.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerleave", onLeave);
        delete parallax.dataset.diorama;
        for (const d of trash) d.dispose();
        renderer.dispose();
        cleanup = () => {};
      };
    }).catch(() => { /* three yüklenemedi: CSS katmanları kalır */ });

    return () => { disposed = true; cleanup(); };
  }, []);

  return <canvas ref={ref} className="diorama" aria-hidden="true" />;
}
