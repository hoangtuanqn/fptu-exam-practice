"""Reads (work/reads/<thread>_*.json) -> gates (rules/MODELS.md section 3) -> FEPass frames with build_frames.draw (the sibling tool's exact template).
usage: python -I tools/build_from_reads.py <threadId>       -> out_v2/<threadId>/images/Qn.webp (accepted pages) + work/reads/<thread>_rejects.json
Pages that fail a gate are NOT drawn: they are listed for the strong model. Nothing is written into the practice repo."""
import os
import glob, hashlib, json, re, sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames  # noqa: E402  (copy of the sibling tool's template)

ROOT = Path(__file__).resolve().parent.parent
SIB = ROOT.parent / "tool-convert-paper-fepass"

PYSTART = re.compile(r"^\s*(def |class |elif|else:|while .+:|for .+ in .+:|if .+:|try:|except|finally:|with .+:|import |from \w+ import|print\(|return|@\w+|#|\w+(\.\w+|\[.+\])*\s*(=|\+=|-=)\s*\S|\w+(\.\w+)*\(.*\)\s*$)")
PYKEY = re.compile(r"^\s*(def |class |elif|else:|while .+:|for .+ in .+:|if .+:|try:|except|with .+:|print\()")


def py_group(stem):
    """Python code lines kept in the stem as plain strings (indentation lost): one monospace block with the source indentation (Python is whitespace-sensitive, no re-indent)."""
    idx = [i for i, x in enumerate(stem) if isinstance(x, str) and PYSTART.match(x)]
    if len(idx) < 2 or not any(PYKEY.match(stem[i]) for i in idx):
        return stem
    if any(isinstance(x, str) and re.search(r"[;{}]\s*$|^#include|^\s*(public|private|protected)\s*:", x) for x in stem):
        return stem  # C / Java / C++ source, handled by the C-like grouping below
    a, b = idx[0], idx[-1]
    block = [x.rstrip() if isinstance(x, str) else "" for x in stem[a:b + 1]]
    cut = min((len(l) - len(l.lstrip()) for l in block if l.strip()), default=0)
    block = [l[cut:] for l in block]
    return stem[:a] + [{"code": block, "py": True}] + stem[b + 1:]


def qnum(s):  # question number of a file name: Q12.webp, Q12-1a2b3c4d.webp (hash suffix) -> 12
    m = re.match(r"Q(\d+)", s)
    return int(m.group(1)) if m else int(re.sub(r"\D", "", s))


def S(items):
    """Stem items as plain strings (a {"code": [...]} item contributes its lines)."""
    return [i if isinstance(i, str) else " ".join(i.get("code", [])) for i in items]


NUM = {"hai": 2, "ba": 3, "bốn": 4, "năm": 5, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6}
INLINE_CHOOSE = re.compile(r"\s*\(\s*(?:choose|select|pick)\s+(two|three|four|five|six|0?[2-6])(?:\s*(?:correct\s+)?(?:answers?|options?|statements?))?\s*\.?\s*\)|\s*\b(?:choose|select|check)\s+(two|three|four|five|six|0?[2-6])\s*(?:correct\s+)?(?:answers?|options?)\s*\.?|(?:(?<=[.?:])\s+|^\s*)(?:choose|select)\s+(two|three|four)\s*\.(?=\s*$)|\s*\(?\b(?:lựa\s+chọn|chọn)\s+(hai|ba|bốn|năm|0?[2-6])\s+(?:đáp\s+án|phương\s+án)(?:\s+đúng(?:\s+nhất)?)?\s*[.:]?\s*\)?", re.I)
WORD = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*")


