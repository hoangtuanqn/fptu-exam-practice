"""Single build tool for every subject (RULES.md section 12 style: gold header, template logo, one font size).
Usage: python build_frames.py <SUBJECT_FOLDER> <batch_glob> [N N ...]   (N = redraw only those frames)
  e.g. python build_frames.py ASI101_SP26_FE "ASI101_FE_batch_*.json"
Reads question_sources/<batch_glob>, writes <SUBJECT_FOLDER>/images/Q{N}.webp (FE or 20+ questions), or <SUBJECT_FOLDER>/Q{N}.webp (flat: PE and papers under 20 items);
ans.json only when the batch holds answers (the user asked for them, rules/SOURCE.md).
Batch format: {"N": {"src": "...", "stem": ["text", ...], "options": ["..."], "answer": "X" or ["A","D"], "choose": 1, "answer_source": "solved"}}
  stem items are paragraphs; "choose" (default 1) sets the "(Choose N answer)" line.
"""
import glob, io, json, os, pathlib, re, sys
from PIL import ImageFilter, Image, ImageDraw, ImageFont

W, H = 1920, 720
HDR_H = 34
HDR_BG = (255, 243, 207)      # #fff3cf
HDR_LINE = (236, 212, 138)    # #ecd48a
ACCENT = (245, 176, 20)       # #f5b014
LABEL = (90, 58, 16)          # #5a3a10
LEFT = 41
TOP = 53
BODY = (18, 36)               # one font px and one pitch for every question of a subject
MAX_W = 1000
WIDE_W = 1600       # long prose that does not fit 720 at MAX_W uses this width (stops left of the logo)
LOGO = pathlib.Path(__file__).resolve().parent.parent / "assets" / "logo.png"
REG = "C:/Windows/Fonts/arial.ttf"
BOLD17 = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 17)
ROOT = pathlib.Path(__file__).resolve().parent.parent
MAX_BYTES = 90 * 1024  # user 2026-11-29: sharp frames matter more than the old 20 KB cap (was 20480, forced quality below 40 on busy frames)
COLS_MAX_BYTES = 150 * 1024  # exception: long multi-column text frames

CJK = "C:/Windows/Fonts/msyh.ttc"
SYM = "C:/Windows/Fonts/seguisym.ttf"  # fallback for glyphs Arial lacks (forall, exists, ...)
JP = "C:/Windows/Fonts/YuGothR.ttc"
LANG = [None]  # "ja" while drawing a question with "lang": "ja"
_F = {}
def fnt(path, px):
    return _F.setdefault((path, px), ImageFont.truetype(path, px))

def runs(s, px):
    """Split into (text, font, dy). Markup: x^{2} = superscript. Chars above U+2000 use the symbol font."""
    out = []
    for i, part in enumerate(re.split(r"\^\{([^}]*)\}", s)):
        if i % 2:
            out.append((part, fnt(REG, round(px * 0.65)), -round(px * 0.35)))
        elif re.search(r"[⺀-鿿＀-￯]", part):  # Chinese text and its pinyin: whole string in YaHei, Arial has no CJK
            out.append((part, fnt(JP if LANG[0] == "ja" else CJK, px), 0))
        else:
            for m in re.finditer(r"[^ -￿]+|[ -￿]+", part):
                t = m.group()
                out.append((t, fnt(SYM if ord(t[0]) >= 0x2200 or 0x2070 <= ord(t[0]) <= 0x209F else REG, px), 0))  # Arial lacks sub/superscript digits (U+2070-209F)
    return out

def width(s, px):
    return sum(f.getlength(t) for t, f, _ in runs(s, px))

def put(d, x, y, s, px):
    for t, f, dy in runs(s, px):
        d.text((x, y + dy), t, font=f, fill=(0, 0, 0), anchor="la"); x += f.getlength(t)

