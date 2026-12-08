// Pure-JS 3D mesh parsers (Binary/ASCII STL, Wavefront OBJ, GLB/GLTF 2.0),
// geometric 3D-print metrics (bounding box, signed volume, surface area), and built-in test meshes.

function computeNormalsAndMetrics(positions, name = 'Mesh') {
  const triCount = Math.floor(positions.length / 9);
  const normals = new Float32Array(triCount * 9);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVol6 = 0;
  let area = 0;

  for (let i = 0; i < triCount; i++) {
    const o = i * 9;
    const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
    const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
    const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];

    minX = Math.min(minX, ax, bx, cx); maxX = Math.max(maxX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy); maxY = Math.max(maxY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz); maxZ = Math.max(maxZ, az, bz, cz);

    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    area += len * 0.5;
    const inv = len > 1e-12 ? 1 / len : 0;
    const nnx = nx * inv, nny = ny * inv, nnz = nz * inv;
    normals[o] = normals[o + 3] = normals[o + 6] = nnx;
    normals[o + 1] = normals[o + 4] = normals[o + 7] = nny;
    normals[o + 2] = normals[o + 5] = normals[o + 8] = nnz;

    signedVol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }

  if (!triCount) {
    minX = minY = minZ = maxX = maxY = maxZ = 0;
  }
  const sizeX = maxX - minX;
  const sizeY = maxY - minY;
  const sizeZ = maxZ - minZ;
  const center = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  const radius = Math.max(1e-4, Math.hypot(sizeX, sizeY, sizeZ) * 0.5);

  return {
    name,
    positions,
    normals,
    triangles: triCount,
    vertices: triCount * 3,
    bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ], size: [sizeX, sizeY, sizeZ], center, radius },
    volume: Math.abs(signedVol6) / 6,
    surfaceArea: area,
  };
}

export function parseStlBuffer(buffer, name = 'model.stl') {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Check if binary STL matches exact 84 + 50 * triCount length.
  if (bytes.byteLength >= 84) {
    const count = view.getUint32(80, true);
    if (84 + count * 50 === bytes.byteLength && count > 0) {
      const positions = new Float32Array(count * 9);
      let offset = 84;
      for (let i = 0; i < count; i++) {
        offset += 12; // skip facet normal
        const p = i * 9;
        for (let k = 0; k < 9; k++) {
          positions[p + k] = view.getFloat32(offset, true);
          offset += 4;
        }
        offset += 2; // attribute byte count
      }
      return computeNormalsAndMetrics(positions, name);
    }
  }

  // Fallback to ASCII STL.
  const text = new TextDecoder().decode(bytes);
  const verts = [];
  const re = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    verts.push(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  if (verts.length < 9) throw new Error('No triangles found in STL file');
  const triVerts = verts.length - (verts.length % 9);
  return computeNormalsAndMetrics(new Float32Array(verts.slice(0, triVerts)), name);
}

export function parseObjText(text, name = 'model.obj') {
  const pool = [];
  const tris = [];
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'v' && parts.length >= 4) {
      pool.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    } else if (parts[0] === 'f' && parts.length >= 4) {
      const idxs = parts.slice(1).map((tok) => {
        const rawIdx = parseInt(tok.split('/')[0], 10);
        return rawIdx < 0 ? pool.length + rawIdx : rawIdx - 1;
      }).filter((idx) => idx >= 0 && idx < pool.length);
      for (let i = 1; i + 1 < idxs.length; i++) {
        const a = pool[idxs[0]];
        const b = pool[idxs[i]];
        const c = pool[idxs[i + 1]];
        tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      }
    }
  }
  if (tris.length < 9) throw new Error('No valid mesh faces found in OBJ file');
  return computeNormalsAndMetrics(new Float32Array(tris), name);
}

function readGltfAccessor(json, binChunks, accessorIdx) {
  const acc = json.accessors?.[accessorIdx];
  if (!acc) return null;
  const bv = json.bufferViews?.[acc.bufferView];
  if (!bv) return null;
  const buf = binChunks[bv.buffer || 0];
  if (!buf) return null;
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type] || 1;
  const bpe = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[acc.componentType] || 4;
  const stride = bv.byteStride || comps * bpe;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out = new Float32Array(acc.count * comps);
  for (let i = 0; i < acc.count; i++) {
    const rowOff = base + i * stride;
    for (let c = 0; c < comps; c++) {
      const off = rowOff + c * bpe;
      if (acc.componentType === 5126) out[i * comps + c] = dv.getFloat32(off, true);
      else if (acc.componentType === 5125) out[i * comps + c] = dv.getUint32(off, true);
      else if (acc.componentType === 5123) out[i * comps + c] = dv.getUint16(off, true);
      else if (acc.componentType === 5122) out[i * comps + c] = dv.getInt16(off, true);
      else if (acc.componentType === 5121) out[i * comps + c] = dv.getUint8(off);
      else out[i * comps + c] = dv.getInt8(off);
    }
  }
  return out;
}

