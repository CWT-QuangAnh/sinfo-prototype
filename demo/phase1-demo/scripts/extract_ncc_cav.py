"""Thêm số CAV vào số đo NCC thật (real.json → ncc[mã][i].cavs).

Chạy sau extract_phase2_real.py:  python scripts/extract_ncc_cav.py
Đọc lại file DIMENSION DATA SUNPLA gốc trong docs\\Format ncc (cột K = CAV No.), cùng quy tắc với
src/phase2/excel/nccReader.ts: từ dòng 15, cột B = vị trí, L/M/N = giá trị, mỗi giá trị mang CAV của dòng.
Kiểm tra số đo đọc lại khớp số đo đã có; file không tìm thấy / không khớp thì bỏ qua (không có cavs).
"""

import json
import os
import sys
import warnings

import openpyxl

warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.dirname(HERE)
OUT_JSON = os.path.join(DEMO, "src", "phase2", "data", "real.json")
DOCS = os.path.join(os.path.dirname(os.path.dirname(DEMO)), "docs", "Format ncc")


def num(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    t = str(v).strip().replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def text(v):
    if v is None:
        return ""
    t = str(v).strip()
    return t[:-2] if t.endswith(".0") else t


def read(path):
    ws = openpyxl.load_workbook(path, data_only=True, read_only=True).worksheets[0]
    points, cavs = {}, {}
    for r in ws.iter_rows(min_row=15, max_row=600, values_only=True):
        r = list(r) + [None] * 20
        pos = text(r[1])
        if not pos:
            continue
        cav = num(r[10])
        for c in (11, 12, 13):
            v = num(r[c])
            if v is not None:
                points.setdefault(pos, []).append(v)
                cavs.setdefault(pos, []).append(int(cav) if cav is not None else None)
    return points, cavs


def main():
    files = {}
    for dp, _, fn in os.walk(DOCS):
        for f in fn:
            files.setdefault(f, []).append(os.path.join(dp, f))
    with open(OUT_JSON, encoding="utf8") as f:
        real = json.load(f)
    done = skipped = 0
    for code, recs in real["ncc"].items():
        for rec in recs:
            paths = files.get(rec["file"], [])
            if not paths:
                skipped += 1
                print("  không thấy file:", rec["file"])
                continue
            # Cùng tên file có thể nằm ở nhiều thư mục (bản gửi lại) → lấy bản có số đo khớp.
            cavs = None
            for path in paths:
                points, c = read(path)
                if all(
                    len(points.get(k, [])) == len(v) and all(abs(a - b) < 1e-9 for a, b in zip(points[k], v))
                    for k, v in rec["points"].items()
                ):
                    cavs = c
                    break
            if cavs is None:
                skipped += 1
                print("  số đo không khớp:", rec["file"])
                continue
            rec["cavs"] = {k: cavs[k] for k in rec["points"]}
            done += 1
    with open(OUT_JSON, "w", encoding="utf8") as f:
        json.dump(real, f, ensure_ascii=False, indent=1)
    print(f"cavs: {done} file, bỏ qua {skipped}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