def wrap(text, px, width_max):
    words, lines, cur = [], [], ""
    parts = re.split(r"[ \t\r\n]+", text.strip(" \t\r\n")) if LANG[0] == "ja" else text.split()  # ja: keep full-width spaces
    for w in parts:  # a Chinese sentence has no spaces: break it by character when it is wider than the column
        while width(w, px) > width_max and re.search(r"[⺀-鿿]", w):
            k = len(w)
            while k > 1 and width(w[:k], px) > width_max: k -= 1
            words.append(w[:k]); w = w[k:]
        words.append(w)
    for w in words:
        cand = (cur + " " + w).strip()
        if width(cand, px) <= width_max or not cur:
            cur = cand
        else:
            lines.append(cur); cur = w
    if cur:
        lines.append(cur)
    return lines or [""]

def owrap(opt, px, width_max):
    """Option text -> lines. A newline in the option (journal entries 'Debit X / Credit Y') starts a new line, each part wraps on its own."""
    return [l for part in plain(opt).split("\n") for l in wrap(part, px, width_max)]

def plain(s):
    """No mathtext in this tool: drop the $ markers and show the LaTeX cdot macro as a middle dot."""
    bs = chr(92)
    s = s.replace(bs + "->", chr(2)).replace(bs + "$", chr(1)).replace(bs + "cdot", chr(0xB7)).replace("$", "").replace("->", chr(0x2192))
    return s.replace(chr(1), "$").replace(chr(2), "->")  # backslash-dollar = literal dollar; backslash-arrow = the C operator ->

MONO = "C:/Windows/Fonts/consola.ttf"
SLACK = 740       # a layout that needs at most this many px still fits the 720 frame (logo sits at the right, text at the left)
CODE_PITCH = 26   # one code pitch for every code/table block of a subject
CODE_SMALL_PX = 14     # code item with "small": true (long code): smaller font, tighter pitch (user rule 2026-11-28)
CODE_SMALL_PITCH = 19
COL_GAP = 80      # px between the widest line of an option column and the next column
RIGHT_X = 987     # right column for code and tables (section 12.6)
LEFT_W = 900      # left text width when a code block shares the frame

CELL_H = 30
def cstyle(c, pitch):
    """(font, line pitch) of a code item: "small" = 14 px / 19 px, else the given font and pitch."""
    if c.get("small"):
        return fnt(MONO, CODE_SMALL_PX), CODE_SMALL_PITCH
    return fnt(MONO, BODY[0]), CODE_PITCH  # one compact row pitch for every code block, left or right column (sibling rule, user 2026-11-29)

def block_h(c):
    if "table" in c:
        t = c["table"]
        return len(t["rows"]) * CELL_H + (CODE_PITCH if t["name"] else 0) + 24
    if "img" in c:
        return c["_im"].height + 24
    return len(c["code"]) * cstyle(c, CODE_PITCH)[1] + 20

def table_cols(t, mono):
    rows = t["rows"]
    return [max(int(mono.getlength(r[i])) for r in rows) + 28 for i in range(len(rows[0]))]

def block_w(c, mono):
    if "table" in c:
        return sum(table_cols(c["table"], mono))
    if "img" in c:
        return c["_im"].width
    cf = cstyle(c, CODE_PITCH)[0]
    return int(max(cf.getlength(l) for l in c["code"]))

def layout(blocks, mono, top=70, gap=36):
    """Flow layout in the right column: blocks go left to right, wrap to a new row when x would pass 1880.
    Code blocks (queries) are wide, so they usually start a new row. Returns ([(block, x, y)], bottom_y)."""
    out, x, y, row_h = [], RIGHT_X, top, 0
    for b in blocks:
        w = block_w(b, mono)
        if x > RIGHT_X and x + w > 1880:
            x, y, row_h = RIGHT_X, y + row_h, 0
        out.append((b, x, y)); row_h = max(row_h, block_h(b)); x += w + gap
        if "code" in b and b.get("end", True):  # code ends its row; a split block's non-final part stays on the row (cols)
            x = 1881
    return out, y + row_h

