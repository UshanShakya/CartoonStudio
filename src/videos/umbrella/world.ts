// Master 3D world for "The Soldier Who Fought WWII With an Umbrella" (1944 Arnhem, Hospital, Rhine River)
import * as THREE from "three";
import { buildUmbrellaSets, UmbrellaProps, V } from "./build";
import { cloudHD, ctex } from "./paint";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stageUmbrellaCast } from "./cast";
import { FPS, SHOTS, camAt, smoother, lerp } from "./story";

const discTex = () => ctex("usunDisc", 128, 128, (g) => {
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

export class UmbrellaWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private props: UmbrellaProps;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Sprite;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private clouds: THREE.Sprite[] = [];

  constructor() {
    const { staticGroup, props } = buildUmbrellaSets();
    this.props = props;
    this.root.add(staticGroup, props.armoredCar, props.hospitalShutter, props.windmillBlades, props.stoneCoverWall);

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

    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudHD(i % 4), transparent: true, depthWrite: false, fog: true }));
      sp.position.set(-20 + i * 16, 22 + (i % 3) * 5, -45 - (i % 3) * 12);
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
      sp.position.x = -20 + i * 16 + Math.sin(t * 0.08 + i) * 1.1;
      (sp.material as THREE.SpriteMaterial).color.set(lk.cloud.lit);
    });

    const p = this.props;

    // 1) Armored car (visible in Shot 1 hook + Shot 4 charge & poke!)
    p.armoredCar.visible = shot.id === 1 || shot.id === 4;
    if (shot.id === 1) {
      p.armoredCar.position.set(1.9, 0.06, -1.0);
    } else if (shot.id === 4) {
      const rollIn = smoother(655, 815, f);
      const cx = lerp(6.8, 1.85, rollIn);
      const jolt = f >= 855 && f < 868 ? Math.sin((f - 855) * 1.8) * 0.14 : 0;
      p.armoredCar.position.set(cx + jolt, 0.06, 0.2);
    }

    // 2) Hospital Window Shutter (Shot 6: swings wide open at f1347!)
    p.hospitalShutter.visible = shot.scene === "hospital";
    const openT = smoother(1345, 1368, f);
    p.hospitalShutter.rotation.y = -openT * 2.1;

    // 3) Dutch Windmill Blades (Shot 8)
    p.windmillBlades.visible = shot.scene === "river";
    p.windmillBlades.rotation.z = -t * 0.65;

    // 4) Low stone cover wall for Chaplain (Shot 5)
    p.stoneCoverWall.visible = shot.id === 5;

    stageUmbrellaCast(shot, f, cam, sunDir, this.pool, this.actors, this.fxs, this.root);

    return target;
  }
}
