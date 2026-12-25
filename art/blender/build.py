"""Run in a factory-startup background Blender. Metres, +X forward, +Z up."""
import math
import runpy
import sys
from pathlib import Path
from math import cos, sin, pi, tau

import bpy
from mathutils import Euler, Vector

here = Path(__file__).resolve().parent
public = here.parents[1] / 'web/public'
ink, cream, gold, red = '232442', 'ffefca', 'ffb42c', 'e7354c'
teal, green, blue, ice = '038b97', '45bd64', '25519c', 'a7f6ff'
wood, rust, pink = '713540', 'cb5532', 'ff8587'
half = pi / 2
vertices, faces, colors = [], [], []


def mesh(c, points, polys, xyz=(0, 0, 0), rot=(0, 0, 0)):
    start = len(vertices)
    matrix = Euler(rot).to_matrix()
    offset = Vector(xyz)
    points = [matrix @ Vector(p) for p in points]
    lo, hi = min(p.z for p in points), max(p.z for p in points)
    rgb = [int(c[k:k+2], 16) / 255 for k in (0, 2, 4)]
    for i, p in enumerate(points):
        vertices.append(p + offset)
        # Darken contact edges and leave faint uneven fingerprints on the clay.
        shade = .84 + .16 * (p.z - lo) / max(.001, hi - lo) + .014 * sin(i * 71)
        colors.append([min(1, v * shade) for v in rgb] + [1])
    faces.extend(tuple(start + j for j in f) for f in polys)


def rings(c, rows, xyz=(0, 0, 0), rot=(0, 0, 0), caps=True):
    n = len(rows[0])
    last = n * (len(rows) - 1)
    polys = []
    for i in range(last):
        j = i + 1 if (i+1) % n else i+1-n
        polys.append((i, j, j+n, i+n))
    if caps:
        polys.extend([tuple(reversed(range(n))), tuple(range(last, last+n))])
    mesh(c, [p for row in rows for p in row], polys, xyz, rot)


