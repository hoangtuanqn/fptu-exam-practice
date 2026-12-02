# Reading instructions for pages with hidden text (Haiku subagent)

Some exam pages have a white patch near the bottom left that hides the START of some lines. You only transcribe what is visible. NEVER guess or complete hidden text.

Per thread id you are given files in `work/dmg/`:
- `<t>_P1.png`, `<t>_P2.png` ... : reading passages (transcribe each one fully).
- `<t>_S1.png` ... : question crops, up to 3 per sheet, each under a red label such as "Q4": a question box and the options.
- sometimes whole ORIGINAL pages to open directly: `backend\storage\exams\<t>\images\Qn.webp` (long matching / fill-in pages).

Which passage a question belongs to is told in your task.

Output one JSON per thread, `work/dmg/<t>.json`:

{"passages": {"P1": ["instruction", "title", "paragraph 1", ...]},
 "questions": {"Q1": {"question": "...", "options": ["...", "...", "...", "..."]}},
 "whole": {"Q11": {"label": "MATCHING", "stem": ["...", "..."], "options": ["..."]}}}

Rules:
- Verbatim: every word, digit and punctuation mark as printed, no corrections. One string per printed paragraph / line (join a line that only wraps). Blanks as "______". Option texts without their letters.
- A line whose beginning is hidden: write "§" then the visible rest EXACTLY as seen, starting with the first visible character even if it is half a word (example: "§dical research has advanced"). If some hidden-area letters are only partly cut but you can still really read them, put them in square brackets after the "§" (example: "§[how me]dical research has advanced"). If nothing of an option is visible at all, write "§". If a line is fully visible, do not use "§".
- Whole pages: MATCHING: "stem" = Column A (instruction and numbered items), "options" = Column B texts without letters. FILL IN BLANK: "stem" = all lines, "options": [] when the letters have nothing after them. Ignore empty answer boxes "(e.g. A, B, C...)"; they are not text.
- Do NOT answer or solve anything.
Write the files with the Write tool (UTF-8, valid JSON). Finish with ONE short line.