def draw_table(d, t, mono, y, x0=None):
    """Bordered grid, 1 px black lines, header row in the header-bar gold; table name above it."""
    if t["name"]:
        d.text((x0, y), t["name"], font=mono, fill=(0, 0, 0), anchor="la"); y += CODE_PITCH
    RIGHT_X = x0  # table origin (flow layout)
    rows = t["rows"]; ncol = len(rows[0])
    cw = table_cols(t, mono)
    x1 = RIGHT_X + sum(cw)
    for ri, r in enumerate(rows):
        top = y + ri * CELL_H
        if ri == 0:
            d.rectangle((RIGHT_X, top, x1, top + CELL_H), fill=HDR_BG)
        x = RIGHT_X
        for i, cell in enumerate(r):
            d.text((x + cw[i] // 2, top + CELL_H // 2), cell, font=mono, fill=(0, 0, 0), anchor="mm"); x += cw[i]
    for ri in range(len(rows) + 1):
        d.line((RIGHT_X, y + ri * CELL_H, x1, y + ri * CELL_H), (0, 0, 0), 1)
    x = RIGHT_X
    for i in range(ncol + 1):
        d.line((x, y, x, y + len(rows) * CELL_H), (0, 0, 0), 1)
        if i < ncol: x += cw[i]
    return y + len(rows) * CELL_H + 24

def draw_cols(q, dst, ncols=2, gap=10):
    """Long text-only frame (transcripts, reading passages): whole paragraphs flow into ncols columns, height grows as needed.
    User rule 2026-11-24: small text is fine (user zooms in) and these frames may exceed 20 KB (limit COLS_MAX_BYTES)."""
    px, pitch = BODY
    cw = (W - 2 * LEFT - (ncols - 1) * 40) // ncols
    qa = q.get("question")  # reading layout: question + options own the last column
    if qa is not None:
        ncols -= 1
        qlines = [(0, f"(Choose {q.get('choose', 1)} answer)")] if q.get("choose", 1) else []  # choose 0 = no such line (writing task)
        for t in (qa if isinstance(qa, list) else [qa]):  # "question" may be a list of paragraphs
            qlines += [(0, l) for l in wrap(plain(t), px, cw)] + [(0, "") if not isinstance(qa, list) else (0, None)]  # None = small paragraph gap
        for i, o in enumerate(q["options"]):
            ol = owrap(o, px, cw - 40)
            qlines += [(0, f"{chr(65 + i)}.  " + ol[0])] + [(40, x) for x in ol[1:]]
    SPK = {"A": (37, 99, 235), "B": (220, 38, 38), "C": (22, 163, 74), "D": (147, 51, 234)}  # same colours as the source screenshots
    IND = 40  # hanging indent for the speaker badge
    spk, texts = [], []
    for t in q["stem"]:  # "B:  text" = speaker turn; anything else is a plain paragraph
        m = re.match(r"^([ABCD+]):\s+(.*)$", t, re.S) if q.get("speakers") else None
        spk.append(m.group(1) if m else None); texts.append(m.group(2) if m else t)
    paras = [wrap(plain(t), px, cw - (IND if k else 0)) for t, k in zip(texts, spk)]
    hs = [len(p) * pitch + gap for p in paras]
    best = None  # split paragraphs into ncols consecutive groups, minimising the tallest column
    def split(i, k, cur):
        nonlocal best
        if k == 1:
            groups = cur + [(i, len(paras))]
            m = max(sum(hs[a:b]) for a, b in groups)
            if best is None or m < best[0]: best = (m, groups)
            return
        for j in range(i, len(paras) + 1):
            split(j, k - 1, cur + [(i, j)])
    split(0, ncols, [])
    m, groups = best
    Ht = max(720, TOP + max(m, sum(10 if l is None else pitch for _, l in qlines) if qa is not None else 0) + 40)
    img = Image.new("RGB", (W, Ht), "white"); d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, HDR_H - 1), fill=HDR_BG); d.line((0, HDR_H, W, HDR_H), HDR_LINE, 1); d.rectangle((0, 0, 5, HDR_H), fill=ACCENT)
    d.text((30, 17), q.get("label", "TEXT"), font=BOLD17, fill=LABEL, anchor="lm")
    for c, (a, b) in enumerate(groups):
        x, y = LEFT + c * (cw + 40), TOP
        for ps, k in zip(paras[a:b], spk[a:b]):
            if k and k != "+":  # "+" = continuation of the previous speaker: indent only
                d.rounded_rectangle((x, y + 2, x + 28, y + 28), 5, fill=SPK[k])
                d.text((x + 14, y + 15), k, font=BOLD17, fill="white", anchor="mm")
            for line in ps:
                put(d, x + (IND if k else 0), y, line, px); y += pitch
            y += gap
    if qa is not None:
        y = TOP
        for ind, l in qlines:
            if l is None: y += 10; continue
            put(d, LEFT + ncols * (cw + 40) + ind, y, l, px); y += pitch
    lg = Image.open(LOGO).convert("RGBA"); lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100)); img.paste(lg, (W - 40 - lg.width, Ht - 20 - lg.height), lg)
    for qual in (90, 85, 80, 75, 70, 60, 50, 40, 30, 20, 10, 5, 1):
        buf = io.BytesIO(); img.save(buf, "WEBP", quality=qual, method=6)
        if buf.tell() <= COLS_MAX_BYTES: break
    pathlib.Path(dst).write_bytes(buf.getvalue())
    return TOP + m, Ht