def lathe(c, profile, xyz=(0, 0, 0), rot=(0, 0, 0), n=12, width=1, caps=True):
    n = min(n, max(4, n // 2)) if low else n
    rings(c, [[(r*cos(i*tau/n), width*r*sin(i*tau/n), z) for i in range(n)]
              for z, r in profile], xyz, rot, caps)


def ball(c, xyz, size, n=8, rot=(0, 0, 0)):
    x, y, z = size
    if spectator and n <= 6:
        # Two staggered rings keep the limbs rounded without a dense UV grid.
        k = n-1
        pts = [(0,0,-z)] + [(.86*x*cos(tau*(i+.5*j)/k),.86*y*sin(tau*(i+.5*j)/k),z*(j-.5))
                            for j in range(2) for i in range(k)] + [(0,0,z)]
        polys = []
        for i in range(k):
            a, b = i+1, (i+1)%k+1
            polys.extend([(0,b,a),(a,b,a+k),(a+k,b,b+k),(a+k,b+k,2*k+1)])
        mesh(c, pts, polys, xyz, rot)
        return
    if n <= 6 and not low:
        k = n
        rows = [[(x*r*cos(i*tau/k), y*r*sin(i*tau/k), z*t) for i in range(k)]
                for r,t in [(.46,-.88),(1,0),(.46,.88)]]
        rings(c, rows, xyz, rot)
        return
    if low and n < 10:
        k = 5
        pts = [(0,0,-z)] + [(x*cos(i*tau/k),y*sin(i*tau/k),0) for i in range(k)] + [(0,0,z)]
        mesh(c, pts, [(i+1,(i+1)%k+1,k+1) for i in range(k)] +
             [((i+1)%k+1,i+1,0) for i in range(k)], xyz, rot)
        return
    steps = max(3, n // (4 if low else 2))
    angles = [-1.49 + 2.98 * j / steps for j in range(steps+1)]
    lathe(c, [(z*sin(a), x*cos(a)) for a in angles], xyz, rot, n, y/x)


def box(c, xyz, size, b=0, rot=(0, 0, 0)):
    x, y, z = (v/2 for v in size)
    b = min(b, x*.95, y*.95, z*.95)
    if not b or (low and b < .09):
        rings(c, [[(-x,-y,t), (x,-y,t), (x,y,t), (-x,y,t)] for t in (-z,z)], xyz, rot)
        return
    rows = []
    for t, trim in [(-z,b*.7), (-z+b,0), (z-b,0), (z,b*.7)]:
        a, h, d = x-trim, y-trim, b-trim
        rows.append([(-a+d,-h,t), (a-d,-h,t), (a,-h+d,t), (a,h-d,t),
                     (a-d,h,t), (-a+d,h,t), (-a,h-d,t), (-a,-h+d,t)])
    rings(c, rows, xyz, rot)


def rod(c, a, b, radius, n=8):
    d = Vector(b) - Vector(a)
    length = d.length/2
    lathe(c, [(-length,radius), (length,radius)], Vector(a)+d/2, d.to_track_quat('Z','Y').to_euler(), n)


def tube(c, path, radius, n=5):
    rows = []
    for i, p in enumerate(path):
        d = Vector(path[min(len(path)-1, i+1)]) - Vector(path[max(0,i-1)])
        u = d.normalized().cross(Vector((0,0,1)))
        if u.length < .01:
            u = Vector((1,0,0))
        u.normalize()
        v = d.normalized().cross(u)
        rows.append([Vector(p) + radius*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
    rings(c, rows)


def node(name, origin=(0, 0, 0)):
    name += 'Low' if low else ''
    g = bpy.data.meshes.new(name)
    g.from_pydata(vertices, [], faces)
    g.update()
    col = g.color_attributes.new(name='Clay', type='BYTE_COLOR', domain='POINT')
    for i, rgba in enumerate(colors):
        col.data[i].color_srgb = rgba
    for f in g.polygons:
        f.use_smooth = True
    obj = bpy.data.objects.new(name, g)
    obj.location = origin
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    mod = obj.modifiers.new('Soft bevels', 'WEIGHTED_NORMAL')
    mod.weight = 32
    mod.keep_sharp = True
    vertices.clear()
    faces.clear()
    colors.clear()


def fan(fur, shirt):
    ball(shirt, (0,0,.213), (.234,.184,.224), 6)
    ball(fur, (0,0,.508), (.323,.257,.272), 8)
    for d in (-1,1):
        ball(fur,(d*.144,-.084,.076),(.117,.139,.087),5)
        ball(fur,(d*.24,-.03,.282),(.101,.086,.14),5,(0,.67*d,0))
        ball(ink,(d*.123,-.231,.514),(.038,.038,.055),5)
    ball(wood,(0,-.252,.45),(.052,.043,.03),5)


def export(name, folder='toys'):
    target = public / 'assets' / folder / (name + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                              export_yup=False, export_apply=True, export_materials='NONE',
                              export_vertex_color='ACTIVE', export_animations=False, export_texcoords=False)
    print(name, target.stat().st_size, 'bytes')


bpy.ops.object.select_all(action='DESELECT')
if '--' in sys.argv and sys.argv[sys.argv.index('--')+1] == 'ground':
    spectator = False
    for low in (False, True):
        runpy.run_path(str(here / 'ground.py'), init_globals=globals())
        runpy.run_path(str(here / 'winter.py'), init_globals=globals())
    export('verge', 'ground')
else:
    for low in (False, True):
        for name in 'cart buckets plough beetle geyser boots zipper lift logs pots boulder snowball rabbit bear frog'.split():
            spectator = name in ('rabbit', 'bear', 'frog')
            if low and spectator:
                continue
            runpy.run_path(str(here / (name + '.py')), init_globals=globals())
    export('course')
    bpy.ops.object.select_all(action='DESELECT')
    runpy.run_path(str(here / 'runners.py'), init_globals=globals())
