// Minimal dependency-free GLB reader used by the Node tests (positions + indices per primitive).
import { readFileSync } from 'node:fs';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGLB(path) {
  const b = readFileSync(path);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let off = 12, json = null, bin = null;
  while (off < b.byteLength) {
    const l = dv.getUint32(off, true), t = dv.getUint32(off + 4, true);
    const data = b.subarray(off + 8, off + 8 + l);
    if (t === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (t === 0x004e4942) bin = data;
    off += 8 + l;
  }
  const accessor = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
    const T = COMP[a.componentType], n = NCOMP[a.type];
    const start = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const stride = bv.byteStride || T.BYTES_PER_ELEMENT * n;
    const out = new T(a.count * n);
    const src = new DataView(bin.buffer, start, stride * (a.count - 1) + T.BYTES_PER_ELEMENT * n);
    const get = { Float32Array: 'getFloat32', Uint16Array: 'getUint16', Uint32Array: 'getUint32', Uint8Array: 'getUint8', Int16Array: 'getInt16', Int8Array: 'getInt8' }[T.name];
    for (let i2 = 0; i2 < a.count; i2++) for (let k = 0; k < n; k++) out[i2 * n + k] = src[get](i2 * stride + k * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  return json.meshes[0].primitives.map((p, k) => ({
    k,
    material: json.materials[p.material],
    positions: accessor(p.attributes.POSITION),
    index: p.indices !== undefined ? accessor(p.indices) : null,
  }));
}
