// Master 3D world for "The Billionaire's Server": sky dome, clouds, two-tone lighting, fog, painted sets,
// dynamic props, and 2D cartoon cast. update(id, f, camera, scene) is a pure function of (id, f).
import * as THREE from "three";
import { buildAllSets, DynamicProps, V } from "./build";
import { cloudHD, ctex } from "./paint";
import { LIGHTS, LOOK } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stageCast } from "./cast";
import { FPS, SHOTS, camAt, smooth, smoother, clamp01, lerp } from "./story";

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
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

export class SimWorld {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private props: DynamicProps;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Sprite;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private clouds: THREE.Sprite[] = [];

  constructor() {
    const { staticGroup, props } = buildAllSets();
    this.props = props;
    this.root.add(staticGroup);
    this.root.add(
      props.rentHouse, props.bus, props.skyController, props.goldCoins, props.goldCrownRow,
      props.lightBeam, props.speedBarrier, props.quantumGroup, props.plazaHolo,
      props.tableTown, props.tableCoins, props.serverCore, props.deluxeYacht,
      ...props.miniWorlds, ...props.glitchCubes
    );

    // Sky dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color("#b8d0ec")) },
        uE: { value: [0, 3, 8, 16, 40] },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(650, 24, 16), this.skyMat);
    this.sky.layers.set(NOINK);
    this.root.add(this.sky);

    // Sun disc sprite (golden hour)
    const sdMat = new THREE.SpriteMaterial({ map: discTex(), color: "#ffcf9e", fog: false, depthWrite: false, toneMapped: false });
    this.sunDisc = new THREE.Sprite(sdMat);
    this.sunDisc.scale.set(55, 55, 1);
    this.sunDisc.layers.set(NOINK);
    this.root.add(this.sunDisc);