def draw_tex(q, dst):
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); import render_math  # python -I has no script dir on sys.path
    blk = render_math.render(q)
    H = max(720, TOP + BODY[1] + blk.width * 0 + blk.height + 20)
    img = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, HDR_H - 1), fill=HDR_BG); d.line((0, HDR_H, W, HDR_H), HDR_LINE, 1); d.rectangle((0, 0, 5, HDR_H), fill=ACCENT)
    d.text((30, 17), q.get("label", "MULTIPLE CHOICE"), font=BOLD17, fill=LABEL, anchor="lm")
    choose = q.get("choose", 1)
    font = ImageFont.truetype(REG, BODY[0])
    d.text((LEFT, TOP), f"(Choose {choose} answer{'s' if choose > 1 else ''})", font=font, fill=(0, 0, 0), anchor="la")
    img.paste(blk, (LEFT, TOP + BODY[1]))
    lg = Image.open(LOGO).convert("RGBA"); lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100)); img.paste(lg, (W - 40 - lg.width, H - 20 - lg.height), lg)
    for qual in (95, 92, 90, 88, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 25, 20, 15, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1):
        buf = io.BytesIO(); img.save(buf, "WEBP", quality=qual, method=6)
        if buf.tell() <= MAX_BYTES: break
    pathlib.Path(dst).write_bytes(buf.getvalue())
    return TOP + BODY[1] + blk.height, H

