// Master 3D steampunk world for "What If Electricity Was Never Invented?"
import * as THREE from "three";
import { buildElecSets, ElecProps, V } from "./build";
import { cloudHD, ctex } from "./paint";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stageElecCast } from "./cast";
import { FPS, SHOTS, camAt, smooth, smoother, lerp } from "./story";

const discTex = () => ctex("esunDisc", 128, 128, (g) => {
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

export class ElecWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private props: ElecProps;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Sprite;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private clouds: THREE.Sprite[] = [];

  constructor() {
    const { staticGroup, props } = buildElecSets();
    this.props = props;
    this.root.add(staticGroup);
    this.root.add(
      props.knockerStick, props.mailCanister, props.iceBlock, props.clockHandBig, props.clockHandSmall,
      props.semaphoreArms1, props.semaphoreArms2, props.coalPile,
      ...props.townGears, ...props.steamPuffs, ...props.clockworkGears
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

    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudHD(i % 4), transparent: true, depthWrite: false, fog: true }));
      sp.position.set(-20 + i * 16, 24 + (i % 3) * 6, -48 - (i % 4) * 14);
      sp.scale.set(22 + (i % 3) * 7, 10 + (i % 2) * 3, 1);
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

    this.sky.position.copy(cam.position);
    const skyCols = this.skyMat.uniforms.uC.value as THREE.Color[];
    for (let i = 0; i < 5; i++) untone(lk.sky.c[i], skyCols[i]);
    this.skyMat.uniforms.uE.value = lk.sky.e;
    untone(lp.fog, this.fog.color);
    this.fog.near = lp.fogNear;
    this.fog.far = lp.fogFar;
    scene.fog = this.fog;

    this.sunDisc.visible = shot.light === "golden";
    if (this.sunDisc.visible) this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 450);

    this.clouds.forEach((sp, i) => {
      sp.position.x = -24 + i * 16 + Math.sin(t * 0.08 + i) * 1.2;
      (sp.material as THREE.SpriteMaterial).color.set(lk.cloud.lit);
    });

    const p = this.props;

    // 1) Knocker-upper stick tapping upper bedroom window (Shot 1)
    p.knockerStick.visible = shot.id === 1;
    const tap = Math.sin(t * 14) * 0.14;
    p.knockerStick.position.set(-2.1, 3.2, -3.9);
    p.knockerStick.rotation.set(-0.52 + tap, 0, 0.25);

    // 2) Pneumatic Mail Canister pops out of brass tube at f390 (Shot 2)
    p.mailCanister.visible = shot.id === 2 && f >= 386;
    if (p.mailCanister.visible) {
      const popT = smoother(386, 412, f);
      p.mailCanister.position.set(0.2 - popT * 1.1, 2.75 + Math.sin(popT * Math.PI) * 1.5, -1.6 + popT * 1.6);
      p.mailCanister.rotation.set(popT * 5.2, 0, popT * 3.1);
    }

    // 3) 300-lb Ice Block cart rolling across street (Shot 3)
    p.iceBlock.visible = shot.id === 3;
    p.iceBlock.position.set(6.5 - smooth(470, 560, f) * 5.2, 0.06, 0.6);

    // 4) Town Brass Gears (spin until steam pipe bursts at f1005!)
    const gTime = f < 1005 ? t : 1005 / FPS;
    p.townGears[0].rotation.z = gTime * 1.4;
    p.townGears[1].rotation.z = -gTime * 2.0;

    // 5) Town Clock Hands (freeze dead at f1005!)
    p.clockHandBig.rotation.z = -gTime * 1.8;
    p.clockHandSmall.rotation.z = -gTime * 0.3;

    // 6) Optical Semaphore Telegraph Arms waving wildly (Shot 5)
    p.semaphoreArms1.rotation.z = Math.sin(t * 3.2) * 0.85;
    p.semaphoreArms1.children[1].rotation.z = Math.cos(t * 4.5) * 1.1;
    p.semaphoreArms1.children[2].rotation.z = -Math.sin(t * 4.2) * 1.1;
    p.semaphoreArms2.rotation.z = Math.cos(t * 2.8) * 0.85;
    p.semaphoreArms2.children[1].rotation.z = Math.sin(t * 3.9) * 1.1;
    p.semaphoreArms2.children[2].rotation.z = Math.cos(t * 3.5) * 1.1;

    // 7) Rising 3D Steam Puffs
    p.steamPuffs.forEach((sp, i) => {
      const cycle = ((t * 0.55 + i * 0.19) % 1);
      if (shot.id === 6 && f >= 1005) {
        sp.visible = true;
        sp.position.set(3.2 + Math.sin(i * 1.7) * 1.2 * cycle, 5.1 + cycle * 4.5, -5.2 + Math.cos(i) * 0.7);
        sp.scale.setScalar(0.5 + cycle * 1.6);
      } else {
        sp.visible = shot.scene === "town";
        const stackX = i % 2 === 0 ? 7.2 : 9.8;
        sp.position.set(stackX + cycle * 1.6, 10.2 + cycle * 5.2, -5.0);
        sp.scale.setScalar(0.45 + cycle * 1.15);
      }
    });

    // 8) Interlocking Giant Wristwatch Gears (Shot 8)
    p.clockworkGears[0].rotation.z = t * 0.9;
    p.clockworkGears[1].rotation.z = -t * 1.2;
    p.clockworkGears[2].rotation.z = t * 1.45;

    // 9) Coal Pile & Weather Gauge (Shot 10 twist)
    p.coalPile.visible = shot.id === 10;

    stageElecCast(shot, f, cam, sunDir, this.pool, this.actors, this.fxs, this.root);

    return target;
  }
}
