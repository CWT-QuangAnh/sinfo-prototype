"""Trích dữ liệu thật của 4 mã dùng trong Phase 2 từ app c-QMS (2_Phase2/app) sang phase1-demo.

Chạy:  python scripts/extract_phase2_real.py
Ghi:   src/phase2/data/real.json  +  public/p2/{templates,guides,drawings}/...

4 mã thật (còn lại Phase 2 dùng dữ liệu mock của Phase 1):
  IQC  H07A13000011  8 JSHAFT 50T        SUNPLA   checksheet Excel, thay đổi thiết kế VS260901
  IQC  K17A13097020  SETTER NAIL 50T DX  SUNPLA   hướng dẫn đo có ảnh
  OQC  D16A18097011  MCA 15TL (Brother)  BROTHER  bản vẽ, form Brother, Data xuất hàng
  IPQC H09A18000004  bobbin 15TL chèn pin         form IPQC thật
"""

import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.dirname(HERE)
APP = os.path.join(os.path.dirname(DEMO), "app")
REAL = os.path.join(APP, "src", "mock", "legacy", "real")
OUT_JSON = os.path.join(DEMO, "src", "phase2", "data", "real.json")
OUT_PUBLIC = os.path.join(DEMO, "public", "p2")

IQC_PARTS = ["H07A13000011", "K17A13097020"]
TEMPLATES = {
    "H07A13000011": "cf-sunpla-h07a13000011",
    "K17A13097020": "cf-sunpla-k17a13097020",
    "D16A18097011": "cf-brother-mca15tl",
    "H09A18000004": "cf-pin-15tl",
}


def load(name):
    with open(os.path.join(REAL, name), encoding="utf8") as f:
        return json.load(f)


def iqc_items(tpl):
    out = []
    for i, it in enumerate(tpl["items"]):
        size = str(it.get("size") or "")
        appearance = "NGOẠI QUAN" in size.upper() or it.get("tool") == "VI"
        lsl, usl = it.get("lsl"), it.get("usl")
        if appearance or (lsl is None and usl is None):
            out.append({
                "key": f"{i + 1}", "no": str(it["pos"]), "name": it.get("name") or size.title(),
                "spec": size if not it.get("tol") else f"{size} {it['tol']}", "tool": it.get("tool") or "",
                "kind": "confirm", "nominal": None, "lsl": None, "usl": None, "unit": "",
            })
            continue
        out.append({
            "key": f"{i + 1}", "no": str(it["pos"]), "name": it.get("name") or "",
            "spec": f"{size} {it.get('tol') or ''}".strip(), "tool": it.get("tool") or "",
            "kind": "measure", "nominal": it.get("nominal"),
            "lsl": None if lsl is None else round(lsl, 6), "usl": None if usl is None else round(usl, 6), "unit": "mm",
        })
    return out


