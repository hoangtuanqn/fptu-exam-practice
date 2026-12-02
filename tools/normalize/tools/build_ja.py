"""Japanese screenshot exams: work/lane/ja_<t>.json (+ work/lane/ja_<t>_patch.json {"Qn.webp": {field: value}}) -> out_v2/<t>/images/Qn.webp
Gold FEPass frame, "(Choose 1 answer)" line, Japanese text in YuGothic (build_frames lang "ja"). usage: python -I tools/build_ja.py <thread> ..."""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames as bf  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
bf.JP = "C:/Windows/Fonts/YuGothM.ttc"  # medium weight, bigger text: near-identical kanji (問 / 間) must stay readable
bf.BODY = (26, 46)


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    for t in sys.argv[1:]:
        reads = json.loads((ROOT / "work" / "lane" / f"ja_{t}.json").read_text("utf-8"))
        pp = ROOT / "work" / "lane" / f"ja_{t}_patch.json"
        for name, fields in (json.loads(pp.read_text("utf-8")) if pp.exists() else {}).items():
            reads[name].update(fields)
        want = {f.name for f in (SRC / t / "images").glob("Q*.webp")}
        if want != set(reads):
            print(t, "MISMATCH missing", sorted(want - set(reads)), "extra", sorted(set(reads) - want))
        out = ROOT / "out_v2" / t / "images"
        out.mkdir(parents=True, exist_ok=True)
        df = ROOT / "work" / "reads" / f"{t}_drop.json"  # repeats the user ordered removed (same file work/complete.py reads)
        for name in set(json.loads(df.read_text("utf-8"))) if df.exists() else set():
            reads.pop(name, None)
            want.discard(name)
            (out / name).unlink(missing_ok=True)
        tall = []
        for name in sorted(set(reads) & want, key=lambda n: int(re.match(r"Q(\d+)", n).group(1))):
            r = reads[name]
            stem = [s.replace("$", r"\$").replace("chỗ trống;", "chỗ trống:") for s in r["stem"] if s.strip()]
            opts = [str(o).replace("$", r"\$") for o in r["options"]]
            assert stem and 2 <= len(opts) <= 8, (t, name)
            q = {"label": "MULTIPLE CHOICE", "stem": stem, "options": opts, "choose": 1, "lang": "ja"}
            y, h = bf.draw(q, str(out / name))
            if h > 720:
                tall.append((name, h))
        print(t, len(set(reads) & want), "of", len(want), "frames | tall", tall)


if __name__ == "__main__":
    main()
