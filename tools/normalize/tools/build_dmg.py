"""Exams whose source pages have a white patch hiding the start of some lines (user 2026-11-30: rewrite the hidden part so the question is valid).
Reading pages: the passage is the intact part of the ORIGINAL page (pixels, background whitened); question and options are redrawn, hidden
starts come from work/guess/*.json. Long matching / fill-in pages: the original page, hidden lines redrawn.
usage: python -I tools/build_dmg.py [thread ...]   -> out_v2/<thread>/images/Qn.webp + work/guess/REPORT.md (every rewritten text)
A guess that does not end with the text still visible on the page stops the build. The practice repo is only read."""
import glob, io, json, os, re, sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames as bf  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
T = "7447 7716 7415 7495 7310 7549 7590 7548 7501 7457 7517 7465 7428 7555 7516 7456 7441".split()
SCALE, PITCH = 0.72, 30
OVERRIDE = {("7716", "Q8", "B")}  # source typo "b. It focuses ..." (stray letter inside the option): guess replaces visible text
WHOLE_LABEL = {"7457": "FILL IN BLANK", "7517": "FILL IN BLANK", "7465": "FILL IN BLANK", "7428": "FILL IN BLANK"}  # others: MATCHING
HIDDEN_LINES = {  # long matching pages: the last n text lines of the left column, rewritten
    "7447": ["Disconnecting for a full working week might be too much for", "most people. It’s certainly too much for me. (8)..........."],
    "7590": ["7. claims that most of the profits from the local tourist", "industry go abroad",
             "8. is unconvinced that so-called green tourism actually", "benefits the environment"],
    "7516": [f"{i}. Paragraph {i}" for i in range(3, 11)],
    "7456": ["1. AI Revolution", "2. User-friendly design", "3. Seamless integration concept", "4. App Store", "5. Data collection and Personalization", "6. User testing and feedback", "7. Democratization of technology",
             "8. Emphasis on simplicity", "9. Voice-controlled systems", "10. Responsible AI"],
    "7441": ["1. Using phones or screens before bed", "2. Working night or changing shifts", "3. Getting distracted by social media or messages at night", "4. Believing that sleeping less means working harder",
             "5. Sleeping too little for a long time", "6. Following tips to improve sleep", "7. Changing school hours to help teens rest",
             "8. Losing money because of tired workers", "9. Poor sleep caused by work, noise, or housing", "10. Using apps or devices to help sleep"],
}


def norm(s):
    for a, b in (("“", '"'), ("”", '"'), ("’", "'"), ("‘", "'"), ("…", "...")):
        s = s.replace(a, b)
    return " ".join(s.replace("§", "").replace("[", "").replace("]", "").split()).lower()


def label(t, q):
    return "LISTENING" if t == "7415" or (t == "7555" and int(q[1:]) > 10) else "READING"


def bars(a):
    sub = a[36:, 30:60].astype(int)
    blue = ((sub[:, :, 2] - sub[:, :, 0]) > 80).any(axis=1)
    out, y = [], 0
    while y < len(blue):
        if blue[y]:
            z = y
            while z < len(blue) and blue[z]:
                z += 1
            if z - y > 25:
                out.append((y + 36, z + 36))
            y = z
        y += 1
    return out


_TOFU = []


def untofu(a):
    """Blank the source's missing-glyph boxes (crossed rectangles; one template per text size: 7441 Q11 line "1.", 7457 Q1 "A Football")."""
    if not _TOFU:
        for t, q, y0, y1, x0, x1 in (("7441", "Q11", 3735, 3758, 80, 92), ("7457", "Q1", 154, 173, 83, 93)):
            ref = np.asarray(Image.open(SRC / t / "images" / f"{q}.webp").convert("L")).astype(float)
            _TOFU.append(ref[y0:y1, x0:x1])
    g = a.mean(axis=2)
    cs = np.pad(np.cumsum(g < 180, axis=1), ((0, 0), (1, 0)))
    a = a.copy()
    for t in _TOFU:
        h, w = t.shape
        n = w - 4
        run = (cs[:, n:] - cs[:, :-n]) >= n - 1
        for y, x in zip(*np.where(run[:-(h - 1)] & run[h - 1:])):
            for x0 in (x - 3, x - 2, x - 1, x):
                if 0 <= x0 <= a.shape[1] - w and np.abs(g[y:y + h, x0:x0 + w] - t).mean() < 22:
                    a[max(y - 1, 0):y + h + 1, max(x0 - 1, 0):x0 + w + 1] = 255
                    g[y:y + h, x0:x0 + w] = 255
                    break
    return a


def whiten(a, level, left=60):
    a = untofu(a)
    a[a.min(axis=2) >= level] = 255
    a[:, :left] = 255
    return a