def main():
    iqc = load("iqc.json")
    sunpla = next(s for s in iqc["suppliers"] if s["code"] == "SUNPLA")
    parts = []
    for code in IQC_PARTS:
        tpl = sunpla["templates"][code]
        lots = [l for l in sunpla["lots"] if l["part"] == code and l.get("inspected")]
        parts.append({
            "code": code, "name": tpl["partName"], "rev": tpl["rev"], "supplier": "SUNPLA",
            "items": iqc_items(tpl), "realLots": len(lots),
        })

    brother = load("oqcBrother.json")["sheets"][0]
    oqc = {
        "code": "D16A18097011", "customerPartNo": brother["customerPartNo"], "model": brother["model"],
        "name": brother["partName"], "formNo": brother["formNo"], "plan": brother["plan"], "customer": "BROTHER",
        "sourceFile": load("oqcBrother.json")["file"],
        "items": [{"no": it["no"], "name": it["name"], "spec": it["spec"], "method": it["method"],
                   "numeric": any(isinstance(v, (int, float)) for v in it["values"])} for it in brother["items"]],
    }

    ipqc = load("ipqc.json")
    pin = next(f for f in ipqc["forms"] if f["key"] == "pin-15tl")

    cells = load("templateCells.json")
    templates = load("templates.json")
    tpl_out = {}
    os.makedirs(os.path.join(OUT_PUBLIC, "templates"), exist_ok=True)
    for code, key in TEMPLATES.items():
        src = os.path.join(APP, "public", templates[key]["file"])
        ext = os.path.splitext(src)[1]
        shutil.copyfile(src, os.path.join(OUT_PUBLIC, "templates", key + ext))
        tpl_out[code] = {"key": key, "file": f"p2/templates/{key}{ext}", "fileName": templates[key]["fileName"],
                         "cells": cells.get(key)}

    guide = next(g for g in load("measureGuide.json")["guides"] if g["part"] == "K17A13097020")
    gdir = os.path.join(OUT_PUBLIC, "guides", "K17A13097020")
    os.makedirs(gdir, exist_ok=True)
    for f in os.listdir(os.path.join(APP, "public", "guides", "K17A13097020")):
        shutil.copyfile(os.path.join(APP, "public", "guides", "K17A13097020", f), os.path.join(gdir, f))
    for it in guide["items"]:
        for img in it["images"]:
            img["src"] = "p2/" + img["src"]
    for img in guide.get("setupImages") or []:
        img["src"] = "p2/" + img["src"]

    os.makedirs(os.path.join(OUT_PUBLIC, "drawings"), exist_ok=True)
    shutil.copyfile(os.path.join(APP, "public", "drawings", "D16A18097011.jpg"),
                    os.path.join(OUT_PUBLIC, "drawings", "D16A18097011.jpg"))

    dc = load("designChanges.json")
    rows = dc.get("rows") or dc.get("changes") or next(v for v in dc.values() if isinstance(v, list))
    codes = set(TEMPLATES)
    changes = [r for r in rows if any(c in json.dumps(r, ensure_ascii=False) for c in codes)]

    # Số đo thật của phiếu Brother lô 260929 (dùng cho phiếu demo chờ Manager duyệt).
    oqc["realValues"] = {str(it["no"]): it["values"] for it in brother["items"]}
    oqc["realLot"] = brother["lotNo"]
    oqc["realQty"] = brother["qty"]

    # Mọi số đo NCC (DIMENSION DATA SUNPLA) của 2 mã IQC: phiếu demo dùng file mới nhất, SPC so TB NCC ⇄ nội bộ theo lô.
    ncc = {}
    for code in IQC_PARTS:
        recs = sorted([r for r in sunpla["ncc"] if r["part"] == code and r.get("produced")], key=lambda r: r["produced"])
        ncc[code] = [{"file": r["file"], "measured": r["measured"], "produced": r["produced"],
                      "points": {k: v["values"] for k, v in r["points"].items() if v["values"]}} for r in recs]

    # Danh sách thiết bị đo thật của SMTV (sheet IQC+IPQC và OQC).
    import openpyxl
    docs = os.path.join(os.path.dirname(os.path.dirname(DEMO)), "docs")
    f = next(x for x in os.listdir(docs) if x.startswith("List") and x.endswith(".xlsx"))
    wb = openpyxl.load_workbook(os.path.join(docs, f), data_only=True, read_only=True)
    devices = []
    for ws, dept_default in ((wb["IQC+IPQC"], None), (wb["OQC"], "OQC")):
        for r in ws.iter_rows(min_row=9, values_only=True):
            r = list(r)
            while r and r[0] is None:
                r.pop(0)
            r += [None] * 12
            if not isinstance(r[0], (int, float)) or not r[1]:
                continue
            clean = lambda v: " ".join(str(v).split()) if v is not None else ""
            devices.append({
                "name": clean(r[1]), "model": clean(r[2]), "serial": clean(r[4]), "spec": clean(r[5]),
                "maker": clean(r[6]), "code": clean(r[7]),
                "dept": dept_default or clean(r[8]),
                "transfer": clean(r[8]) if dept_default else "",
                "ipad": clean(r[9]) if dept_default and len(r) > 9 else "",
            })

    out = {"iqcParts": parts, "oqcBrother": oqc, "ipqcPin15tl": pin, "templates": tpl_out,
           "guide": guide, "designChanges": changes, "ncc": ncc, "devices": devices}
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("ok", OUT_JSON, os.path.getsize(OUT_JSON), "bytes;", len(changes), "design changes")


if __name__ == "__main__":
    sys.exit(main())
