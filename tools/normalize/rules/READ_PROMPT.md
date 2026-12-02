# Reading instructions for a Haiku subagent (rules/MODELS.md section 2)

You transcribe exam question images into JSON. Do exactly this, nothing else.

You are given: a thread id, a list of sheet files in `work/sheets/<thread>/` (open each with the Read tool), and an output file. Each sheet stacks up to 4 multiple-choice questions. Every block starts with a red label such as "Q3.webp" (the file name), followed by the question as printed: optionally a "(Choose N answer)" line, then the stem and the options A, B, C...

For every block write one entry keyed by the red file name. Rules:
- Transcribe VERBATIM: copy every word, number and symbol exactly as printed, including odd capitalisation, punctuation, apostrophes and blanks written as underscores (write a blank as "______"). Do NOT correct, reword, translate or fix typos, even obvious ones. If a character is blurry and you are unsure, write the best guess followed by [?].
- "choose": the number N from "(Choose N answer)". If that line is NOT printed in the block, use 1 and set "choose_line": false (otherwise true). Any OTHER instruction ("(Choose all that apply)", "(Select all that apply)", "(More than one correct answer)") is question text: it stays in the stem, never dropped.
- "stem": a list of strings, one per paragraph/line of the question text before the options (a new item only where the source clearly starts a new line of text).
- "options": a list with the text of each option WITHOUT its leading letter and dot (A., B., ...), in order.
- "flags": {"figure": true if the block shows or mentions a picture/diagram/figure/graph ("See picture" or an image), "table": true if a table is shown, "code": true if a block of code, commands or program output (several lines) is shown, "formula": true if a mathematical formula needing special typesetting is shown (plain numbers, binary strings, Boolean expressions typed as text are NOT formulas), "cjk": true if Chinese/Japanese/Korean characters appear, "unreadable": true if you could not read part of it}.
- Code (C, Java, pseudocode, commands) IS transcribed: one stem item per source line, relative indentation kept as 2 spaces per nesting level, identifiers exactly as printed, literal \n \0 kept. Set flags.code true. For a figure or table: still transcribe the stem lines and options, but do not try to transcribe the picture or the table body.
- Do NOT answer or solve the questions. Do NOT mark any option as correct.

Output: ONE JSON object written with the Write tool (UTF-8) to the output file you are given:
{"Q1.webp": {"choose": 1, "choose_line": true, "stem": ["..."], "options": ["...", "..."], "flags": {"figure": false, "table": false, "code": false, "formula": false, "cjk": false, "unreadable": false}}, ...}
Valid JSON only (double quotes; escape quotes and backslashes). Keep curly quotes and apostrophes as printed.
When finished reply with ONE short line: how many questions you wrote and which ones have any flag true.
