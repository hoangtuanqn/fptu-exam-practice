"""figures.py <chapter.pdf> <chapter number> <lesson folder> <page>...: save the pictures of slide pages as lossless webp."""
import sys, pathlib, pymupdf
from PIL import Image, ImageChops

doc, chapter, out = pymupdf.open(sys.argv[1]), int(sys.argv[2]), pathlib.Path(sys.argv[3]) / "figures"
out.mkdir(exist_ok=True)
for n in map(int, sys.argv[4:]):
    page = doc[n - 1]
    # union of the embedded pictures: leaves slide title and footer out without guessing by colour
    rects = [pymupdf.Rect(i["bbox"]) & page.rect for i in page.get_image_info()]
    rects = [r for r in rects if r.width > 60 and r.height > 30]
    if not rects:
        print(f"page {n}: no embedded picture, draw it or choose another page")
        continue
    clip = rects[0]
    for r in rects[1:]:
        clip |= r
    pm = page.get_pixmap(matrix=pymupdf.Matrix(2.5, 2.5), clip=clip)
    im = Image.frombytes("RGB", (pm.width, pm.height), pm.samples)
    box = ImageChops.difference(im, Image.new("RGB", im.size, "white")).convert("L").point(lambda v: 255 if v > 12 else 0).getbbox()
    im = im.crop((max(box[0] - 16, 0), max(box[1] - 16, 0), min(box[2] + 16, im.width), min(box[3] + 16, im.height)))
    name = f"ch{chapter:02d}-p{n:02d}.webp"
    im.save(out / name, "WEBP", lossless=True)
    print(f"![Figure {chapter}-?. caption](slide:{name})")
