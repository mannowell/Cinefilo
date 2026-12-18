#!/usr/bin/env python3
"""Gera os ícones PWA (PNG) por código, só com a biblioteca padrão.

Desenho: película de cinema — fundo escuro, faixa âmbar com furos
laterais e triângulo de play branco. Sem imagens de terceiros.
Corre no build da Vercel (ver vercel.json) e pode correr localmente:
python3 scripts/generate-icons.py
Os PNG gerados não são commitados (ver .gitignore).
"""
import pathlib
import struct
import zlib

DARK = (20, 24, 29, 255)
AMBER = (232, 179, 61, 255)
WHITE = (238, 242, 245, 255)
TRANSPARENT = (0, 0, 0, 0)


def pixel(x, y, size, maskable):
    u, v = x / size, y / size
    if not maskable:
        r = 0.22
        cx = min(max(u, r), 1 - r)
        cy = min(max(v, r), 1 - r)
        if (u - cx) ** 2 + (v - cy) ** 2 > r ** 2:
            return TRANSPARENT
    # Faixa de película horizontal ao centro
    band_top, band_bottom = 0.30, 0.70
    if band_top <= v <= band_bottom:
        # Furos laterais da película
        for hole_u in (0.10, 0.90):
            for hole_v in (0.40, 0.60):
                if abs(u - hole_u) < 0.035 and abs(v - hole_v) < 0.045:
                    return DARK
        # Triângulo de play ao centro
        if 0.42 <= u <= 0.62:
            half = 0.13 * (1 - (u - 0.42) / 0.20)
            if abs(v - 0.50) <= half:
                return WHITE
        return AMBER
    return DARK


def write_png(path, size, maskable=False):
    ss = 2
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            acc = [0, 0, 0, 0]
            for dy in range(ss):
                for dx in range(ss):
                    c = pixel(x + (dx + 0.5) / ss, y + (dy + 0.5) / ss, size, maskable)
                    for i in range(4):
                        acc[i] += c[i]
            raw.extend(v // (ss * ss) for v in acc)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
           + chunk(b"IEND", b""))
    path.write_bytes(png)


def main():
    icons = pathlib.Path(__file__).resolve().parent.parent / "public" / "icons"
    icons.mkdir(parents=True, exist_ok=True)
    write_png(icons / "icon-192.png", 192)
    write_png(icons / "icon-512.png", 512)
    write_png(icons / "icon-maskable-512.png", 512, maskable=True)
    write_png(icons / "apple-touch-icon.png", 180)
    print("Ícones gerados em", icons)


if __name__ == "__main__":
    main()
