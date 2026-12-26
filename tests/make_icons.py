"""Regenerates docs/icons. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw
OUT = Path(__file__).resolve().parent.parent / "docs" / "icons"
BG, RING, BARS = "#0f3d2e", "#d2f03c", "#ffffff"
def art(scale):
    S = 1024; im = Image.new("RGB", (S, S), BG); d = ImageDraw.Draw(im)
    p = lambda x, y: (512 + (x - 512) * scale, 512 + (y - 512) * scale)
    d.line([p(650, 650), p(850, 850)], fill=RING, width=int(110 * scale))
    x, y = p(850, 850); r = 55 * scale; d.ellipse([x - r, y - r, x + r, y + r], fill=RING)
    d.ellipse([*p(140, 140), *p(760, 760)], fill=RING); d.ellipse([*p(215, 215), *p(685, 685)], fill=BG)
    for x0, y0, x1 in ((315, 455, 395), (410, 320, 490), (505, 400, 585)):
        d.rectangle([*p(x0, y0), *p(x1, 580)], fill=BARS)
    return im
for name, size, scale in (("icon-192", 192, .95), ("icon-512", 512, .95), ("maskable-512", 512, .72)):
    art(scale).resize((size, size), Image.LANCZOS).save(OUT / f"{name}.png", optimize=True)
art(.55).resize((432, 432), Image.LANCZOS).save(OUT.parents[1] / "android/res/drawable-nodpi/ic_foreground.png", optimize=True)
