"""Makes each design's pictures from the 3D renders: ink and screentone (Manga), pixel sprites (Pixel Quest) and cut-paper
stickers (Paper Craft), written to app/img/<design>/*.webp. Sunset Pop uses the renders as they are (app/img/*.webp).

First render lossless sources (the app served on :8000):
    FORMAT=png OUT=/tmp/klsrc PLAYWRIGHT=... node tools/render_assets.mjs
then:
    python3 tools/skin_art.py /tmp/klsrc
Needs Pillow and numpy.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'img')
INK = (24, 20, 28)


def arr(im):
    return np.asarray(im, dtype=np.float32) / 255.0


def to_img(a):
    return Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8))


def grow(mask, px):
    """Dilate a 0/255 L-mode mask by about px pixels."""
    m = mask
    while px > 0:
        k = min(px, 3)
        m = m.filter(ImageFilter.MaxFilter(2 * k + 1))
        px -= k
    return m


def pad(im, n):
    out = Image.new('RGBA', (im.width + 2 * n, im.height + 2 * n), (0, 0, 0, 0))
    out.paste(im, (n, n))
    return out


def regions(rgb, alpha, colours):
    """Label pixels by their nearest colour after quantising (flat areas of a render become regions)."""
    q = Image.fromarray(rgb).quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    lab = np.asarray(q, dtype=np.int16).copy()
    lab[alpha < 0.5] = -1
    return lab, np.asarray(q.convert('RGB'))


def borders(lab):
    """True where a pixel's label differs from its right or lower neighbour (region boundaries, one pixel wide)."""
    b = np.zeros(lab.shape, bool)
    b[:, :-1] |= lab[:, :-1] != lab[:, 1:]
    b[:-1, :] |= lab[:-1, :] != lab[1:, :]
    return b


def manga(src):
    """Ink outline, ink lines between colour areas, black for the darkest tones, 45-degree screentone dots for mid tones."""
    im = pad(src, 14)
    a = arr(im)
    alpha = a[..., 3]
    inside = alpha > 0.45
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    dark = 1 - lum
    h, w = lum.shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    cell = 5.0
    u, v = (x + y) / np.sqrt(2) / cell, (x - y) / np.sqrt(2) / cell
    r = np.sqrt((u - np.round(u)) ** 2 + (v - np.round(v)) ** 2) / 0.7071  # 0 at a dot centre, 1 at the cell corner
    tone = np.where(dark > 0.78, 0.0, np.where(dark < 0.2, 1.0, np.where(r < (dark - 0.12) * 1.05, 0.0, 1.0)))
    lab, _ = regions((a[..., :3] * 255).astype(np.uint8), alpha, 7)
    edge = borders(lab) & inside
    edge_im = grow(Image.fromarray((edge * 255).astype(np.uint8)), 1)
    tone[np.asarray(edge_im) > 0] = 0.0
    out = np.ones((h, w, 4), np.float32)
    out[..., :3] = np.where(tone[..., None] > 0.5, 1.0, np.array(INK) / 255)[...]
    sil = Image.fromarray((inside * 255).astype(np.uint8))
    ring = np.asarray(grow(sil, 5)) > 0
    out[..., 3] = np.where(ring, 1.0, 0.0)
    out[ring & ~inside, :3] = np.array(INK) / 255
    return to_img(out)