def frame(text_label, height):
    img = Image.new("RGB", (bf.W, height), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, bf.W, bf.HDR_H - 1), fill=bf.HDR_BG)
    d.line((0, bf.HDR_H, bf.W, bf.HDR_H), bf.HDR_LINE, 1)
    d.rectangle((0, 0, 5, bf.HDR_H), fill=bf.ACCENT)
    d.text((30, 17), text_label, font=bf.BOLD17, fill=bf.LABEL, anchor="lm")
    return img, d


def save(img, dst, limit):
    lg = Image.open(bf.LOGO).convert("RGBA")
    lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100))
    img.paste(lg, (bf.W - 40 - lg.width, img.height - 20 - lg.height), lg)
    for qual in (85, 75, 60, 45):
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=qual, method=4)
        if buf.tell() <= limit:
            break
    dst.write_bytes(buf.getvalue())


def reading(src, dst, text_label, question, options):
    a = np.asarray(Image.open(src).convert("RGB"))
    b = bars(a)
    assert len(b) == 2, (src, b)
    pas = whiten(a[36:b[1][0] - 4], 215)
    if Path(src).parent.parent.name == "7495":  # source typo "wa5l" -> "way." (same pixels on all ten pages)
        assert (pas[354:380, 277:333].min(axis=2) < 180).sum() > 150, src
        im = Image.fromarray(pas)
        d = ImageDraw.Draw(im)
        d.rectangle((276, 351, 335, 383), fill="white")
        d.text((278, 377), "way.", font=ImageFont.truetype(bf.REG, 27), fill=(75, 85, 99), anchor="ls")
        pas = np.asarray(im)
    ys, xs = np.where(pas.min(axis=2) < 180)
    im = Image.fromarray(pas[ys.min():ys.max() + 4, xs.min():xs.max() + 4])
    im = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)
    px = bf.BODY[0]
    x0 = bf.LEFT + im.width + 36
    cw = bf.W - x0 - 28
    assert cw >= 420, (src, cw)
    font = ImageFont.truetype(bf.REG, px)
    lines = [(0, "(Choose 1 answer)")] + [(0, l) for l in bf.wrap(bf.plain(question), px, cw)] + [(0, None)]
    for i, o in enumerate(options):
        head = f"{chr(65 + i)}.  "
        ind = int(font.getlength(head))
        for j, l in enumerate(bf.wrap(bf.plain(o.replace("$", r"\$")), px, cw - ind)):
            lines.append((0, head + l) if j == 0 else (ind, l))
    qh = sum(12 if l is None else PITCH for _, l in lines)
    height = max(720, bf.TOP + im.height + 30, bf.TOP + qh + 130)
    img, d = frame(text_label, height)
    img.paste(im, (bf.LEFT, bf.TOP))
    y = bf.TOP
    for ind, l in lines:
        if l is None:
            y += 12
            continue
        bf.put(d, x0 + ind, y, l, px)
        y += PITCH
    save(img, dst, 400 * 1024)
    return height


def bands(mask):
    rows, out, y = mask.any(axis=1), [], 0
    while y < len(rows):
        if rows[y]:
            z = y
            while z < len(rows) and rows[z]:
                z += 1
            if z - y >= 6:
                out.append((y, z))
            y = z
        y += 1
    return out


def drop_corner_logo(body):
    """The top of the source corner logo survives the cut. Logos are pale; any blob with a dark pixel is text and stays."""
    corner = body[-240:, 1400:]
    count, label = cv2.connectedComponents((corner.min(axis=2) < 255).astype(np.uint8), connectivity=8)
    text = np.zeros(count, bool)
    text[np.unique(label[corner.max(axis=2) < 105])] = True
    corner[(label > 0) & ~text[label]] = 255