def vocabulary():
    """Words seen at least twice in the sibling tool's batches and curriculum (as tools/ocr.py)."""
    c = Counter()
    for f in (SIB / "curriculum").rglob("*.md"):
        c.update(w.lower() for w in WORD.findall(f.read_text("utf-8", errors="ignore")))
    for f in (SIB / "question_sources").glob("*.json"):
        for q in json.loads(f.read_text("utf-8")).values():
            for v in (q.get("stem"), q.get("options")):
                for t in v if isinstance(v, list) else [v]:
                    if isinstance(t, str):
                        c.update(w.lower() for w in WORD.findall(t))
    known = {w for w, n in c.items() if n >= 2}
    db = ROOT / "work" / "qbank.db"  # words of questions already read and checked in earlier exams are verified vocabulary
    if db.exists():
        import sqlite3
        for stem, opts in sqlite3.connect(db).execute("select stem, options from questions where text_hash is not null"):
            for part in (json.loads(stem), json.loads(opts)):
                for t in part:
                    known |= {w.lower() for w in WORD.findall(str(t))}
    return known


def gates(name, r, known, exam_words):
    why = []
    o = r.get("options") or []
    if not 2 <= len(o) <= 8 or not r.get("stem") or any(not str(x).strip() for x in o):
        why.append("shape")
    if len({str(x).strip() for x in o}) < len(o):
        why.append("duplicate option")
    if not 0 <= int(r.get("choose", 1)) <= 8:
        why.append("choose")
    text = " ".join([*S(r.get("stem", [])), *map(str, o)])
    check = re.sub(r"_{3,}", " ", text)  # a printed blank is not a stray symbol
    if "[?]" in text or re.search(r"_|\(il\)", check):
        why.append("unsure/glued")
    odd = [w for w in WORD.findall(text) if len(w) > 2 and not w.isupper() and not re.search(r"[a-z][A-Z]", w) and w.lower() not in known and exam_words[w.lower()] < 3]  # camelCase = code identifier
    if odd:
        why.append("odd words " + " ".join(dict.fromkeys(odd)))
    flags = [k for k, v in (r.get("flags") or {}).items() if v and not (k == "code" and len(r.get("stem") or []) >= 3)]  # code transcribed by the reader (READ_PROMPT code rule) is accepted; the user spot-checks
    if flags:
        why.append("flags " + ",".join(flags))
    return why


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # Windows console (cp1258) cannot print every character
    thread = sys.argv[1]
    reads, strong = {}, set()
    for f in sorted(glob.glob(str(ROOT / "work" / "reads" / f"{thread}_[a-z].json"))):
        part = json.loads(Path(f).read_text("utf-8"))
        reads.update(part)
        if f.endswith("_d.json"):  # strong-model re-read of the rejects: final, only the shape gate applies
            strong |= set(part)
    ok = Path(ROOT / "work" / "reads" / f"{thread}_ok.json")  # rejects the strong model (this session) checked against the image: final, shape gate only
    if ok.exists():
        strong |= set(json.loads(ok.read_text("utf-8")))
    patch = ROOT / "work" / "reads" / f"{thread}_patch.json"  # {"Qn.webp": {field: value}}: corrections made by looking at the image (stem lines, choose, code items...)
    for name, fields in (json.loads(patch.read_text("utf-8")) if patch.exists() else {}).items():
        reads[name].update(fields)
        print(f"patch {name}: {', '.join(fields)}")
    fixes = Path(ROOT / "work" / "reads" / f"{thread}_fixes.json")  # [[file, old, new], ...] typo fixes, listed in the report
    for name, old, new in (json.loads(fixes.read_text("utf-8")) if fixes.exists() else []):
        r = reads[name]
        r["stem"] = [t.replace(old, new) if isinstance(t, str) else t for t in r["stem"]]
        r["options"] = [t.replace(old, new) for t in r["options"]]
        print(f"typo fix {name}: {old!r} -> {new!r}")
    # consolidated text + hashes of every read (rules/MODELS.md section 7), and exact repeats inside the exam
    norm = lambda t: re.sub(r"[^a-z0-9]+", " ", t.lower()).strip()
    h = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]
    final = {}
    for name, r in sorted(reads.items(), key=lambda kv: qnum(kv[0])):
        stem, opts = norm(" ".join(S(r["stem"]))), [norm(str(o)) for o in r["options"]]
        final[name] = {"choose": int(r.get("choose", 1)), "choose_line": r.get("choose_line", True), "stem": r["stem"], "options": r["options"], "flags": r.get("flags", {}),
                       "hash": h(stem + "|" + "|".join(opts)), "hash_sorted_options": h(stem + "|" + "|".join(sorted(opts))), "stem_hash": h(stem)}
    seen = {}
    for name, v in final.items():
        seen.setdefault(v["hash"], []).append(name)
    for g in seen.values():
        if len(g) > 1:
            print("EXACT REPEAT inside the exam:", g)
    # repeats the user ordered dropped (<thread>_drop.json): no frame, the rest renumbered 1..N, old-to-new map saved (qbank.py add uses it)
    dropf = ROOT / "work" / "reads" / f"{thread}_drop.json"
    drop = set(json.loads(dropf.read_text("utf-8"))) if dropf.exists() else set()
    order = [n for n in final if n not in drop]
    newname = {n: f"Q{i}.webp" for i, n in enumerate(order, 1)} if drop else {n: n for n in final}
    if drop:
        first = {v["hash"]: g[0] for v in final.values() for g in [seen[v["hash"]]]}
        (ROOT / "work" / "reads" / f"{thread}_map.json").write_text(json.dumps({"removed": {d: "duplicate of " + first[final[d]["hash"]] for d in sorted(drop)}, "renumbered": {o: n for o, n in newname.items() if o != n}}, indent=1), encoding="utf-8")
    (ROOT / "work" / "reads" / f"{thread}.json").write_text(json.dumps({newname[n]: final[n] for n in order}, ensure_ascii=False, indent=1), encoding="utf-8")
    known = vocabulary()
    exam_words = Counter(w.lower() for r in reads.values() for w in set(WORD.findall(" ".join([*S(r.get("stem", [])), *map(str, r.get("options", []))]))))
    out = ROOT / "out_v2" / thread / "images"
    out.mkdir(parents=True, exist_ok=True)
    cache_f = ROOT / "work" / "framecache" / f"{thread}.json"
    cache_f.parent.mkdir(exist_ok=True)
    cache = json.loads(cache_f.read_text("utf-8")) if cache_f.exists() else {}
    flags = set(sys.argv[2:])  # --force: redraw all; --seed: record the keys of the frames that exist now without drawing; Qn.webp ...: redraw only those
    only = {a for a in flags if a.endswith(".webp")}
    newcache = {}
    rejects, ok, jobs = {}, 0, []
    for name, r in sorted(reads.items(), key=lambda kv: qnum(kv[0])):
        if name in drop:
            continue
        why = [w for w in gates(name, r, known, exam_words) if name not in strong or w in ('shape', 'choose')]
        if why:
            rejects[name] = why
            continue
        q = {"stem": [x.replace("$", r"\$") if isinstance(x, str) else x for x in r["stem"]], "options": [str(x).replace("$", r"\$") for x in r["options"]], "choose": int(r.get("choose", 1))}
        q["stem"] = [x for x in (re.sub(r"^\(\d{4,6}\)\s*", "", x) if isinstance(x, str) else x for x in q["stem"]) if not (isinstance(x, str) and not x.strip())]  # printed question-bank ids "(24923)" are not question text
        if not (r.get("flags") or {}).get("code"):  # dotted leader blanks ("........") -> the standard blank "______" (not in code questions)
            q["stem"] = [re.sub(r"\.{4,}|…{2,}", "______", x) if isinstance(x, str) else x for x in q["stem"]]
            q["options"] = [re.sub(r"\.{4,}|…{2,}", "______", x) for x in q["options"]]
        n_inline, stem2 = 0, []  # "(Choose two.)" / "(Select TWO answers)" printed inside the stem -> out of the text, up to the "(Choose N answers)" line under the header (user, 2026-11-29)
        for x in q["stem"]:
            if isinstance(x, str):
                m = INLINE_CHOOSE.search(x)
                if m:
                    n_inline = max(n_inline, NUM[(m.group(1) or m.group(2) or m.group(3) or m.group(4)).lower().lstrip("0") or "0"])
                    x = INLINE_CHOOSE.sub("", x).strip()
                    if not x:
                        continue
            stem2.append(x)
        if n_inline:
            q["stem"], q["choose"] = stem2, n_inline
            r = {**r, "choose": n_inline, "choose_line": True}
        if int(r.get("choose", 1)) > 1 and not n_inline and re.search(r"(choose|select)\s+(two|three|four|2|3|4)", " ".join(S(q["stem"])), re.I):
            q["choose"] = 0  # the stem itself says "(Choose two.)": the source has no separate line, the frame must not invent one
            print(f"no 'Choose' line on {name}: asked inline in the stem")
        if r.get("choose_line") is False and not n_inline and re.search(r"(choose|select|check|tick)\s+(two|three|four|2|3|4|multiple|all)\b|all that apply|that all apply|one or more\)|(choose|select) one or more|more than one (correct )?answers?|(?<!in)correct answers|chọn (các|nhiều|tất cả) (đáp án|phương án)|chọn (tất cả|nhiều)", " ".join(S(r["stem"])), re.I):
            q["choose"] = 0  # the question itself asks for several answers but prints no "(Choose N answer)" line: no line (LAYOUT.md section 6), reported
            print(f"no 'Choose' line on {name}: the stem asks for several answers")
        q["stem"] = py_group(q["stem"])  # Python lines (any question, flagged or not) -> one monospace block
        if (r.get("flags") or {}).get("code"):  # C-like source lines -> one monospace block, re-indented by nesting (rules/LAYOUT.md section 3, tools/indent.py)
            import indent
            q["stem"] = [x for x in q["stem"] if not (isinstance(x, str) and not x.strip())]  # blank source lines would split one code block in two
            clike = re.compile(r"^(#include|#define|else\b|\{|\})|[;{}]\s*$|^(for|if|while|switch)\s*\(.*\)\s*$|^(case\b.*|default\s*):\s*$|^(int|char|float|double|void|long|unsigned|struct)\b[^?]*\)\s*$|^(@\w+|/\*|\*/|//|\}\s*(catch|else|finally)\b)|^(public|private|protected|static|abstract|final|class|interface|import|package|try|catch|finally|return|throw|System\.)\b.*[;{}(]\s*$|^[A-Z]\w*(<[^>]*>)?\s+\w+\s*=.*;\s*$|^(Algorithm|Purpose|Pre|Post|Return|Input|Output|Procedure|Function)\s*:|←|<-|^return\b|^(begin|end|endif|endwhile|repeat|until|loop|then)\b|^\s*(public|private|protected)\s*:\s*$|^\s*</?(script|style|html|body|head|div)\b[^>]*>\s*$|^GO$|\s(do|then)\s*$|(?-i:^(CREATE|ALTER|DROP|SELECT|INSERT|UPDATE|DELETE|DECLARE|EXEC|EXECUTE)\s+[A-Za-z@*])|\?[^?]*:\s*$")
            def code_block(lines):  # < > are comparison / include brackets in C, not HTML tags: hide them from the HTML-aware indenter
                safe = [l.replace("<", "‹").replace(">", "›").replace("\$", "$") for l in lines]
                return [l.replace("‹", "<").replace("›", ">") for l in indent.fmt(safe)]
            out_stem, run = [], []
            for line in q["stem"]:
                if isinstance(line, str) and clike.search(line.strip()) and not line.rstrip().endswith("?"):
                    run.append(line.strip()); continue
                if run: out_stem.append({"code": code_block(run)}); run = []
                out_stem.append(line)
            if run: out_stem.append({"code": code_block(run)})
            idx = [i for i, x in enumerate(out_stem) if isinstance(x, dict) and "code" in x and not x.get("py")]
            if len(idx) >= 2:  # short plain lines squeezed between two pieces of one program (pseudocode lines the patterns missed) belong to the code block
                lo, hi = idx[0], idx[-1]
                mid = out_stem[lo + 1:hi]
                if all((isinstance(x, dict) and "code" in x) or (isinstance(x, str) and len(x) < 90 and not x.rstrip().endswith((":", "?"))) for x in mid):
                    lines = [l.strip() for x in out_stem[lo:hi + 1] for l in (x["code"] if isinstance(x, dict) else [x])]
                    out_stem = out_stem[:lo] + [{"code": code_block(lines)}] + out_stem[hi + 1:]
            q["stem"] = out_stem
        if (r.get("flags") or {}).get("code"):  # consecutive CLI prompt lines (R1(config)# ..., Switch> ...) -> one monospace code block
            cli, out_stem, run = re.compile(r"^[A-Za-z][\w-]*(\([^)]*\))?[#>]"), [], []
            for line in q["stem"]:
                if isinstance(line, str) and cli.match(line):
                    run.append(line); continue
                if run: out_stem.append({"code": run}); run = []
                out_stem.append(line)
            if run: out_stem.append({"code": run})
            q["stem"] = out_stem
        st = q["stem"]  # audit: plain text lines stuck between / right after code blocks usually are code the patterns missed
        ci = [i for i, x in enumerate(st) if isinstance(x, dict) and "code" in x]
        if ci:
            odd = [x for i, x in enumerate(st) if isinstance(x, str) and x.strip() and (ci[0] < i < ci[-1] or (i == ci[-1] + 1 and not x.rstrip().endswith("?") and len(st) > i + 1))]
            if odd:
                print(f"CHECK mixed code/text {name}: {odd[:3]}")
        fig = ROOT / "work" / "assets" / thread / (Path(name).stem + ".png")
        if ((r.get("flags") or {}).get("figure") or (r.get("flags") or {}).get("table")) and fig.exists():  # picture block cropped by tools/crop_figures.py -> right column
            q["stem"].append({"img": f"work/assets/{thread}/{fig.name}", "maxw": 880, "maxh": 590})
        key = hashlib.sha1(json.dumps(q, sort_keys=True, ensure_ascii=False, default=str).encode("utf-8")).hexdigest()
        dst = out / newname[name]
        newcache[newname[name]] = key
        same = cache.get(newname[name]) == key and dst.exists()  # unchanged question, frame already there: no redraw
        if "--seed" in flags and dst.exists():
            ok += 1; continue
        if (only and name not in only and newname[name] not in only) or (same and "--force" not in flags and not only):
            ok += 1; continue
        jobs.append((q, str(dst)))
        ok += 1
    if len(jobs) > 1 and int(os.environ.get("BUILD_JOBS", 8)) > 1:  # frames are independent: draw them in parallel processes (sibling RULES.md section 6, 12 s instead of 72 s)
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(max_workers=int(os.environ.get("BUILD_JOBS", min(8, os.cpu_count() or 1)))) as ex:
            res = list(ex.map(build_frames._draw_one, jobs))
    else:
        res = [build_frames._draw_one(j) for j in jobs]
    tall = [(Path(j[1]).name, r[1]) for j, r in zip(jobs, res) if r[1] > 720]
    if tall:
        print("frames above 720 px (report):", tall)
    if not only:
        cache_f.write_text(json.dumps(newcache), "utf-8")
        for f in out.glob("Q*.webp"):
            if f.name not in newcache:
                f.unlink()  # frame of a question that is gone or renumbered
    print(f"redrawn {len(jobs)} of {ok} frames")
    (ROOT / "work" / "reads" / f"{thread}_rejects.json").write_text(json.dumps(rejects, indent=1), encoding="utf-8")
    print(f"{len(reads)} reads: {ok} drawn, {len(rejects)} sent to the strong model")
    for k, v in rejects.items():
        print(" ", k, "|", "; ".join(v))


if __name__ == "__main__":
    main()
