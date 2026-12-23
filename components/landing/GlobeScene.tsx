"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import type { MotionValue } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import { MathUtils, Object3D } from "three";
import type { Group, InstancedMesh, Mesh } from "three";
import type { Line2 } from "three-stdlib";
import { ROUTES, arcPoints, latLngToVector3 } from "@/lib/globe";
import type { LatLng } from "@/lib/globe";

const CAMERA_DISTANCE = 4.3;
const SILHOUETTE =
  CAMERA_DISTANCE / Math.sqrt(CAMERA_DISTANCE ** 2 - 1);
const REST_FOCUS: LatLng = [12, 112];
const INTRO_SPIN = 1.8;
const INTRO_SECONDS = 2.6;
const ARC_DELAY = 0.5;
const ARC_SECONDS = 1.1;
const ARC_STAGGER = 0.28;
const ARC_SEGMENTS = 64;
const MAX_TILT = 0.6;

const restRotation = (() => {
  const v = latLngToVector3(REST_FOCUS);
  return { x: (REST_FOCUS[0] * Math.PI) / 180, y: -Math.atan2(v.x, v.z) };
})();

type Interaction = {
  dragY: number;
  dragX: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
};

type GlobeSceneProps = {
  scrollProgress?: MotionValue<number>;
  reducedMotion: boolean;
  active: boolean;
};

export default function GlobeScene({
  scrollProgress,
  reducedMotion,
  active,
}: GlobeSceneProps) {
  const interaction = useRef<Interaction>({
    dragY: 0,
    dragX: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const state = interaction.current;
    state.dragging = true;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = interaction.current;
    if (!state.dragging) return;
    const { width, height } = event.currentTarget.getBoundingClientRect();
    state.dragY += ((event.clientX - state.lastX) / width) * Math.PI;
    state.dragX = MathUtils.clamp(
      state.dragX + ((event.clientY - state.lastY) / height) * Math.PI * 0.5,
      -MAX_TILT,
      MAX_TILT,
    );
    state.lastX = event.clientX;
    state.lastY = event.clientY;
  }

  function onPointerUp() {
    interaction.current.dragging = false;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const state = interaction.current;
    const step = 0.35;
    if (event.key === "ArrowLeft") state.dragY -= step;
    else if (event.key === "ArrowRight") state.dragY += step;
    else if (event.key === "ArrowUp")
      state.dragX = Math.max(state.dragX - step / 2, -MAX_TILT);
    else if (event.key === "ArrowDown")
      state.dragX = Math.min(state.dragX + step / 2, MAX_TILT);
    else return;
    event.preventDefault();
  }

  return (
    <div
      role="group"
      aria-roledescription="interactive globe"
      tabIndex={0}
      aria-label="3D globe with travel routes. Drag, or use the arrow keys, to turn it."
      className="h-full w-full cursor-grab touch-pan-y rounded-card active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <Canvas
        flat
        frameloop={active ? "always" : "never"}
        dpr={[1, 2]}
        camera={{ position: [0, 0, CAMERA_DISTANCE], fov: 35 }}
        gl={{ antialias: true, alpha: true }}
      >
        <Globe
          interaction={interaction}
          scrollProgress={scrollProgress}
          reducedMotion={reducedMotion}
        />
        <mesh>
          <ringGeometry args={[SILHOUETTE, SILHOUETTE + 0.006, 160]} />
          <meshBasicMaterial color="#d6d6d6" />
        </mesh>
      </Canvas>
    </div>
  );
}

function Globe({
  interaction,
  scrollProgress,
  reducedMotion,
}: {
  interaction: RefObject<Interaction>;
  scrollProgress?: MotionValue<number>;
  reducedMotion: boolean;
}) {
  const group = useRef<Group>(null);
  const elapsed = useRef(0);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    elapsed.current += delta;

    const intro = reducedMotion
      ? 0
      : INTRO_SPIN * (1 - easeOutCubic(Math.min(elapsed.current / INTRO_SECONDS, 1)));
    const scroll = reducedMotion ? 0 : (scrollProgress?.get() ?? 0) * 1.2;
    const { dragX, dragY, dragging } = interaction.current;
    const hover = dragging || reducedMotion ? 0 : state.pointer.x * 0.12;

    const targetY = restRotation.y + intro + scroll + dragY + hover;
    const targetX = restRotation.x + dragX;
    g.rotation.y = MathUtils.damp(g.rotation.y, targetY, 6, delta);
    g.rotation.x = MathUtils.damp(g.rotation.x, targetX, 6, delta);
  });

  return (
    <group ref={group} rotation={[restRotation.x, restRotation.y, 0]}>
      <mesh>
        <sphereGeometry args={[1, 96, 96]} />
        <meshBasicMaterial color="#f5f5f7" />
      </mesh>
      <LandDots />
      {ROUTES.map((route, index) => (
        <Route
          key={index}
          from={route.from}
          to={route.to}
          delay={ARC_DELAY + index * ARC_STAGGER}
          elapsed={elapsed}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}

function LandDots() {
  const mesh = useRef<InstancedMesh>(null);
  const [dots, setDots] = useState<number[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/land-dots.json", { signal: controller.signal })
      .then((response) => response.json() as Promise<number[]>)
      .then(setDots)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m || !dots) return;
    const dummy = new Object3D();
    for (let i = 0; i < dots.length / 2; i++) {
      const position = latLngToVector3([dots[i * 2], dots[i * 2 + 1]], 1.001);
      dummy.position.copy(position);
      dummy.lookAt(position.clone().multiplyScalar(2));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [dots]);

  if (!dots) return null;

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, dots.length / 2]}>
      <circleGeometry args={[0.0095, 8]} />
      <meshBasicMaterial color="#86868b" />
    </instancedMesh>
  );
}

function Route({
  from,
  to,
  delay,
  elapsed,
  reducedMotion,
}: {
  from: LatLng;
  to: LatLng;
  delay: number;
  elapsed: RefObject<number>;
  reducedMotion: boolean;
}) {
  const line = useRef<Line2>(null);
  const start = useRef<Mesh>(null);
  const end = useRef<Mesh>(null);
  const points = useMemo(() => arcPoints(from, to, ARC_SEGMENTS), [from, to]);
  const endpoints = useMemo(
    () => [latLngToVector3(from, 1.004), latLngToVector3(to, 1.004)],
    [from, to],
  );

  useFrame(() => {
    const progress = reducedMotion
      ? 1
      : MathUtils.clamp((elapsed.current - delay) / ARC_SECONDS, 0, 1);
    const eased = easeOutCubic(progress);
    if (line.current) {
      line.current.geometry.instanceCount = Math.round(eased * ARC_SEGMENTS);
    }
    start.current?.scale.setScalar(Math.min(progress * 4, 1) || 0.0001);
    end.current?.scale.setScalar(progress >= 1 ? 1 : 0.0001);
  });

  return (
    <group>
      <Line ref={line} points={points} color="#b64400" lineWidth={1.6} />
      <mesh ref={start} position={endpoints[0]}>
        <sphereGeometry args={[0.014, 16, 16]} />
        <meshBasicMaterial color="#b64400" />
      </mesh>
      <mesh ref={end} position={endpoints[1]}>
        <sphereGeometry args={[0.014, 16, 16]} />
        <meshBasicMaterial color="#b64400" />
      </mesh>
    </group>
  );
}

function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}