def draw(q, dst):
    LANG[0] = q.get("lang")
    if q.get("cols"):
        return draw_cols(q, dst, q["cols"])
    px, pitch = BODY
    pitch = q.get("pitch", pitch)  # code-as-options frames: 26 = same line pitch in both columns
    if q.get("tex"):  # math question: whole block rendered with KaTeX (tools/render_math.py), frame stays 1920x720
        return draw_tex(q, dst)
    for it in q["stem"]:  # RULES: every (i)/(ii)/(iii) item on its own line (FRAMES item 46)
        if isinstance(it, str) and re.search(r"\(i\)\s.*\(ii\)\s", it):
            raise SystemExit(f"stem keeps (i)(ii)(iii) in one paragraph, split it into one stem item per line: {it[:70]}")
    items = [dict(it) if isinstance(it, dict) else it for it in q["stem"]]
    merged = []  # code blocks that follow each other are ONE program (blank lines in the source split them): keep them together in one column
    for it in items:
        if merged and isinstance(it, dict) and "code" in it and isinstance(merged[-1], dict) and "code" in merged[-1] and not it.get("right") and not merged[-1].get("right"):
            merged[-1] = {**merged[-1], "code": merged[-1]["code"] + [""] + it["code"]}
        else:
            merged.append(it)
    items = merged
    for it in items:  # {"img": path}: cropped figure, right column, capped at 800x380 (RULES section 5)
        if isinstance(it, dict) and "img" in it:
            im = Image.open(ROOT / it["img"]).convert("RGB")
            up = 3 if im.width < 300 else 2 if im.width < 500 else 1  # small crops are enlarged (user 2026-11-29: pictures must not look blurry), big ones only shrunk to the cap
            k = min(up, it.get("maxw", 880) / im.width, it.get("maxh", 590) / im.height)  # right column is 880 px wide, 590 px high at most
            it["_im"] = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.4, percent=120, threshold=2))
    font = ImageFont.truetype(REG, px)
    mono = ImageFont.truetype(MONO, px)

    def expand(stem):  # code item with "cols": n = split its lines into n side-by-side blocks in the right column (long code)
        out = []
        for it in stem:
            if isinstance(it, dict) and "code" in it and it.get("cols", 1) > 1:
                k = it["cols"]; step = -(-len(it["code"]) // k)
                parts = [p for p in (it["code"][j * step:(j + 1) * step] for j in range(k)) if p]
                out += [{"code": p, "right": True, "small": it.get("small", False), "end": j == len(parts) - 1} for j, p in enumerate(parts)]
            else:
                out.append(it)
        return out

    def measure(stem2, full=MAX_W):  # -> (right items, left stem items, placed right blocks, height this layout needs)
        right = [it for it in stem2 if isinstance(it, dict) and ("table" in it or "img" in it or it.get("right"))]
        left = [it for it in stem2 if isinstance(it, str) or ("code" in it and not it.get("right"))]
        mw = LEFT_W if right else full
        placed, bottom = layout([{"table": it["table"]} if "table" in it else it for it in right], mono)
        n = (1 if q.get("choose", 1) else 0) + sum(len(it["code"]) * cstyle(it, pitch)[1] / pitch if isinstance(it, dict) else len(wrap(plain(it), px, mw)) for it in left) + sum(
            len(owrap(o, px, mw - font.getlength("A.  "))) for o in q["options"])
        return right, left, placed, mw, max(int(TOP + n * pitch + 20), bottom + 20 if right else 0)

    # options that are code / program output (several lines each) use the compact code row pitch for the whole question (sibling "code-as-options" rule)
    multiline = any(chr(10) in str(o) for o in q["options"])
    if multiline and "pitch" not in q:
        pitch = CODE_PITCH
    # column ladder (sibling rules/LAYOUT.md section 1, user 2026-11-29): ONE column while it fits 720; else move the biggest code block to the
    # right column, then the next, then smaller code text, then split the code in 2 columns (a step is kept only when it lowers the height);
    # then the options of a multi-line question go side by side; only then the frame grows (max 1080) and is reported
    codes = sorted([it for it in items if isinstance(it, dict) and "code" in it], key=lambda it: -len(it["code"]))
    steps = [("right", c, True) for c in codes] + [("small", c, True) for c in codes[:1]] + [("cols", c, 2) for c in codes[:1]]
    right, stem, placed, max_w, need = measure(expand(items))
    for key, c, val in steps:
        if need <= SLACK:
            break
        old = c.get(key)
        c[key] = val
        r2 = measure(expand(items))
        if r2[4] < need:
            right, stem, placed, max_w, need = r2
        elif old is None:
            c.pop(key, None)
        else:
            c[key] = old
    if need > SLACK and not right and not any(chr(10) in str(o) for o in q["options"]):  # long prose: go wide before growing the frame
        wide = measure(expand(items), WIDE_W)
        if wide[4] < need:
            right, stem, placed, max_w, need = wide
    opt_split = 0  # options 0..opt_split-1 in the left column, the rest in the right column
    for small in (False, True):  # the second try: smaller text (14 px / 19 pitch) for options that are long code
        if need <= SLACK or right or not multiline or len(q["options"]) < 2:
            break
        spx, spitch = (CODE_SMALL_PX, CODE_SMALL_PITCH) if small else (px, pitch)
        sfont = ImageFont.truetype(REG, spx)
        hs = [len(owrap(o, spx, LEFT_W - sfont.getlength("A.  "))) * spitch for o in q["options"]]
        top_h = (1 if q.get("choose", 1) else 0) * spitch + sum(len(wrap(plain(it), spx, MAX_W)) * spitch if isinstance(it, str) else len(it["code"]) * cstyle(it, spitch)[1] for it in stem)
        best = min(range(1, len(hs)), key=lambda k: max(sum(hs[:k]), sum(hs[k:])))
        n2 = int(TOP + top_h + max(sum(hs[:best]), sum(hs[best:])) + 20)
        if n2 < need:
            opt_split, need, max_w = best, n2, LEFT_W
            if small:
                px, pitch, font = spx, spitch, sfont
    max_w_opt = None
    opt_each = False  # last resort for long code options: every option in its own column, small text
    if need > SLACK and not right and multiline and 3 <= len(q["options"]) <= 4:
        spx, spitch = CODE_SMALL_PX, CODE_SMALL_PITCH
        sfont = ImageFont.truetype(REG, spx)
        n = len(q["options"]); colw = (W - 2 * LEFT) // n
        hs = [len(owrap(o, spx, colw - 30 - sfont.getlength("A.  "))) * spitch for o in q["options"]]
        top_h = (1 if q.get("choose", 1) else 0) * spitch + sum(len(wrap(plain(it), spx, MAX_W)) * spitch if isinstance(it, str) else len(it["code"]) * cstyle(it, spitch)[1] for it in stem)
        n2 = int(TOP + top_h + max(hs) + 20)
        if n2 < need:
            opt_each, opt_split, need, px, pitch, font = True, 0, n2, spx, spitch, sfont
            max_w_opt = colw - 30
    H = 720 if need <= SLACK else min(1080, max(720, need))
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, HDR_H - 1), fill=HDR_BG)
    d.line((0, HDR_H, W, HDR_H), HDR_LINE, 1)
    d.rectangle((0, 0, 5, HDR_H), fill=ACCENT)
    d.text((30, 17), q.get("label", "MULTIPLE CHOICE"), font=BOLD17, fill=LABEL, anchor="lm")
    y = TOP
    choose = q.get("choose", 1)  # "(Choose N answer)" line, shown under the header when the screenshot has it
    if choose:  # "choose": 0 = no such line (fill-in-the-blank frames)
        d.text((LEFT, y), f"(Choose {choose} answer{'s' if choose > 1 else ''})", font=font, fill=(0, 0, 0), anchor="la"); y += pitch
    for c, cx, cy in placed:  # right column: data tables (side by side) and flagged code blocks
        if "table" in c:
            draw_table(d, c["table"], mono, cy, cx)
        elif "img" in c:
            img.paste(c["_im"], (cx, cy))
        else:
            cf, cp = cstyle(c, CODE_PITCH)
            for k, ln in enumerate(c["code"]):
                d.text((cx, cy + k * cp), ln, font=cf, fill=(0, 0, 0), anchor="la")
    for item in stem:  # each stem item is its own paragraph; code lines keep their indent, one per row
        if isinstance(item, dict):
            cf, cp = cstyle(item, pitch)
            for ln in item["code"]:
                d.text((LEFT, y), ln, font=cf, fill=(0, 0, 0), anchor="la"); y += cp
            continue
        for line in wrap(plain(item), px, max_w):
            put(d, LEFT, y, line, px); y += pitch
    y_opt, y_end = y, y
    def opt_w(i):  # drawn width of option i ("A.  " + its longest wrapped line)
        ind = font.getlength(f"{chr(65 + i)}.  ")
        return ind + max(font.getlength(p) for p in owrap(q["options"][i], px, (max_w_opt or max_w) - ind))
    cols_x = []  # user rule 2026-11-30: option columns sit close together (COL_GAP after the widest line), never spread across the frame
    if opt_each:
        for i in range(len(q["options"])):
            cols_x.append(LEFT if not i else cols_x[-1] + opt_w(i - 1) + COL_GAP)
    right_x = min(RIGHT_X, LEFT + max(map(opt_w, range(opt_split))) + COL_GAP) if opt_split else RIGHT_X
    for i, opt in enumerate(q["options"]):
        if opt_each and i:  # one column per option
            y_end = max(y_end, y); y = y_opt
        elif opt_split and i == opt_split:  # second column of options
            y_end = y; y = y_opt
        x0 = cols_x[i] if opt_each else right_x if opt_split and i >= opt_split else LEFT
        label = f"{chr(65 + i)}.  "
        ind = font.getlength(label)
        parts = owrap(opt, px, (max_w_opt or max_w) - ind)
        put(d, x0, y, label + parts[0], px); y += pitch
        for p in parts[1:]:
            put(d, x0 + ind, y, p, px); y += pitch
    y = max(y, y_end)
    lg = Image.open(LOGO).convert("RGBA")
    lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100))
    img.paste(lg, (W - 40 - lg.width, H - 20 - lg.height), lg)
    for qual in (95, 92, 90, 88, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 25, 20, 15, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1):
        buf = io.BytesIO(); img.save(buf, "WEBP", quality=qual, method=6)
        if buf.tell() <= MAX_BYTES:
            break
    pathlib.Path(dst).write_bytes(buf.getvalue())
    return y, H