def pixel(src, grid):
    """Box-downsample to a grid, a dozen colours, hard alpha, a one-pixel ink outline, then blown up with nearest neighbour."""
    small = src.resize((grid, grid), Image.BOX)
    a = np.asarray(small, dtype=np.uint8).copy()
    inside = a[..., 3] > 110
    rgb = a[..., :3].astype(np.float32)
    grey = rgb.mean(axis=2, keepdims=True)
    rgb = np.clip(grey + (rgb - grey) * 1.25, 0, 255).astype(np.uint8)  # a little more saturated, as sprites are
    q = Image.fromarray(rgb).quantize(12, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    rgb = np.asarray(q).copy()
    out = np.zeros((grid, grid, 4), np.uint8)
    out[inside, :3] = rgb[inside]
    out[inside, 3] = 255
    near = np.zeros_like(inside)
    near[1:, :] |= inside[:-1, :]
    near[:-1, :] |= inside[1:, :]
    near[:, 1:] |= inside[:, :-1]
    near[:, :-1] |= inside[:, 1:]
    ring = near & ~inside
    out[ring, :3] = INK
    out[ring, 3] = 255
    return Image.fromarray(out).resize((grid * 8, grid * 8), Image.NEAREST)


# Pixel Quest's Rin is drawn by hand, pixel by pixel (front view, 26 x 26), not converted from the 3D render: at sprite size the
# render's soft shading turns the face to mush. Written at 8x; CSS shows it at 6x or 3x so every pixel stays square.
PX = {'k': (38, 32, 51), 'w': (255, 250, 243), 's': (234, 218, 204), 'c': (236, 74, 51), 'd': (181, 48, 31), 'g': (47, 62, 92), 'l': (110, 140, 196),
     'p': (255, 159, 178), 'h': (255, 255, 255), 'm': (184, 42, 60), 'y': (255, 196, 58), 'b': (143, 211, 255), 'B': (79, 168, 224)}
SW = SH = 26
def blank(): return [['.'] * SW for _ in range(SH)]
def rect(g, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): g[y][x] = c
def rrect(g, x0, y0, x1, y1, r, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            dx = max(x0 + r - x, 0, x - (x1 - r)); dy = max(y0 + r - y, 0, y - (y1 - r))
            if dx * dx + dy * dy <= r * r + r * 0.6: g[y][x] = c
def outline(g):
    out = [row[:] for row in g]
    for y in range(SH):
        for x in range(SW):
            if g[y][x] != '.': continue
            if any(0 <= x + dx < SW and 0 <= y + dy < SH and g[y + dy][x + dx] not in '.k' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): out[y][x] = 'k'
    return out
def pixel_rin(mood):
    g = blank()
    # pantograph and roof cap
    for x, y in [(9, 4), (10, 3), (11, 2), (12, 1), (13, 1), (14, 2), (15, 3), (16, 4)]: g[y][x] = 'k'
    rect(g, 10, 0, 15, 0, 'k')
    rrect(g, 8, 5, 17, 6, 1, 'c'); rect(g, 8, 6, 17, 6, 'd')
    # body
    rrect(g, 3, 7, 22, 20, 5, 'w')
    for y in range(9, 20): g[y][21] = 's' if g[y][21] == 'w' else g[y][21]
    for y in range(12, 20): g[y][20] = 's' if g[y][20] == 'w' else g[y][20]
    # windscreen with a glint
    rrect(g, 6, 9, 19, 11, 1, 'g'); g[9][8] = 'l'; g[9][9] = 'l'; g[10][7] = 'l'
    # skirt, lamps and wheels
    rrect(g, 2, 18, 23, 21, 1, 'c'); rect(g, 3, 21, 22, 21, 'd'); g[19][4] = 'y'; g[19][21] = 'y'
    rect(g, 5, 22, 8, 23, 'k'); rect(g, 17, 22, 20, 23, 'k')
    # face
    if mood == 'cheer':
        for x0 in (7, 15):
            g[14][x0] = 'k'; g[13][x0 + 1] = 'k'; g[13][x0 + 2] = 'k'; g[14][x0 + 3] = 'k'
        rect(g, 11, 15, 14, 15, 'k'); rect(g, 11, 16, 14, 16, 'm'); g[16][11] = 'k'; g[16][14] = 'k'; rect(g, 12, 17, 13, 17, 'k')
    else:
        for x0 in (8, 15):
            rect(g, x0, 13, x0 + 2, 16 if mood == 'oops' else 16, 'k'); g[13][x0] = 'h' if mood != 'oops' else 'k'
            if mood == 'oops': g[13][x0 + 2] = 'h'
        if mood == 'oops':
            rect(g, 12, 17, 13, 17, 'k')
            g[11][22] = 'b'; rect(g, 22, 12, 23, 13, 'b'); g[13][23] = 'B'
        else:
            g[17][11] = 'k'; g[17][14] = 'k'; rect(g, 12, 18, 13, 18, 'k')
    for x in (5, 6, 19, 20): g[17][x] = 'p'
    g = outline(g)
    return g
def sprite(g, s):
    im = Image.new('RGBA', (SW, SH), (0, 0, 0, 0))
    for y in range(SH):
        for x in range(SW):
            if g[y][x] != '.': im.putpixel((x, y), PX[g[y][x]] + (255,))
    return im.resize((SW * s, SH * s), Image.NEAREST)


def paper(src):
    """Flat paper colours, a faint grain, a white cut border and a soft shadow, like a sticker cut from coloured card."""
    im = pad(src, 16)
    a = np.asarray(im, dtype=np.uint8)
    alpha = a[..., 3].astype(np.float32) / 255
    inside = alpha > 0.5
    smooth = np.asarray(Image.fromarray(a[..., :3]).filter(ImageFilter.MedianFilter(5)))
    lab, flat = regions(smooth, alpha, 8)
    flat = flat.astype(np.float32) / 255
    # each paper layer casts a thin shadow on the one below it: darken one pixel below and right of each boundary
    edge = borders(lab) & inside
    sh = np.zeros_like(edge)
    sh[1:, 1:] = edge[:-1, :-1]
    flat[sh & inside] *= 0.86
    rng = np.random.default_rng(7)
    grain = Image.fromarray((rng.random(inside.shape) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    flat *= (0.95 + 0.07 * (np.asarray(grain, dtype=np.float32) / 255))[..., None]
    sil = Image.fromarray((inside * 255).astype(np.uint8))
    cut = grow(sil, 7).filter(ImageFilter.GaussianBlur(0.8))
    shadow = grow(sil, 7).filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.32))
    layer = lambda colour, mask: Image.merge('RGBA', (*Image.new('RGB', im.size, colour).split(), mask))
    out = Image.alpha_composite(Image.new('RGBA', im.size, (0, 0, 0, 0)), layer((64, 44, 30), shadow).transform(im.size, Image.AFFINE, (1, 0, -3, 0, 1, -5)))
    out = Image.alpha_composite(out, layer((255, 252, 244), cut))
    art = np.zeros(a.shape, np.uint8)
    art[..., :3] = np.clip(flat * 255 + 0.5, 0, 255).astype(np.uint8)
    art[..., 3] = np.where(inside, 255, 0)
    return Image.alpha_composite(out, Image.fromarray(art))


def main(src_dir):
    jobs = {'manga': lambda im, n: manga(im), 'pixel': lambda im, n: sprite(pixel_rin(n[4:]), 8) if n.startswith('rin-') else pixel(im, 32), 'paper': lambda im, n: paper(im)}
    names = sorted(f[:-4] for f in os.listdir(src_dir) if f.endswith('.png'))
    for skin, fn in jobs.items():
        os.makedirs(os.path.join(ROOT, skin), exist_ok=True)
        for n in names:
            im = Image.open(os.path.join(src_dir, n + '.png')).convert('RGBA')
            out = fn(im, n)
            out.save(os.path.join(ROOT, skin, n + '.webp'), 'WEBP', quality=88 if skin != 'pixel' else 100, lossless=skin == 'pixel', method=6)
        print(skin, len(names))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/klsrc')
