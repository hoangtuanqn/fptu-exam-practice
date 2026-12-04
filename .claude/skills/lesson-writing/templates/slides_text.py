"""slides_text.py <chapter.pdf> <out.txt>: slide text page by page."""
import sys, pymupdf

with open(sys.argv[2], "w", encoding="utf-8") as f:
    for i, page in enumerate(pymupdf.open(sys.argv[1]), 1):
        f.write(f"\n===== page {i} =====\n{page.get_text()}")
