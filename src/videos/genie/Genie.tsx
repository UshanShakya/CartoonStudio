// "Stupid Wish From a Genie" — 45.7 s vertical cartoon 3D short
// WITH well-spaced animated stickman on-screen text (<Captions />) & floating <Callout /> labels.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { GenieWorld } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { TOTAL, FLASH_AT, SHOTS, layersAt, dofAt } from "./story";
import { Captions, Callout, WordTiming } from "../../components/Captions";
import wordsData from "./words.json";

export const GENIE_FRAMES = TOTAL;
const WORDS = wordsData as WordTiming[];

const makeBloom = () => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.5,
    luminanceThreshold: 1.0,
    luminanceSmoothing: 0.2,
    mipmapBlur: true,
    levels: 6,
    radius: 0.6,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3();
const fpt = new THREE.Vector3();

const Inner: React.FC<{ id: number }> = ({ id }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new GenieWorld(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const fx = useMemo(
    () => ({
      ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
      lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
      bloom: makeBloom(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    }),
    [camera, scene]
  );

  useEffect(() => () => { (fx.ink as { dispose?: () => void }).dispose?.(); }, [fx]);

  const post = useMemo(
    () => (
      <EffectComposer multisampling={4}>
        <primitive object={fx.ink} dispose={null} />
        <primitive object={fx.lens.pre} dispose={null} />
        <primitive object={fx.lens.main} dispose={null} />
        <primitive object={fx.bloom} dispose={null} />
        <primitive object={fx.tone} dispose={null} />
        <primitive object={fx.grade} dispose={null} />
      </EffectComposer>
    ),
    [fx]
  );

  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);

  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f));
  else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, SHOTS[id - 1].light);

  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const ShotView: React.FC<{ id: number; alpha: number }> = ({ id, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas
      width={720}
      height={1280}
      shadows
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}
    >
      <Inner id={id} />
    </ThreeCanvas>
  </AbsoluteFill>
);

export const GenieShort: React.FC = () => {
  const f = useCurrentFrame();
  const flash = f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#b8d0ec" }}>
      {layersAt(f).map((l, i) => (
        <ShotView key={i ? "over" : "base"} id={l.id} alpha={l.alpha} />
      ))}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}

      {/* Animated floating story callouts */}
      <Callout text="BUDGET CUTS" startFrame={188} endFrame={228} xPercent={50} yPercent={18} rotateDeg={-4} color="#ffd84d" fontSize={78} />
      <Callout text="$0 UBER" startFrame={362} endFrame={425} xPercent={50} yPercent={18} rotateDeg={4} color="#3ddc97" fontSize={88} />
      <Callout text="NO LANDING!" startFrame={754} endFrame={835} xPercent={50} yPercent={18} rotateDeg={-5} color="#ff6b6b" fontSize={84} />
      <Callout text="*KNOCK KNOCK*" startFrame={950} endFrame={988} xPercent={50} yPercent={18} rotateDeg={3} color="#70f3ff" fontSize={72} />
      <Callout text="DEEP SPACE" startFrame={1275} endFrame={1360} xPercent={50} yPercent={18} rotateDeg={-3} color="#ffd84d" fontSize={76} />

      {/* Well-spaced animated on-screen text */}
      <Captions words={WORDS} maxWordsPerChunk={2} bottomPercent={20} fontSize={84} />
    </AbsoluteFill>
  );
};
