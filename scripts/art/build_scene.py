"""
DINO JAM hero sahnesi — afiş referanslı HD piksel sanat üreticisi.

Çıktılar (public/art/):
  scene-back.png   katman 3: BAÜN binası, çimen teras, Saat Kulesi
  scene-front.png  katman 4: Balıkesir Teknokent, ağaçlar, çalılar
  scene-floor.png  katman 5: devre çizgili zemin

Mantıksal çözünürlük 720×330 (1440 px ekranda tam 2×). Işık sol üstten gelir.
Çalıştırma: python3 scripts/art/build_scene.py   (Pillow gerekir)
"""
from __future__ import annotations

import math
import os
import random

from PIL import Image, ImageFilter

W, H = 720, 330
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "art")

# ── Palet (afişten) ───────────────────────────────────────
INK = (10, 22, 48)
WHITE = (244, 247, 251)
BRICK = [(122, 62, 34), (150, 78, 42), (176, 96, 52), (196, 116, 66), (214, 140, 88)]
MORTAR = (98, 52, 32)
STONE = [(120, 92, 70), (168, 132, 100), (206, 172, 134), (230, 204, 168)]
DOME = [(22, 52, 96), (34, 84, 140), (52, 118, 178), (92, 164, 214), (168, 214, 240)]
CONC = [(112, 122, 140), (150, 160, 176), (184, 192, 204), (208, 214, 222), (230, 234, 240)]
KHAKI = [(108, 110, 92), (140, 142, 118), (170, 170, 142), (196, 194, 164)]
GLASS = [(20, 36, 70), (32, 58, 104), (48, 84, 140), (86, 132, 190), (150, 200, 238)]
DARK = [(26, 28, 36), (38, 42, 54), (52, 58, 72), (70, 78, 96), (96, 104, 124)]
PINK = [(150, 120, 112), (186, 152, 140), (214, 182, 166), (232, 206, 188)]
LEAF = [(20, 70, 44), (30, 104, 52), (44, 140, 60), (70, 176, 72), (120, 210, 90), (176, 236, 120)]
PINE = [(14, 34, 78), (22, 52, 108), (32, 74, 140), (54, 104, 170)]
TRUNK = [(70, 40, 26), (100, 60, 36), (130, 84, 52)]
LAWN = [(36, 120, 56), (52, 150, 64), (74, 176, 76), (104, 196, 92)]
CYAN = (47, 212, 230)
NEON = (140, 255, 63)
RED = (215, 38, 61)


def canvas(w=W, h=H):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


class P:
    """Küçük piksel çizim yardımcısı."""

    def __init__(self, img: Image.Image, seed: int):
        self.img, self.px, self.r = img, img.load(), random.Random(seed)
        self.w, self.h = img.size

    def set(self, x, y, c, a=255):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            if a >= 255 or len(c) == 4:
                self.px[x, y] = (*c[:3], a)
            else:
                br, bg, bb, ba = self.px[x, y]
                t = a / 255
                if ba == 0:
                    self.px[x, y] = (*c, a)
                else:
                    self.px[x, y] = (int(br + (c[0] - br) * t), int(bg + (c[1] - bg) * t), int(bb + (c[2] - bb) * t), 255)

    def rect(self, x, y, w, h, c, a=255):
        for j in range(int(y), int(y + h)):
            for i in range(int(x), int(x + w)):
                self.set(i, j, c, a)

    def hline(self, x, y, w, c, a=255):
        self.rect(x, y, w, 1, c, a)

    def vline(self, x, y, h, c, a=255):
        self.rect(x, y, 1, h, c, a)

    def dither(self, x, y, w, h, c1, c2, ratio=0.5):
        """Bayer 2×2 düzenli titreşim: c1→c2 geçişi."""
        bayer = [[0, 2], [3, 1]]
        for j in range(int(y), int(y + h)):
            for i in range(int(x), int(x + w)):
                self.set(i, j, c2 if (bayer[j % 2][i % 2] + 0.5) / 4 < ratio else c1)

    def disc(self, cx, cy, r, shade_fn):
        for j in range(int(cy - r - 1), int(cy + r + 2)):
            for i in range(int(cx - r - 1), int(cx + r + 2)):
                dx, dy = i + 0.5 - cx, j + 0.5 - cy
                if dx * dx + dy * dy <= r * r:
                    c = shade_fn(dx / r, dy / r, i, j)
                    if c:
                        self.set(i, j, c)

    def outline(self, color=INK, alpha=255):
        """Şeffaf olmayan bölgelerin çevresine 1 px kontür."""
        src = self.img.copy().load()
        for j in range(self.h):
            for i in range(self.w):
                if src[i, j][3] == 0:
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        x, y = i + dx, j + dy
                        if 0 <= x < self.w and 0 <= y < self.h and src[x, y][3] > 200:
                            self.px[i, j] = (*color, alpha)
                            break


