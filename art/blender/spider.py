"""Rebuild the spider's crown directly in the original GLB buffers, without splitting UV seams."""
from io import BytesIO
import json
from pathlib import Path
import struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[2]
source = (root / 'skin/rivals_facing/spider.glb').read_bytes()
size = struct.unpack_from('<I', source, 12)[0]
doc = json.loads(source[20:20+size])
views = doc['bufferViews']
buf = bytearray(source[28+size:])


def array(i, width, dtype='<f4'):
    view = views[i]
    return np.frombuffer(buf, dtype, doc['accessors'][i]['count'] * (width if i != 3 else 1),
                         view['byteOffset']).reshape(-1, width)


pos, uv, normals, triangles = array(0,3), array(1,2), array(2,3), array(3,3,'<u2')
vertices, weld = np.unique(pos, axis=0, return_inverse=True)
weld = weld.ravel()
faces = weld[triangles]

# Cut along the slanted brim in head coordinates. Retile the open rim with
# the old patch's connectivity so even the seam indices stay unchanged.
up = np.array([-.32, 1, .36])
up /= np.linalg.norm(up)
side = np.array([1, .32, 0])
side /= np.linalg.norm(side)
basis = np.stack([side, up, np.cross(side, up)], axis=1)
origin = [.22, .19, .13]
local = (vertices-origin) @ basis
x, y, z = local.T
cut = (y > -.01) & (x*x + z*z < .102**2)
patch = cut[faces].any(axis=1)
assert cut.sum() == 187 and patch.sum() == 401

# Harmonic fill with a rounded profile: solve only the offset from a dome,
# leaving the surrounding clay and every point along the rim fixed.
laplace = np.zeros((cut.sum(),len(vertices)))
for row, i in enumerate(np.flatnonzero(cut)):
    neighbours = np.unique(faces[(faces == i).any(axis=1)])
    laplace[row, neighbours] = 1
    laplace[row, i] = 1 - len(neighbours)
y += 4.8 * (x*x + z*z)
local[cut] = np.linalg.solve(laplace[:,cut], -laplace[:,~cut] @ local[~cut])
y -= 4.8 * (x*x + z*z)
vertices[cut] = local[cut] @ basis.T + origin
pos[:] = vertices[weld]
a, b, c = vertices[faces].transpose(1,0,2)
cross = np.cross(b-a, c-a)
assert np.all(cross[patch] @ up > 0)
smooth = np.zeros_like(vertices)
for corners in faces.T:
    np.add.at(smooth, corners, cross)
changed = np.isin(weld, faces[patch])
normal = smooth[weld[changed]]
normals[changed] = normal / np.linalg.norm(normal, axis=1, keepdims=True)

# Paint the patch's UV islands plum, with a small bleed for filtered edges.
offset = views[4]['byteOffset']
image = Image.open(BytesIO(buf[offset:]))
mask = Image.new('L', image.size)
draw = ImageDraw.Draw(mask)
for triangle in triangles[patch]:
    draw.polygon((uv[triangle]*image.size).flatten().tolist(), fill=255)
image.paste((116,69,118), mask=mask.filter(ImageFilter.MaxFilter(5)))
jpg = BytesIO()
image.save(jpg, 'JPEG', quality='keep', optimize=True)
views[4]['byteLength'] = jpg.tell()
out = buf[:offset] + jpg.getvalue()
out += bytes(-len(out) % 4)
doc['buffers'][0]['byteLength'] = len(out)
for accessor, values in zip(doc['accessors'], (pos,uv,normals)):
    accessor.update(min=values.min(0).tolist(), max=values.max(0).tolist())
header = json.dumps(doc, separators=(',',':')).encode()
header += b' ' * (-len(header) % 4)
length = 28 + len(header) + len(out)
assert length <= len(source)
glb = struct.pack('<4sIII4s', b'glTF', 2, length, len(header), b'JSON') + header
glb += struct.pack('<I4s', len(out), b'BIN\0') + out
(root / 'web/public/fixtures/skins/spider.glb').write_bytes(glb)
print('Spider:', len(glb), 'bytes')