    // Painted clouds across all 4 set longitudes
    for (let i = 0; i < 14; i++) {
      const cTex = cloudHD(i % 4);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cTex, transparent: true, depthWrite: false, fog: true }));
      sp.position.set(-20 + i * 14, 24 + (i % 3) * 6, -48 - (i % 4) * 14);
      sp.scale.set(22 + (i % 3) * 7, 10 + (i % 2) * 3, 1);
      sp.layers.set(NOINK);
      this.clouds.push(sp);
      this.root.add(sp);
    }

    // Lights (directional shadow caster = sun)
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

    // Pose camera
    cam.position.set(...cs.pos);
    cam.fov = cs.fov;
    cam.updateProjectionMatrix();
    const target = V(...cs.look);
    cam.lookAt(target);
    if (cs.roll) cam.rotateZ((cs.roll * Math.PI) / 180);
    cam.updateMatrixWorld();

    // Freeze sun direction per shot, camera-relative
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

    // Sync two-tone & character uniforms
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

    // Sky & fog
    this.sky.position.copy(cam.position);
    const skyCols = this.skyMat.uniforms.uC.value as THREE.Color[];
    for (let i = 0; i < 5; i++) untone(lk.sky.c[i], skyCols[i]);
    this.skyMat.uniforms.uE.value = lk.sky.e;

    untone(lp.fog, this.fog.color);
    this.fog.near = lp.fogNear;
    this.fog.far = lp.fogFar;
    scene.fog = this.fog;

    // Sun disc in golden hour
    this.sunDisc.visible = shot.light === "golden";
    if (this.sunDisc.visible) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 450);
    }

    // Gentle cloud drift
    this.clouds.forEach((sp, i) => {
      sp.position.x = -24 + i * 14 + Math.sin(t * 0.08 + i) * 1.2;
      (sp.material as THREE.SpriteMaterial).color.set(lk.cloud.lit);
    });

    // ==========================================================
    // POSE DYNAMIC PROPS PER FRAME
    // ==========================================================
    const p = this.props;

    // 1) Floating sky controller (Shot 1 hook)
    p.skyController.visible = shot.id === 1;
    p.skyController.position.set(0.2 + Math.sin(t * 1.4) * 0.4, 6.2 + Math.cos(t * 1.8) * 0.25, -2.5);
    p.skyController.rotation.set(0.22, Math.sin(t * 0.9) * 0.25, Math.cos(t * 1.1) * 0.08);

    // 2) Painted Bus (Shot 2: rolls into background lane, vanishes at f210!)
    p.bus.visible = shot.id === 2 && f < 210;
    if (p.bus.visible) {
      const bt = smoother(120, 196, f);
      p.bus.position.set(lerp(12.5, 1.8, bt), 0.06, -0.8);
      // Subtle glitch jitter right before vanishing (f200-209)
      if (f >= 200) {
        p.bus.position.x += (f % 2 === 0 ? 0.22 : -0.22);
        p.bus.scale.setScalar(f >= 207 ? 0.55 : 0.78);
      } else {
        p.bus.scale.setScalar(0.78);
      }
    }

    // 3) Gold Coins & Crown (Shot 3: drops from sky onto street)
    p.goldCoins.visible = shot.id === 3 || shot.id === 12;
    const dropT = smoother(275, 305, f);
    p.goldCoins.position.y = shot.id === 3 ? lerp(7.0, 0, dropT) : 0;
    p.goldCrownRow.visible = shot.id === 3;
    p.goldCrownRow.rotation.y = t * 1.6;
    p.goldCrownRow.position.y = 11.4 + Math.sin(t * 2.5) * 0.35;

    // 4) Glitch Cubes (Shot 4)
    p.glitchCubes.forEach((gc, i) => {
      gc.visible = shot.id === 4;
      gc.rotation.set(t * 2.2 + i, t * 1.7 + i, 0);
      gc.position.y = 1.4 + i * 0.42 + Math.sin(t * 4.5 + i * 1.3) * 0.22;
    });

    // 5) Light Beam & Speed Barrier (Shot 5: beam slams into barrier at f515)
    p.lightBeam.visible = shot.id === 5;
    p.speedBarrier.visible = shot.id === 5;
    if (shot.id === 5) {
      const bProg = clamp01((f - 480) / 35);
      const len = lerp(0.5, 9.0, bProg);
      p.lightBeam.scale.set(1, len, 1);
      p.lightBeam.position.set(-6.8 + len * 0.5, 2.3, -1.0);
      const hitPulse = f >= 515 ? 1 + Math.exp(-(f - 515) * 0.22) * 0.35 : 1;
      p.speedBarrier.scale.set(hitPulse, 1, hitPulse);
      p.speedBarrier.rotation.x = t * 1.4;
    }

    // 6) Quantum Orbs (Shot 6: 4 ghost orbs collapse to 1 solid glowing orb at f630)
    p.quantumGroup.visible = shot.id === 6;
    if (shot.id === 6) {
      const collapsed = f >= 630;
      p.quantumGhosts.forEach((g, i) => {
        g.visible = !collapsed;
        const a = t * 5.2 + (i * Math.PI) / 2;
        g.position.set(Math.cos(a) * 0.85, Math.sin(a * 1.3) * 0.45, Math.sin(a) * 0.65);
      });
      p.quantumSolid.visible = collapsed;
      if (collapsed) {
        const pop = 1 + Math.exp(-(f - 630) * 0.3) * 0.45;
        p.quantumSolid.scale.setScalar(pop);
      }
    }

    // 7) Silicon Valley Hologram (Shot 7)
    p.plazaHolo.visible = shot.scene === "plaza";
    p.plazaHolo.rotation.y = t * 1.2;
    p.plazaHolo.position.y = 2.45 + Math.sin(t * 2.2) * 0.12;

    // 8) Gary's Rent House (Shot 8: doubles in height at f900!)
    const rentScale = shot.id >= 8 && shot.id <= 9 ? lerp(1.0, 1.85, smoother(896, 912, f)) : 1.0;
    p.rentHouse.scale.set(1, rentScale, 1);

    // 9) Tabletop City-Builder Coins & Houses (Shot 10)
    p.tableCoins.visible = shot.scene === "table";
    const tCoinDrop = smoother(1360, 1405, f);
    p.tableCoins.position.y = lerp(4.8, 1.5, tCoinDrop);

    // 10) Planet-Sized Supercomputer & Mini-Worlds (Shot 11)
    p.serverCore.visible = shot.scene === "server";
    p.serverCore.rotation.y = t * 0.7;
    p.serverCore.children[1].rotation.x = t * 1.1;
    p.serverCore.children[2].rotation.y = -t * 0.9;
    p.miniWorlds.forEach((mw, i) => {
      mw.visible = shot.scene === "server";
      mw.rotation.y = t * (0.8 + i * 0.15);
      mw.position.y += Math.sin(t * 2.0 + i) * 0.002;
    });

    // 11) Deluxe Edition Golden Yacht (Shot 12 twist: drops from sky at f1915!)
    p.deluxeYacht.visible = shot.id === 12 && f >= 1905;
    if (p.deluxeYacht.visible) {
      const yDrop = smoother(1905, 1922, f);
      const bounce = f >= 1922 ? Math.abs(Math.sin((f - 1922) * 0.35)) * Math.exp(-(f - 1922) * 0.16) * 0.65 : 0;
      p.deluxeYacht.scale.setScalar(0.68);
      p.deluxeYacht.position.set(2.2, lerp(14.0, 0.1, yDrop) + bounce, -2.0);
      p.deluxeYacht.rotation.y = -0.35 + Math.sin(t * 0.6) * 0.05;
    }

    // Stage 2D cartoon cast & FX cards
    stageCast(shot, f, cam, sunDir, this.pool, this.actors, this.fxs, this.root);

    return target;
  }
}