# ── 5×7 piksel yazı (tabela) ──────────────────────────────
FONT = {
    "B": ["1110", "1001", "1001", "1110", "1001", "1001", "1110"],
    "A": ["0110", "1001", "1001", "1111", "1001", "1001", "1001"],
    "L": ["1000", "1000", "1000", "1000", "1000", "1000", "1111"],
    "I": ["111", "010", "010", "010", "010", "010", "111"],
    "İ": ["010", "000", "111", "010", "010", "010", "111"],
    "K": ["1001", "1010", "1100", "1100", "1010", "1001", "1001"],
    "E": ["1111", "1000", "1000", "1110", "1000", "1000", "1111"],
    "S": ["0111", "1000", "1000", "0110", "0001", "0001", "1110"],
    "R": ["1110", "1001", "1001", "1110", "1010", "1001", "1001"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "N": ["1001", "1101", "1101", "1011", "1011", "1001", "1001"],
    "O": ["0110", "1001", "1001", "1001", "1001", "1001", "0110"],
    " ": ["00", "00", "00", "00", "00", "00", "00"],
}


def text(p: P, x, y, s, c):
    for ch in s:
        g = FONT[ch]
        for j, row in enumerate(g):
            for i, v in enumerate(row):
                if v == "1":
                    p.set(x + i, y + j, c)
        x += len(g[0]) + 1
    return x


def text_width(s):
    return sum(len(FONT[ch][0]) + 1 for ch in s) - 1


# ── Saat Kulesi ───────────────────────────────────────────
def brick_wall(p: P, x, y, w, h, light=1.0, seed_off=0):
    """Tuğla dokusu: 3 px tuğla + 1 px harç, sıralar kaydırmalı, ton gürültülü."""
    r = random.Random(seed_off)
    for row, j in enumerate(range(y, y + h, 4)):
        off = 0 if row % 2 == 0 else 4
        i = x - off
        while i < x + w:
            bw = 7 + r.choice([0, 0, 1])
            tone = r.choice([1, 2, 2, 2, 3, 3])
            if light < 0.8:
                tone = max(0, tone - 2)
            for jj in range(j, min(j + 3, y + h)):
                for ii in range(max(i, x), min(i + bw, x + w)):
                    c = BRICK[tone]
                    if jj == j and light >= 0.8 and r.random() < 0.5:
                        c = BRICK[min(4, tone + 1)]
                    p.set(ii, jj, c)
            for ii in range(max(i + bw, x), min(i + bw + 1, x + w)):
                for jj in range(j, min(j + 3, y + h)):
                    p.set(ii, jj, MORTAR)
            i += bw + 1
        if j + 3 < y + h:
            p.hline(x, j + 3, w, MORTAR)


def cornice(p: P, x, y, w, front_w):
    p.rect(x - 3, y, w + 6, 2, STONE[3])
    p.rect(x - 3, y + 2, w + 6, 3, STONE[2])
    p.rect(x - 3 + front_w + 3, y + 2, w - front_w + 3, 3, STONE[1])
    p.hline(x - 3, y + 5, w + 6, STONE[0])
    p.hline(x - 2, y + 6, w + 4, BRICK[0])


def arch_window(p: P, x, y, w, h, side=False):
    glass = DARK[0]
    p.rect(x, y + w // 2, w, h - w // 2, glass)
    p.disc(x + w / 2, y + w / 2, w / 2, lambda dx, dy, i, j: glass if dy <= 0.1 else glass)
    if not side:
        p.vline(x - 1, y + w // 2, h - w // 2, STONE[2])
        p.vline(x + w, y + w // 2, h - w // 2, STONE[1])
        p.hline(x - 1, y + h, w + 2, STONE[3])
        p.vline(x + 1, y + w // 2 + 2, h - w // 2 - 4, GLASS[2])


def clock_face(p: P, cx, cy, rx, ry):
    for j in range(int(cy - ry - 2), int(cy + ry + 3)):
        for i in range(int(cx - rx - 2), int(cx + rx + 3)):
            d = ((i + 0.5 - cx) / (rx + 1.5)) ** 2 + ((j + 0.5 - cy) / (ry + 1.5)) ** 2
            if d <= 1:
                inner = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2
                if inner <= 1:
                    p.set(i, j, WHITE if inner < 0.75 else CONC[3])
                else:
                    p.set(i, j, INK)
    for k in range(12):
        a = k / 12 * math.tau
        p.set(cx + math.sin(a) * rx * 0.8, cy - math.cos(a) * ry * 0.8, INK)
    for t in range(int(ry * 0.65)):
        p.set(cx, cy - t, INK)
    for t in range(int(rx * 0.5)):
        p.set(cx + t, cy, INK)


def clock_tower(p: P, x0):
    fw, sw = 50, 16  # ön yüz, yan yüz
    w = fw + sw
    top_shaft = 150

    # gövde
    brick_wall(p, x0, top_shaft, fw, H - top_shaft, 1.0, 1)
    brick_wall(p, x0 + fw, top_shaft, sw, H - top_shaft, 0.6, 2)
    p.vline(x0, top_shaft, H - top_shaft, BRICK[4])
    p.vline(x0 + fw, top_shaft, H - top_shaft, BRICK[0])
    for y in (top_shaft, 226, 300):
        cornice(p, x0, y, w, fw)
    for y in (168, 246):
        arch_window(p, x0 + 19, y, 12, 40)
        arch_window(p, x0 + fw + 5, y + 4, 6, 32, side=True)
    # kaide
    p.rect(x0 - 4, 316, w + 8, 14, STONE[2])
    p.rect(x0 - 4 + fw + 4, 316, sw + 4, 14, STONE[1])
    p.hline(x0 - 4, 316, w + 8, STONE[3])

    # saat katı
    brick_wall(p, x0 + 2, 104, fw - 2, 46, 1.0, 3)
    brick_wall(p, x0 + fw, 104, sw - 2, 46, 0.6, 4)
    clock_face(p, x0 + 26, 126, 13, 13)
    clock_face(p, x0 + fw + 7, 126, 4, 12)
    cornice(p, x0 + 2, 98, w - 4, fw - 2)

    # fener katı: kemerli açıklıklar
    brick_wall(p, x0 + 6, 64, fw - 8, 34, 1.0, 5)
    brick_wall(p, x0 + fw - 2, 64, sw - 6, 34, 0.6, 6)
    for i in range(3):
        arch_window(p, x0 + 11 + i * 11, 70, 6, 22)
    arch_window(p, x0 + fw + 2, 72, 4, 20, side=True)
    cornice(p, x0 + 6, 58, w - 14, fw - 8)

    # kubbe
    cx, cy, r = x0 + 30, 58, 24

    def dome(dx, dy, i, j):
        if dy > 0:
            return None
        lit = -dx * 0.7 - dy * 0.5
        k = 2 + (1 if lit > 0.2 else 0) + (1 if lit > 0.55 else 0) - (1 if lit < -0.35 else 0) - (1 if lit < -0.7 else 0)
        if abs(dx * 5 % 1 - 0.5) < 0.08 and dy < -0.15:  # kaburgalar
            k = max(0, k - 1)
        return DOME[max(0, min(4, k))]

    p.disc(cx, cy, r, dome)
    # tepe: boyun, top, sivri uç
    p.rect(cx - 3, 30, 6, 4, DOME[1])
    p.disc(cx, 26, 4, lambda dx, dy, i, j: BRICK[4] if dx + dy < -0.3 else BRICK[2])
    p.rect(cx - 1, 6, 2, 18, DARK[1])
    p.set(cx - 1, 6, DARK[3])


# ── BAÜN binası ───────────────────────────────────────────
def window(p: P, x, y, w, h, lit=False):
    p.rect(x, y, w, h, DARK[2])
    p.rect(x + 1, y + 1, w - 2, h - 2, GLASS[4] if lit else GLASS[1])
    if not lit:
        p.hline(x + 1, y + 1, w - 2, GLASS[2])
        p.set(x + 1, y + 2, GLASS[3])
    p.hline(x, y + h, w, CONC[4])


def baun(p: P):
    r = p.r
    x0, x1, top, base = 84, 470, 168, 292
    # sağ kanat (geride, daha koyu)
    p.rect(330, top + 6, x1 - 330, base - top - 6, CONC[2])
    p.rect(330, top + 4, x1 - 330, 2, CONC[1])
    for y in range(top + 14, base - 14, 13):
        for x in range(336, x1 - 6, 10):
            window(p, x, y, 6, 8, r.random() < 0.08)
    # sol kanat
    p.rect(x0, top, 252 - x0, base - top, CONC[3])
    p.rect(x0, top - 3, 252 - x0, 3, CONC[1])
    p.hline(x0, top, 252 - x0, CONC[4])
    for y in range(top + 9, base - 14, 13):
        for x in range(x0 + 6, 246, 10):
            window(p, x, y, 6, 8, r.random() < 0.08)
    p.dither(x0, base - 10, 252 - x0, 10, CONC[3], CONC[2], 0.5)

    # yuvarlak tepeli iki sütun-kule
    for px_ in (240, 322):
        p.rect(px_, 150, 18, base - 150, KHAKI[2])
        p.vline(px_, 150, base - 150, KHAKI[3])
        p.rect(px_ + 13, 150, 5, base - 150, KHAKI[1])
        p.disc(px_ + 9, 150, 9, lambda dx, dy, i, j: KHAKI[3] if dx + dy < -0.4 else KHAKI[2] if dx + dy < 0.5 else KHAKI[1])
        p.disc(px_ + 9, 150, 4, lambda dx, dy, i, j: CONC[4] if dx + dy < 0 else CONC[2])
        p.disc(px_ + 9, 252, 4, lambda dx, dy, i, j: CONC[4] if dx + dy < 0 else CONC[1])

    # orta silindir
    cx, cw = 290, 56
    for band, y in enumerate(range(130, 236, 13)):
        for i in range(cx - cw // 2, cx + cw // 2):
            u = (i + 0.5 - cx) / (cw / 2)
            lit = -u * 0.9 + 0.2
            k = 2 + (1 if lit > 0.25 else 0) + (1 if lit > 0.7 else 0) - (1 if lit < -0.4 else 0)
            for j in range(y, y + 7):
                p.set(i, j, CONC[max(0, min(4, k))])
            for j in range(y + 7, y + 13):
                g = 1 + (1 if lit > 0.3 else 0) + (1 if lit > 0.75 else 0)
                p.set(i, j, GLASS[g] if (i % 7) else DARK[3])
        p.hline(cx - cw // 2, y, cw, CONC[4])
    p.rect(cx - 22, 120, 44, 10, CONC[3])
    p.hline(cx - 22, 120, 44, CONC[4])
    p.rect(cx + 10, 120, 12, 10, CONC[2])

    # bayrak
    p.rect(cx - 1, 82, 2, 38, CONC[1])
    p.set(cx - 1, 81, CONC[4])
    for j in range(14):
        for i in range(22):
            wave = int(round(math.sin(i / 4) * 1.2))
            p.set(cx + 1 + i, 83 + j + wave, RED if not (i > 18 and j % 3 == 2) else (190, 28, 50))
    p.disc(cx + 9, 90, 4, lambda dx, dy, i, j: WHITE)
    p.disc(cx + 10.5, 90, 3.2, lambda dx, dy, i, j: RED)
    for i, j in ((15, 89), (14, 90), (15, 90), (16, 90), (15, 91)):
        p.set(cx + i, 83 + j - 83 + 0, WHITE)

    # giriş
    ex, ew = cx - 30, 60
    p.rect(ex, 236, ew, base - 236, BRICK[2])
    p.rect(ex, 236, ew, 3, BRICK[3])
    p.rect(ex + ew - 6, 239, 6, base - 239, BRICK[1])
    p.rect(ex + 6, 244, ew - 12, base - 244, GLASS[0])
    for i in range(ex + 6, ex + ew - 6, 8):
        p.vline(i, 244, base - 244, DARK[3])
        p.vline(i + 2, 246, 10, GLASS[3])
    p.hline(ex + 6, 262, ew - 12, DARK[3])

    # merdiven + çimen teras
    for k in range(8):
        y = base + k * 3
        half = 34 + k * 5
        p.rect(cx - half, y, half * 2, 3, CONC[4] if k % 2 == 0 else CONC[2])
        p.hline(cx - half, y + 2, half * 2, CONC[1])
    for k, y in enumerate(range(base - 2, H, 4)):
        for i in range(70, 480):
            if abs(i - cx) < 34 + (y - base) * 5 / 3 + 2 and y >= base:
                continue
            c = LAWN[(k + (i // 40)) % 2 + 1]
            if (i + k * 3) % 9 == 0:
                c = LAWN[3]
            for jj in range(y, min(H, y + 4)):
                p.set(i, jj, c if jj < y + 3 else LAWN[0])


# ── Teknokent ─────────────────────────────────────────────
def teknokent(p: P):
    r = p.r
    x0, x1 = 478, 676
    # arka kule (sağ, bej)
    p.rect(650, 128, 52, H - 128, PINK[2])
    p.rect(650, 128, 4, H - 128, PINK[3])
    p.rect(686, 128, 16, H - 128, PINK[0])
    p.rect(702, 136, 18, H - 136, DARK[1])
    for y in range(146, 300, 14):
        p.rect(706, y, 10, 6, GLASS[1])
    # kat bantları
    floors = [(150, 0), (184, 6), (218, 0), (252, 10)]
    for fy, shift in floors:
        p.rect(x0 + shift, fy, x1 - x0 - shift, 10, DARK[2])
        p.hline(x0 + shift, fy, x1 - x0 - shift, DARK[4])
        p.rect(x0 + shift, fy + 10, x1 - x0 - shift, 22, DARK[0])
        for x in range(x0 + shift + 6, x1 - 8, 16):
            p.rect(x, fy + 13, 13, 16, DARK[1])
            p.rect(x + 1, fy + 14, 11, 14, GLASS[1] if r.random() > 0.15 else GLASS[3])
            p.hline(x + 1, fy + 14, 11, GLASS[2])
            for d in range(4):  # çapraz yansıma
                p.set(x + 3 + d, fy + 20 - d, GLASS[3])
            p.vline(x + 6, fy + 14, 14, DARK[2])
        p.hline(x0 + shift, fy + 31, x1 - x0 - shift, DARK[3])
    # çatı plakası (pembe-bej)
    p.rect(x0 - 10, 132, x1 - x0 + 24, 18, PINK[2])
    p.hline(x0 - 10, 132, x1 - x0 + 24, PINK[3])
    p.rect(x0 - 10, 146, x1 - x0 + 24, 4, PINK[0])
    p.rect(x0 - 10, 132, 6, 18, PINK[1])

    # alt kat + tabela çıkıntısı
    p.rect(x0 + 10, 284, x1 - x0 - 10, H - 284, DARK[1])
    for x in range(x0 + 16, x1, 6):
        h = 6 + r.randint(0, 24)
        p.vline(x, H - h, h, CYAN if r.random() < 0.5 else GLASS[3])
    sx, sy, sw, sh = x0 - 14, 266, 176, 20
    p.rect(sx, sy, sw, sh, DARK[1])
    p.hline(sx, sy, sw, DARK[4])
    p.rect(sx, sy + sh - 3, sw, 3, DARK[0])
    p.rect(sx + 3, sy + 3, sw - 6, sh - 7, (30, 34, 44))
    label = "BALIKESİR TEKNOKENT"
    tw = text_width(label)
    text(p, sx + (sw - tw) // 2, sy + 6, label, WHITE)


# ── Ağaçlar ───────────────────────────────────────────────
def tree(p: P, cx, base, r, seed, trunk=0.9):
    rr = random.Random(seed)
    trunk_h = int(r * trunk)
    p.rect(cx - 2, base - trunk_h, 4, trunk_h, TRUNK[1])
    p.vline(cx - 2, base - trunk_h, trunk_h, TRUNK[2])
    p.vline(cx + 1, base - trunk_h, trunk_h, TRUNK[0])
    for k in range(3):
        p.set(cx + 2 + k, base - trunk_h + 3 - k, TRUNK[1])
        p.set(cx - 3 - k, base - trunk_h + 5 - k, TRUNK[1])
    top = base - trunk_h - r * 0.7
    blobs = [(cx, top, r)]
    for _ in range(7):
        a = rr.uniform(0, math.tau)
        d = rr.uniform(0.35, 0.75) * r
        blobs.append((cx + math.cos(a) * d * 1.1, top + math.sin(a) * d * 0.8, r * rr.uniform(0.45, 0.65)))
    # gövde gölgesi için önce tüm blob alanı koyu
    for bx, by, br in blobs:
        def shade(dx, dy, i, j, bx=bx, by=by):
            lit = -dx * 0.65 - dy * 0.85 + rr.uniform(-0.25, 0.25)
            gy = (j - (top - r)) / (2 * r)  # aşağı doğru koyulaş
            k = 3 + (1 if lit > 0.35 else 0) + (1 if lit > 0.8 else 0) - (1 if lit < -0.2 else 0) - (1 if gy > 0.75 else 0)
            return LEAF[max(0, min(5, k))]
        p.disc(bx, by, br, shade)


def pine(p: P, cx, base, h):
    p.rect(cx - 1, base - 6, 3, 6, TRUNK[0])
    for j in range(int(h)):
        y = base - 6 - j
        half = (j % 9) * 0.35 + (h - j) * 0.28
        for i in range(int(cx - half), int(cx + half) + 1):
            u = (i - cx) / max(1, half)
            k = 2 if u < -0.3 else 1 if u < 0.4 else 0
            if j % 9 == 0 and abs(u) > 0.6:
                k = 0
            p.set(i, y, PINE[k + (1 if j % 9 > 6 and u < 0 else 0)])


def bushes(p: P, y_base):
    r = p.r
    x = -6
    while x < W:
        rad = r.randint(6, 11)
        p.disc(x, y_base - rad * 0.4, rad, lambda dx, dy, i, j: LEAF[4] if dx + dy < -0.6 else LEAF[3] if dx + dy < 0.2 else LEAF[2])
        x += rad + r.randint(2, 8)
    p.rect(0, y_base, W, H - y_base, LEAF[1])
    for i in range(0, W, 3):
        p.set(i, y_base, LEAF[4])


# ── Işık dalgaları ve veri kuleleri ───────────────────────
def aura():
    img = canvas()
    p = P(img, 11)
    glow = canvas()
    g = P(glow, 12)
    # sağdaki dalgalar (afişteki turkuaz/yeşil şerit)
    for k, (col, amp, off, y0) in enumerate([(CYAN, 26, 0.0, 120), (NEON, 20, 1.3, 132), ((90, 230, 210), 14, 2.2, 112)]):
        for x in range(360, W):
            y = y0 + math.sin(x / 38 + off) * amp - (x - 360) * 0.06
            for t in range(4 - k % 2):
                g.set(x, y + t, col, 200)
                p.set(x, y + t, col, 255 if t < 2 else 150)
    glow = glow.filter(ImageFilter.GaussianBlur(6))
    out = Image.alpha_composite(glow, img)
    # veri kuleleri: sık piksel sütunları
    q = P(out, 13)
    for cx, w, top, col in ((560, 40, 30, CYAN), (480, 22, 90, NEON), (640, 26, 60, CYAN)):
        for i in range(cx - w // 2, cx + w // 2, 3):
            h0 = top + q.r.randint(0, 50)
            for j in range(h0, 260, 4):
                if q.r.random() < 0.7:
                    q.rect(i, j, 2, 3, col, q.r.randint(90, 220))
    return out


def floor():
    fw, fh = W, 72
    img = Image.new("RGBA", (fw, fh), (11, 26, 58, 255))
    p = P(img, 21)
    rows = [(0, 3, CYAN, 255), (6, 2, CYAN, 210), (12, 2, NEON, 200), (19, 2, CYAN, 170), (28, 2, CYAN, 140), (40, 2, NEON, 120)]
    for y, h, col, a in rows:
        x = 0
        while x < fw:
            seg = p.r.randint(14, 70)
            if p.r.random() < 0.82 or y == 0:
                p.rect(x, y, seg, h, col, a)
            x += seg + (0 if y == 0 else p.r.randint(3, 10))
    # dikey izler ve pedler
    for _ in range(70):
        x = p.r.randint(0, fw)
        y = p.r.choice([6, 12, 19, 28])
        L = p.r.randint(5, 26)
        col = p.r.choice([CYAN, NEON])
        p.rect(x, y, 2, L, col, 170)
        p.rect(x - 1, y + L, 4, 3, col, 220)
        if p.r.random() < 0.5:
            p.rect(x, y + L + 1, p.r.choice([-1, 1]) * p.r.randint(6, 20), 2, col, 150)
    # orta "kapı": afişteki dikey neon çubuklar
    for i in range(fw // 2 - 40, fw // 2 + 40, 6):
        p.rect(i, 34, 3, 20, NEON, 230)
    p.rect(fw // 2 - 70, 34, 140, 2, NEON, 230)
    # parlama
    glow = img.filter(ImageFilter.GaussianBlur(3))
    img = Image.alpha_composite(glow, img)
    # alt kısım koyulaşır
    shade = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    sp = shade.load()
    for j in range(fh):
        a = int(max(0, (j - 30) / (fh - 30)) * 230)
        for i in range(fw):
            sp[i, j] = (11, 26, 58, a)
    return Image.alpha_composite(img, shade)


def main():
    os.makedirs(OUT, exist_ok=True)

    back = canvas()
    pb = P(back, 3)
    baun(pb)
    for x, s in ((96, 1), (150, 2), (420, 3), (458, 4)):
        pine(pb, x, 300, 46 + s * 3)
    for x, rad, sd in ((120, 13, 1), (180, 11, 2), (214, 14, 3), (380, 12, 4), (440, 14, 5)):
        tree(pb, x, 300, rad, sd)
    clock_tower(pb, 22)
    pb.outline(INK, 140)

    front = canvas()
    pf = P(front, 5)
    teknokent(pf)
    for x, rad, sd in ((142, 20, 11), (236, 17, 12), (390, 16, 13), (446, 18, 14), (664, 21, 15), (712, 17, 16)):
        tree(pf, x, 326, rad, sd, trunk=1.5)
    pine(pf, 76, 326, 52)
    bushes(pf, 322)
    pf.outline(INK, 120)

    back.save(os.path.join(OUT, "scene-back.png"), optimize=True)
    front.save(os.path.join(OUT, "scene-front.png"), optimize=True)
    floor().save(os.path.join(OUT, "scene-floor.png"), optimize=True)

    # Önizleme: tüm katmanlar gökyüzü üzerinde
    prev = Image.new("RGBA", (W, H + 72), (0, 0, 0, 255))
    pp = prev.load()
    for j in range(H + 72):
        t = j / (H + 72)
        c = tuple(int(a + (b - a) * t) for a, b in zip((11, 26, 58), (31, 78, 149)))
        for i in range(W):
            pp[i, j] = (*c, 255)
    for name in ("scene-back", "scene-front"):
        prev.alpha_composite(Image.open(os.path.join(OUT, f"{name}.png")), (0, 0))
    prev.alpha_composite(Image.open(os.path.join(OUT, "scene-floor.png")), (0, H))
    prev.resize((W * 2, (H + 72) * 2), Image.NEAREST).save(os.path.join(OUT, "..", "..", ".data", "scene-preview.png"))
    print("sahne katmanları yazıldı")


if __name__ == "__main__":
    main()
