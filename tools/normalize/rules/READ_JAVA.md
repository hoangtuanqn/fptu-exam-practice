# Reading instructions for the Java quiz screenshots (3927, 3930)

Each image is a screenshot of a quiz page: a grey "Question n" box at the left (ignore it, also "fuoverflow", "Flag question", buttons, timers, logos) and a blue panel with the question, often Java code, and the options (radio buttons a. b. c. d. / A. B. C. D. / True False).

Open ONLY the original images `backend\storage\exams\<thread>\images\Qn.webp`, one by one.

Write ONE JSON object (UTF-8, valid JSON) with one entry per image:
{"Q1.webp": {"stem": ["..."], "options": ["...", "..."], "code": false}, ...}

Rules:
- Verbatim: every word, digit, symbol, quote and capital letter exactly as printed, also wrong-looking code or typos. Never fix code.
- "stem": the question sentence as ONE string (join a sentence that only wraps), then every code line as its own string, keeping indentation with 4 spaces per nesting level. Skip empty code lines. A sentence printed after the code is its own string after the code.
- "options": the text of each option without its radio button and letter. An option printed on several lines (program output) keeps the line breaks as "\n".
- A page may be only PART of a question (just code, or just the bottom of the options). Write exactly what is visible: "stem" or "options" may then be empty lists. An option whose beginning is above the top edge but partly visible: write the visible text.
- "code": true if the page shows program code.
- Never answer or solve anything.
Finish with ONE short line: how many images you wrote.
