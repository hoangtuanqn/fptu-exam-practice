# Reading instructions for the Japanese screenshot exams (Sonnet / Haiku subagent)

You transcribe Japanese-language exam questions into JSON. Each image is ONE question: a possible "(Choose 1 answer)" line, then Vietnamese instruction text, Japanese text (kana, kanji, katakana, long-vowel marks ー, full-width brackets 【】), then options A. B. C. D.
Write one JSON object per exam to the output file (UTF-8, valid JSON):
{"Q1.webp": {"stem": ["line 1", "line 2"], "options": ["...", "..."], "figure": false}, ...}
Rules:
- Verbatim: every kana, kanji, mark and spacing character exactly as printed. Do NOT correct, modernise or "fix" anything, even odd-looking text: wrong-looking kanji or kana are often deliberate wrong answers (similar-looking characters in the options). Check each option character by character, they often differ by ONE stroke or one kana.
- "stem": one string per printed line before the options, WITHOUT the "(Choose 1 answer)" line. Keep a dialogue "A: ..." / "B: ..." as separate lines. Blank brackets "(    )" or "（　）" are written "（　　）" for a printed blank in brackets, "[ ]" stays "[   ]".
- "options": text of A, B, C, D (and E) WITHOUT the letter and dot.
- "figure": true only if a picture / table is part of the question.
- If a character is not readable write your best guess followed by [?].
- Never answer or solve anything.
Finish with ONE short line: how many questions you wrote.
