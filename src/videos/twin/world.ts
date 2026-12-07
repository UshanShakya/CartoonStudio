// Master 3D world for "The Man Who Returned Younger Than His Twin":
// Earth launchpad promenade, deep-space relativistic flight corridor, and Einstein's two-clocks stage.
import * as THREE from "three";
import { buildTwinSets, TwinProps, V } from "./build";
import { cloudHD, ctex } from "./paint";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stageTwinCast } from "./cast";
import { FPS, SHOTS, camAt, smoother, lerp } from "./story";

const discTex = () => ctex("tsunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uC[5];
uniform float uE[5];
varying vec3 vDir;
void main() {
  float el = degrees(asin(clamp(vDir.y, -1.0, 1.0)));
  vec3 col = uC[0];
  col = mix(col, uC[1], smoothstep(uE[0], uE[1], el));
  col = mix(col, uC[2], smoothstep(uE[1], uE[2], el));
  col = mix(col, uC[3], smoothstep(uE[2], uE[3], el));
  col = mix(col, uC[4], smoothstep(uE[3], uE[4], el));
  gl_FragColor = vec4(col, 1.0);
}`;

export class TwinWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private props: TwinProps;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Sprite;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private clouds: THREE.Sprite[] = [];

  constructor() {
    const { staticGroup, props } = buildTwinSets();
    this.props = props;
    this.root.add(staticGroup);
    this.root.add(
      props.padRocket, props.spaceRocket, props.spaceEarth, props.miniEarth, props.miniRocket,
      ...props.starStreaks
    );

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color("#b8d0ec")) },
        uE: { value: [0, 3, 8, 16, 40] },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(650, 24, 16), this.skyMat);
    this.sky.layers.set(NOINK);
    this.root.add(this.sky);

    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: "#ffcf9e", fog: false, depthWrite: false, toneMapped: false }));
    this.sunDisc.scale.set(55, 55, 1);
    this.sunDisc.layers.set(NOINK);
    this.root.add(this.sunDisc);

    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudHD(i % 4), transparent: true, depthWrite: false, fog: true }));
      sp.position.set(-28 + i * 9, 20 + (i % 3) * 5, -45 - (i % 3) * 12);
      sp.scale.set(20 + (i % 3) * 6, 9 + (i % 2) * 3, 1);
      sp.layers.set(NOINK);
      this.clouds.push(sp);
      this.root.add(sp);
    }

    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 160;
    const d = 34;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.root.add(this.hemi, this.sun, this.sun.target);
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene): THREE.Vector3 {
    const shot = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
    const cs = camAt(id, f);
    const t = f / FPS;

    cam.position.set(...cs.pos);
    cam.fov = cs.fov;
    cam.updateProjectionMatrix();
    const target = V(...cs.look);
    cam.lookAt(target);
    if (cs.roll) cam.rotateZ((cs.roll * Math.PI) / 180);
    cam.updateMatrixWorld();

    const lp = LIGHTS[shot.light];
    const lk = LOOK[shot.light];
    const midCam = camAt(id, Math.round((shot.a + shot.b) * 0.5));
    const fwd = V(...midCam.look).sub(V(...midCam.pos)).setY(0).normalize();
    const az = ((shot.sunAz ?? lp.az) * Math.PI) / 180;
    const el = ((shot.sunEl ?? lp.el) * Math.PI) / 180;
    const sunDir = new THREE.Vector3(
      Math.cos(el) * (fwd.x * Math.cos(az) - fwd.z * Math.sin(az)),
      Math.sin(el),
      Math.cos(el) * (fwd.x * Math.sin(az) + fwd.z * Math.cos(az))
    ).normalize();

    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(sunDir, 55);
    this.sun.color.set(lp.sunCol);
    this.sun.intensity = lp.sunI;
    this.sun.shadow.bias = lp.bias;
    this.sun.shadow.normalBias = lp.normalBias;
    this.hemi.color.set(lp.sky);
    this.hemi.groundColor.set(lp.ground);
    this.hemi.intensity = lp.hemiI;

    TONE.uLitCol.value.set(...lp.lit);
    TONE.uShadeCol.value.set(...lp.shade);
    TONE.uShadeLift.value.set(...lp.lift);
    TONE.uLambert.value = lp.lambert;
    TONE.uSideK.value = lp.sideK;
    TONE.uTerm.value = lp.term;
    TONE.uBounce.value.set(...lk.bounce);
    TONE.uSat.value = lk.sat;

    CHAR.uCharTint.value.set(...lp.charTint);
    CHAR.uCharShade.value = lp.charShade;
    CHAR.uGrad.value = lp.charGrad;
    CHAR.uBodyGrad.value = lp.bodyGrad;
    CHAR.uSideTint.value.set(...lp.sideTint);

    // Deep cosmic indigo sky for space/clocks sets; painted day/golden sky for Earth pad!
    this.sky.position.copy(cam.position);
    const skyCols = this.skyMat.uniforms.uC.value as THREE.Color[];
    if (shot.scene === "space" || shot.scene === "clocks") {
      const spacePalette = ["#1c2747", "#151d38", "#10162b", "#0b0f1f", "#080b17"];
      for (let i = 0; i < 5; i++) untone(spacePalette[i], skyCols[i]);
      untone("#151d38", this.fog.color);
      this.fog.near = 40;
      this.fog.far = 360;
    } else {
      for (let i = 0; i < 5; i++) untone(lk.sky.c[i], skyCols[i]);
      untone(lp.fog, this.fog.color);
      this.fog.near = lp.fogNear;
      this.fog.far = lp.fogFar;
    }
    this.skyMat.uniforms.uE.value = lk.sky.e;
    scene.fog = this.fog;

    this.sunDisc.visible = shot.scene === "pad" && shot.light === "golden";
    if (this.sunDisc.visible) this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 450);

    this.clouds.forEach((sp, i) => {
      sp.visible = shot.scene === "pad";
      sp.position.x = -28 + i * 9 + Math.sin(t * 0.08 + i) * 1.1;
      (sp.material as THREE.SpriteMaterial).color.set(lk.cloud.lit);
    });

    const p = this.props;

    // 1) Launchpad Rocket (Shot 3 blastoff at f450; present on pad in other Earth shots)
    p.padRocket.visible = shot.scene === "pad";
    const padThruster = p.padRocket.getObjectByName("thruster");
    if (shot.id === 3 && f >= 450) {
      const lift = smoother(450, 494, f);
      p.padRocket.position.set(0, 0.45 + lift * 24, -6.5);
      if (padThruster) {
        padThruster.visible = true;
        padThruster.scale.setScalar(0.95 + Math.sin(t * 45) * 0.18);
      }
    } else {
      p.padRocket.position.set(0, 0.45, -6.5);
      if (padThruster) padThruster.visible = false;
    }

    // 2) Space Rocket & Light-Speed Star Streaks (Shot 4)
    p.spaceRocket.visible = shot.scene === "space";
    p.spaceEarth.visible = shot.scene === "space";
    if (shot.scene === "space") {
      p.spaceRocket.position.set(57.5 + ((f - 494) / 105) * 5.0, 3.4 + Math.sin(t * 3.5) * 0.25, 0.5);
      const spThruster = p.spaceRocket.getObjectByName("thruster");
      if (spThruster) {
        spThruster.visible = true;
        spThruster.scale.setScalar(1.1 + Math.sin(t * 50) * 0.22);
      }
      p.spaceEarth.rotation.y = t * 0.6;
    }
    p.starStreaks.forEach((st, i) => {
      st.visible = shot.scene === "space";
      st.position.x = 74 - (((t * (18 + (i % 4) * 5) + i * 3.7) % 28));
    });

    // 3) Miniature Earth & Rocket on Time Dilation Stage (Shot 9)
    p.miniEarth.visible = shot.scene === "clocks";
    p.miniRocket.visible = shot.scene === "clocks";
    if (shot.scene === "clocks") {
      p.miniEarth.rotation.y = t * 2.4;
      p.miniRocket.position.y = 1.2 + Math.sin(t * 3.2) * 0.18;
      const mThruster = p.miniRocket.getObjectByName("thruster");
      if (mThruster) mThruster.visible = true;
    }

    stageTwinCast(shot, f, cam, sunDir, this.pool, this.actors, this.fxs, this.root);

    return target;
  }
}
