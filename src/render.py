"""各案の平面図と家相重ね図（方位A/B）をPNGに描く。"""
import json
import math
import sys

import matplotlib
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Wedge

matplotlib.use("Agg")
plt.rcParams["font.family"] = ["Yu Gothic", "MS Gothic"]

SECTOR_KIMON = (15, 75)
SECTOR_URAKIMON = (195, 255)
RADIUS = 16000


def to_xy(pt):
    """図面座標(x=南北, y=東西)を描画座標(横=y, 縦=x)へ。"""
    return (pt[1], pt[0])


def rect_poly(r):
    return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]


def direction(orient, bearing_deg):
    b = math.radians(bearing_deg)
    n, e = orient["N"], orient["E"]
    return (n[0] * math.cos(b) + e[0] * math.sin(b),
            n[1] * math.cos(b) + e[1] * math.sin(b))


def draw_plan(ax, plan, level, phase):
    for r in plan["rooms"]:
        if r["lv"] != level or (r.get("phase") and r["phase"] != phase):
            continue
        face = "#eef3f7" if not r.get("outdoor") else "#f5f5f0"
        ax.add_patch(Polygon([to_xy(p) for p in r["poly"]], closed=True,
                             fc=face, ec="#9aa", lw=0.5))
        xs = [p[0] for p in r["poly"]]
        ys = [p[1] for p in r["poly"]]
        ax.text(sum(ys) / len(ys), sum(xs) / len(xs), r["name"],
                ha="center", va="center", fontsize=6)
    for w in plan["walls"].get(level, []):
        opt = w[6] if len(w) > 6 and w[6] else {}
        if opt.get("phase") and opt["phase"] != phase:
            continue
        a, b = to_xy(w[:2]), to_xy(w[2:4])
        ax.plot([a[0], b[0]], [a[1], b[1]], color="#333",
                lw=2.2 if w[4] == "e" else 1.2)
    for o in plan.get("openings", []):
        if o["lv"] != level or (o.get("phase") and o["phase"] != phase):
            continue
        color = {"win": "#4a90d9", "open": "#ffffff"}.get(o["t"], "#d98a2b")
        if o["ax"] == "y":
            seg = ([o["a"], o["b"]], [o["at"], o["at"]])
        else:
            seg = ([o["at"], o["at"]], [o["a"], o["b"]])
        ax.plot(seg[1], seg[0], color=color, lw=2.6)
    items = [f for f in plan["fixtures"] if f["lv"] == level]
    items += [f for f in plan["furniture"] if f["lv"] == level]
    for f in items:
        if f.get("phase") and f["phase"] != phase:
            continue
        rot = f.get("rot", 0) % 180
        w, d = (f["d"], f["w"]) if rot == 90 else (f["w"], f["d"])
        if f.get("kind") == "kitchen":
            w, d = f["w"], f["d"]
        r = [f["x"] - w / 2, f["y"] - d / 2, f["x"] + w / 2, f["y"] + d / 2]
        ax.add_patch(Polygon([to_xy(p) for p in rect_poly(r)], closed=True,
                             fc="#c9d6c0" if "kind" in f else "#e4d8c4",
                             ec="#777", lw=0.4))


def draw_kaso(ax, kaso, level, key):
    orient = kaso["orient"][key]
    c = kaso["center"][level]
    cx, cy = to_xy(c)
    for lo, hi in (SECTOR_KIMON, SECTOR_URAKIMON):
        for b in range(lo, hi):
            p1 = direction(orient, b)
            p2 = direction(orient, b + 1)
            tri = [(cx, cy), (cx + p1[1] * RADIUS, cy + p1[0] * RADIUS),
                   (cx + p2[1] * RADIUS, cy + p2[0] * RADIUS)]
            ax.add_patch(Polygon(tri, closed=True, fc="#f2b8b8",
                                 ec="none", alpha=0.35))
    for b, style in ((0, "-"), (90, "-"), (45, "--"), (135, "--")):
        v = direction(orient, b)
        ax.plot([cx - v[1] * RADIUS, cx + v[1] * RADIUS],
                [cy - v[0] * RADIUS, cy + v[0] * RADIUS],
                color="#b03030", lw=0.8, ls=style)
    v = direction(orient, 0)
    ax.annotate("N", (cx + v[1] * 2500, cy + v[0] * 2500), color="#b03030")
    ax.plot([cx], [cy], "o", color="#b03030")
    for it in kaso["items"]:
        if it["lv"] != level:
            continue
        is_ng = it["ngA"] if key == "A" else it["ngB"]
        poly = it.get("poly") or rect_poly(it["rect"])
        ax.add_patch(Polygon([to_xy(p) for p in poly], closed=True,
                             fc="none", ec="#e00000" if is_ng else "#1a8a3a",
                             lw=1.4))


def main(key):
    plans = json.load(open("plans.json", encoding="utf8"))
    kaso = json.load(open("kaso.json", encoding="utf8"))
    plan = plans[key]
    fig, axes = plt.subplots(3, 2, figsize=(16, 15))
    for col, level in enumerate(("1F", "2F")):
        panels = (("now", None), ("now", "A"), ("now", "B"))
        if level == "2F":
            panels = (("future", None), ("now", "A"), ("now", "B"))
        for row, (phase, orient_key) in enumerate(panels):
            ax = axes[row][col]
            draw_plan(ax, plan, level, phase)
            if orient_key:
                draw_kaso(ax, kaso[key], level, orient_key)
            ax.set_xlim(-800, 14000)
            ax.set_ylim(-800, 6300)
            ax.set_aspect("equal")
            title = f"{key} {level} {phase}"
            if orient_key:
                title += f" 家相 方位{orient_key}"
            ax.set_title(title, fontsize=9)
            ax.tick_params(labelsize=6)
    fig.tight_layout()
    fig.savefig(f"plan_{key}.png", dpi=110)


if __name__ == "__main__":
    for plan_key in sys.argv[1:]:
        main(plan_key)
