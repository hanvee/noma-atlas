// Clay toys built from simple shapes. The landing globe draws them live; everything else
// uses public/toys.webp, which `npm run toys` renders from this file.
import * as T from "three";
import type { Toy } from "@/lib/plan/toys";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export const K = {
  blue: "#4aa3ff",
  deep: "#0b6fe8",
  sky: "#bfe0ff",
  white: "#ffffff",
  cream: "#fff3dc",
  peach: "#ffbd9b",
  coral: "#ff7350",
  red: "#f2502f",
  lav: "#c9a8ff",
  mint: "#9fe8bf",
  green: "#46bd84",
  forest: "#2c9a69",
  yellow: "#ffd45c",
  gold: "#ffc02e",
  ink: "#2c3345",
  wood: "#d9986a",
  stone: "#c3cbd8",
  pink: "#ffb3c7",
};
type Part = T.Object3D;
type Parts = Part | Parts[];
type P2 = [number, number];
const mats: Record<string, T.MeshPhysicalMaterial> = {};
export const mat = (c: string) =>
  (mats[c] ??= new T.MeshPhysicalMaterial({
    color: c,
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.45,
    side: T.DoubleSide,
  }));
const put = (geo: T.BufferGeometry, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new T.Mesh(geo, mat(c));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const G = (...a: Parts[]) => {
  const g = new T.Group();
  g.add(...(a.flat(9 as 1) as Part[]));
  return g;
};
const at = (o: Part, x: number, y: number, z: number, s = 1, ry = 0) => {
  o.position.set(x, y, z);
  o.scale.multiplyScalar(s);
  o.rotation.y = ry;
  return o;
};
// y is always the bottom of the shape
const B = (
  w: number,
  h: number,
  d: number,
  c: string,
  x = 0,
  y = 0,
  z = 0,
  r = 0.06,
  rx = 0,
  ry = 0,
  rz = 0,
) =>
  put(
    new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)),
    c,
    x,
    y + h / 2,
    z,
    rx,
    ry,
    rz,
  );
const C = (a: number, b: number, h: number, c: string, x = 0, y = 0, z = 0, n = 40) =>
  put(new T.CylinderGeometry(a, b, h, n), c, x, y + h / 2, z);
const S = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const m = put(new T.SphereGeometry(r, 40, 28), c, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
};
const R = (
  r: number,
  t: number,
  c: string,
  x = 0,
  y = 0,
  z = 0,
  rx = Math.PI / 2,
  arc = Math.PI * 2,
) => put(new T.TorusGeometry(r, t, 18, 48, arc), c, x, y, z, rx);
const cap = (
  r: number,
  l: number,
  c: string,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
) => put(new T.CapsuleGeometry(r, l, 8, 20), c, x, y, z, rx, ry, rz);
const lathe = (p: P2[], c: string, x = 0, y = 0, z = 0) =>
  put(
    new T.LatheGeometry(
      new T.CatmullRomCurve3(p.map(([a, b]) => new T.Vector3(a, b, 0)))
        .getPoints(40)
        .map((v) => new T.Vector2(Math.max(0, v.x), v.y)),
      48,
    ),
    c,
    x,
    y,
    z,
  );
const ext = (pts: P2[], d: number, c: string, x = 0, y = 0, z = 0, b = 0.05) => {
  const s = new T.Shape();
  pts.forEach(([a, e], i) => (i ? s.lineTo(a, e) : s.moveTo(a, e)));
  const g = new T.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 5,
  });
  g.translate(0, 0, -d / 2);
  return put(g, c, x, y, z);
};
const base = (c: string = K.mint, r = 1.15) => G(C(r, r + 0.05, 0.12, c), R(r, 0.06, c, 0, 0.07));
// curved temple roof
function roof(
  w: number,
  d: number,
  h: number,
  c: string,
  x: number,
  y: number,
  z: number,
  ridge = w * 0.22,
) {
  const n = 30,
    g = new T.PlaneGeometry(w, d, n, n);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as T.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.abs(p.getX(i)),
      b = Math.abs(p.getZ(i)),
      u = Math.max(0, (a - ridge) / (w / 2 - ridge)),
      v = b / (d / 2),
      m = Math.max(u, v);
    p.setY(
      i,
      h * Math.pow(Math.max(0, 1 - m), 1.35) + 0.16 * Math.pow(Math.min(a / (w / 2), 1) * v, 3),
    );
  }
  g.computeVertexNormals();
  return G(
    put(g, c, x, y, z),
    B(ridge * 2 + 0.16, 0.1, 0.13, c, x, y + h - 0.04, z, 0.05),
    put(new RoundedBoxGeometry(w * 0.9, 0.06, d * 0.9, 3, 0.03), K.cream, x, y, z),
  );
}
const hall = (w: number, d: number, wall: string, rf: string, y = 0) =>
  G(
    B(w, 0.5, d, wall, 0, y),
    [-1, -0.34, 0.34, 1].map((k) => C(0.05, 0.05, 0.5, K.coral, k * w * 0.46, y, d / 2 + 0.06)),
    roof(w * 1.55, d * 1.75, 0.5, rf, 0, y + 0.5, 0),
  );
const pine = (x: number, z: number, s = 1, c: string = K.green) =>
  at(
    G(C(0.07, 0.09, 0.3, K.wood), C(0, 0.42, 0.6, c, 0, 0.25), C(0, 0.32, 0.5, c, 0, 0.58)),
    x,
    0.1,
    z,
    s,
  );
const puff = (x: number, z: number, s = 1, c: string = K.green, y = 0.1) =>
  at(
    G(
      C(0.06, 0.08, 0.4, K.wood),
      S(0.34, c, 0, 0.62),
      S(0.24, c, 0.22, 0.5, 0.08),
      S(0.24, c, -0.2, 0.52, 0.05),
    ),
    x,
    y,
    z,
    s,
  );
const eyes = (y: number, z: number, s = 1) =>
  [-1, 1].map((k) => S(0.05 * s, K.ink, k * 0.13 * s, y, z, 1, 1.35, 0.6));
const smile = (y: number, z: number, s = 1) => {
  const m = R(0.08 * s, 0.02 * s, K.ink, 0, y, z, 0, Math.PI);
  m.rotation.z = Math.PI;
  return m;
};
const frown = (y: number, z: number, s = 1) => {
  const m = smile(y, z, s);
  m.rotation.z = 0;
  return m;
};
export const person = (c: string, s = 1, hair: string = K.ink) => {
  const g = G(
    lathe(
      [
        [0.0, 0],
        [0.4, 0.02],
        [0.42, 0.16],
        [0.3, 0.6],
        [0.17, 0.86],
        [0, 0.9],
      ],
      c,
    ),
    S(0.34, "#ffd9bf", 0, 1.13),
    eyes(1.13, 0.33),
    smile(1.05, 0.33),
    S(0.36, hair, 0, 1.24, -0.06, 1, 0.8, 1),
  );
  g.scale.setScalar(s);
  return g;
};
const cloudG = (c: string = K.white) =>
  G(
    S(0.52, c, 0, 0.52),
    S(0.4, c, 0.55, 0.38, 0.02),
    S(0.36, c, -0.55, 0.36, 0.05),
    S(0.28, c, 0.95, 0.27),
    S(0.26, c, -0.92, 0.25),
    S(0.4, c, 0.25, 0.34, 0.25),
    S(0.36, c, -0.25, 0.33, 0.25),
  );
