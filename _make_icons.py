# -*- coding: utf-8 -*-
import struct
import zlib
from pathlib import Path


def make_png(w: int, h: int, rgb=(30, 58, 95)) -> bytes:
    r, g, b = rgb
    raw = b"".join(b"\x00" + bytes([r, g, b]) * w for _ in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def ico_from_pngs(pngs: list[bytes]) -> bytes:
    count = len(pngs)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    data = b""
    for p in pngs:
        w, h = struct.unpack(">II", p[16:24])
        wb = 0 if w >= 256 else w
        hb = 0 if h >= 256 else h
        entries += struct.pack("<BBBBHHII", wb, hb, 0, 0, 1, 32, len(p), offset)
        offset += len(p)
        data += p
    return header + entries + data


out = Path("src-tauri/icons")
out.mkdir(parents=True, exist_ok=True)
p32 = make_png(32, 32)
p128 = make_png(128, 128)
p256 = make_png(256, 256)
(out / "32x32.png").write_bytes(p32)
(out / "128x128.png").write_bytes(p128)
(out / "icon.png").write_bytes(p256)
# Tauri expects this exact filename for retina icon
(out / "icon-256.png").write_bytes(p256)
(out / "icon.ico").write_bytes(ico_from_pngs([p32, p128, p256]))
print("icons written", (out / "icon.ico").stat().st_size)
