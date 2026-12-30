# Turns the rigged hand of @webxr-input-profiles/assets (generic-hand/right.glb, MIT) into site/vendor/hand.js,
# so the page can load it as a plain script, also from a local file. python3 -I tools/make-hand.py right.glb LICENSE.md
import struct, json, base64, sys
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]
def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'VEC2': 2, 'MAT4': 16}[a['type']]; f, s = {5126: ('f', 4), 5123: ('H', 2), 5121: ('B', 1)}[a['componentType']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or w * s; return [struct.unpack_from('<%d%s' % (w, f), data, o + k * step) for k in range(a['count'])]
p = j['meshes'][0]['primitives'][0]; at = p['attributes']; pos, jo, we, idx = read(at['POSITION']), read(at['JOINTS_0']), read(at['WEIGHTS_0']), [x[0] for x in read(p['indices'])]
skin = j['skins'][0]; bones = [j['nodes'][i] for i in skin['joints']]
# Points doubled for the texture seams are joined again, so the surface shades smoothly.
seen, remap, keep = {}, [], []
for i, q in enumerate(pos):
    k = tuple(round(v, 6) for v in q)
    if k not in seen: seen[k] = len(keep); keep.append(i)
    remap.append(seen[k])
tri = [remap[i] for i in idx]; tri = [t for k in range(0, len(tri), 3) for t in [tri[k:k + 3]] if len(set(t)) == 3]; flat = [v for t in tri for v in t]
e = lambda raw: base64.b64encode(raw).decode()
out = {'names': [x['name'] for x in bones], 'joints': [[round(v, 6) for v in x['translation']] for x in bones],
       'position': e(b''.join(struct.pack('<3f', *pos[i]) for i in keep)), 'bone': e(b''.join(struct.pack('<4B', *jo[i]) for i in keep)), 'weight': e(b''.join(struct.pack('<4B', *[round(v * 255) for v in we[i]]) for i in keep)), 'index': e(struct.pack('<%dH' % len(flat), *flat))}
lic = open(sys.argv[2]).read().strip()
open('site/vendor/hand.js', 'w').write('/* A rigged right hand, from the generic-hand model of WebXR Input Profiles (@webxr-input-profiles/assets 1.0.20).\n\n' + lic + '\n*/\nself.HAND_MODEL=' + json.dumps(out, separators=(',', ':')) + ';\n')
print(len(keep), 'points', len(flat) // 3, 'triangles')