const MODELS: Record<Toy | "cactus", () => Part> = {
  gate: () =>
    G(
      base(),
      [
        [-0.62, 0.62, 0.72],
        [-0.1, 0.1, 0.86],
        [0.45, -0.45, 1],
      ]
        .map(([z, x, s]) =>
          at(
            G(
              [-1, 1].map((k) =>
                G(C(0.085, 0.1, 1.35, K.red, k * 0.48), C(0.13, 0.14, 0.16, K.ink, k * 0.48)),
              ),
              B(1.24, 0.09, 0.12, K.red, 0, 0.93),
              B(0.12, 0.2, 0.1, K.red, 0, 1.02),
              ext(
                [
                  [-0.82, 0.12],
                  [-0.5, 0.02],
                  [0.5, 0.02],
                  [0.82, 0.12],
                  [0.78, 0.26],
                  [0.5, 0.17],
                  [-0.5, 0.17],
                  [-0.78, 0.26],
                ],
                0.16,
                K.red,
                0,
                1.2,
                0,
                0.03,
              ),
              ext(
                [
                  [-0.86, 0.28],
                  [-0.5, 0.19],
                  [0.5, 0.19],
                  [0.86, 0.28],
                  [0.86, 0.33],
                  [0.5, 0.24],
                  [-0.5, 0.24],
                  [-0.86, 0.33],
                ],
                0.2,
                K.ink,
                0,
                1.21,
                0,
                0.03,
              ),
            ),
            x * 0.45 - 0.1,
            0.1,
            z,
            s * 0.9,
            0.45,
          ),
        )
        .reverse(),
      pine(0.95, -0.25, 0.7),
      puff(-0.95, 0.35, 0.55),
    ),
  station: () =>
    G(
      base(K.sky),
      B(1.7, 0.9, 0.8, K.blue, 0, 0.1, -0.15, 0.1),
      B(0.55, 1.3, 0.85, K.white, -0.35, 0.1, -0.13, 0.1),
      [0, 1, 2, 3].map((i) => B(0.36, 0.14, 0.04, K.sky, -0.35, 0.32 + i * 0.25, 0.3, 0.04)),
      [0, 1, 2].map((i) => B(0.24, 0.5, 0.04, K.white, 0.2 + i * 0.3, 0.28, 0.26, 0.05)),
      C(0.05, 0.05, 0.35, K.coral, -0.35, 1.4, -0.13),
      S(0.1, K.coral, -0.35, 1.8, -0.13),
      B(0.9, 0.06, 0.4, K.cream, 0.35, 0.1, 0.6),
      puff(0.95, 0.55, 0.45),
    ),
  noodles: () =>
    G(
      lathe(
        [
          [0, 0.06],
          [0.35, 0.05],
          [0.5, 0.16],
          [0.85, 0.5],
          [1, 0.92],
          [0.93, 0.94],
          [0.8, 0.75],
          [0, 0.7],
        ],
        K.coral,
      ),
      R(0.97, 0.05, K.cream, 0, 0.93),
      C(0.9, 0.86, 0.05, K.yellow, 0, 0.78),
      [0, 1, 2].map((i) => R(0.24 + i * 0.2, 0.055, K.cream, -0.1 + i * 0.05, 0.86, 0.02)),
      S(0.24, K.white, 0.38, 0.86, 0.28, 1, 0.55, 1),
      S(0.12, K.gold, 0.38, 0.98, 0.28, 1, 0.7, 1),
      B(0.5, 0.05, 0.4, K.forest, -0.52, 0.84, -0.25, 0.02, 0.5, 0.4),
      [0, 1].map((i) => {
        const m = C(0.035, 0.03, 1.9, K.wood);
        m.position.set(0.35 + i * 0.17, 1.35, -0.35);
        m.rotation.set(-0.35, 0, -0.65);
        return m;
      }),
    ),
  temple: () =>
    G(
      base(),
      [-3, -2, -1, 0, 1, 2, 3].map((i) =>
        [0.1, 0.55].map((z) => C(0.045, 0.045, 0.62, K.wood, i * 0.27, 0.1, z)),
      ),
      B(2, 0.1, 0.95, K.wood, 0, 0.68, 0.25, 0.04),
      B(2, 0.06, 0.05, K.coral, 0, 0.92, 0.7, 0.02),
      [-3, -1.5, 0, 1.5, 3].map((i) => B(0.05, 0.2, 0.05, K.coral, i * 0.31, 0.75, 0.7, 0.02)),
      at(hall(1.15, 0.6, K.cream, K.ink), 0, 0.76, -0.05),
      puff(-1, -0.3, 0.7, K.coral),
      puff(1, -0.35, 0.6, K.peach),
    ),
  bamboo: () =>
    G(
      base(),
      [
        [-0.7, -0.2, 1.9, 0.1],
        [-0.32, 0.2, 2.2, 0.12],
        [0.08, -0.3, 2.4, 0.12],
        [0.42, 0.15, 2, 0.11],
        [0.76, -0.25, 1.7, 0.1],
      ].map(([x, z, h, r], j) =>
        G(
          [...Array(Math.round(h / 0.4))].map((_, i) =>
            G(
              C(r, r, 0.36, j % 2 ? K.green : K.mint, x, 0.1 + i * 0.4, z),
              C(r * 1.14, r * 1.14, 0.05, K.forest, x, 0.44 + i * 0.4, z),
            ),
          ),
          [0, 1, 2].map((i) => {
            const m = S(
              0.2,
              K.green,
              x + (i % 2 ? 0.22 : -0.22),
              h - 0.15 - i * 0.35,
              z + 0.08,
              1,
              0.28,
              0.45,
            );
            m.rotation.z = i % 2 ? 0.5 : -0.5;
            return m;
          }),
        ),
      ),
      C(0.2, 0.2, 0.03, K.cream, 0, 0.12, 0.75),
    ),
  garden: () =>
    G(
      base(),
      C(0.72, 0.72, 0.04, K.blue, 0.15, 0.11, 0.38),
      S(0.2, K.stone, 0.6, 0.16, 0.55, 1, 0.7, 1),
      S(0.14, K.stone, -0.35, 0.15, 0.72, 1, 0.7, 1),
      S(0.09, K.coral, 0.15, 0.17, 0.4, 1.5, 0.4, 0.8),
      at(hall(1, 0.45, K.cream, K.deep), -0.12, 0.1, -0.42, 0.92),
      puff(0.85, -0.35, 0.75),
      pine(-1, 0.1, 0.6),
    ),
  castle: () =>
    G(
      ext(
        [
          [-1.05, 0],
          [1.05, 0],
          [0.88, 0.42],
          [-0.88, 0.42],
        ],
        1.3,
        K.stone,
      ),
      B(1.15, 0.5, 0.85, K.white, 0, 0.46),
      roof(1.75, 1.4, 0.32, K.ink, 0, 0.94, 0),
      B(0.75, 0.42, 0.58, K.white, 0, 1.12),
      roof(1.25, 1.05, 0.42, K.ink, 0, 1.52, 0),
      [-1, 0, 1].map((k) => B(0.14, 0.2, 0.04, K.wood, k * 0.32, 0.6, 0.44, 0.03)),
      S(0.07, K.gold, -0.32, 1.98, 0),
      S(0.07, K.gold, 0.32, 1.98, 0),
    ),
  books: () =>
    G(
      B(1.5, 0.26, 1.05, K.blue, 0, 0, 0, 0.05, 0, 0.1),
      B(1.42, 0.18, 1, K.white, 0.05, 0.04, 0.02, 0.03, 0, 0.1),
      B(1.4, 0.26, 1, K.coral, -0.03, 0.28, 0, 0.05, 0, -0.15),
      B(1.32, 0.18, 0.96, K.white, 0.02, 0.32, 0.03, 0.03, 0, -0.15),
      B(1.2, 0.26, 0.95, K.lav, 0.02, 0.56, 0, 0.05, 0, 0.22),
      B(1.12, 0.18, 0.92, K.white, 0.07, 0.6, 0.03, 0.03, 0, 0.22),
      at(G(S(0.42, K.yellow, 0, 0.42), eyes(0.47, 0.41, 1.3), smile(0.36, 0.41, 1.4)), 0, 0.8, 0),
    ),
  pagoda: () =>
    G(
      base(K.blue),
      B(1.4, 0.12, 1.1, K.stone, 0, 0.1, -0.05),
      B(1, 0.42, 0.7, K.gold, 0, 0.22, -0.05),
      roof(1.65, 1.35, 0.24, K.wood, 0, 0.64, -0.05),
      B(0.8, 0.36, 0.55, K.gold, 0, 0.76, -0.05),
      roof(1.35, 1.1, 0.24, K.wood, 0, 1.12, -0.05),
      B(0.48, 0.28, 0.38, K.gold, 0, 1.26, -0.05),
      roof(0.9, 0.8, 0.32, K.wood, 0, 1.54, -0.05, 0.02),
      S(0.08, K.gold, 0, 1.95, -0.05),
      puff(-0.95, 0.1, 0.5),
      pine(0.98, -0.1, 0.6),
    ),
  lantern: () =>
    G(
      base(K.lav),
      C(0.05, 0.05, 2.1, K.ink, -0.72, 0.1, -0.1),
      cap(0.05, 1.1, K.ink, -0.2, 2.15, -0.1, 0, 0, Math.PI / 2),
      at(
        G(
          lathe(
            [
              [0.2, 0],
              [0.44, 0.16],
              [0.52, 0.5],
              [0.44, 0.84],
              [0.2, 1],
            ],
            K.red,
          ),
          [0.2, 0.4, 0.6, 0.8].map((y) =>
            R(y === 0.2 || y === 0.8 ? 0.46 : 0.515, 0.018, K.coral, 0, y, 0),
          ),
          C(0.24, 0.24, 0.1, K.ink, 0, -0.06),
          C(0.24, 0.24, 0.1, K.ink, 0, 0.96),
          C(0.02, 0.02, 0.2, K.ink, 0, 1.02),
        ),
        0.12,
        0.92,
        -0.1,
      ),
      at(
        G(
          lathe(
            [
              [0, 0],
              [0.13, 0.01],
              [0.15, 0.18],
              [0.07, 0.32],
              [0.09, 0.4],
              [0, 0.4],
            ],
            K.white,
          ),
          C(0.11, 0.08, 0.13, K.sky, 0.32, 0, 0.1),
        ),
        0.3,
        0.12,
        0.55,
        1.15,
      ),
    ),
  train: () =>
    G(
      [-0.36, 0.36].map((z) => B(2.5, 0.07, 0.07, K.stone, 0, 0.06, z, 0.02)),
      [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => B(0.12, 0.06, 1, K.wood, i * 0.28, 0, 0, 0.02)),
      B(0.72, 0.95, 0.8, K.deep, -0.68, 0.36, 0, 0.09),
      B(0.92, 0.12, 0.98, K.ink, -0.68, 1.3, 0, 0.05),
      B(0.05, 0.34, 0.4, K.sky, -1.03, 0.82, 0, 0.03),
      B(0.34, 0.34, 0.04, K.sky, -0.68, 0.82, 0.4, 0.04),
      put(new T.CylinderGeometry(0.38, 0.38, 1.25, 40), K.blue, 0.2, 0.78, 0, 0, 0, Math.PI / 2),
      put(new T.CylinderGeometry(0.4, 0.4, 0.12, 40), K.ink, 0.84, 0.78, 0, 0, 0, Math.PI / 2),
      S(0.12, K.yellow, 0.92, 0.82, 0),
      C(0.17, 0.1, 0.42, K.ink, 0.5, 1.1),
      S(0.16, K.gold, 0.02, 1.16, 0),
      [-0.7, -0.05, 0.5].map((x, i) =>
        [-1, 1].map((k) =>
          put(
            new T.CylinderGeometry(i ? 0.23 : 0.3, i ? 0.23 : 0.3, 0.12, 36),
            K.coral,
            x,
            i ? 0.34 : 0.4,
            k * 0.42,
            Math.PI / 2,
          ),
        ),
      ),
      ext(
        [
          [0.85, 0],
          [1.2, 0],
          [0.85, 0.3],
        ],
        0.7,
        K.coral,
        0,
        0.12,
      ),
      S(0.17, K.white, 0.52, 1.75, 0),
      S(0.24, K.white, 0.3, 2.02, 0),
    ),
  blossom: () =>
    G(
      base(),
      B(0.55, 0.05, 2, K.blue, -0.1, 0.1, 0, 0.03, 0, 0.5),
      [...Array(6)].map((_, i) =>
        S(
          0.13,
          K.cream,
          0.55 - i * 0.02 + Math.sin(i) * 0.08,
          0.14,
          -0.75 + i * 0.3,
          1.2,
          0.35,
          0.9,
        ),
      ),
      puff(-0.75, 0.3, 1.2, K.pink),
      puff(0.35, -0.75, 1, K.pink),
      puff(0.95, 0.35, 0.7, K.pink),
      S(0.05, K.pink, 0, 0.18, 0.6, 1.4, 0.3, 1),
      S(0.05, K.pink, -0.2, 0.18, 0.3, 1.4, 0.3, 1),
    ),
  gatehouse: () =>
    G(
      base(),
      [-1, -0.35, 0.35, 1].map((k) =>
        [-0.2, 0.25].map((z) => C(0.08, 0.09, 0.85, K.wood, k * 0.68, 0.1, z)),
      ),
      B(1.7, 0.12, 0.75, K.wood, 0, 0.92, 0.02),
      roof(2.1, 1.2, 0.2, K.ink, 0, 1.02, 0.02),
      B(1.3, 0.36, 0.5, K.cream, 0, 1.12, 0.02),
      roof(2, 1.15, 0.5, K.ink, 0, 1.48, 0.02),
      pine(-1.05, -0.35, 0.6),
      pine(1.05, -0.4, 0.7),
    ),
  retreat: () =>
    G(
      base(K.cream),
      C(0.2, 0.52, 0.42, K.white, 0.55, 0.1, 0.45),
      [0.62, 0.78, 0.94].map((r) => R(r, 0.02, K.stone, 0.55, 0.13, 0.45)),
      B(0.95, 0.4, 0.65, K.cream, -0.3, 0.1, -0.3),
      roof(1.5, 1.2, 0.24, K.stone, -0.3, 0.5, -0.3),
      B(0.66, 0.34, 0.48, K.white, -0.3, 0.62, -0.3),
      roof(1.15, 0.95, 0.42, K.stone, -0.3, 0.96, -0.3, 0.04),
      S(0.07, K.gold, -0.3, 1.44, -0.3),
      puff(-1, 0.4, 0.55),
      pine(0.8, -0.55, 0.65),
    ),
  museum: () =>
    G(
      B(2.1, 0.12, 1.25, K.stone),
      B(1.95, 0.12, 1.1, K.stone, 0, 0.12),
      B(1.6, 0.75, 0.75, K.peach, 0, 0.24, -0.1),
      [-2, -1, 0, 1, 2].map((i) =>
        G(
          C(0.085, 0.1, 0.7, K.white, i * 0.36, 0.24, 0.38),
          B(0.24, 0.07, 0.24, K.white, i * 0.36, 0.9, 0.38, 0.02),
        ),
      ),
      B(1.95, 0.14, 1.05, K.white, 0, 0.96, 0, 0.04),
      ext(
        [
          [-0.92, 0],
          [0.92, 0],
          [0, 0.42],
        ],
        0.85,
        K.coral,
        0,
        1.13,
      ),
      put(new T.CylinderGeometry(0.13, 0.13, 0.06, 30), K.yellow, 0, 1.28, 0.5, Math.PI / 2),
    ),
  oldtown: () =>
    G(
      base(K.peach),
      B(1.35, 0.62, 0.8, K.wood, 0, 0.1, -0.1),
      [-5, -4, -3, -2, 2, 3, 4, 5].map((i) =>
        B(0.05, 0.44, 0.05, K.cream, i * 0.115, 0.16, 0.32, 0.02),
      ),
      B(0.34, 0.44, 0.05, K.deep, 0, 0.2, 0.32, 0.03),
      roof(1.9, 1.25, 0.2, K.ink, 0, 0.72, -0.02),
      B(1.15, 0.36, 0.6, K.cream, 0, 0.84, -0.12),
      roof(1.75, 1.1, 0.4, K.ink, 0, 1.2, -0.12),
      [-1, 1].map((k) =>
        G(
          S(0.12, K.red, k * 0.75, 0.52, 0.45, 1, 1.25, 1),
          C(0.05, 0.05, 0.03, K.ink, k * 0.75, 0.66, 0.45),
        ),
      ),
    ),
  tea: () =>
    G(
      C(0.95, 0.8, 0.08, K.wood),
      lathe(
        [
          [0, 0.08],
          [0.3, 0.09],
          [0.36, 0.14],
          [0.56, 0.38],
          [0.6, 0.78],
          [0.54, 0.8],
          [0.48, 0.66],
          [0, 0.64],
        ],
        K.mint,
      ),
      C(0.5, 0.5, 0.03, K.green, 0, 0.66),
      lathe(
        [
          [0.0, 0.68],
          [0.1, 0.7],
          [0.14, 0.72],
          [0, 0.74],
        ],
        K.white,
      ),
      S(0.17, K.pink, 0.68, 0.2, 0.42),
      S(0.17, K.white, 0.5, 0.2, 0.62),
      S(0.17, K.green, 0.76, 0.2, 0.7),
      [-0.2, 0.12].map((x) => {
        const p = [0, 1, 2, 3, 4, 5].map(
          (k) => new T.Vector3(x + Math.sin(k * 1.2) * 0.07, 0.95 + k * 0.13, 0),
        );
        return put(new T.TubeGeometry(new T.CatmullRomCurve3(p), 30, 0.035, 10), K.white);
      }),
    ),
  statue: () =>
    G(
      B(2, 0.14, 0.9, K.stone),
      B(1.8, 0.12, 0.75, K.wood, 0, 0.14),
      [-0.58, 0, 0.58].map((x, i) =>
        at(
          G(
            S(0.3, K.gold, 0, 0.16, 0, 1.1, 0.62, 0.85),
            lathe(
              [
                [0, 0.1],
                [0.24, 0.14],
                [0.2, 0.42],
                [0.09, 0.56],
                [0, 0.56],
              ],
              K.gold,
            ),
            S(0.17, K.gold, 0, 0.72),
            S(0.08, K.gold, 0, 0.89),
            R(0.3, 0.035, K.yellow, 0, 0.74, -0.12, 0),
          ),
          x,
          0.26,
          0,
          i === 1 ? 1.25 : 0.95,
        ),
      ),
    ),
  bath: () =>
    G(
      C(0.95, 0.85, 0.7, K.wood),
      [0.14, 0.5].map((y) => R(0.93, 0.045, K.gold, 0, y, 0)),
      C(0.86, 0.86, 0.03, K.blue, 0, 0.69),
      R(0.9, 0.06, K.wood, 0, 0.7),
      at(
        G(
          S(0.32, "#ffd9bf", 0, 0.1),
          eyes(0.12, 0.31),
          smile(0.03, 0.31),
          B(0.44, 0.12, 0.3, K.white, 0, 0.38, 0, 0.05),
        ),
        0,
        0.72,
        0,
      ),
      S(0.14, K.yellow, 0.52, 0.74, 0.32),
      S(0.05, K.coral, 0.63, 0.76, 0.38),
      [-0.55, 0.6].map((x) =>
        put(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(
              [0, 1, 2, 3, 4, 5].map(
                (k) => new T.Vector3(x + Math.sin(k * 1.2) * 0.09, 1 + k * 0.14, -0.3),
              ),
            ),
            30,
            0.045,
            10,
          ),
          K.white,
        ),
      ),
    ),
  moss: () =>
    G(
      B(2.1, 0.16, 2.1, K.stone, 0, 0, 0, 0.08),
      [0, 1, 2, 3].map((i) =>
        [0, 1, 2, 3].map((j) =>
          (i + j) % 2
            ? B(0.44, 0.1, 0.44, K.cream, -0.72 + i * 0.48, 0.12, -0.72 + j * 0.48, 0.04)
            : B(
                0.46,
                0.2 + ((i * j) % 3) * 0.1,
                0.46,
                (i + j) % 4 ? K.green : K.mint,
                -0.72 + i * 0.48,
                0.12,
                -0.72 + j * 0.48,
                0.1,
              ),
        ),
      ),
      at(puff(0, 0, 0.95, K.coral, 0), -0.25, 0.32, -0.25),
    ),
  rocks: () =>
    G(
      B(2.2, 0.18, 1.8, K.cream, 0, 0, 0, 0.08),
      B(2.3, 0.34, 0.12, K.wood, 0, 0, -0.92, 0.05),
      [-3, -2, -1, 0, 1, 2, 3].map((i) => B(2, 0.03, 0.05, K.white, 0, 0.17, i * 0.22, 0.012)),
      [
        [-0.45, 0.1, 0.42],
        [0.5, -0.25, 0.3],
        [0.35, 0.42, 0.24],
      ].map(([x, z, r]) =>
        G(
          R(r + 0.1, 0.02, K.stone, x, 0.2, z),
          C(r * 1.05, r * 1.1, 0.05, K.green, x, 0.17, z),
          S(r * 0.75, K.stone, x - 0.03, 0.3, z, 1, 1.15, 0.8),
          S(r * 0.4, "#a9b4c6", x + r * 0.55, 0.26, z + 0.08, 1, 0.9, 0.9),
        ),
      ),
    ),
  cloud: () => cloudG(),
  rain: () =>
    G(
      at(cloudG(K.sky), 0, 0.8, 0),
      eyes(1.3, 0.62, 1.5),
      frown(1.08, 0.64, 1.4),
      [-0.6, 0, 0.6].map((x, i) => S(0.1, K.blue, x, 0.45 - (i % 2) * 0.2, 0.1, 0.8, 1.5, 0.8)),
    ),
  plane: () => {
    const g = G(
      cap(0.3, 1.3, K.white, 0, 0, 0, 0, 0, Math.PI / 2),
      S(0.28, K.blue, 0.86, 0.08, 0, 0.9, 0.7, 0.85),
      ext(
        [
          [-0.2, 0],
          [0.35, 0],
          [-0.1, 1.25],
          [-0.4, 1.25],
        ],
        0.05,
        K.blue,
      ),
      ext(
        [
          [-0.2, 0],
          [0.35, 0],
          [-0.1, -1.25],
          [-0.4, -1.25],
        ],
        0.05,
        K.blue,
      ),
      ext(
        [
          [-0.85, 0.1],
          [-0.4, 0.1],
          [-0.85, 0.75],
          [-1.1, 0.75],
        ],
        0.05,
        K.coral,
      ),
      ext(
        [
          [-0.8, -0.5],
          [-0.55, -0.5],
          [-0.55, 0.5],
          [-0.8, 0.5],
        ],
        0.04,
        K.coral,
      ),
      [0, 1, 2].map((i) => S(0.06, K.deep, 0.35 - i * 0.3, 0.1, 0.29)),
    );
    [2, 3, 5].forEach((i) => (g.children[i].rotation.x = Math.PI / 2));
    g.position.y = 0.5;
    g.rotation.z = 0.16;
    return G(g);
  },
  car: () =>
    G(
      B(1.9, 0.46, 0.95, K.coral, 0, 0.24, 0, 0.2),
      B(1.1, 0.46, 0.82, K.white, -0.08, 0.62, 0, 0.18),
      B(1.12, 0.27, 0.7, K.sky, -0.08, 0.7, 0, 0.08),
      B(0.86, 0.27, 0.85, K.sky, -0.08, 0.7, 0, 0.06),
      [-0.58, 0.58].map((x) =>
        [-1, 1].map((k) =>
          G(
            put(
              new T.CylinderGeometry(0.24, 0.24, 0.18, 30),
              K.ink,
              x,
              0.24,
              k * 0.44,
              Math.PI / 2,
            ),
            put(
              new T.CylinderGeometry(0.11, 0.11, 0.2, 30),
              K.white,
              x,
              0.24,
              k * 0.44,
              Math.PI / 2,
            ),
          ),
        ),
      ),
      [-0.28, 0.28].map((z) => S(0.09, K.yellow, 0.93, 0.5, z)),
      B(0.55, 0.22, 0.5, K.yellow, -0.12, 1.1, 0, 0.07),
      B(0.3, 0.24, 0.46, K.blue, 0.3, 1.1, 0, 0.07),
    ),
  walker: () =>
    G(
      person(K.deep, 1),
      B(0.5, 0.55, 0.26, K.yellow, 0, 0.25, -0.36, 0.12),
      C(0.42, 0.42, 0.05, K.coral, 0, 1.36, -0.03),
      C(0.24, 0.28, 0.2, K.coral, 0, 1.38, -0.05),
    ),
  one: () => person(K.blue, 1.2),
  two: () =>
    G(at(person(K.blue, 1.1), -0.48, 0, 0), at(person(K.coral, 1.05, "#7a4a2c"), 0.48, 0, 0)),
  family: () =>
    G(
      at(person(K.blue, 1.1), -0.62, 0, -0.1),
      at(person(K.coral, 1.05, "#7a4a2c"), 0.62, 0, -0.1),
      at(person(K.yellow, 0.7, "#b5713f"), 0, 0, 0.35),
    ),
  friends: () =>
    G(
      at(person(K.lav, 1), -0.85, 0, 0.1),
      at(person(K.blue, 1.1, "#7a4a2c"), -0.28, 0, -0.3),
      at(person(K.green, 1.05), 0.38, 0, -0.2),
      at(person(K.coral, 1, "#b5713f"), 0.88, 0, 0.15),
    ),
  suitcase: () =>
    G(
      B(2.4, 0.7, 1.5, K.blue, 0, 0.06, 0.1, 0.2),
      B(2.2, 0.12, 1.3, K.cream, 0, 0.68, 0.1, 0.05),
      B(2.4, 1.5, 0.34, K.blue, 0, 0.72, -0.82, 0.16, -0.22),
      B(2.15, 1.26, 0.1, K.sky, 0, 0.86, -0.62, 0.05, -0.22),
      [-0.7, 0.7].map((x) => B(0.18, 0.74, 1.54, K.deep, x, 0.04, 0.1, 0.05)),
      R(0.26, 0.06, K.ink, 0, 0.42, 0.86, 0, Math.PI),
      [-0.9, 0.9].map((x) => S(0.1, K.ink, x, 0.06, 0.7)),
    ),
  tree: () => puff(0, 0, 1.6, K.green, 0),
  pine: () => pine(0, 0, 1.7),
  mountain: () =>
    G(
      lathe(
        [
          [0, 1.35],
          [0.22, 1.28],
          [0.55, 0.8],
          [0.95, 0.3],
          [1.25, 0],
        ],
        K.green,
      ),
      at(
        lathe(
          [
            [0, 0.95],
            [0.18, 0.9],
            [0.45, 0.5],
            [0.85, 0],
          ],
          K.mint,
        ),
        0.85,
        0,
        0.3,
      ),
      pine(-0.45, 0.95, 0.5),
      pine(0.25, 1.05, 0.45),
      pine(-0.95, 0.6, 0.4),
    ),
  shoe: () =>
    G(
      ext(
        [
          [-1, 0.12],
          [1, 0.12],
          [1.02, 0.3],
          [0.75, 0.5],
          [0.25, 0.62],
          [-0.1, 1.02],
          [-0.32, 0.95],
          [-0.72, 0.92],
          [-0.95, 1.05],
          [-1, 0.6],
        ],
        0.5,
        K.blue,
        0,
        0.02,
        0,
        0.12,
      ),
      ext(
        [
          [-1.08, 0],
          [1.1, 0],
          [1.1, 0.14],
          [-1.08, 0.14],
        ],
        0.56,
        K.white,
        0,
        0.02,
        0,
        0.1,
      ),
      [0, 1, 2].map((i) =>
        cap(0.045, 0.42, K.white, 0.08 + i * 0.17, 0.95 - i * 0.14, 0, Math.PI / 2),
      ),
      ext(
        [
          [-0.8, 0.35],
          [-0.3, 0.35],
          [0, 0.62],
          [-0.2, 0.62],
        ],
        0.76,
        K.yellow,
        0,
        0.05,
        0,
        0.01,
      ),
    ),
  rocket: () => {
    const g = G(
      lathe(
        [
          [0, 1.75],
          [0.2, 1.5],
          [0.4, 1],
          [0.38, 0.5],
          [0.26, 0.22],
          [0, 0.2],
        ],
        K.white,
      ),
      lathe(
        [
          [0, 1.8],
          [0.16, 1.6],
          [0.31, 1.28],
          [0.0, 1.27],
        ],
        K.coral,
      ),
      R(0.18, 0.05, K.blue, 0, 0.95, 0.37, 0),
      S(0.16, K.sky, 0, 0.95, 0.32, 1, 1, 0.5),
      [0, 1, 2].map((i) => {
        const m = ext(
          [
            [0.26, 0.3],
            [0.72, 0.02],
            [0.7, 0.35],
            [0.36, 0.8],
          ],
          0.07,
          K.coral,
        );
        m.rotation.y = i * 2.1 + 0.5;
        return m;
      }),
      lathe(
        [
          [0, -0.35],
          [0.13, -0.1],
          [0.2, 0.16],
          [0, 0.2],
        ],
        K.yellow,
      ),
    );
    g.rotation.z = -0.4;
    g.position.y = 0.45;
    return G(g);
  },
  coin1: () => coins(1),
  coin2: () => coins(3),
  coin3: () => G(at(coins(5), -0.45, 0, -0.1), at(coins(3), 0.62, 0, 0.3)),
  pencil: () => {
    const g = G(
      C(0.24, 0.24, 1.5, K.yellow, 0, 0.5, 0, 6),
      C(0.24, 0, 0.5, K.cream, 0, 0, 0, 30),
      C(0.09, 0, 0.19, K.ink, 0, 0, 0, 20),
      C(0.25, 0.25, 0.16, K.stone, 0, 2),
      C(0.23, 0.24, 0.24, K.coral, 0, 2.15),
    );
    g.rotation.z = -0.5;
    return G(g);
  },
  robot: () =>
    G(
      B(1.15, 0.85, 0.85, K.blue, 0, 0.85, 0, 0.24),
      B(0.9, 0.5, 0.1, K.ink, 0, 1.02, 0.42, 0.14),
      [-0.2, 0.2].map((x) => S(0.09, K.yellow, x, 1.3, 0.49)),
      C(0.03, 0.03, 0.25, K.ink, 0, 1.7),
      S(0.1, K.coral, 0, 2),
      B(0.85, 0.65, 0.6, K.white, 0, 0.16, 0, 0.18),
      S(0.12, K.coral, 0, 0.5, 0.3),
      [-1, 1].map((k) =>
        G(
          cap(0.11, 0.3, K.blue, k * 0.58, 0.5, 0, 0, 0, k * 0.35),
          B(0.28, 0.16, 0.42, K.deep, k * 0.22, 0, 0.05, 0.07),
        ),
      ),
    ),
  moon: () => {
    const s = new T.Shape();
    s.absarc(0, 0, 0.95, 0.9, Math.PI * 2 - 0.9 + 0.0, false);
    s.absarc(0.52, 0, 0.74, Math.PI * 2 - 1.75, 1.75, true);
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.22,
      bevelEnabled: true,
      bevelSize: 0.13,
      bevelThickness: 0.16,
      bevelSegments: 8,
      curveSegments: 50,
    });
    g.translate(0, 0, -0.11);
    const m = put(g, K.yellow, 0, 1.05, 0, 0, 0, 0.45);
    const st = star(0.3, K.lav);
    st.position.set(0.65, 1.35, 0.1);
    return G(m, st, S(0.09, K.blue, 0.35, 0.55, 0.2));
  },
  star: () => {
    const s = star(1, K.yellow);
    s.position.y = 1;
    return G(
      s,
      [-1, 1].map((k) => S(0.075, K.ink, k * 0.2, 1.08, 0.24, 1, 1.35, 0.6)),
      smile(0.94, 0.25, 1.3),
    );
  },
  balloon: () =>
    G(
      lathe(
        [
          [0, 2.5],
          [0.55, 2.35],
          [0.85, 1.85],
          [0.7, 1.3],
          [0.3, 0.85],
          [0.0, 0.85],
        ],
        K.coral,
      ),
      [0, 1, 2, 3].map((i) => {
        const m = S(0.87, K.cream, 0, 1.75, 0, 0.16, 0.86, 1.0);
        m.rotation.y = (i * Math.PI) / 4;
        return m;
      }),
      B(0.42, 0.34, 0.42, K.wood, 0, 0.05, 0, 0.08),
      [-1, 1].map((a) => [-1, 1].map((b) => cap(0.018, 0.5, K.ink, a * 0.18, 0.62, b * 0.18))),
    ),
  tower: () =>
    G(
      ...[0, 1, 2, 3].map((i) => {
        const m = cap(0.075, 1.1, K.wood, 0, 0, 0);
        m.position.set(
          Math.cos((i * Math.PI) / 2 + 0.785) * 0.42,
          0.6,
          Math.sin((i * Math.PI) / 2 + 0.785) * 0.42,
        );
        m.lookAt(0, 3.2, 0);
        m.rotateX(Math.PI / 2);
        return m;
      }),
      B(0.85, 0.1, 0.85, K.gold, 0, 0.55),
      C(0.07, 0.3, 1.35, K.wood, 0, 1.05, 0, 4),
      B(0.42, 0.08, 0.42, K.gold, 0, 1.25),
      S(0.08, K.gold, 0, 2.45),
    ),
  pyramid: () =>
    G(
      C(0, 0.95, 1.15, K.yellow, 0, 0, 0, 4),
      at(C(0, 0.95, 1.15, K.gold, 0, 0, 0, 4), 0.95, 0.32, 0.35, 0.55),
    ),
  cactus: () =>
    G(
      C(0.6, 0.7, 0.12, K.cream),
      cap(0.24, 0.95, K.green, 0, 0.8, 0),
      cap(0.13, 0.32, K.green, 0.45, 0.95, 0),
      cap(0.12, 0.2, K.green, 0.3, 0.72, 0, 0, 0, Math.PI / 2),
      cap(0.13, 0.25, K.green, -0.44, 0.75, 0),
      cap(0.12, 0.2, K.green, -0.3, 0.55, 0, 0, 0, Math.PI / 2),
      S(0.11, K.pink, 0, 1.55),
    ),
  lighthouse: () =>
    G(
      S(0.6, K.stone, 0, 0, 0, 1.2, 0.35, 1),
      C(0.26, 0.38, 1.3, K.white, 0, 0.12),
      C(0.345, 0.36, 0.26, K.red, 0, 0.38),
      C(0.295, 0.312, 0.26, K.red, 0, 0.92),
      C(0.34, 0.34, 0.07, K.ink, 0, 1.42),
      C(0.19, 0.19, 0.28, K.yellow, 0, 1.48),
      C(0, 0.3, 0.28, K.red, 0, 1.76),
    ),
  boat: () =>
    G(
      ext(
        [
          [-0.8, 0.45],
          [-0.5, 0],
          [0.5, 0],
          [0.85, 0.45],
        ],
        0.4,
        K.coral,
        0,
        0,
        0,
        0.09,
      ),
      C(0.035, 0.035, 1.6, K.wood, 0, 0.45),
      ext(
        [
          [0.08, 0.7],
          [0.75, 0.7],
          [0.08, 1.95],
        ],
        0.03,
        K.white,
      ),
      ext(
        [
          [-0.08, 0.7],
          [-0.55, 0.7],
          [-0.08, 1.6],
        ],
        0.03,
        K.sky,
      ),
    ),
  church: () =>
    G(
      base(),
      B(0.85, 0.75, 1.3, K.white, 0.22, 0.1, -0.05, 0.05),
      ((m) => {
        m.position.set(0.22, 0.85, -0.05);
        return m;
      })(
        ext(
          [
            [-0.55, 0],
            [0.55, 0],
            [0, 0.55],
          ],
          1.3,
          K.coral,
        ),
      ),
      B(0.52, 1.35, 0.52, K.cream, -0.5, 0.1, 0.4, 0.05),
      C(0, 0.42, 0.75, K.blue, -0.5, 1.45, 0.4, 4),
      B(0.05, 0.3, 0.05, K.gold, -0.5, 2.18, 0.4, 0.02),
      B(0.18, 0.05, 0.05, K.gold, -0.5, 2.31, 0.4, 0.02),
      B(0.22, 0.4, 0.05, K.wood, -0.5, 0.1, 0.66, 0.03),
      put(new T.CylinderGeometry(0.12, 0.12, 0.05, 30), K.sky, -0.5, 1.12, 0.67, Math.PI / 2),
      puff(0.95, 0.55, 0.5),
    ),
  bridge: () =>
    G(
      C(1.3, 1.3, 0.08, K.blue),
      B(2.6, 0.1, 0.44, K.red, 0, 0.62, 0, 0.04),
      [-0.62, 0.62].map((x) =>
        G(
          [-0.2, 0.2].map((z) => B(0.11, 1.6, 0.11, K.red, x, 0.06, z, 0.03)),
          B(0.13, 0.1, 0.5, K.red, x, 1.5, 0, 0.03),
          B(0.13, 0.1, 0.5, K.red, x, 1.1, 0, 0.03),
          B(0.38, 0.18, 0.68, K.stone, x, 0.04, 0, 0.06),
        ),
      ),
      [-0.2, 0.2].map((z) =>
        G(
          [
            [-1.28, 0.72, -0.62, 1.6],
            [1.28, 0.72, 0.62, 1.6],
          ].map(([a, b, c, d]) =>
            put(
              new T.TubeGeometry(
                new T.QuadraticBezierCurve3(
                  new T.Vector3(a, b, z),
                  new T.Vector3((a + c) / 2 + (a < 0 ? 0.12 : -0.12), b + 0.22, z),
                  new T.Vector3(c, d, z),
                ),
                20,
                0.028,
                8,
              ),
              K.coral,
            ),
          ),
          put(
            new T.TubeGeometry(
              new T.QuadraticBezierCurve3(
                new T.Vector3(-0.62, 1.6, z),
                new T.Vector3(0, 0.2, z),
                new T.Vector3(0.62, 1.6, z),
              ),
              30,
              0.028,
              8,
            ),
            K.coral,
          ),
          [-0.4, -0.2, 0, 0.2, 0.4].map((x) => {
            const t = (x + 0.62) / 1.24,
              y = 1.6 - 2.8 * t * (1 - t);
            return C(0.012, 0.012, y - 0.7, K.coral, x, 0.7, z);
          }),
        ),
      ),
      at(MODELS.boat(), 0.1, 0.06, 0.85, 0.3, 0.5),
    ),
  beach: () =>
    G(
      C(1.2, 1.25, 0.12, K.blue),
      S(0.95, K.cream, -0.1, 0.06, -0.1, 1.05, 0.22, 0.9),
      ((m) => {
        m.rotation.z = 0.22;
        return m;
      })(
        G(
          C(0.035, 0.035, 1.5, K.wood, 0, 0.15, 0),
          ((m) => {
            m.scale.set(1, 0.55, 1);
            m.position.y = 1.42;
            return m;
          })(
            G(
              [...Array(8)].map((_, i) =>
                put(
                  new T.SphereGeometry(0.72, 8, 12, (i * Math.PI) / 4, Math.PI / 4, 0, Math.PI / 2),
                  i % 2 ? K.white : K.coral,
                ),
              ),
            ),
          ),
        ),
      ),
      B(0.4, 0.06, 0.85, K.yellow, 0.45, 0.25, 0.25, 0.03, 0.1, 0.35),
      S(0.16, K.red, -0.55, 0.34, 0.5),
      S(0.11, K.pink, -0.2, 0.27, 0.66, 1, 0.6, 1),
    ),
  skyscraper: () =>
    G(
      base(K.sky),
      B(0.6, 1.9, 0.6, K.blue, -0.1, 0.1, -0.1, 0.08),
      B(0.42, 0.35, 0.42, K.blue, -0.1, 2, -0.1, 0.06),
      C(0.03, 0.05, 0.4, K.coral, -0.1, 2.35, -0.1),
      [0, 1, 2, 3, 4, 5].map((i) => B(0.46, 0.12, 0.04, K.white, -0.1, 0.35 + i * 0.27, 0.2, 0.03)),
      B(0.5, 1.15, 0.5, K.cream, 0.58, 0.1, 0.15, 0.07),
      [0, 1, 2].map((i) => B(0.34, 0.12, 0.04, K.sky, 0.58, 0.35 + i * 0.27, 0.4, 0.03)),
      B(0.45, 0.8, 0.45, K.lav, -0.72, 0.1, 0.25, 0.07),
      [0, 1].map((i) => B(0.3, 0.1, 0.04, K.white, -0.72, 0.35 + i * 0.24, 0.48, 0.03)),
      puff(0.2, 0.75, 0.4),
    ),
  bag: () =>
    G(
      B(1.15, 1.2, 0.6, K.coral, 0, 0, 0, 0.09),
      B(1.17, 0.2, 0.62, K.red, 0, 0.18, 0, 0.06),
      [-0.31, 0.31].map((z) => R(0.27, 0.04, K.white, 0, 1.16, z, 0, Math.PI)),
      at(star(0.2, K.yellow), 0, 0.72, 0.33),
      at(
        G(
          B(0.66, 0.72, 0.42, K.yellow, 0, 0, 0, 0.07),
          [-0.22, 0.22].map((z) => R(0.16, 0.03, K.blue, 0, 0.7, z, 0, Math.PI)),
        ),
        0.72,
        0,
        0.42,
      ),
    ),
  ferris: () =>
    G(
      base(K.lav),
      [-0.24, 0.24].map((z) =>
        G(
          ((m) => {
            m.rotation.z = 0.36;
            return m;
          })(C(0.05, 0.05, 1.45, K.blue, 0.52, 0.13, z)),
          ((m) => {
            m.rotation.z = -0.36;
            return m;
          })(C(0.05, 0.05, 1.45, K.blue, -0.52, 0.13, z)),
          R(0.95, 0.035, K.white, 0, 1.42, z, 0),
          [0, 1, 2, 3].map((i) => {
            const m = B(1.88, 0.04, 0.04, K.sky, 0, 0, 0, 0.01);
            m.position.set(0, 1.42, z);
            m.rotation.z = (i * Math.PI) / 4;
            return m;
          }),
        ),
      ),
      put(new T.CylinderGeometry(0.13, 0.13, 0.62, 30), K.gold, 0, 1.42, 0, Math.PI / 2),
      [...Array(8)].map((_, i) => {
        const a = (i * Math.PI) / 4;
        return B(
          0.3,
          0.27,
          0.34,
          [K.coral, K.yellow, K.mint, K.pink][i % 4],
          Math.cos(a) * 0.95,
          1.2 + Math.sin(a) * 0.95,
          0,
          0.08,
        );
      }),
    ),
  coffee: () =>
    G(
      C(0.95, 0.75, 0.1, K.sky),
      R(0.92, 0.05, K.sky, 0, 0.11),
      lathe(
        [
          [0, 0.1],
          [0.35, 0.1],
          [0.56, 0.4],
          [0.62, 0.95],
          [0.56, 0.95],
          [0.5, 0.8],
          [0, 0.8],
        ],
        K.white,
      ),
      C(0.54, 0.54, 0.03, K.wood, 0, 0.82),
      S(0.16, K.cream, 0, 0.85, 0.06, 1.3, 0.12, 1),
      R(0.22, 0.06, K.white, 0.68, 0.58, 0, 0),
      [-0.14, 0.14].map((x) =>
        put(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(
              [0, 1, 2, 3, 4, 5].map(
                (k) => new T.Vector3(x + Math.sin(k * 1.2) * 0.07, 1.05 + k * 0.13, 0),
              ),
            ),
            30,
            0.035,
            10,
          ),
          K.white,
        ),
      ),
      at(
        G(
          C(0.2, 0.2, 0.1, K.wood),
          S(0.05, K.ink, 0.06, 0.11, 0.03),
          S(0.05, K.ink, -0.05, 0.11, -0.05),
        ),
        -0.62,
        0.12,
        0.5,
      ),
    ),
  palette: () =>
    G(
      ((m) => {
        m.rotation.x = -1.05;
        m.position.set(0, 0.55, 0);
        return m;
      })(
        G(
          S(1, K.wood, 0, 0, 0, 1.1, 0.85, 0.1),
          S(0.17, K.ink, 0.45, -0.4, 0.06, 1, 1, 0.5),
          [
            [-0.65, 0.1, K.red],
            [-0.4, 0.45, K.yellow],
            [0.05, 0.55, K.green],
            [0.5, 0.4, K.blue],
            [-0.4, -0.35, K.lav],
          ].map(([x, y, c]) => S(0.17, c as string, x as number, y as number, 0.1, 1, 1, 0.6)),
        ),
      ),
      ((m) => {
        m.position.set(0.75, 0.35, 0.2);
        m.rotation.z = -0.5;
        return m;
      })(
        G(
          C(0.05, 0.07, 1.3, K.blue),
          C(0.085, 0.075, 0.2, K.gold, 0, 1.3),
          S(0.11, K.coral, 0, 1.58, 0, 1, 1.6, 1),
        ),
      ),
    ),
};
function star(r: number, c: string) {
  const p: P2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      q = (i % 2 ? 0.52 : 1) * r * 0.85;
    p.push([Math.cos(a) * q, Math.sin(a) * q]);
  }
  return ext(p, r * 0.2, c, 0, 0, 0, r * 0.14);
}
function coins(n: number) {
  return G(
    [...Array(n)].map((_, i) =>
      G(
        C(
          0.6,
          0.6,
          0.2,
          i % 2 ? K.gold : K.yellow,
          Math.sin(i * 2) * 0.05,
          i * 0.23,
          Math.cos(i * 3) * 0.04,
        ),
        R(0.6, 0.035, K.gold, Math.sin(i * 2) * 0.05, 0.1 + i * 0.23, Math.cos(i * 3) * 0.04),
      ),
    ),
    at(star(0.3, K.gold), 0, n * 0.23 - 0.02, 0.02).rotateX(-Math.PI / 2),
  );
}
export const toy = (name: Toy | "cactus") => MODELS[name]();
export function light(scene: T.Scene, s = 1) {
  scene.add(new T.HemisphereLight("#ffffff", "#a9cdf5", 1.9));
  const d = new T.DirectionalLight("#fff4e6", 2.7);
  d.position.set(-3 * s, 6 * s, 4.5 * s);
  scene.add(d);
  const f = new T.DirectionalLight("#bcdcff", 1);
  f.position.set(5 * s, 2 * s, 2 * s);
  scene.add(f);
  return d;
}
