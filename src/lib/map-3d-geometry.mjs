// Independent decoder for the documented, quantized numeric reference snapshots.
export function decodeGeometry(metadata, buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength !== metadata.bytes || buffer.byteLength > 8 * 1024 * 1024) throw new Error('Geometry size mismatch');
  if (!Array.isArray(metadata.origin) || metadata.origin.length !== 3 || !metadata.origin.every(Number.isFinite) || !Number.isFinite(metadata.unit) || metadata.unit <= 0) throw new Error('Invalid geometry coordinates');
  const constructors = { i16: Int16Array, u16: Uint16Array, u8: Uint8Array };
  const fields = {};
  for (const [name, spec] of Object.entries(metadata)) {
    if (!spec || typeof spec !== 'object' || !('offset' in spec)) continue;
    const Type = constructors[spec.type];
    if (!Type || !Number.isInteger(spec.offset) || !Number.isInteger(spec.count) || spec.offset < 0 || spec.count < 0 || spec.offset % Type.BYTES_PER_ELEMENT || spec.offset + spec.count * Type.BYTES_PER_ELEMENT > buffer.byteLength) throw new Error('Invalid geometry field: ' + name);
    fields[name] = new Type(buffer, spec.offset, spec.count);
  }
  for (const [prefix, count] of [['box', metadata.boxes], ['cap', metadata.capsules]]) {
    if (!Number.isInteger(count) || count < 0 || fields[prefix + '_pos']?.length !== count * 3 || fields[prefix + '_rot']?.length !== count * 4) throw new Error('Collider count mismatch');
  }
  const terrain = metadata.terrain;
  if (fields.tri_pos?.length !== metadata.triangles * 9 || fields.box_size?.length !== metadata.boxes * 3) throw new Error('Mesh count mismatch');
  if (terrain) {
    if (terrain.nx < 2 || terrain.nz < 2 || terrain.xs.length !== terrain.nx || terrain.zs.length !== terrain.nz || fields.ter_height?.length !== terrain.nx * terrain.nz) throw new Error('Mesh count mismatch');
    for (const axis of [terrain.xs, terrain.zs]) if (!axis.every((v, i) => Number.isFinite(v) && (!i || v > axis[i - 1]))) throw new Error('Invalid terrain axes');
  } else if (!Number.isFinite(metadata.groundHeight)) throw new Error('Missing indoor floor height');
  return fields;
}

function interval(axis, value) {
  let lo = 0, hi = axis.length - 1;
  while (hi - lo > 1) { const mid = (hi + lo) >> 1; if (axis[mid] <= value) lo = mid; else hi = mid; }
  return [lo, Math.max(0, Math.min(1, (value - axis[lo]) / (axis[hi] - axis[lo])))];
}

export function sampleGround(metadata, fields, x, z) {
  if (!metadata.terrain) return metadata.groundHeight;
  const { xs, zs, nx } = metadata.terrain;
  const [ix, tx] = interval(xs, x - metadata.origin[0]);
  const [iz, tz] = interval(zs, z - metadata.origin[2]);
  const h = fields.ter_height, a = iz * nx + ix;
  return ((h[a] * (1 - tx) + h[a + 1] * tx) * (1 - tz) + (h[a + nx] * (1 - tx) + h[a + nx + 1] * tx) * tz) * metadata.unit + metadata.origin[1];
}

export function mapToWorld(position, metadata) {
  const t = metadata.transform;
  return { x: position.u * t.xScale + t.xOffset, z: position.v * t.zScale + t.zOffset };
}

export function worldToMap(position, metadata) {
  const t = metadata.transform;
  return { u: (position.x - t.xOffset) / t.xScale, v: (position.z - t.zOffset) / t.zScale };
}

export function referencePosition(object, metadata, fields) {
  // Imported note IDs are arbitrary and may even equal an existing place ID.
  const ref = typeof object.title === 'string' ? undefined : metadata.places[object.id];
  const p = ref || mapToWorld(object, metadata);
  return { x:p.x, z:p.z, y:ref?.height ?? sampleGround(metadata,fields,p.x,p.z) };
}

export function terrainMesh(metadata, fields) {
  if (!metadata.terrain) return null;
  const { nx, nz, xs, zs } = metadata.terrain, origin = metadata.origin;
  const positions = new Float32Array(nx * nz * 3), indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const i = z * nx + x;
    positions.set([xs[x] + origin[0], fields.ter_height[i] * metadata.unit + origin[1], -(zs[z] + origin[2])], i * 3);
  }
  let offset = 0;
  for (let z = 0; z < nz - 1; z++) for (let x = 0; x < nx - 1; x++) {
    const a = z * nx + x;
    indices.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], offset); offset += 6;
  }
  return { positions, indices };
}
