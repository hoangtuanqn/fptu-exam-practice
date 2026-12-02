"""Re-indent the {"code": [...]} blocks of batch files (rules/LAYOUT.md section 3): 2 spaces per nesting level of
HTML tags and brackets. Lines are only re-indented, never joined, split or edited. "A.  " option blocks are handled one by one.
usage: python -I tools/indent.py <batch.json> [...]   -> prints the question numbers to redraw
Not for whitespace-sensitive code (Python, YAML). A deliberately wrong closing tag needs a look by eye."""
import json, re, sys

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
AUTO = {"p", "li", "option", "tr", "td", "th"}  # opening one while the same tag is on top closes the old one
TOKEN = re.compile(r"<(/?)([a-zA-Z][\w-]*)[^<>]*?(/?)>|([{(\[])|([})\]])")
STRING = re.compile(r'"[^"]*"|“[^”"]*[”"]|”[^”]*”|\'[^\']*\'(?![a-zA-Z])')
PAIR = {"}": "{", ")": "(", "]": "["}


def fmt(lines):
    stack, out, hang = [], [], False  # stack: (opener, line number); one line adds at most one level
    for n, raw in enumerate(lines):
        s = raw.strip()
        if not s:
            out.append("")
            continue
        bare = STRING.sub('""', s)
        level, leading, end = None, True, 0
        for m in TOKEN.finditer(bare):
            slash, tag, selfclose, op, cl = m.groups()
            closing = bool(slash or cl)
            name = (tag or "").lower()
            if leading and (not closing or bare[end:m.start()].strip()):
                if name in AUTO and stack and stack[-1][0] == name and not bare[end:m.start()].strip():
                    stack.pop()
                leading, level = False, len({i for _, i in stack})
            end = m.end()
            if closing:
                want = name or PAIR[cl]
                for k in range(len(stack) - 1, -1, -1):  # also drops unclosed tags above the match
                    if stack[k][0] == want:
                        del stack[k:]
                        break
                else:
                    if leading and name:  # wrong closing tag (a tested mistake): align it as if it closed the top one
                        leading, level = False, max(0, len({i for _, i in stack}) - 1)
            elif op:
                stack.append((op, n))
            elif not selfclose and name not in VOID:
                if name in AUTO and stack and stack[-1][0] == name:
                    stack.pop()
                stack.append((name, n))
        if level is None:
            level = len({i for _, i in stack})
        out.append("  " * (level + (1 if hang and s != "{" else 0)) + s)
        hang = bool(re.match(r"((for|if|while|[Ii]f)\s*\(.*\)|else)$", s))  # braceless body
    return out


def block(code):
    segs = [[None, []]]
    for line in code:
        m = re.match(r"([A-E])\.  (.*)", line)
        if m:
            segs.append([m[1], [m[2]]])
        else:
            segs[-1][1].append(line)
    out = []
    for label, lines in segs:
        done = fmt(lines)
        if label:
            done = [f"{label}.  {done[0]}"] + ["    " + x if x else "" for x in done[1:]]
        out += done
    return out


assert fmt(["<ul>", "<li>a", "</li>", "</ul>", "</html>"]) == ["<ul>", "  <li>a", "  </li>", "</ul>", "</html>"]
assert fmt(["a(function() {", "b();", "});"]) == ["a(function() {", "  b();", "});"]
assert fmt(["<body>", "<script>", "x = '}';", "</body>", "y"]) == ["<body>", "  <script>", "    x = '}';", "</body>", "y"]
assert block(["A.  <p>", "<br>", "    </p>"]) == ["A.  <p>", "      <br>", "    </p>"]
assert fmt(["<div>", "<p>", "text", "<p>", "</div>"]) == ["<div>", "  <p>", "    text", "  <p>", "</div>"]
assert fmt(["<ul>", "<ol>", "x", "</em>", "</ul>"]) == ["<ul>", "  <ol>", "    x", "  </em>", "</ul>"]
assert fmt(["if(a)", "b;", "else", "c;", "d;"]) == ["if(a)", "  b;", "else", "  c;", "d;"]

if __name__ == "__main__":
    for path in sys.argv[1:]:
        d = json.load(open(path, encoding="utf-8"))
        changed = []
        for n, q in d.items():
            for it in q["stem"]:
                if isinstance(it, dict) and "code" in it:
                    new = block(it["code"])
                    if new != it["code"]:
                        it["code"] = new
                        changed.append(int(n))
        json.dump(d, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(path, " ".join(map(str, sorted(set(changed)))))
