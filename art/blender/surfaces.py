"""Run with Python and the read-only parts folder as the first argument."""
import io
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image

parts = Path(sys.argv[1])
out = Path(__file__).resolve().parents[2] / 'web/public/assets/ground'
url = 'https://ambientcg.com/get?file=Ice003_1K-JPG.zip'
ice = ZipFile(io.BytesIO(subprocess.check_output(['curl', '-fsSL', url])))


def read(source, name, mode='L'):
    file = (ice.open(f'Ice003_1K-JPG_{name}.jpg') if source == 'ice'
            else parts / source / (name + '.jpg'))
    with Image.open(file) as im:
        return np.asarray(im.convert(mode).resize((512, 512), Image.Resampling.LANCZOS), dtype=float)


def save(name, pixels):
    path = out / (name + '.webp')
    Image.fromarray(pixels.clip(0, 255).astype('uint8')).save(path, quality=91, method=6)
    print(path.name, path.stat().st_size)


def tile(name, source):
    frozen = source == 'ice'
    normal = read(source, 'NormalGL' if frozen else 'nor_gl', 'RGB')
    # Remove scanner tilt before mixing tangent slopes at different scales.
    normal[:, :, :2] += 128 - normal[:, :, :2].mean(axis=(0, 1))
    save(name, normal)
    grey = read(source, 'Color' if frozen else 'Diffuse')
    ao = read(source, 'Displacement' if frozen else 'AO')
    detail = grey * .45 + ao * .55
    return 190 + (detail - detail.mean()) * (22 / max(1, detail.std()))


for world, a, b in [('desert', ('sand', 'aerial_beach_01'), ('mud', 'sandstone_cracks')),
                    ('mountain', ('snow', 'snow_02'), ('ice', 'ice'))]:
    main, patch = tile(*a), tile(*b)
    save(world, np.stack([main, patch, (main + patch) * .5], axis=-1))
