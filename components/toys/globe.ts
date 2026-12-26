// The live clay globe on the landing page. Drag to spin it.
import * as T from "three";
import type { Toy } from "@/lib/plan/toys";
import { light, mat, toy } from "./models";
const V = (la: number, lo: number, r: number) => {
  const a = (la * Math.PI) / 180,
    b = (lo * Math.PI) / 180;
  return new T.Vector3(
    r * Math.cos(a) * Math.sin(b),
    r * Math.sin(a),
    r * Math.cos(a) * Math.cos(b),
  );
};
const UP = new T.Vector3(0, 1, 0);
const ON: Array<[Toy | "cactus", number, number, number, number?]> = [
  ["gate", 37, 137, 0.31],
  ["bamboo", 29, 106, 0.21],
  ["mountain", 33, 84, 0.24],
  ["pine", 58, 98, 0.16],
  ["pine", 62, 112, 0.13],
  ["pine", 57, 75, 0.15],
  ["tree", 14, 102, 0.13],
  ["boat", 14, 146, 0.17],
  ["boat", 28, 165, 0.13],
  ["pyramid", 27, 28, 0.22],
  ["tower", 47, 3, 0.27],
  ["lighthouse", 47, -62, 0.2],
  ["cactus", 24, -103, 0.2],
  ["tree", 2, 22, 0.17],
  ["tree", -7, -60, 0.17],
  ["tree", -24, 133, 0.15],
  ["boat", 30, -150, 0.2],
  ["boat", 35, -38, 0.18],
  ["pine", 56, -110, 0.17],
  ["mountain", 40, -112, 0.2],
  ["balloon", 50, 140, 0.17, 0.55],
  ["balloon", 33, -85, 0.18, 0.5],
];
export async function globe(cv: HTMLCanvasElement, calm?: { shot?: boolean; still?: boolean }) {
  const r = new T.WebGLRenderer({
    canvas: cv,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: !!calm?.shot,
  });
  r.toneMapping = T.NoToneMapping;
  const s = new T.Scene();
  light(s);
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 50);
  cam.position.set(0, 0, 12);
  const w = new T.Group(),
    tilt = new T.Group();
  tilt.add(w);
  s.add(tilt);
  tilt.rotation.x = -0.12;
  w.rotation.y = -2.12;
  w.add(
    new T.Mesh(
      new T.SphereGeometry(2, 96, 64),
      new T.MeshPhysicalMaterial({
        color: "#7cc0ff",
        roughness: 0.42,
        clearcoat: 0.5,
        clearcoatRoughness: 0.35,
      }),
    ),
  );
  const D = (await (await fetch("/land-dots.json")).json()) as number[],
    n = D.length / 2,
    im = new T.InstancedMesh(new T.SphereGeometry(0.05, 10, 8), mat("#ffffff").clone(), n),
    o = new T.Object3D(),
    c = new T.Color();
  for (let i = 0; i < n; i++) {
    const la = D[i * 2],
      lo = D[i * 2 + 1],
      p = V(la, lo, 2.0);
    o.position.copy(p);
    o.quaternion.setFromUnitVectors(UP, p.clone().normalize());
    o.scale.set(1.15, 0.62, 1.15);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
    im.setColorAt(
      i,
      c.set(Math.abs(la) > 66 ? "#ffffff" : (i * 7919) % 5 < 2 ? "#7fdca8" : "#9fe8bf"),
    );
  }
  w.add(im);
  for (const [k, la, lo, z, up = 0] of ON) {
    const t = toy(k),
      g = new T.Group(),
      p = V(la, lo, 2.02 + up);
    g.add(t);
    g.position.copy(p);
    g.rotation.set(Math.PI / 2 - (la * Math.PI) / 180, (lo * Math.PI) / 180, 0, "YXZ");
    g.scale.setScalar(z * 1.3);
    w.add(g);
  }
  const fly: Array<[T.Group, number]> = [];
  for (const [k, la, lo, z, h, v] of [
    ["cloud", 44, 118, 0.22, 2.5, 0.05],
    ["cloud", 18, 170, 0.2, 2.45, 0.04],
    ["cloud", 52, 30, 0.24, 2.5, 0.05],
    ["cloud", 20, -40, 0.22, 2.5, 0.04],
    ["cloud", 48, -130, 0.24, 2.5, 0.05],
  ] as Array<[Toy, number, number, number, number, number]>) {
    const q = new T.Group(),
      g = new T.Group(),
      p = V(la, 0, h);
    g.add(toy(k));
    g.position.copy(p);
    g.rotation.x = Math.PI / 2 - (la * Math.PI) / 180;
    g.scale.setScalar(z);
    q.add(g);
    q.rotation.y = (lo * Math.PI) / 180;
    w.add(q);
    fly.push([q, v]);
  }
  const orbit = new T.Group(),
    pl = toy("plane");
  pl.scale.setScalar(0.24);
  pl.position.set(0, 0, 2.75);
  const ph = new T.Group();
  ph.add(pl);
  orbit.add(ph);
  orbit.rotation.set(-0.62, 0, 0.1);
  s.add(orbit);
  ph.rotation.y = -1.2;
  let vel = 0,
    down: number | null = null,
    seen = true,
    still = !!calm?.still,
    last = 0,
    raf = 0;
  const size = () => {
    const b = cv.clientWidth || 600;
    r.setPixelRatio(calm?.shot ? 2 : Math.min(devicePixelRatio || 1, 2));
    r.setSize(b, b, false);
    draw();
  };
  const draw = () => r.render(s, cam);
  const tick = (t: number) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (!down) w.rotation.y += vel + (still ? 0 : dt * 0.07);
    vel *= 0.94;
    if (!still) {
      fly.forEach(([q, v]) => (q.rotation.y += v * dt));
      ph.rotation.y += dt * 0.32;
    }
    draw();
    if (seen && (!still || down || Math.abs(vel) > 1e-4)) go();
  };
  const go = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const mv = (e: PointerEvent) => {
      if (down == null) return;
      const d = (e.clientX - down) / 220;
      down = e.clientX;
      w.rotation.y += d;
      vel = d * 0.6;
      go();
    },
    up = () => {
      down = null;
      cv.style.cursor = "";
    };
  cv.addEventListener("pointerdown", (e) => {
    down = e.clientX;
    cv.style.cursor = "grabbing";
    go();
  });
  addEventListener("pointermove", mv);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  const io = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) go();
  });
  io.observe(cv);
  const ro = new ResizeObserver(size);
  ro.observe(cv);
  size();
  go();
  return {
    still(v: boolean) {
      still = v;
      go();
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = -1;
      io.disconnect();
      ro.disconnect();
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      r.dispose();
      r.forceContextLoss();
    },
  };
}
