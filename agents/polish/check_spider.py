"""Check the shipped model, including the duplicated vertices along UV seams."""
from collections import Counter
import gzip
import json
from pathlib import Path
import struct
import numpy as np

web = Path(__file__).resolve().parents[2] / 'web'
glb = (web / 'public/fixtures/skins/spider.glb').read_bytes()
size = struct.unpack_from('<I', glb, 12)[0]
doc = json.loads(glb[20:20+size])
assert len(glb) <= 308264 and len(glb) == struct.unpack_from('<I', glb, 8)[0]
assert doc['nodes'][0]['extras']['facing'] == doc['scenes'][0]['extras']['facing'] == '+x'
assert [a['count'] for a in doc['accessors']] == [6270,6270,6270,18000]
buf = glb[28+size:]
xyz = np.frombuffer(buf, '<f4', 6270*3).reshape(-1,3)
indices = np.frombuffer(buf, '<u2', 18000, 200640)
points, weld = np.unique(xyz, axis=0, return_inverse=True)
assert len(points) == 3002 and np.isfinite(points).all()
faces = weld.ravel()[indices].reshape(-1,3)
edges = Counter((i,j) for f in faces for i,j in zip(f,np.roll(f,1)))
assert len(edges) == 18000 and all(edges[j,i] == 1 for i,j in edges)
assert np.allclose(points.min(0), [-.412869,-.359812,-.398881], atol=1e-6)
assert np.allclose(points.max(0)[::2], [.422336,.403922], atol=1e-6)
assert .25 < points[:,1].max() < .28, 'hat above the highest leg'
cast = gzip.decompress((web / 'src/stage/cast.clay').read_bytes())
assert buf[236640:236640+doc['bufferViews'][4]['byteLength']] in cast, 'stale cast'
print('Spider: closed, +X, 6270 vertices, 6000 faces, matching cast texture,',len(glb),'bytes')
