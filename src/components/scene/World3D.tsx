"use client";

import { useEffect, useRef } from "react";
import { BEACON_SPOTS, EMISSIVE, buildWorld, cloud, person, rng, type Box, type ColorKey, type LegFrame } from "@/lib/world3d/build";

export type Beacon = { name: string; state: "done" | "active" | "upcoming" };
const BEACON_STATE: Record<Beacon["state"], string> = { active: "ŞU AN", upcoming: "SIRADA", done: "BİTTİ" };

/**
 * SCR-01 gerçek 3B kampüs dünyası (Three.js). Voxel modeller `lib/world3d/build.ts`'ten gelir;
 * renkler CSS tokenlarından okunur (tema değişince yeniden boyanır).
 * - Açılış animasyonu bitince kamera sahneye uçar, Dino gökten düşer.
 * - İmleç kamerayı oynatır; kaydırınca kamera yükselip yaklaşır, Dino koşar.
 * - Saat Kulesi gerçek saati (İstanbul) gösterir; bayrak dalgalanır; devrelerden pikseller yükselir.
 * - Hareket kapalıysa tek kare çizilir. WebGL yoksa hiçbir şey yapmaz: CSS sahnesi yerinde kalır.
 * - Ekran dışındayken ve sekme gizliyken çizim durur.
 */
