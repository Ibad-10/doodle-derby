"""Run through build.py -- ground PARTS. Only export the painted, simplified meshes."""
import bmesh

parts = Path(sys.argv[-1])
if not low:
    for pack in ('cactus-pack', 'rock-pack'):
        bpy.ops.import_scene.gltf(filepath=str(parts / pack / (pack + '.glb')))
    bpy.ops.object.select_all(action='DESELECT')


def simplify(prefix, target, size, color):
    obj = next(o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.name.startswith(prefix))
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.0001)
    bm.to_mesh(obj.data)
    bm.free()
    mod = obj.modifiers.new('Clay', 'DECIMATE')
    mod.ratio = min(1, target / len(obj.data.polygons))
    src = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    pts = [(v.co.x, v.co.z, -v.co.y) for v in src.vertices]
    lo, hi = map(lambda fn: list(map(fn, zip(*pts))), (min, max))
    points = [tuple(((p[i]-lo[i])/(hi[i]-lo[i]) - (.5 if i < 2 else 0))*size[i]
                    for i in range(3)) for p in pts]
    mesh(color, points, [tuple(f.vertices) for f in src.polygons])
    obj.modifiers.remove(mod)


def flower(y, z):
    for j in range(3):
        ball('f24760', (0,y+(j-1)*.091,z+.031), (.095,.072,.146), 5, ((1-j)*.62,0,0))
    ball(gold, (-.06,y,z+.13), (.063,.068,.064), 5)


def column(y, h, radius, bend):
    n = 7 if low else 16
    rows = []
    for t, r in ([(0,.76),(.8,1),(1,.46)] if low else
                 [(0,.72),(.28,1),(.72,.98),(.91,.85),(.98,.54),(1,.14)]):
        rows.append([(r*radius*(1-.14*(j%2))*cos(tau*j/n),
                      y+bend*t*t+r*radius*(1-.14*(j%2))*sin(tau*j/n), t*h) for j in range(n)])
    rings('45a36b', rows)
    if not low:
        for j in range(9):
            t = .27+.19*(j%3)
            a = pi + (j//3-1)*.79
            x, dy = cos(a)*radius, sin(a)*radius
            base = (x*.81,y+bend*t*t+dy*.81,t*h)
            mesh('ffe3a1', [base, (x*1.29,base[1]+dy*.38,base[2]+.061),
                            (x*.92,base[1]+.033,base[2]-.04),(x*.92,base[1]-.033,base[2]-.04)],
                 [(0,1,2),(0,3,1),(1,3,2),(0,2,3)])


def pine():
    lathe(wood, [(-.12,.16),(1.71,.105)], n=7)
    for j in range(3):
        h, r = .65+j*.82, 1.17-j*.26
        n = 7 if low else 14
        for c, profile in [('205961', [(0,.95),(.78,.33)]),
                           ('ecf8ff', [(.18,.93),(.41,1),(1.61,.08)] if low else
                            [(.19,.8),(.22,1),(.43,1.02),(.74,.66),(1.46,.18),(1.59,.055)])]:
            rows = []
            for z, radius in profile:
                row = []
                for k in range(n):
                    a = tau*k/n+j*1.7
                    lobe = (k%2)*(.77+.2*sin(3*a))
                    d = radius*r*(.88+.2*lobe)
                    row.append((d*cos(a),d*sin(a),h+z-.28*radius*lobe))
                rows.append(row)
            rings(c, rows)
    node('Pine')


def roadside():
    simplify('Rock_10_', 34 if low else 114, (1.45,1.17,.93), 'c27859')
    for p, c in zip(vertices, colors):
        if .37 < p.z < .58:
            c[:3] = [.93,.58,.36]
    node('Shale')
    simplify('cactus_2_', 82 if low else 244, (1.87,.55,2.85), '2a956a')
    for p in vertices:
        p.x, p.y = -p.y, p.x
    if not low:
        for d in [-1,1]:
            for j in range(5):
                z = .52+j*.39
                rod('ffe3a1',(-.16,d*.083,z),(-.31,d*.126,z+.048),.019,3)
    flower(0,2.81)
    node('Saguaro')
    for barrel in [False,True]:
        h = 1.33 if barrel else 2.21
        column(0,h,.54 if barrel else .34,.09)
        if not barrel:
            for d in [-1,1]:
                column(d*.31,1.34+d*.26,.24,d*.29)
        flower(.09,h-.02)
        node('Barrel' if barrel else 'Cluster')
    pine()


roadside()
