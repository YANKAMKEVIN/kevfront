"""Convertit les PNG de Codex (out/) en WebP allégés pour public/art (1600 px de large max)."""
import sys
from pathlib import Path

from PIL import Image

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
dst.mkdir(parents=True, exist_ok=True)
for png in sorted(src.glob('*.png')):
    im = Image.open(png).convert('RGB')
    largeur = {'titre': 1600, 'carte': 1400}.get(png.stem, 1200)
    if im.width > largeur:
        im = im.resize((largeur, round(im.height * largeur / im.width)), Image.LANCZOS)
    out = dst / f'{png.stem}.webp'
    im.save(out, 'WEBP', quality=80, method=6)
    print(out, out.stat().st_size // 1024, 'Ko')