export function parseGltfOrGlb(buffer, name = 'model.glb') {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let json;
  const binChunks = [];

  if (bytes.byteLength >= 20 && dv.getUint32(0, true) === 0x46546c67) {
    // GLB binary container.
    let offset = 12;
    while (offset + 8 <= bytes.byteLength) {
      const chunkLen = dv.getUint32(offset, true);
      const chunkType = dv.getUint32(offset + 4, true);
      const slice = bytes.subarray(offset + 8, offset + 8 + chunkLen);
      if (chunkType === 0x4e4f534a) {
        json = JSON.parse(new TextDecoder().decode(slice));
      } else if (chunkType === 0x004e4942) {
        binChunks.push(slice);
      }
      offset += 8 + chunkLen;
    }
  } else {
    json = JSON.parse(new TextDecoder().decode(bytes));
    for (const b of json.buffers || []) {
      const uri = b.uri || '';
      const b64 = uri.match(/^data:[^;]*;base64,(.+)$/i);
      if (b64) {
        const raw = atob(b64[1]);
        const arr = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        binChunks.push(arr);
      }
    }
  }

  if (!json?.meshes?.length) throw new Error('No meshes found inside GLB/GLTF file');
  const tris = [];
  for (const mesh of json.meshes) {
    for (const prim of mesh.primitives || []) {
      if (prim.attributes?.POSITION == null) continue;
      const pos = readGltfAccessor(json, binChunks, prim.attributes.POSITION);
      if (!pos) continue;
      if (prim.indices != null) {
        const idx = readGltfAccessor(json, binChunks, prim.indices);
        for (let i = 0; i + 2 < idx.length; i += 3) {
          const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
          tris.push(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
        }
      } else {
        for (let i = 0; i + 8 < pos.length; i += 9) {
          tris.push(pos[i], pos[i + 1], pos[i + 2], pos[i + 3], pos[i + 4], pos[i + 5], pos[i + 6], pos[i + 7], pos[i + 8]);
        }
      }
    }
  }
  if (tris.length < 9) throw new Error('GLTF file references external .bin buffers or has no triangle geometry');
  return computeNormalsAndMetrics(new Float32Array(tris), name);
}

export function createSampleMesh(kind = 'torus') {
  const tris = [];
  const pushTri = (a, b, c) => tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);

  if (kind === 'cube') {
    const s = 10; // 20mm x 20mm x 20mm standard 3D-print calibration cube
    const v = [
      [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
    ];
    const faces = [
      [0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7],
      [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0],
    ];
    for (const [a, b, c, d] of faces) {
      pushTri(v[a], v[b], v[c]);
      pushTri(v[a], v[c], v[d]);
    }
    return computeNormalsAndMetrics(new Float32Array(tris), 'calibration-cube-20mm.stl');
  }

  if (kind === 'gear') {
    const teeth = 12;
    const steps = teeth * 4;
    const h = 8;
    const ring = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = (i % 4 < 2) ? 24 : 19;
      ring.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let i = 0; i < steps; i++) {
      const p1 = ring[i];
      const p2 = ring[(i + 1) % steps];
      pushTri([0, 0, h], [p1[0], p1[1], h], [p2[0], p2[1], h]);
      pushTri([0, 0, -h], [p2[0], p2[1], -h], [p1[0], p1[1], -h]);
      pushTri([p1[0], p1[1], -h], [p2[0], p2[1], -h], [p2[0], p2[1], h]);
      pushTri([p1[0], p1[1], -h], [p2[0], p2[1], h], [p1[0], p1[1], h]);
    }
    return computeNormalsAndMetrics(new Float32Array(tris), 'spur-gear-sample.stl');
  }

  // Default: sculpted torus knot (p=2, q=3).
  const segU = 96;
  const segV = 18;
  const tubeR = 4.2;
  const scale = 14;
  const knotPoint = (u) => {
    const c = Math.cos(3 * u) + 2;
    return [c * Math.cos(2 * u) * scale, c * Math.sin(2 * u) * scale, -Math.sin(3 * u) * scale * 1.15];
  };
  const grid = [];
  for (let i = 0; i <= segU; i++) {
    const u = (i / segU) * Math.PI * 2;
    const p = knotPoint(u);
    const p2 = knotPoint(u + 0.01);
    const tx = p2[0] - p[0], ty = p2[1] - p[1], tz = p2[2] - p[2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    const T = [tx / tLen, ty / tLen, tz / tLen];
    const up = Math.abs(T[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const nx = T[1] * up[2] - T[2] * up[1];
    const ny = T[2] * up[0] - T[0] * up[2];
    const nz = T[0] * up[1] - T[1] * up[0];
    const nLen = Math.hypot(nx, ny, nz) || 1;
    const N = [nx / nLen, ny / nLen, nz / nLen];
    const B = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]];
    const ring = [];
    for (let j = 0; j <= segV; j++) {
      const v = (j / segV) * Math.PI * 2;
      const cv = Math.cos(v) * tubeR;
      const sv = Math.sin(v) * tubeR;
      ring.push([p[0] + N[0] * cv + B[0] * sv, p[1] + N[1] * cv + B[1] * sv, p[2] + N[2] * cv + B[2] * sv]);
    }
    grid.push(ring);
  }
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
      pushTri(a, b, c);
      pushTri(a, c, d);
    }
  }
  return computeNormalsAndMetrics(new Float32Array(tris), 'torus-knot-sample.stl');
}