export function World3D({ beacons = [] }: { beacons?: Beacon[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const beaconKey = beacons.map((b) => `${b.name}:${b.state}`).join("|");

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let disposed = false;
    let cleanup = () => {};

    import("three").then((THREE) => {
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        return; // WebGL yok: CSS sahnesi kalır
      }
      const hero = canvas.closest<HTMLElement>(".hero");
      const root = document.documentElement;
      const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia("(max-width: 700px)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.25 : 1.75));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = !lowPower;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      const world = buildWorld();
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, 1, 600);
      scene.fog = new THREE.Fog(0x000000, 150, 330);

      // ── Malzemeler: token başına bir tane ─────────────────
      const materials = new Map<ColorKey, InstanceType<typeof THREE.MeshLambertMaterial>>();
      const mat = (c: ColorKey) => {
        let m = materials.get(c);
        if (!m) { m = new THREE.MeshLambertMaterial({ flatShading: true }); materials.set(c, m); }
        return m;
      };
      const handMat = new THREE.MeshLambertMaterial();
      const particleMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 });
      const cloudMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5, flatShading: true });
      const starMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false });
      // Aşama işaretleri (renkleri paint() verir)
      const beaconParts = beacons.slice(0, BEACON_SPOTS.length).map((b, i) => {
        const [x, y, z] = BEACON_SPOTS[i]!;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(b.state === "active" ? 2.6 : 2, 0), new THREE.MeshLambertMaterial({ flatShading: true, emissiveIntensity: b.state === "active" ? 0.9 : 0.5 }));
        gem.position.set(x, y, z);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.4, 60, 8, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: b.state === "active" ? 0.16 : 0.07, depthWrite: false, blending: THREE.AdditiveBlending }));
        pillar.position.set(x, y + 28, z);
        return { gem, pillar, state: b.state, y };
      });
      const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1.1);
      const moon = new THREE.DirectionalLight(0xffffff, 1.7);
      const glow = new THREE.PointLight(0xffffff, 22, 34, 1.6);
      // Önden dolgu ışığı: Dino ve binaların kameraya bakan yüzü karanlıkta kalmasın
      const front = new THREE.DirectionalLight(0xffffff, 0.9);

      const paint = () => {
        const cs = getComputedStyle(canvas);
        const col = (k: string) => new THREE.Color(cs.getPropertyValue(`--color-${k}`).trim() || "#888");
        for (const [k, m] of materials) {
          m.color = col(k);
          const e = EMISSIVE[k] ?? 0;
          m.emissive = e ? col(k) : new THREE.Color(0x000000);
          m.emissiveIntensity = e;
        }
        handMat.color = col("mascot-ink");
        moonMat.color = col("paper");
        moonDark.color = col("beige");
        front.color = col("bg-sky-light");
        particleMat.color = col("accent-neon");
        cloudMat.color = col("bg-sky-light");
        starMat.color = col("paper");
        beaconParts.forEach(({ gem, pillar, state }) => {
          const c = col(state === "active" ? "accent-neon" : state === "upcoming" ? "accent-cyan" : "text-muted");
          (gem.material as InstanceType<typeof THREE.MeshLambertMaterial>).color = c;
          (gem.material as InstanceType<typeof THREE.MeshLambertMaterial>).emissive = c;
          (pillar.material as InstanceType<typeof THREE.MeshBasicMaterial>).color = c;
        });
        hemi.color = col("bg-sky-light");
        hemi.groundColor = col("bg-night");
        moon.color = col("paper");
        glow.color = col("accent-cyan");
        (scene.fog as InstanceType<typeof THREE.Fog>).color = col("bg-sky");
        renderer.render(scene, camera);
      };

      // ── Kutuları renk başına instanced mesh olarak çiz ────
      const unit = new THREE.BoxGeometry(1, 1, 1);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const toMeshes = (boxes: Box[], cast = true) => {
        const group = new THREE.Group();
        const by = new Map<ColorKey, Box[]>();
        for (const b of boxes) (by.get(b.c) ?? by.set(b.c, []).get(b.c)!).push(b);
        for (const [c, list] of by) {
          const mesh = new THREE.InstancedMesh(unit, mat(c), list.length);
          list.forEach((b, i) => mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2), q, new THREE.Vector3(b.w, b.h, b.d))));
          mesh.castShadow = cast && !EMISSIVE[c];
          mesh.receiveShadow = true;
          group.add(mesh);
        }
        return group;
      };

      scene.add(toMeshes(world.boxes));
      // Ay: uzakta, sisten etkilenmez, hafif parlar
      const moonMat = new THREE.MeshBasicMaterial({ fog: false });
      const moonDark = new THREE.MeshBasicMaterial({ fog: false });
      const moonGroup = new THREE.Group();
      for (const [c, m] of [["paper", moonMat], ["beige", moonDark]] as const) {
        const list = world.moon.filter((b) => b.c === c);
        const mesh = new THREE.InstancedMesh(unit, m, list.length);
        list.forEach((b, i) => mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(b.x + 0.5, b.y + 0.5, 0), q, new THREE.Vector3(1, 1, 1))));
        moonGroup.add(mesh);
      }
      moonGroup.position.set(96, 62, -230);
      moonGroup.scale.setScalar(2.2);
      scene.add(moonGroup);

      // Bayrak: sütun başına ayrı mesh, z'si dalgalanır
      const flagCols = world.flag.map((b) => {
        const g = toMeshes([b], false);
        scene.add(g);
        return { g, i: Math.max(0, Math.round((b.x - 0.2) / 0.8)) };
      });

      // Saat: akrep ve yelkovan (ön kadran)
      const clock = new THREE.Group();
      clock.position.set(world.clock.x, world.clock.y, world.clock.z + 0.25);
      const hand = (len: number, w: number) => {
        const pivot = new THREE.Group();
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.15), handMat);
        m.position.y = len / 2;
        pivot.add(m);
        clock.add(pivot);
        return pivot;
      };
      const hourHand = hand(world.clock.r * 0.6, 0.35);
      const minuteHand = hand(world.clock.r * 0.92, 0.25);
      scene.add(clock);
      const setClock = () => {
        const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hour12: false, timeZone: "Europe/Istanbul" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
        const h = Number(p.hour) % 12, m = Number(p.minute);
        minuteHand.rotation.z = -(m / 60) * Math.PI * 2;
        hourHand.rotation.z = -((h + m / 60) / 12) * Math.PI * 2;
      };
      setClock();

      // Dino: gövde + göz + bacak kareleri
      const dino = new THREE.Group();
      const body = toMeshes(world.dino.body);
      const eye = toMeshes(world.dino.eye, false);
      const legs = Object.fromEntries((Object.keys(world.dino.legs) as LegFrame[]).map((k) => [k, toMeshes(world.dino.legs[k])])) as Record<LegFrame, InstanceType<typeof THREE.Group>>;
      dino.add(body, eye, ...Object.values(legs));
      const DINO_SCALE = 0.72;
      dino.scale.setScalar(DINO_SCALE);
      dino.position.set(22, 0, 22);
      scene.add(dino);
      // Dino'nun yönü: sola, yazıya ve kameraya dönük (sprite +x'e bakar)
      let dinoYaw = Math.PI + 0.5;

      // Aşama işaretleri
      for (const b of beaconParts) scene.add(b.gem, b.pillar);

      // Yürüyen öğrenciler: üç şerit, iki yön
      const wr = rng(77);
      const shirts: ColorKey[] = ["accent-cyan", "maroon", "trophy", "flag", "grass-light", "mascot-white", "accent-neon", "brick-light"];
      const walkers = Array.from({ length: lowPower ? 6 : 10 }, (_, i) => {
        const p = person(shirts[i % shirts.length]!);
        const g = new THREE.Group();
        const legsG = new THREE.Group();
        for (const leg of p.legs) legsG.add(toMeshes([leg])); // bacak başına ayrı grup: sırayla kalkar
        const bodyG = toMeshes(p.body);
        g.add(legsG, bodyG);
        const lane = [-9, 3, 12][i % 3]!;
        const dir = i % 2 ? 1 : -1;
        g.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.position.set(-62 + wr() * 128, 0, lane + (wr() - 0.5) * 2);
        scene.add(g);
        return { g, legsG, bodyG, dir, speed: 3 + wr() * 2.5, phase: wr() * 6 };
      });

      // Bulutlar: gökyüzünde yavaşça süzülür
      const clouds = Array.from({ length: 5 }, (_, i) => {
        const g = new THREE.Group();
        for (const b of cloud(wr)) {
          const m = new THREE.Mesh(unit, cloudMat);
          m.position.set(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2);
          m.scale.set(b.w, b.h, b.d);
          g.add(m);
        }
        g.position.set(-150 + i * 62 + wr() * 20, 62 + wr() * 22, -70 - wr() * 50);
        scene.add(g);
        return { g, speed: 1 + wr() * 1.5 };
      });

      // Kayan yıldız
      const star = new THREE.Mesh(unit, starMat);
      star.scale.set(16, 0.35, 0.35);
      star.rotation.z = -0.33;
      scene.add(star);
      let nextStar = 4;

      // İmleç PRESS START üstündeyken Dino sevinir
      let cheer = false;
      const cheerOn = (e: Event) => { if ((e.target as Element | null)?.closest?.("[data-dino-cheer]")) cheer = true; };
      const cheerOff = (e: Event) => { if ((e.target as Element | null)?.closest?.("[data-dino-cheer]")) cheer = false; };
      document.addEventListener("pointerover", cheerOn);
      document.addEventListener("pointerout", cheerOff);
      document.addEventListener("focusin", cheerOn);
      document.addEventListener("focusout", cheerOff);
      glow.position.set(-14, 10, 8);
      scene.add(glow);
      const showLegs = (f: LegFrame) => { for (const k of Object.keys(legs) as LegFrame[]) legs[k].visible = k === f; };
      showLegs("stand");

      // Uçuşan pikseller (devrelerden yükselir)
      const P = lowPower ? 24 : 60;
      const particles = new THREE.InstancedMesh(unit, particleMat, P);
      const pr = world.boxes.filter((b) => b.c === "accent-neon");
      const seeds = Array.from({ length: P }, (_, i) => ({ b: pr[i % pr.length]!, speed: 1.5 + ((i * 37) % 10) / 4, phase: ((i * 53) % 100) / 100, size: 0.25 + ((i * 17) % 5) / 12 }));
      scene.add(particles);

      // Işıklar
      scene.add(hemi);
      moon.position.set(-60, 110, 70);
      moon.target.position.set(0, 0, -10);
      moon.castShadow = true;
      moon.shadow.mapSize.set(2048, 2048);
      Object.assign(moon.shadow.camera, { left: -90, right: 90, top: 70, bottom: -40, near: 10, far: 320 });
      moon.shadow.bias = -0.0006;
      scene.add(moon, moon.target);
      front.position.set(30, 40, 120);
      scene.add(front);

      // ── Kamera ve etkileşim ───────────────────────────────
      const target = new THREE.Vector3(0, 15, -8);
      let radius = 150;
      const resize = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Sahnenin genişliğini kadraja sığdıracak uzaklık
        // Dikey ekranda kampüsün ortası (Dino + rektörlük) kadraja alınır
        // Kampüs ortada; yazılar üstte olduğu için sahne kadrajın alt kısmına iner (hedef yukarıda).
        const portrait = camera.aspect < 1;
        const half = portrait ? 40 : 90;
        target.x = 0;
        target.y = portrait ? 22 : 33;
        dino.position.set(0, 0, 22);
        dinoYaw = -0.35; // sağa ve hafifçe kameraya dönük
        const fit = half / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
        radius = THREE.MathUtils.clamp(fit, 95, 230);
        const fog = scene.fog as InstanceType<typeof THREE.Fog>;
        fog.near = radius * 0.95; fog.far = radius * 2.6;
        camera.updateProjectionMatrix();
      };
      let mx = 0, my = 0, cmx = 0, cmy = 0;
      const onMove = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; };
      const fine = matchMedia("(pointer: fine)").matches;
      if (fine) addEventListener("pointermove", onMove, { passive: true });
      let lastScroll = -1e9;
      const onScroll = () => { lastScroll = performance.now(); if (!motion()) frame(); };
      addEventListener("scroll", onScroll, { passive: true });

      const motion = () => root.dataset.motion === "on";
      const v3 = new THREE.Vector3();
      let flyStart = -1;
      const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

      const placeCamera = (t: number, now: number) => {
        const progress = Math.min(1, scrollY / Math.max(1, hero?.offsetHeight ?? innerHeight));
        cmx += (mx - cmx) * 0.05; cmy += (my - cmy) * 0.05;
        const sway = motion() ? Math.sin(t * 0.11) * 0.16 : 0;
        const yaw = sway + cmx * 0.28;
        const pitch = 0.2 + cmy * -0.07 + progress * 0.32;
        let r = radius * (1 - progress * 0.28);
        let y0 = 0;
        // Açılış uçuşu: uzaktan ve yüksekten döner gelir
        // Açılış oynarken (davetiye solarken) uçuşun başlangıç pozunda bekler.
        const waiting = flyStart < 0 && root.dataset.intro === "play";
        const fly = flyStart < 0 ? (waiting ? 0 : 1) : ease((now - flyStart) / 2600);
        if (motion() && fly < 1) { r *= 1 + (1 - fly) * 1.4; y0 = (1 - fly) * 90; }
        const extraYaw = motion() ? (1 - fly) * -0.9 : 0;
        camera.position.set(
          target.x + Math.sin(yaw + extraYaw) * Math.cos(pitch) * r,
          target.y + Math.sin(pitch) * r + y0,
          target.z + Math.cos(yaw + extraYaw) * Math.cos(pitch) * r,
        );
        camera.lookAt(target.x, target.y + progress * 6, target.z);
        return { progress, fly };
      };

      let running = false, raf = 0, visible = true, t0 = performance.now(), nextBlink = 3, lastT = 0, starSeed = 1234;
      const frame = () => {
        const now = performance.now();
        const t = (now - t0) / 1000;
        const { fly } = placeCamera(t, now);
        // İşaret etiketleri: 3B konumu ekrana izdüşür
        const cw = canvas.clientWidth, ch = canvas.clientHeight;
        const hud = hero?.querySelector<HTMLElement>(".hero__hud");
        beaconParts.forEach((b, i) => {
          const el = labels.current[i];
          if (!el) return;
          v3.copy(b.gem.position).setY(b.gem.position.y + 4.5).project(camera);
          const on = v3.z < 1 && fly > 0.85;
          el.style.opacity = on ? "1" : "0";
          // Etiket kenarlardan ve üst menüden taşmasın
          const lw = el.offsetWidth / 2 + 8;
          const lx = Math.min(cw - lw, Math.max(lw, ((v3.x + 1) / 2) * cw));
          const ly = Math.max(el.offsetHeight + 84, ((1 - v3.y) / 2) * ch);
          el.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -100%)`;
          // Üstteki yazılarla çakışan etiket gizlenir (elmas görünür kalır)
          if (on && hud) {
            const c = canvas.getBoundingClientRect(), h = hud.getBoundingClientRect();
            const x = c.left + lx, y = c.top + ly;
            const hit = x + lw > h.left && x - lw < h.right && y > h.top && y - el.offsetHeight < h.bottom;
            if (hit) el.style.opacity = "0";
          }
        });
        if (motion()) {
          // Dino: düşüş, nefes, göz kırpma, kaydırınca koşu
          const drop = flyStart < 0 ? (root.dataset.intro === "play" ? 0 : 1) : ease((now - flyStart - 900) / 900);
          const bounce = drop < 1 ? 0 : Math.max(0, Math.sin(Math.min(1, (now - flyStart - 1800) / 380) * Math.PI)) * 1.6;
          const scrolling = now - lastScroll < 180;
          const hop = scrolling ? Math.abs(Math.sin(t * 13)) * 0.8 : 0;
          // Ara sıra küçük zıplama; PRESS START üstündeyken art arda sevinç zıplaması
          const idleHop = (t % 7) < 0.45 ? Math.sin(((t % 7) / 0.45) * Math.PI) * 2.2 : 0;
          const cheerHop = cheer ? Math.abs(Math.sin(t * 9)) * 3 : 0;
          const air = drop >= 1 && (idleHop > 0.2 || cheerHop > 0.2);
          dino.position.y = (1 - drop) * 60 + bounce + hop + idleHop + cheerHop + Math.sin(t * 2.2) * 0.12;
          const look = cheer ? -0.5 : Math.sin(t * 0.45) * 0.28;
          dino.rotation.y += (dinoYaw + look + cmx * 0.25 + (fly < 1 ? (1 - fly) * 0.6 : 0) - dino.rotation.y) * 0.08;
          showLegs(drop < 1 || air ? "jump" : scrolling ? (Math.floor(t * 8) % 2 ? "runA" : "runB") : "stand");
          // Öğrenciler yürür (şerit sonunda öbür uçtan girer)
          const dt = Math.min(0.05, t - lastT);
          for (const w of walkers) {
            w.g.position.x += w.dir * w.speed * dt;
            if (w.g.position.x > 68) w.g.position.x = -64;
            if (w.g.position.x < -64) w.g.position.x = 68;
            const sw = Math.sin(t * w.speed * 2.4 + w.phase);
            w.legsG.children.forEach((c, k) => { c.position.y = Math.max(0, (k % 2 ? sw : -sw)) * 0.25; });
            w.bodyG.position.y = Math.abs(sw) * 0.12;
          }
          for (const c of clouds) { c.g.position.x += c.speed * dt; if (c.g.position.x > 170) c.g.position.x = -170; }
          // İşaretler döner ve süzülür
          beaconParts.forEach((b, i) => { b.gem.rotation.y = t * 1.2 + i; b.gem.position.y = b.y + Math.sin(t * 1.6 + i) * 0.8; });
          // Kayan yıldız: ~8 sn'de bir
          if (t > nextStar) {
            const k = (t - nextStar) / 0.9;
            if (k > 1) { starMat.opacity = 0; nextStar = t + 6 + ((t * 13) % 6); starSeed = (starSeed * 9301 + 49297) % 233280; }
            else {
              const sx = -120 + (starSeed / 233280) * 140;
              star.position.set(sx + k * 110, 105 - k * 38, -140);
              starMat.opacity = Math.sin(k * Math.PI) * 0.9;
            }
          }
          lastT = t;
          if (t > nextBlink) { eye.visible = false; if (t > nextBlink + 0.14) { eye.visible = true; nextBlink = t + 2.5 + ((t * 7) % 3); } }
          // Bayrak
          for (const { g, i } of flagCols) g.position.z = Math.sin(t * 3.2 - i * 0.7) * 0.18 * (i + 1);
          // Pikseller yükselir
          seeds.forEach((s, i) => {
            const k = (t * 0.08 * s.speed + s.phase) % 1;
            m4.compose(new THREE.Vector3(s.b.x + 0.6 + Math.sin(t + i) * 0.8, k * 34, s.b.z + 0.6), q, new THREE.Vector3(s.size, s.size, s.size));
            particles.setMatrixAt(i, m4);
          });
          particles.count = P;
          particles.instanceMatrix.needsUpdate = true;
          if (Math.floor(t) % 20 === 0) setClock();
        } else {
          dino.position.y = 0; dino.rotation.y = dinoYaw; showLegs("stand"); eye.visible = true;
          particles.count = 0;
        }
        renderer.render(scene, camera);
      };
      const loop = () => { if (!running) return; frame(); raf = requestAnimationFrame(loop); };
      const sync = () => {
        const should = visible && !document.hidden && motion();
        if (should && !running) { running = true; raf = requestAnimationFrame(loop); }
        if (!should && running) { running = false; cancelAnimationFrame(raf); }
        if (!should) frame();
      };

      // Açılış animasyonu sürerken uçuş beklemede; bitince başlar
      const startFly = () => { if (flyStart < 0 && root.dataset.intro !== "play") flyStart = performance.now() + (root.dataset.intro === "done" ? 0 : 400); };
      const obs = new MutationObserver(() => { startFly(); paint(); sync(); });
      obs.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-motion", "data-intro"] });
      const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); });
      io.observe(canvas);
      const ro = new ResizeObserver(() => { resize(); if (!running) frame(); });
      ro.observe(canvas);
      const onVis = () => sync();
      document.addEventListener("visibilitychange", onVis);

      resize();
      paint();
      startFly();
      hero?.setAttribute("data-world", "3d");
      sync();

      cleanup = () => {
        running = false; cancelAnimationFrame(raf);
        obs.disconnect(); io.disconnect(); ro.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        removeEventListener("pointermove", onMove); removeEventListener("scroll", onScroll);
        document.removeEventListener("pointerover", cheerOn); document.removeEventListener("pointerout", cheerOff);
        document.removeEventListener("focusin", cheerOn); document.removeEventListener("focusout", cheerOff);
        hero?.removeAttribute("data-world");
        scene.traverse((o) => { const g = (o as { geometry?: { dispose(): void } }).geometry; if (g && g !== unit) g.dispose(); });
        unit.dispose(); materials.forEach((m) => m.dispose()); handMat.dispose(); particleMat.dispose(); moonMat.dispose(); moonDark.dispose(); cloudMat.dispose(); starMat.dispose();
        beaconParts.forEach(({ gem, pillar }) => { (gem.material as { dispose(): void }).dispose(); (pillar.material as { dispose(): void }).dispose(); });
        renderer.dispose();
      };
    }).catch(() => { /* three yüklenemezse CSS sahnesi kalır */ });

    return () => { disposed = true; cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- işaretler yalnızca içerik değişince yeniden kurulur
  }, [beaconKey]);

  return (
    <>
      <canvas ref={ref} className="world3d" aria-hidden="true" />
      {beacons.length > 0 && (
        <div className="beacon-labels" aria-hidden="true">
          {beacons.slice(0, BEACON_SPOTS.length).map((b, i) => (
            <div key={b.name} ref={(el) => { labels.current[i] = el; }} className={`beacon-label beacon-label--${b.state}`}>
              <span className="beacon-label__state">{BEACON_STATE[b.state]}</span>
              <span className="beacon-label__name">{b.name}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
