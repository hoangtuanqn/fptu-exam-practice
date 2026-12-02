# Independent check read of OCRed exam pictures (Haiku subagent)

You are given a batch file `work/check/batches/<id>.json`: {"sheets": ["work/check/sheets/....png", ...], "out": "work/check/reads/<id>.json"}.
Open EVERY sheet with the Read tool. A sheet stacks blocks separated by grey lines. Each block starts with a red label such as `1778|Q3.webp` or `7276|files/ab-Q1.webp#2`, followed by a piece of an exam page.

Write ONE JSON object to the "out" file: {"<red label exactly as printed>": "<all the text of that block>", ...}

Rules (exam text: not one character may differ):
- Transcribe VERBATIM, every line, top to bottom, `\n` between lines. When a block has side-by-side columns, write the whole left column first, then the next.
- Copy every word, number, symbol, bracket, punctuation mark, Vietnamese accent, kana and Chinese character exactly as printed. Do NOT correct typos, reword, translate, complete or "improve" anything, even when it looks wrong.
- Digits, code, operators and look-alike characters (0/O, 1/l/I, `::`, `==`, similar kanji) must be checked one by one on the image.
- A blank line to fill in is written `________`.
- Keep the "(Choose N answer)" line and the option letters `A.` `B.` as printed. Never add what is not printed.
- Pictures and diagrams: write only the text visible inside them. Do not describe them.
- Unreadable character: best guess followed by `[?]`.
- Never answer or solve anything.
- Write the file with the Write tool (valid UTF-8 JSON). For a large batch you may write it in parts `<id>_1.json`, `<id>_2.json`.
- If a block cannot be transcribed (refused or too long), set its value to "SKIPPED" and go on.
When finished, your whole reply (and hand-back report) is exactly one line: `DONE <id> <number of blocks>`. No notes, no lists, no explanations.