def whole(t, src, dst):
    a = np.asarray(Image.open(src).convert("RGB"))
    text_label = WHOLE_LABEL.get(t, "MATCHING")
    b = bars(a)
    assert b, src
    if text_label == "FILL IN BLANK":
        body = whiten(a[36:b[0][1]], 232)
    else:
        sub = a[:, 215:1210].astype(int)  # first row (the source logo on the far right is left out): first row of answer boxes: long horizontal grey-blue border runs, which text never has
        border = (sub[:, :, 0] > 120) & (sub[:, :, 0] < 215) & (sub[:, :, 2] - sub[:, :, 0] > 10)
        run = np.array([int(np.convolve(r, np.ones(20), "valid").max() >= 20) for r in border[-700:]])
        assert run.any(), (src, "no answer boxes")
        cut = a.shape[0] - 700 + int(np.argmax(run)) - 10
        body = whiten(a[b[0][1] + 4:cut], 232, 40)
        drop_corner_logo(body)
    img_body = Image.fromarray(body)
    if t in HIDDEN_LINES and text_label == "MATCHING":
        new = HIDDEN_LINES[t]
        found = bands(body[:, 215:940].min(axis=2) < 150)
        assert len(found) >= len(new), (t, len(found))
        hit = found[-len(new):]
        gaps = [q[0] - p[0] for p, q in zip(hit, hit[1:])]
        assert max(gaps, default=0) < 60, (t, "lines not contiguous", gaps)
        d = ImageDraw.Draw(img_body)
        d.rectangle((40, hit[0][0] - 6, 962, body.shape[0]), fill="white")
        assert body.shape[0] >= hit[-1][1], (t, "last line cut off")
        font = ImageFont.truetype(bf.REG, 30)
        for (y0, y1), text in zip(hit, new):
            assert font.getlength(text) <= 905, (text, font.getlength(text))
            d.text((52, (y0 + y1) // 2), text, font=font, fill=(51, 65, 85), anchor="lm")
    ys = np.where(np.asarray(img_body).min(axis=2) < 200)[0]
    img_body = img_body.crop((0, 0, bf.W, min(int(ys.max()) + 6, img_body.height)))
    img, _ = frame(text_label, max(720, 46 + img_body.height + 130))
    img.paste(img_body, (0, 46))
    save(img, dst, 400 * 1024)
    return img.height


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    guesses = {}
    for f in sorted(glob.glob(str(ROOT / "work" / "guess" / "g*.json"))):
        for t, rows in json.loads(Path(f).read_text("utf-8")).items():
            guesses.setdefault(t, {}).update(rows)
    report = ["# Chữ viết bù cho các trang bị che", "", "`che` = phần còn nhìn thấy trên ảnh gốc; `viết` = đáp án đã đưa vào ảnh mới.", ""]
    errors = []
    for t in sys.argv[1:] or T:
        p = ROOT / "work" / "dmg" / f"{t}.q.json"
        if not p.exists():
            p = ROOT / "work" / "dmg" / f"{t}.json"
        reads = json.loads(p.read_text("utf-8"))["questions"]
        images = sorted((SRC / t / "images").glob("Q*.webp"), key=lambda f: int(f.stem[1:]))
        out = ROOT / "out_v2" / t / "images"
        jobs = []
        report.append(f"## {t}")
        for src in images:
            q = src.stem
            a = np.asarray(Image.open(src).convert("RGB"))
            if len(bars(a)) != 2:
                jobs.append((src, None, None))
                if t in HIDDEN_LINES and WHOLE_LABEL.get(t) is None:
                    report += [f"- {q} (cột trái, mấy dòng cuối): " + " / ".join(HIDDEN_LINES[t])]
                continue
            if q not in reads:
                errors.append(f"{t}/{q}: not read")
                continue
            r = reads[q]
            opts = []
            for i, o in enumerate(r["options"]):
                letter = chr(65 + i)
                g = guesses.get(t, {}).get(q, {}).get(letter)
                if g is None:
                    if "§" in o:
                        errors.append(f"{t}/{q} {letter}: hidden, no guess ({o})")
                    opts.append(" ".join(o.split()))
                    continue
                seen, new = norm(o), norm(g)
                tail = seen[2:] if len(seen) > 4 else seen[-1:]
                if (t, q, letter) not in OVERRIDE:
                    if "§" in o and not (new.endswith(tail) or new.endswith(seen[-18:])):
                        errors.append(f"{t}/{q} {letter}: guess does not match visible text: [{o}] -> [{g}]")
                    if "§" not in o and new != seen:
                        errors.append(f"{t}/{q} {letter}: visible option differs: [{o}] -> [{g}]")
                if "§" in o:
                    report.append(f"- {q} {letter}: che `{o.replace('§', '…')}` → viết **{g}**")
                opts.append(g)
            extra = set(guesses.get(t, {}).get(q, {})) - {chr(65 + i) for i in range(len(r["options"]))}
            if extra:
                errors.append(f"{t}/{q}: guess for a letter that does not exist {sorted(extra)}")
            question = r["question"] if isinstance(r["question"], str) else " ".join(r["question"])
            jobs.append((src, " ".join(question.split()), opts))
        if errors:
            continue
        out.mkdir(parents=True, exist_ok=True)
        tall = []
        for src, question, opts in jobs:
            dst = out / src.name
            h = whole(t, src, dst) if question is None else reading(src, dst, label(t, src.stem), question, opts)
            tall.append(h)
        print(t, len(jobs), "of", len(images), "frames | heights", min(tall), "-", max(tall))
    (ROOT / "work" / "guess" / "REPORT.md").write_text("\n".join(report) + "\n", "utf-8")
    if errors:
        print("\n".join(errors))
        sys.exit(1)


if __name__ == "__main__":
    main()
