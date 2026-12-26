/**
 * Renders components/toys/models.ts into public/toys.webp and public/globe.webp.
 * Run `npm run toys`, then open the printed address in any browser with WebGL.
 */
import { build } from "esbuild";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const PAGE = `
import * as T from "three";
import { TOY_SHEET } from "@/lib/plan/toys";
import { light, toy } from "@/components/toys/models";
import { globe } from "@/components/toys/globe";

const SIZE = 640, CELL = 288, COLUMNS = 8;
const FLOATS = ["cloud", "plane", "balloon", "star", "moon", "rain", "rocket"];
const SIDEWAYS = ["car", "train", "boat", "plane"];
const send = (name, url) => fetch(url).then((r) => r.blob()).then((body) => fetch("/save/" + name, { method: "POST", body }));

const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.NoToneMapping;

const sheet = document.createElement("canvas");
sheet.width = CELL * COLUMNS;
sheet.height = CELL * Math.ceil(TOY_SHEET.length / COLUMNS);
const ctx = sheet.getContext("2d");
ctx.imageSmoothingQuality = "high";

TOY_SHEET.forEach((name, index) => {
  const scene = new T.Scene();
  const sun = light(scene);
  sun.position.set(-1.1, 7, 2.2);
  sun.intensity = 2.9;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });

  const model = toy(name);
  const turned = new T.Group();
  turned.add(model);
  turned.rotation.y = SIDEWAYS.includes(name) ? -0.5 : -0.42;
  scene.add(turned);
  turned.updateMatrixWorld(true);

  const camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  camera.position.set(0, 4.2, 9);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const point = new T.Vector3();
  const box = new T.Box2();
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 2) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      box.expandByPoint(new T.Vector2(point.x, point.y));
    }
  });
  const center = box.getCenter(new T.Vector2());
  const size = box.getSize(new T.Vector2());
  const half = (Math.max(size.x, size.y) / 2) * 1.13;
  camera.left = center.x - half;
  camera.right = center.x + half;
  camera.bottom = box.min.y - half * 0.07;
  camera.top = camera.bottom + 2 * half;
  camera.updateProjectionMatrix();

  if (!FLOATS.includes(name)) {
    const floor = new T.Mesh(new T.PlaneGeometry(20, 20), new T.ShadowMaterial({ color: "#0b4a99", opacity: 0.16 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.005;
    floor.receiveShadow = true;
    scene.add(floor);
  }
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, (index % COLUMNS) * CELL, Math.floor(index / COLUMNS) * CELL, CELL, CELL);
});
await send("toys.webp", sheet.toDataURL("image/webp", 0.88));

const canvas = document.createElement("canvas");
canvas.style.cssText = "width:600px;height:600px";
document.body.append(canvas);
await globe(canvas, { shot: true, still: true });
await new Promise((done) => setTimeout(done, 1200));
await send("globe.webp", canvas.toDataURL("image/webp", 0.86));
document.title = "Saved";
`;

const bundle = await build({
  stdin: { contents: PAGE, resolveDir: ROOT, loader: "js" },
  bundle: true,
  format: "esm",
  write: false,
  alias: { "@": ROOT },
});
const script = bundle.outputFiles[0].text;

const server = createServer(async (request, response) => {
  const url = request.url ?? "/";
  if (request.method === "POST" && (url === "/save/toys.webp" || url === "/save/globe.webp")) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const name = url.slice("/save/".length);
    await writeFile(resolve(ROOT, "public", name), Buffer.concat(chunks));
    console.log(`Saved public/${name}`);
    response.end();
    if (name === "globe.webp") server.close();
  } else if (url === "/page.js") {
    response.setHeader("Content-Type", "text/javascript").end(script);
  } else if (url === "/land-dots.json") {
    response.setHeader("Content-Type", "application/json");
    response.end(await readFile(resolve(ROOT, "public/land-dots.json")));
  } else {
    response.setHeader("Content-Type", "text/html");
    response.end(
      '<!doctype html><title>Rendering</title><script type="module" src="/page.js"></script>',
    );
  }
});
server.listen(4517, "127.0.0.1", () => console.log("Open http://127.0.0.1:4517"));