def _draw_one(a):  # top level so worker processes can import it
    return draw(*a)

def main():
    argv = sys.argv[1:]
    jobs = min(12, os.cpu_count() or 1)  # default: parallel; -j 1 = one process
    if "-j" in argv:
        i = argv.index("-j"); jobs = int(argv[i + 1]); del argv[i:i + 2]
    if len(argv) < 2:
        sys.exit(__doc__)
    subj, pattern, only = argv[0], argv[1], {int(x) for x in argv[2:]}  # extra args = redraw only these Q numbers
    data = {}
    for path in sorted(glob.glob(str(ROOT / "question_sources" / pattern))):
        for key, q in json.loads(pathlib.Path(path).read_text(encoding="utf-8")).items():
            assert key not in data, f"duplicate Q{key}"
            data[key] = q
    nums = sorted(int(k) for k in data)
    assert nums, f"no questions match {pattern}"  # gaps are allowed: numbers follow the source images (run.py done checks them)
    flat = not (re.search(r"\bFE\b", subj) or len(nums) >= 20)  # user rule (2026-11-27, all subjects): only FE and papers of 20+ questions use images/
    out_dir = ROOT / "output" / subj / ("" if flat else "images")
    if not only and (any(out_dir.glob("Q*.webp")) if flat else out_dir.exists()):
        raise SystemExit(f"{out_dir} already has frames: move them to images_<tag>/ first (RULES section 10, item 26)")
    out_dir.mkdir(parents=True, exist_ok=True)
    ans = {}
    todo = [n for n in nums if not only or n in only]
    if jobs > 1 and len(todo) > 1:  # frames are independent files: draw them in parallel processes
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(max_workers=jobs) as ex:
            res = list(ex.map(_draw_one, [(data[str(n)], str(out_dir / f"Q{n}.webp")) for n in todo]))
    else:
        res = [_draw_one((data[str(n)], str(out_dir / f"Q{n}.webp"))) for n in todo]
    for n, (y_end, h) in zip(todo, res):
        if y_end > h - 20 or h > 720:
            print(f"Q{n}: text reaches y={y_end}, frame height {h}, check")
    for n in nums:
        q = data[str(n)]
        a = q.get("answer")
        if a is not None:  # no answer key (layout-only job): skip ans.json
            ans[f"Q{n}.webp"] = a if isinstance(a, list) else [a]  # multi-answer questions use a list
    if ans and not any(q.get("no_ans") for q in data.values()):  # off-structure exams (e.g. fill-blank): no ans.json
        (ROOT / "output" / subj / "ans.json").write_text(json.dumps(ans, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("images", len(list(out_dir.glob("Q*.webp"))), "ans", len(ans))

if __name__ == "__main__":
    main()
