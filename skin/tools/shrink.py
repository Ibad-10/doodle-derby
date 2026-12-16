"""Shrink clay GLBs for static rivals: ~6k triangles (texture-aware quadric decimation), 512 px JPEG base colour,
plain glTF (no Draco/meshopt, so the stock GLTFLoader reads it). CPU only, runs remotely so the laptop stays free.

    uvx modal run tools/shrink.py --src out2 --dst ../web/public/fixtures/skins
"""
import modal

app = modal.App("doodle-derby-skin-shrink")
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libgl1", "libglib2.0-0", "libgomp1")
    .uv_pip_install("pymeshlab==2023.12.post3", "trimesh==4.4.1", "numpy==1.26.4", "pillow==10.4.0", "scipy==1.13.1")
)


def jpeg_glb(glb: bytes, size=512, quality=85) -> bytes:
    """Re-encode every image in a GLB as a JPEG of at most `size` px and repack the binary chunk."""
    import io, json, struct

    from PIL import Image

    jl = struct.unpack_from("<I", glb, 12)[0]
    gj = json.loads(glb[20:20 + jl])
    bin_ = glb[20 + jl + 8:]
    views = gj["bufferViews"]
    blobs = [bin_[v.get("byteOffset", 0): v.get("byteOffset", 0) + v["byteLength"]] for v in views]
    for im in gj.get("images", []):
        if "bufferView" not in im:
            continue
        pil = Image.open(io.BytesIO(blobs[im["bufferView"]])).convert("RGB")
        pil.thumbnail((size, size), Image.LANCZOS)
        b = io.BytesIO()
        pil.save(b, format="JPEG", quality=quality, optimize=True)
        blobs[im["bufferView"]] = b.getvalue()
        im["mimeType"] = "image/jpeg"
    out, off = bytearray(), 0
    for v, blob in zip(views, blobs):
        v["byteOffset"], v["byteLength"] = off, len(blob)
        out += blob
        while len(out) % 4:
            out += b"\0"
        off = len(out)
    gj["buffers"] = [{"byteLength": len(out)}]
    js = json.dumps(gj, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(js), 0x4E4F534A) + js
            + struct.pack("<II", len(out), 0x004E4942) + bytes(out))


@app.function(image=image, cpu=4, memory=4096, timeout=300, max_containers=1, scaledown_window=2)
def shrink(glb: bytes, faces: int = 6000) -> dict:
    import io

    import numpy as np
    import pymeshlab
    import trimesh
    from PIL import Image

    scene = trimesh.load(io.BytesIO(glb), file_type="glb")
    mesh = scene.to_geometry() if hasattr(scene, "to_geometry") else scene.dump(concatenate=True)
    mat = mesh.visual.material
    tex = getattr(mat, "baseColorTexture", None) or getattr(mat, "image", None)
    uv = np.asarray(mesh.visual.uv, dtype=np.float64)
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(vertex_matrix=np.asarray(mesh.vertices, np.float64), face_matrix=np.asarray(mesh.faces, np.int32),
                               v_tex_coords_matrix=uv))
    ms.compute_texcoord_transfer_vertex_to_wedge()
    ms.meshing_merge_close_vertices()  # weld UV-seam duplicates; the UVs live on the wedges now
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=faces, preserveboundary=True, preservenormal=True,
                                                             qualitythr=0.5, extratcoordw=1.0)
    m = ms.current_mesh()
    V, F, W = m.vertex_matrix(), m.face_matrix(), m.wedge_tex_coord_matrix()
    out = trimesh.Trimesh(vertices=V[F].reshape(-1, 3), faces=np.arange(3 * len(F)).reshape(-1, 3), process=False)
    material = trimesh.visual.material.PBRMaterial(baseColorTexture=tex, metallicFactor=0.0, roughnessFactor=0.85)
    out.visual = trimesh.visual.TextureVisuals(uv=W.reshape(-1, 2), material=material)
    out.merge_vertices()  # keeps vertices with different UVs apart
    data = jpeg_glb(out.export(file_type="glb", include_normals=True))
    return {"glb": data, "faces": int(len(out.faces)), "verts": int(len(out.vertices)), "in_faces": int(len(mesh.faces)),
            "tex": list(tex.size) if tex is not None else None}


@app.local_entrypoint()
def main(src: str = "out2", dst: str = "../web/public/fixtures/skins", faces: int = 6000):
    import os

    os.makedirs(dst, exist_ok=True)
    jobs = {"camel": "cpu-camel-lake", "penguin": "cpu-penguin-lake", "spider": "cpu-spider-lake", "snake": "cpu-snake-lake"}
    for name, stem in jobs.items():
        path = f"{src}/{stem}.glb"
        if not os.path.exists(path):
            continue
        r = shrink.remote(open(path, "rb").read(), faces)
        open(f"{dst}/{name}.glb", "wb").write(r["glb"])
        print(name, f"{r['in_faces']} -> {r['faces']} faces, {r['verts']} verts, tex {r['tex']}, {len(r['glb']) // 1024} KB")
