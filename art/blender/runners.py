"""Tour-only vertex-painted LODs. Keep the four source skins intact."""
import bmesh
import numpy as np

for name in ('camel','penguin','snake','spider'):
    bpy.ops.import_scene.gltf(filepath=str(public / 'fixtures/skins' / (name+'.glb')), merge_vertices=True)
    obj = next(o for o in bpy.context.selected_objects if o.type == 'MESH')
    img = next(n.image for n in obj.active_material.node_tree.nodes if n.type == 'TEX_IMAGE')
    w, h = img.size
    texels = np.empty(w*h*4, dtype=np.float32)
    img.pixels.foreach_get(texels)
    texels = texels.reshape(h,w,4)
    # Split normals on the source skins keep UV islands apart even with
    # merge_vertices. Weld positions before collapsing edges, keeping loop UVs.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    bm.to_mesh(obj.data)
    bm.free()
    # Resample in UV space after simplification to retain the painted features.
    mod = obj.modifiers.new('Tour', 'DECIMATE')
    for target in (920,340):
        mod.ratio = target/len(obj.data.polygons)
        evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        g = bpy.data.meshes.new_from_object(evaluated)
        g.materials.clear()
        if g.has_custom_normals:
            bpy.context.view_layer.objects.active = obj
            g.normals_split_custom_set([(0,0,0)]*len(g.loops))
        edges = bmesh.new()
        edges.from_mesh(g)
        assert not any(e.is_boundary for e in edges.edges), name + ' has a torn seam'
        edges.free()
        col = g.color_attributes.new(name='Clay', type='BYTE_COLOR', domain='POINT')
        for loop in g.loops:
            u,v = g.uv_layers.active.data[loop.index].uv
            col.data[loop.vertex_index].color = texels[int(v*h)%h,int(u*w)%w]
        for f in g.polygons:
            f.use_smooth = True
        copy = bpy.data.objects.new(name + ('Low' if target == 340 else ''),g)
        bpy.context.collection.objects.link(copy)
    obj.select_set(False)
for o in bpy.context.collection.objects:
    o.select_set(o.name in [n+s for n in ('camel','penguin','snake','spider') for s in ('','Low')])
export('runners')
