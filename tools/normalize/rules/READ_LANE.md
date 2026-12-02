# Reading instructions for the English listening / fill-in / essay exams (Haiku subagent)

You transcribe exam question images into JSON. Do exactly this, nothing else.

You are given, per thread id: sheet files `work/sheets/<thread>/S*.png` (each block starts with a red file name such as "Q3.webp") and sometimes a list of ORIGINAL images to open directly instead of their sheet block (`C:\Users\ad\Desktop\Workspace\05-personal\tool\practice-fe-fptu\backend\storage\exams\<thread>\images\Qn.webp`). Open each with the Read tool. One output file per thread: `work/lane/<thread>.json`.

For every question write one entry keyed by the file name:

{"Q1.webp": {"label": "LISTENING", "choose": 1, "stem": ["...", "..."], "options": ["...", "..."], "figure": false}}

- "label": the small blue header text of the page exactly as printed (LISTENING, READING, MULTIPLE CHOICE, FILL IN BLANK, MATCHING, ESSAY). On a sheet block that shows no header, open the original image to see it.
- "stem": all text before the options, one string per printed paragraph / line (instruction, notes, question). Join a sentence that merely wraps onto the next line into one string; keep every separate line of notes, headings and numbered items as its own string.
- "options": the text of each option WITHOUT its letter. If the option letters are printed with NOTHING after them (A. B. C. ... all empty), write "options": [] and "choose": 0.
- "choose": 1 for a multiple-choice question, 0 for fill-in-blank, essay and matching pages. A printed "(Choose 1 answer)" line is NOT part of the stem.
- MATCHING page (two columns): "stem" = Column A (instruction and numbered items), "options" = the Column B texts without letters, "choose": 0. Ignore the row of empty answer boxes "(e.g. A, B, C...)".
- "figure": true only if the page contains a picture (drawings/photos). Transcribe the text printed above the picture into the stem; do not transcribe the picture itself. If the options are just "A", "B", "C", "D" keep them.
- Transcribe VERBATIM: every word, number, symbol, capital letter and punctuation mark exactly as printed, even obvious typos (do NOT correct). Write every blank as "______". A small unreadable box glyph right after a bullet or a number ("•□", "1.□") is only a tab: write "• " or "1. ". A box glyph used like a bracket around choices ("□invented / to invent□") is written "[invented / to invent]". Unsure character: best guess followed by [?].
- Do NOT answer or solve anything.

Output: one valid JSON object per thread, written with the Write tool (UTF-8). Finish with ONE short line: threads done and number of questions each.
