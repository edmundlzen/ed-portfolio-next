export type V3 = [number, number, number];

// Triangles as [x, y, z, nx, ny, nz] vertices
export class Mesh {
  data: number[] = [];

  quad(a: V3, b: V3, c: V3, d: V3, n: V3 | [V3, V3, V3, V3]) {
    const ns = (typeof n[0] === "number" ? [n, n, n, n] : n) as V3[];
    const vs = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.data.push(...(vs[i] as V3), ...(ns[i] as V3));
    }
    return this;
  }

  // With a small bevel, because nothing real has a perfectly sharp edge
  box(min: V3, max: V3, bevel = 0) {
    const mid = min.map((v, i) => (v + (max[i] as number)) / 2) as V3;
    const half = min.map((v, i) => ((max[i] as number) - v) / 2) as V3;
    const at = (axis: number, p: V3): V3 => {
      const out: V3 = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        out[(axis + i) % 3] = p[i] as number;
      }
      return out;
    };
    const add = (p: V3): V3 => [p[0] + mid[0], p[1] + mid[1], p[2] + mid[2]];
    for (let axis = 0; axis < 3; axis++) {
      const h = half[axis] as number;
      const u = (half[(axis + 1) % 3] as number) - bevel;
      const v = (half[(axis + 2) % 3] as number) - bevel;
      for (const s of [-1, 1]) {
        this.quad(
          add(at(axis, [h * s, -u, -v])),
          add(at(axis, [h * s, u, -v])),
          add(at(axis, [h * s, u, v])),
          add(at(axis, [h * s, -u, v])),
          at(axis, [s, 0, 0])
        );
        if (!bevel) continue;
        for (const t of [-1, 1]) {
          // The strip between this face and the next axis around
          this.quad(
            add(at(axis, [h * s, u * t, -v])),
            add(at(axis, [h * s, u * t, v])),
            add(at(axis, [(h - bevel) * s, (u + bevel) * t, v])),
            add(at(axis, [(h - bevel) * s, (u + bevel) * t, -v])),
            [
              at(axis, [s, 0, 0]),
              at(axis, [s, 0, 0]),
              at(axis, [0, t, 0]),
              at(axis, [0, t, 0]),
            ]
          );
        }
      }
    }
    return this;
  }
}
