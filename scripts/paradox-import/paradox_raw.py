"""Pure-Python Paradox .DB streamer (no pxlib).

Used when pypxlib hangs on large tables such as historique_paie (~32MB).
Active rows: unique (MATRICULE, MOIS_ANNEE) when those columns exist,
otherwise unique Cle / first non-empty key — matching header px_numrecords
on historique_paie.
"""
from __future__ import annotations

import struct
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Tuple

# Paradox field type codes
_T_ALPHA = 1
_T_DATE = 2
_T_SHORT = 3
_T_LONG = 4
_T_CURRENCY = 5
_T_NUMBER = 6
_T_LOGICAL = 9
_T_MEMO = 12
_T_BLOB = 13
_T_TIME = 20
_T_TIMESTAMP = 21
_T_AUTOINC = 22


def _unpack_i(s: bytes) -> Optional[int]:
    v = struct.unpack(">i", s)[0]
    if v == 0:
        return None
    return v + (1 << 31) if v < 0 else v - (1 << 31)


def _unpack_h(s: bytes) -> Optional[int]:
    v = struct.unpack(">h", s)[0]
    if v == 0:
        return None
    return v + (1 << 15) if v < 0 else v - (1 << 15)


def _unpack_d(s: bytes) -> Optional[float]:
    if not s or s == b"\x00" * len(s):
        return None
    try:
        return -struct.unpack(">d", s)[0]
    except Exception:
        return None


def _to_date(s: bytes) -> Optional[str]:
    ordinal = _unpack_i(s)
    if ordinal is None:
        return None
    try:
        return date.fromordinal(ordinal).isoformat()
    except ValueError:
        return None


def _to_time(s: bytes) -> Optional[str]:
    seconds = _unpack_i(s)
    if seconds is None:
        return None
    seconds //= 1000
    try:
        return (datetime.min + timedelta(seconds=seconds)).time().isoformat()
    except Exception:
        return None


