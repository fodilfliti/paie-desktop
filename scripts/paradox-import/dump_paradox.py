#!/usr/bin/env python3
"""Stream Paradox bddold tables to JSONL (one object per line).

Uses pypxlib for normal tables. historique_paie (~32MB) hangs pypxlib on open,
so it is dumped via paradox_raw.py (unique MATRICULE+MOIS_ANNEE).
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime
from pathlib import Path

try:
    from pypxlib import Table
except ImportError:
    print("ERROR: pypxlib required. pip install pypxlib", file=sys.stderr)
    sys.exit(1)

from paradox_raw import dump_table_jsonl as dump_raw_jsonl

# (stem, filename, mode)  mode: pxlib | raw
TABLES = [
    ("personnel", "personnel.DB", "pxlib"),
    ("enfants", "enfants.DB", "pxlib"),
    ("elements_paie", "elements_paie.DB", "pxlib"),
    ("historique_paie", "historique_paie.DB", "raw"),
    ("decomptes", "decomptes.db", "pxlib"),
    ("tb_grade", "tb_grade.DB", "pxlib"),
    ("tb_banque", "tb_banque.DB", "pxlib"),
    ("tb_service", "tb_service.DB", "pxlib"),
    ("tb_fonction", "tb_fonction.DB", "pxlib"),
]


def cell(val):
    if val is None:
        return None
    if isinstance(val, (date, datetime)):
        return val.isoformat()
    if isinstance(val, bytes):
        for enc in ("cp1256", "latin-1", "cp850"):
            try:
                return val.decode(enc)
            except Exception:
                continue
        return val.decode("latin-1", errors="replace")
    if isinstance(val, float):
        return val
    if isinstance(val, (int, bool)):
        return val
    return str(val).strip() if isinstance(val, str) else val


def resolve_path(db_root: Path, filename: str) -> Path | None:
    path = db_root / filename
    if path.exists():
        return path
    alt = db_root / filename.replace(".DB", ".db")
    if alt.exists():
        return alt
    alt2 = db_root / filename.replace(".db", ".DB")
    if alt2.exists():
        return alt2
    return None


def dump_pxlib(path: Path, out_path: Path) -> int:
    print(f"DUMP {path.name} -> {out_path.name} (pypxlib)", flush=True)
    # Algerian Paradox DBs use Arabic (Windows-1256), not DOS cp850.
    t = Table(str(path), encoding="cp1256", px_encoding="cp1256", px_decode_errors="replace")
    fields = list(t.fields.keys())
    n = 0
    with out_path.open("w", encoding="utf-8") as f:
        for row in t:
            obj = {}
            for name in fields:
                try:
                    obj[name] = cell(row[name])
                except Exception:
                    obj[name] = None
            f.write(json.dumps(obj, ensure_ascii=False) + "\n")
            n += 1
            if n % 5000 == 0:
                print(f"  … {n} rows", flush=True)
    t.close()
    print(f"  done {n} rows", flush=True)
    return n


def dump_table(db_root: Path, out_dir: Path, stem: str, filename: str, mode: str) -> int:
    path = resolve_path(db_root, filename)
    if path is None:
        print(f"SKIP missing {filename}", flush=True)
        return 0
    out_path = out_dir / f"{stem}.jsonl"
    if mode == "raw":
        print(f"DUMP {path.name} -> {out_path.name} (raw streamer)", flush=True)
        return dump_raw_jsonl(path, out_path)
    return dump_pxlib(path, out_path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--root",
        default=str(Path(__file__).resolve().parents[3] / "bddold"),
        help="Paradox folder (default: repo bddold)",
    )
    ap.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parents[2] / ".data" / "paradox-export"),
        help="Output JSONL folder",
    )
    ap.add_argument(
        "--only",
        default="",
        help="Comma-separated stems to dump (default: all)",
    )
    args = ap.parse_args()
    root = Path(args.root)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    if not root.is_dir():
        print(f"ERROR: root not found: {root}", file=sys.stderr)
        sys.exit(1)
    only = {s.strip() for s in args.only.split(",") if s.strip()}
    summary = {}
    for stem, filename, mode in TABLES:
        if only and stem not in only:
            continue
        summary[stem] = dump_table(root, out, stem, filename, mode)
    (out / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("SUMMARY", summary, flush=True)


if __name__ == "__main__":
    main()