def _to_datetime(s: bytes) -> Optional[str]:
    raw = _unpack_d(s)
    if raw is None:
        return None
    seconds = int(raw // 1000)
    ordinal, rem = divmod(seconds, 86400)
    try:
        return (datetime.fromordinal(ordinal) + timedelta(seconds=rem)).isoformat()
    except ValueError:
        return None


def _alpha(raw: bytes, encoding: str) -> Optional[str]:
    text = raw.split(b"\x00")[0].decode(encoding, errors="replace").strip()
    return text if text else None


def _decode(ftype: int, raw: bytes, encoding: str) -> Any:
    if ftype == _T_ALPHA:
        return _alpha(raw, encoding)
    if ftype == _T_SHORT:
        return _unpack_h(raw)
    if ftype in (_T_LONG, _T_AUTOINC):
        return _unpack_i(raw)
    if ftype in (_T_CURRENCY, _T_NUMBER):
        return _unpack_d(raw)
    if ftype == _T_DATE:
        return _to_date(raw)
    if ftype == _T_TIME:
        return _to_time(raw)
    if ftype == _T_TIMESTAMP:
        return _to_datetime(raw)
    if ftype == _T_LOGICAL:
        v = _unpack_h(raw) if len(raw) == 2 else (_unpack_i(raw) if len(raw) == 4 else None)
        return bool(v) if v is not None else None
    if ftype in (_T_MEMO, _T_BLOB):
        return None
    return None


def parse_header(data: bytes) -> Dict[str, Any]:
    rec_size = struct.unpack_from("<H", data, 0)[0]
    hdr_size = struct.unpack_from("<H", data, 2)[0]
    max_table = data[5]
    n_recs = struct.unpack_from("<I", data, 6)[0]
    file_blocks = struct.unpack_from("<H", data, 10)[0]
    first_block = struct.unpack_from("<H", data, 14)[0]
    last_block = struct.unpack_from("<H", data, 16)[0]
    n_fields = data[0x21]
    defs: List[Tuple[int, int]] = []
    for i in range(n_fields):
        defs.append((data[0x78 + i * 2], data[0x78 + i * 2 + 1]))
    # Field names: null-separated after type/len array (and table name blob).
    names_blob = data[0x78 + n_fields * 2 : hdr_size]
    parts = names_blob.split(b"\x00")
    names: List[str] = []
    for p in parts:
        if not p:
            continue
        try:
            s = p.decode("cp1256", errors="replace").strip()
        except Exception:
            continue
        if not s or s.lower().endswith(".db"):
            continue
        names.append(s)
        if len(names) >= n_fields:
            break
    if len(names) < n_fields:
        names.extend(f"FIELD_{i}" for i in range(len(names), n_fields))
    else:
        names = names[:n_fields]
    return {
        "rec_size": rec_size,
        "hdr_size": hdr_size,
        "max_table": max_table,
        "n_recs": n_recs,
        "file_blocks": file_blocks,
        "first_block": first_block,
        "last_block": last_block,
        "n_fields": n_fields,
        "defs": defs,
        "names": names,
        "block_size": max_table * 1024,
    }


def iter_slot_records(data: bytes, header: Dict[str, Any], encoding: str = "cp1256") -> Iterator[Dict[str, Any]]:
    rec_size = header["rec_size"]
    hdr_size = header["hdr_size"]
    block_size = header["block_size"]
    file_blocks = header["file_blocks"]
    names: List[str] = header["names"]
    defs: List[Tuple[int, int]] = header["defs"]

    for bi in range(1, file_blocks + 1):
        off = hdr_size + (bi - 1) * block_size
        if off + 6 > len(data):
            break
        block = data[off : off + block_size]
        if len(block) < 6:
            break
        for i in range((block_size - 6) // rec_size):
            start = 6 + i * rec_size
            rec = block[start : start + rec_size]
            if len(rec) < rec_size:
                break
            if rec == b"\x00" * rec_size:
                continue
            obj: Dict[str, Any] = {}
            o = 0
            for name, (ft, fl) in zip(names, defs):
                raw = rec[o : o + fl]
                o += fl
                obj[name] = _decode(ft, raw, encoding)
            yield obj


def _row_key(row: Dict[str, Any]) -> Optional[Tuple[Any, ...]]:
    mat = row.get("MATRICULE")
    mois = row.get("MOIS_ANNEE")
    if mat and mois and isinstance(mois, str) and len(mois) == 6 and mois.isdigit():
        return ("paie", str(mat).strip(), mois)
    cle = row.get("Cle") or row.get("CLE")
    if cle is not None:
        return ("cle", cle)
    if mat:
        # enfants etc.
        enf = row.get("DT_NAIS") or row.get("DATE_NAIS") or row.get("N_ENFANT")
        return ("mat", str(mat).strip(), enf)
    return None


def stream_unique_rows(
    path: Path | str,
    encoding: str = "cp1256",
    prefer_higher_cle: bool = True,
) -> Tuple[List[str], Iterable[Dict[str, Any]], Dict[str, Any]]:
    """Return (field_names, iterator_or_list_of_rows, header_meta).

    Dedupes by natural key so historique matches header record count.
    """
    p = Path(path)
    data = p.read_bytes()
    header = parse_header(data)
    names = header["names"]

    best: Dict[Tuple[Any, ...], Dict[str, Any]] = {}
    order: List[Tuple[Any, ...]] = []
    for row in iter_slot_records(data, header, encoding=encoding):
        key = _row_key(row)
        if key is None:
            continue
        if key[0] == "paie":
            mois = key[2]
            if not (isinstance(mois, str) and len(mois) == 6 and mois.isdigit()):
                continue
        prev = best.get(key)
        if prev is None:
            best[key] = row
            order.append(key)
            continue
        if prefer_higher_cle:
            prev_cle = prev.get("Cle") or prev.get("CLE") or 0
            new_cle = row.get("Cle") or row.get("CLE") or 0
            try:
                if int(new_cle or 0) >= int(prev_cle or 0):
                    best[key] = row
            except Exception:
                best[key] = row

    def gen() -> Iterator[Dict[str, Any]]:
        for k in order:
            yield best[k]

    meta = {**header, "unique_rows": len(order), "path": str(p)}
    return names, gen(), meta


def dump_table_jsonl(path: Path | str, out_path: Path | str, encoding: str = "cp1256") -> int:
    import json

    names, rows, meta = stream_unique_rows(path, encoding=encoding)
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with out.open("w", encoding="utf-8") as f:
        for row in rows:
            # Keep only declared fields in header order
            obj = {name: row.get(name) for name in names}
            f.write(json.dumps(obj, ensure_ascii=False) + "\n")
            n += 1
            if n % 5000 == 0:
                print(f"  … {n} rows (raw)", flush=True)
    print(
        f"  raw done {n} unique (header claims {meta.get('n_recs')})",
        flush=True,
    )
    return n
