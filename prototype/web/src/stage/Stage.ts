/**
 * The one shared canvas for the whole site (spec §8.2 rule 7): the opening wordmark and the four heroes live
 * in one scene, one renderer, one camera. The camera flies between hero stations; colour worlds change with a
 * cursor-origin wipe drawn in the background shader. Framework-agnostic (no React), so it can move into a
 * Next.js client island unchanged.
 *
 * Rules kept: no allocations in the loop (preallocated vectors and colours), time-based motion with clamped dt,
 * instancing where objects repeat, at most one post pass (3d-high), budgets checked through renderer.info,
 * pause when hidden, governor step-downs, WebGL context loss with one restore attempt.
 */
import * as THREE from 'three';
import config from '../config/site.config.json';
import { getTheme, type WorldId } from '../theme/theme';
import { journey, OCCASIONS, wipeAnchor } from '../engine/journey';
import { opening, openingPush } from '../app/opening';
import { pointer } from '../engine/pointer';
import { motion } from '../engine/motion';
import { damp } from '../engine/ticker';
import { clamp01, ease, range, smoothstep } from '../engine/spring';
import { Governor, type GovernorStep } from '../engine/governor';
import { buildStudioEnv, loadStudioHdri, prefilterHdri } from './env';
import { Cluster, type ClusterCounts } from './cluster';
import { scrollState } from '../engine/scroll';
import { Post } from './post';
import { Background } from './background';
import { Dust } from './dust';
import { Wordmark, canBuild } from './wordmark';
import { Story } from './story/Story';
import { Rings } from './rings';
import { Occasions, type Pair, type TokenId } from './occasions';
import { col, type Lib } from './materials';
import occasionData from '../data/occasions.json';
import { stageHover, type StageHover } from './hover';
import { Ribbon } from './ribbon';
import { hideOverlay, overlay } from '../app/phoneScreen';

export type StageTier = '3d-high' | '3d-low';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  tier: StageTier;
  word: string;
  splitAt: number;
  onGovernorStep: (s: GovernorStep) => void;
  onLost: (lost: boolean) => void;
}

// run 3 (QA-15): 40 units left the next object a speck in an empty frame at mid-flight
const STATION_GAP = 30;
const stationZ = (i: number) => -12 - STATION_GAP * i;
const WHITE = new THREE.Color(1, 1, 1);
/** the story's figure, venue and transport exist while the journey is within STORY_NEAR heroes of it (released past STORY_FAR) */
const STORY_NEAR = 1.3;
const STORY_FAR = 2.2;
/** behind the opening, the stage waits at most this long for the fonts before the screen's WebGL copy (it then follows later) */
const SNAP_WAIT_MS = 1500;
/** hero one in its inset frame (owner decision L-36) */
const HF = config.journey.heroFrame;
/** the 3D name's width in scene units at scale 1 */
const HERO_WORD = 9.4;
/** the letters' full height (ascenders, bevel and the domed face) over the cap height the wordmark reports */
const WORD_RISE = 1.3;
/** the wordmark's letters built per frame while the loader covers the page (QA-42: spread the set-up over frames) */
const WORD_LETTERS_PER_FRAME = 2;

interface Pose {
  cam: THREE.Vector3;
  target: THREE.Vector3;
  obj: THREE.Vector3;
  /** where the hero's hold ends (the flight out starts here); the same as cam/target except for the story */
  camEnd: THREE.Vector3;
  targetEnd: THREE.Vector3;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 220);
  private post: Post | null = null;
  private env: THREE.WebGLRenderTarget | null = null;
  private bg = new Background();
  private dust: Dust;
  private word: Wordmark | null = null;
  private story: Story | null = null;
  private storyIdx = -1;
  /** the venue's door light (run 4); always in the scene so the light count, and every program, stays fixed */
  private doorLight = new THREE.PointLight(0xffe2b4, 0, 18, 2);
  private drawSize = new THREE.Vector2();
  private anchor = { x: 0, y: 0 };
  private rings: Rings | null = null;
  private occ: Occasions | null = null;
  /** the thread between the page's sections (B13), drawn once the journey has left the screen */
  private ribbon: Ribbon | null = null;
  private ribbonOnly = false;
  private pageY = 0;
  private heroes: (THREE.Object3D | null)[] = [];
  private poses: Pose[] = [];
  // run 3: a near-neutral key (a cream-coloured key turned ivory paper into tan card, QA-23), a cool rim, and a weak,
  // short-range light at the pointer (the old one, 2.5 at 14 units, blew letters out to white in the first flight)
  private key = new THREE.DirectionalLight(0xffffff, 2.4);
  private rim = new THREE.DirectionalLight(0xffffff, 1.1);
  private cursorLight = new THREE.PointLight(0xffffff, 0, 8, 2);
  private envTurn = 0;
  private governor: Governor;
  private opts: StageOptions;
  private high: boolean;
  private dpr: number;
  private dprMax: number;
  private w = 1;
  private h = 1;
  private ambient = 0;
  private heroWordScale = 0.86;
  /** the width seen at hero one's distance (scene units), for the word's fit inside its frame */
  private heroVisW = 1;
  private time = 0;
  private active = true;
  private lost = false;
  private losses = 0;
  private disposed = false;
  private tiltBlend = 0;
  // damped inputs
  private pnx = 0;
  private pny = 0;
  private glowX = 0.5;
  private glowY = 0.5;
  private glowK = 0;
  private hoverK = 0;
  // scratch
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private v4 = new THREE.Vector3();
  private dustColor = new THREE.Color();
  private bandColor = new THREE.Color();
  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private c1 = new THREE.Color();
  private worldCache = new Map<string, { center: THREE.Color; edge: THREE.Color; accent: THREE.Color; light: THREE.Color }>();
  private onLostEv: (e: Event) => void;
  private onRestoredEv: () => void;
  private stats = { tris: 0, calls: 0, maxTris: 0 };

  constructor(opts: StageOptions) {
    this.opts = opts;
    this.high = opts.tier === '3d-high';
    const dprCfg = config.stage.dprMax as Record<StageTier, number>;
    this.dprMax = Math.min(window.devicePixelRatio || 1, dprCfg[opts.tier] ?? 1.5);
    this.dpr = this.dprMax;
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: !this.high,
      // transparent where nothing is drawn: once the journey has left, the canvas draws only the thread between the
      // page's sections over the page's own colours (B13); the journey itself still renders opaque
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.setPixelRatio(this.dpr);
    // shader diagnostics cost a synchronous round trip per program at its first use (getProgramInfoLog and
    // LINK_STATUS): 409 ms for the scene's programs in a cold load (QA-42 trace). A shipped build does not report
    // shader errors this way; the scene's own checks (scene-check.mjs, the captures) catch a broken program.
    this.renderer.debug.checkShaderErrors = false;
    // count the whole frame (scene + post passes) for the triangle and draw-call budget
    this.renderer.info.autoReset = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    if (this.high && config.features.bloom) {
      const b = config.stage.bloom;
      this.post = new Post({
        samples: config.stage.msaaSamples,
        strength: b.strength,
        threshold: b.threshold,
        knee: b.knee,
        grain: config.features.grain ? config.stage.grain : 0,
        vignette: config.stage.vignette,
      });
    }
    const dustCount = (config.stage.dust as Record<StageTier, number>)[opts.tier] ?? 400;
    this.dust = new Dust(config.features.dust ? dustCount : 0);
    this.scene.add(this.bg.mesh, this.dust.points, this.camera, this.doorLight);
    this.camera.add(this.key, this.rim, this.cursorLight);
    this.key.position.set(-5, 6, 6);
    this.key.target.position.set(0, 0, -20);
    this.rim.position.set(4, 3, -16);
    this.rim.target.position.set(0, 0, -6);
    this.camera.add(this.key.target, this.rim.target);
    this.governor = new Governor((s) => this.onGovernor(s), this.high);
    this.onLostEv = (e: Event) => {
      e.preventDefault();
      this.losses++;
      this.lost = true;
      this.opts.onLost(true);
    };
    this.onRestoredEv = () => {
      this.lost = false;
      // the old studio environment belonged to the lost context: drop it without deleting (deleting its GL objects
      // in the new context only produces "object does not belong to this context" warnings), then rebuild it
      this.env = null;
      this.rebuildEnv();
      this.opts.onLost(false);
    };
    opts.canvas.addEventListener('webglcontextlost', this.onLostEv);
    opts.canvas.addEventListener('webglcontextrestored', this.onRestoredEv);
  }

  get lossCount() {
    return this.losses;
  }

  private rebuildEnv() {
    const t = getTheme();
    this.env?.dispose();
    this.env = buildStudioEnv(this.renderer, { floor: col(t.brand.wine) });
    this.scene.environment = this.env.texture;
    if (this.hdriTex) this.applyHdri();
  }

  // ---- hero one's keepsake cluster (real objects that move with the scroll; config.stage.cluster)
  private cluster: Cluster | null = null;
  private clusterCenter = new THREE.Vector3();
  private clusterFront = new THREE.Vector3();

  // ---- photographed studio light (config.stage.studio; ASSET-MANIFEST.md asset 1)
  private hdriTex: THREE.DataTexture | null = null;
  private envYaw = 0;
  private async loadHdri() {
    const s = config.stage.studio;
    if (!s.hdri || !(s.tiers as string[]).includes(this.opts.tier)) return;
    try {
      const tex = await loadStudioHdri(s.hdri);
      if (this.disposed) {
        tex.dispose();
        return;
      }
      this.hdriTex = tex;
      if (!this.lost) this.applyHdri();
    } catch {
      /* keep the procedural studio */
    }
  }
  private applyHdri() {
    if (!this.hdriTex) return;
    const s = config.stage.studio;
    const rt = prefilterHdri(this.renderer, this.hdriTex);
    const old = this.env;
    this.env = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = s.intensity;
    this.envYaw = s.yaw;
    old?.dispose();
    this.ribbon?.setEnvironment(rt.texture);
  }

  /** Builds lighting and all heroes, compiles shaders. Resolves when the scene can render its first frame. */
  async init(): Promise<void> {
    const t = getTheme();
    this.env = buildStudioEnv(this.renderer, { floor: col(t.brand.wine) });
    const lib: Lib = { env: this.env.texture, quality: this.high ? 'high' : 'low' };
    this.scene.environment = this.env.texture;
    void this.loadHdri();
    this.dustColor.copy(col(t.brand.dust));
    this.bandColor.copy(col(t.brand.goldHi));
    const colors = {
      gold: col(t.brand.gold),
      goldDeep: col(t.brand.goldDeep),
      goldHi: col(t.brand.goldHi),
      pearl: col(t.brand.pearl),
      rose: col(t.brand.rose),
      wine: col(t.brand.wine),
      secondary: col(t.brand.secondary),
      metalGold: col(t.brand.metalGold),
      metalRose: col(t.brand.metalRose),
      velvet: col(t.brand.velvet),
    };
    await nextFrame();
    const heroes = journey.heroes;
    const word = canBuild(this.opts.word) ? this.opts.word : '';
    for (let i = 0; i < heroes.length; i++) {
      const id = heroes[i];
      let obj: THREE.Object3D | null = null;
      if (id === 'name' && word) {
        this.word = new Wordmark(lib, { word, splitAt: this.opts.splitAt, width: 9.4, colors });
        obj = this.word.group;
        const cc = (config.stage.cluster as unknown as Record<string, ClusterCounts>)[this.opts.tier];
        if (config.features.heroCluster && cc) {
          this.cluster = new Cluster(lib, { metalGold: colors.metalGold, metalRose: colors.metalRose, pearl: colors.pearl, rose: colors.rose }, cc);
          this.scene.add(this.cluster.group);
        }
      } else if (id === 'invite') {
        const b = t.brand;
        const flowers = (config.story.flowers as Record<StageTier, { roses: number; leaves: number }>)[this.opts.tier] ?? { roses: 9, leaves: 56 };
        this.doorLight.color.copy(col(b.doorLight));
        this.story = new Story({
          lib,
          colors: {
            phone: { frame: col(b.phoneFrame), back: col(b.phoneBack) },
            figure: { skin: col(b.skin), silk: col(b.silk), silkSheen: col(b.silkSheen), hair: col(b.hair), gold: col(b.metalGold) },
            venue: {
              stone: col(b.stone),
              gold: col(b.metalGold),
              leaf: col(b.leaf),
              bloom: col(b.bloom),
              bloomDeep: col(b.bloomDeep),
              pearl: col(b.pearl),
              doorLight: col(b.doorLight),
            },
            // linear values; the brightest stays below the bloom threshold, so the ribbon is crisp, never a haze
            ribbon: { core: col(b.ribbon).lerp(WHITE, 0.45).multiplyScalar(1.6), edge: col(b.metalGold).multiplyScalar(0.95) },
            floor: col(t.worlds.invite.center).multiplyScalar(0.62),
          },
          bgUniforms: this.bg.u as unknown as Record<string, THREE.IUniform>,
          doorLight: this.doorLight,
          maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
          counts: flowers,
        });
        this.storyIdx = i;
        obj = this.story.group;
      } else if (id === 'rings') {
        const pc = (config.stage.pearls as Record<StageTier, number>)[this.opts.tier] ?? 40;
        this.rings = new Rings(lib, colors, pc);
        obj = this.rings.group;
      } else if (id === 'occasions') {
        const ids = OCCASIONS.map((o) => (occasionData.tokens as Record<string, string>)[o] as TokenId);
        // a theme built in colour pairs (its worlds carry `text` blocks) gives each keepsake its occasion's pair (L-34a)
        const worlds = t.worlds as Record<string, { center: string; accent: string; light: string; text?: unknown }>;
        const pairs = OCCASIONS.map((o): Pair | null => {
          const w = worlds[o];
          return w?.text ? { deep: col(w.center), bright: col(w.accent), light: col(w.light) } : null;
        });
        this.occ = new Occasions(lib, colors, ids, pairs);
        obj = this.occ.group;
      }
      this.heroes.push(obj);
      if (obj) this.scene.add(obj);
      this.poses.push({ cam: new THREE.Vector3(), target: new THREE.Vector3(), obj: new THREE.Vector3(), camEnd: new THREE.Vector3(), targetEnd: new THREE.Vector3() });
      await nextFrame();
    }
    // the opening needs the wordmark even if hero one is switched off
    if (!this.word && word) {
      this.word = new Wordmark(lib, { word, splitAt: this.opts.splitAt, width: 9.4, colors });
      this.scene.add(this.word.group);
    }
    // the letters are built a few per frame (QA-42: all thirteen at once held the main thread for 50 to 70 ms,
    // and the opening's counter froze while the loader covered the page)
    if (this.word) while (this.word.buildNext(WORD_LETTERS_PER_FRAME)) await nextFrame();
    this.layout();
    this.setSize(window.innerWidth, window.innerHeight);
    // the story's lazily built parts (figure, venue, transport) and its screen's WebGL copy are made now, behind the
    // opening, when the journey starts within reach of the story: built after the reveal they cost hero one's first
    // frames up to 150 ms (B15, 2026-11-18). The warm-up below then uploads their geometry and the copy's texture.
    const prebuilt = !!this.story && journey.mounted && this.storyIdx >= 0 && this.storyIdx < STORY_NEAR;
    if (prebuilt && this.story) {
      while (this.story.buildNext()) await nextFrame();
      await Promise.race([this.story.snapshotNow(), new Promise<void>((r) => window.setTimeout(r, SNAP_WAIT_MS))]);
      this.story.showBuilt(true);
    }
    // compile every program now, while the counter is still running — one slice at a time (QA-42)
    await this.warmUp(prebuilt);
    // the story's warm-up meshes have done their job (its lazily built parts reuse these compiled programs)
    this.story?.afterWarmup();
    // the DOM screen's paint scale at the start of its hold, so its GPU warm-up paints at that size (P2-01)
    if (this.story && !overlay.holdK) overlay.holdK = this.story.holdScreenScale(this.camera, this.w);
    // the thread between the page's sections (B13); the stage host measures it against the page
    if (config.ribbon.enabled) {
      const hex = (t.brand as Record<string, string>)[config.ribbon.colorKey] ?? t.brand.metalGold;
      const brand = (key: string) => col((t.brand as Record<string, string>)[key] ?? t.brand.gold);
      this.ribbon = new Ribbon(this.scene.environment, col(hex), brand);
      // its programs compile now, behind the opening, not when the thread first appears on the page
      this.ribbon.warm(this.renderer, this.post ? this.post.sceneRT : null);
    }
    this.update(0, performance.now());
  }

  /**
   * Compile the programs and upload the scene's textures one hero at a time, a frame apart (QA-42). Done in one go
   * this held the main thread for 200 to 700 ms while the GPU linked its shaders, and the opening's counter froze
   * (the cold-load stall under the counter). Each slice compiles the scene with the other heroes detached, so a
   * slice's wait covers its own programs only; the others link while the next slice is built.
   */
  private async warmUp(prebuilt: boolean): Promise<void> {
    for (const h of this.heroes) if (h) h.visible = true;
    if (this.word) this.word.group.visible = true;
    if (this.cluster) this.cluster.group.visible = true;
    // compile for the target the scene really renders into (the post target on 3d-high: linear, no tone mapping),
    // otherwise three builds a second program variant on first view and the first flight hitches
    const target = this.post ? this.post.sceneRT : null;
    const parts: THREE.Object3D[] = [];
    for (const o of [this.word?.group, ...this.heroes, this.cluster?.group]) if (o && !parts.includes(o)) parts.push(o);
    // warm-up: upload every texture and geometry now, behind the opening's black screen, so no hero hitches the first
    // time it comes into view (measured: up to 150 ms on 3d-low without this)
    const culled: [THREE.Object3D, boolean][] = [];
    this.scene.traverse((o) => {
      culled.push([o, o.frustumCulled]);
      o.frustumCulled = false;
    });
    const upload = (root: THREE.Object3D) => {
      root.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of list) for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) this.renderer.initTexture(v as THREE.Texture);
      });
    };
    try {
      // start every program's link at once and wait for readiness without blocking the thread (three's compileAsync
      // polls KHR_parallel_shader_compile), for the target the scene really renders into, so the links run in
      // parallel while the frames below are drawn
      this.renderer.setRenderTarget(target);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      // then render the scene one hero at a time, a frame apart: a frame's first-use wait covers its own programs
      // only, and the post pass's programs compile on the first slice instead of at the end of the set-up
      for (const part of parts) {
        // only this slice stays in the scene while it uploads and draws; the other heroes go back afterwards
        for (const other of parts) if (other !== part && other.parent === this.scene) this.scene.remove(other);
        if (part.parent !== this.scene) this.scene.add(part);
        const storySlice = !!this.story && part === this.story.group && prebuilt;
        if (storySlice) this.story!.showBuilt(true);
        upload(part);
        if (this.post) this.post.render(this.renderer, this.scene, this.camera, this.time);
        else this.renderer.render(this.scene, this.camera);
        if (storySlice) this.story!.showBuilt(false);
        await nextFrame();
      }
    } finally {
      for (const p of parts) if (p.parent !== this.scene) this.scene.add(p);
      for (const [o, f] of culled) o.frustumCulled = f;
    }
  }

  /** measure the thread against the page's sections; false when this page has none of them */
  measureRibbon(w: number, h: number): boolean {
    return this.ribbon ? this.ribbon.measure(w, h) : false;
  }

  /** whether the thread is on screen at document scroll `y` */
  ribbonInView(y: number): boolean {
    return !!this.ribbon && this.ribbon.inView(y);
  }

  /** draw only the thread (the journey has left the screen) at document scroll `y` */
  setRibbonOnly(on: boolean, y: number) {
    // the frame-time governor measures the scene's load, the journey's or the thread's; when the journey (the heavier
    // of the two) comes back it skips the first frames and its headroom starts afresh, while time over budget counts on
    if (this.ribbonOnly && !on) this.governor.pause();
    this.ribbonOnly = on;
    this.pageY = y;
  }

  /** the language changed: the WebGL copy of the story phone's screen is drawn again */
  refreshScreen() {
    this.story?.refreshScreen();
  }

  private layout() {
    const portrait = this.w / this.h < 0.9;
    const k = portrait ? 1.55 : this.w / this.h < 1.3 ? 1.2 : 1;
    // the word must fit narrow screens: opening at distance 14, hero at 14 * k (tan 16 deg = 0.287)
    const aspect = this.w / this.h;
    const WORD = HERO_WORD;
    if (this.word) this.word.fit = Math.min(1, (2 * 14 * 0.287 * aspect * 0.86) / WORD);
    this.heroWordScale = 0.86 * Math.min(1, (2 * 14 * k * 0.287 * aspect * 0.9) / (WORD * 0.86));
    this.heroVisW = 2 * 14 * k * 0.287 * aspect;
    journey.heroes.forEach((id, i) => {
      const z = stationZ(i);
      const p = this.poses[i]!;
      if (id === 'name') {
        p.obj.set(0, portrait ? 1.1 : 0.62, z);
        p.cam.set(0, 0, z + 14 * k);
        p.target.set(0, portrait ? 0.6 : 0.25, z);
      } else if (id === 'invite' && this.story) {
        // the story drives its own camera through the hold; the flights meet it at its first and last pose
        this.story.group.position.set(0, 0, z);
        this.story.layout(this.w / this.h);
        this.story.startPose(p.cam, p.target);
        this.story.endPose(p.camEnd, p.targetEnd);
        p.obj.copy(p.target);
        return;
      } else if (id === 'rings') {
        p.obj.set(portrait ? 0 : -3.25, portrait ? 1.6 : 0.2, z);
        p.cam.set(portrait ? 0 : -0.3, 0.15, z + 12.5 * k);
        p.target.set(portrait ? 0 : -1.15, portrait ? 0.5 : 0.1, z);
      } else {
        // the focal keepsake sits in the free upper half; the words own the lower part of the frame. Its bounds stay
        // clear of the words (scene-check D01, 2026-12-07): the ring box, the heart and the sparkle reached the words
        // block at the bottom right, the balloon's string the title at the bottom left. So on landscape screens it
        // sits a little higher than the middle and left of centre, further left as the screen gets less wide (the
        // words block starts at about 60 % of a 1024 px screen, at 62 % of a 1280 px one). On short landscape screens
        // (as the CSS media query: landscape, at most 500 px tall) the words take the right half, so the keepsakes
        // move into the left half
        const short = !portrait && this.h <= 500;
        const left = 0.07 + Math.min(0.1, Math.max(0, (1.6 - aspect) * 0.25));
        p.obj.set(portrait ? 0 : short ? -0.24 * this.heroVisW : -left * this.heroVisW, portrait ? 2.15 : short ? 0.5 : 1.42, z);
        // on portrait screens the words stack under the keepsakes: the tall ones (the rose's stem, the balloon's
        // ribbon) reached the words, so the keepsakes are set a little smaller there; on short landscape screens too,
        // where the arc of small keepsakes reached the words' column
        this.occ?.group.scale.setScalar(portrait || short ? 0.82 : 1);
        p.cam.set(0, 1.7, z + 14 * k);
        p.target.set(0, portrait ? 0.5 : 0.25, z);
      }
      p.camEnd.copy(p.cam);
      p.targetEnd.copy(p.target);
    });
  }

  /**
   * For the QA scripts (`__ihMeasure.stage()`, src/app/measure.ts): the materials in the scene (A04: metals without
   * emissive light, reflections from the environment), how the wordmark is built (A07) and where each hero's object
   * lies on screen, as the projected corners of its bounding box (D01, D04: objects against the copy). Read only.
   */
  inspect() {
    const mats: { type: string; metalness: number | null; roughness: number | null; emissive: string | null; emissiveIntensity: number | null; envMapIntensity: number | null }[] = [];
    const seen = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const s = m as THREE.MeshStandardMaterial;
        mats.push({
          type: m.type,
          metalness: typeof s.metalness === 'number' ? s.metalness : null,
          roughness: typeof s.roughness === 'number' ? s.roughness : null,
          emissive: s.emissive ? s.emissive.getHexString() : null,
          emissiveIntensity: typeof s.emissiveIntensity === 'number' ? s.emissiveIntensity : null,
          envMapIntensity: typeof s.envMapIntensity === 'number' ? s.envMapIntensity : null,
        });
      }
    });
    const cv = this.renderer.domElement.getBoundingClientRect();
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    this.camera.updateMatrixWorld();
    const rect = (o: THREE.Object3D) => {
      o.updateMatrixWorld(true);
      box.setFromObject(o);
      if (box.isEmpty()) return null;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      let behind = 0;
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(this.camera);
        if (p.z > 1) behind++;
        const x = cv.left + ((p.x + 1) / 2) * cv.width;
        const y = cv.top + ((1 - p.y) / 2) * cv.height;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
      return { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), behind };
    };
    // a hero's own objects: the visible children of its group, going down through groups that hold only one child
    const partsOf = (h: THREE.Object3D) => {
      let g = h;
      for (let d = 0; d < 4; d++) {
        const vis = g.children.filter((c) => c.visible);
        if (vis.length !== 1) break;
        g = vis[0]!;
      }
      return g.children.filter((c) => c.visible).map((c) => ({ name: c.name || c.type, rect: rect(c) }));
    };
    return {
      quality: this.high ? 'high' : 'low',
      dpr: this.dpr,
      camera: this.camera.position.toArray().map((v) => Math.round(v * 100) / 100),
      environment: !!this.scene.environment,
      lost: this.lost,
      materials: mats,
      word: this.word ? { ...this.word.meta } : null,
      // each hero's own objects (its group's visible children), so a test can use their bounds and not the group's
      heroes: this.heroes.map((h) =>
        h
          ? {
              visible: h.visible,
              rect: h.visible ? rect(h) : null,
              parts: h.visible ? partsOf(h) : [],
            }
          : null,
      ),
    };
  }

  setSize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.post?.setSize(Math.round(this.w * this.dpr), Math.round(this.h * this.dpr));
    this.bg.u.aspect.value = this.w / this.h;
    this.dust.u.pixelRatio.value = this.dpr;
    this.dust.u.scale.value = this.h / 40;
    if (this.poses.length) this.layout();
  }

  setActive(a: boolean) {
    if (a === this.active) return;
    this.active = a;
    // back on screen: the gap and the first frames are not counted, the evidence gathered before is kept (C05)
    if (a) this.governor.pause();
  }

  /** set by the QA scripts (`__ihMeasure.bloom`): the bloom stays as they set it, whatever the governor would do */
  private qaBloomHeld = false;

  /**
   * For the QA scripts (A06: bloom only on true highlights): switch the bloom pass on or off and hold it there, so the
   * same frame can be captured with and without it. Returns false on a tier without the post pass.
   */
  qaBloom(on: boolean): boolean {
    if (!this.post) return false;
    this.post.bloom = on;
    this.qaBloomHeld = true;
    return true;
  }

  private onGovernor(s: GovernorStep): boolean {
    if (this.qaBloomHeld && (s === 'post-off' || s === 'post-on')) return false;
    if (s === 'post-off') {
      if (!this.post || !this.post.bloom) return false;
      this.post.bloom = false;
      this.opts.onGovernorStep(s);
      return true;
    }
    if (s === 'post-on') {
      if (!this.post || this.post.bloom) return false;
      this.post.bloom = true;
      this.opts.onGovernorStep(s);
      return true;
    }
    if (s === 'dpr-down') {
      if (this.dpr <= 1.001) return false;
      this.dpr = Math.max(1, this.dpr - 0.25);
      this.setSize(this.w, this.h);
      this.opts.onGovernorStep(s);
      return true;
    }
    if (s === 'dpr-up') {
      if (this.dpr >= this.dprMax) return false;
      this.dpr = Math.min(this.dprMax, this.dpr + 0.25);
      this.setSize(this.w, this.h);
      this.opts.onGovernorStep(s);
      return true;
    }
    if (s === 'halve-instances') {
      this.dust.setCount(Math.floor(this.dust.total / 2));
      this.rings?.setPearlCount(Math.floor(((config.stage.pearls as Record<StageTier, number>)[this.opts.tier] ?? 40) / 2));
      this.opts.onGovernorStep(s);
      return true;
    }
    this.opts.onGovernorStep(s);
    return true;
  }

  private world(id: string) {
    let w = this.worldCache.get(id);
    if (!w) {
      const t = getTheme().worlds[id as WorldId] ?? getTheme().worlds.name;
      w = { center: col(t.center), edge: col(t.edge), accent: col(t.accent), light: col(t.light) };
      this.worldCache.set(id, w);
    }
    return w;
  }

  /** camera pose along the journey (or the opening) into camPos / camTarget */
  private cameraPose(push: number) {
    const n = this.poses.length;
    if (!n) return;
    if (journey.opening || opening.phase !== 'done') {
      const p0 = this.poses[0]!;
      const e = ease.inOutCubic(push);
      this.camPos.set(p0.cam.x * e, p0.cam.y * e, 14 + (p0.cam.z - 14) * e);
      this.camTarget.set(p0.target.x * e, p0.target.y * e, p0.target.z * smoothstep(0.1, 0.9, push));
      return;
    }
    const c = Math.max(0, Math.min(n - 1, journey.cam));
    const i = Math.min(Math.floor(c), n - 1);
    const f = c - i;
    const a = this.poses[i]!;
    // hero one in its frame (L-36): the camera sinks as the frame rises with the page, so the scene inside the frame
    // moves with it; the flight to hero two leaves from the lowest point
    const framed = journey.framed && journey.heroes[0] === 'name';
    if (framed) {
      const p0 = this.poses[0]!;
      const s0 = journey.segs[0];
      const dMax = this.heroDescent(s0 ? s0.b - s0.a : 0);
      p0.camEnd.copy(p0.cam);
      p0.camEnd.y -= dMax;
      p0.targetEnd.copy(p0.target);
      p0.targetEnd.y -= dMax;
    }
    if (f <= 0 || i >= n - 1) {
      if (i === this.storyIdx && this.story) {
        // the invitation story: one continuous camera move through its six beats
        this.story.camera(journey.u[i] ?? 0, this.camPos, this.camTarget);
      } else {
        this.camPos.copy(a.cam);
        this.camTarget.copy(a.target);
        if (framed && i === 0) {
          const d = this.heroDescent(journey.heroShift);
          this.camPos.y -= d;
          this.camTarget.y -= d;
        }
      }
    } else if (i === this.storyIdx && this.story) {
      // out of the story: a glide that bends onto the venue door's axis and passes through the doorway (the usual
      // arc would cross the arch), still looking at the door until it has been passed, then toward the next hero
      const b = this.poses[i + 1]!;
      this.story.exitControl(this.v1);
      const it = 1 - f;
      this.camPos.set(
        it * it * a.camEnd.x + 2 * it * f * this.v1.x + f * f * b.cam.x,
        it * it * a.camEnd.y + 2 * it * f * this.v1.y + f * f * b.cam.y,
        it * it * a.camEnd.z + 2 * it * f * this.v1.z + f * f * b.cam.z,
      );
      this.story.doorWorld(this.v2);
      this.camTarget.copy(a.targetEnd).lerp(this.v2, smoothstep(0.0, 0.42, f)).lerp(b.target, smoothstep(0.62, 0.96, f));
    } else {
      const b = this.poses[i + 1]!;
      // quadratic arc: rise over the departing composition, sway to the side, descend into the next
      const side = i % 2 === 0 ? 1 : -1;
      this.v1.copy(a.camEnd).lerp(b.cam, 0.5);
      this.v1.y += 2.6;
      this.v1.x += side * 1.8;
      const it = 1 - f;
      this.camPos.set(
        it * it * a.camEnd.x + 2 * it * f * this.v1.x + f * f * b.cam.x,
        it * it * a.camEnd.y + 2 * it * f * this.v1.y + f * f * b.cam.y,
        it * it * a.camEnd.z + 2 * it * f * this.v1.z + f * f * b.cam.z,
      );
      const lt = smoothstep(0.12, 0.88, f);
      this.camTarget.copy(a.targetEnd).lerp(b.target, lt);
    }
    // gentle push-in while a hero holds (not in the story, which moves its own camera); at the end the view drifts
    // down so the composition rises faster than the page
    const hold = journey.u[journey.hero] ?? 0;
    // no push-in for the story (it moves its own camera) or for hero one in its frame (its camera sinks instead)
    const pushK = journey.hero === this.storyIdx || (framed && journey.hero === 0) ? 0 : 1;
    this.camPos.z -= 0.9 * pushK * ease.inOutSine(clamp01(hold)) * (journey.flight > 0 ? 1 - journey.flight : 1);
    const away = journey.exit + Math.max(0, -journey.offsetY / journey.vh) * 2.2;
    this.camPos.y -= away * 1.4;
    this.camTarget.y -= away * 1.1;
  }

  /** world units the camera sinks for `px` of hero one's movement, so the name moves with its frame (L-36) */
  private heroDescent(px: number): number {
    const p0 = this.poses[0];
    if (!p0 || px <= 0) return 0;
    const dist = Math.max(1, p0.cam.z - p0.obj.z);
    const perUnit = this.h / 2 / (dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    return px / perUnit;
  }
  private viewShifted = false;

  update(dt: number, now: number) {
    if (this.disposed) return;
    this.time += dt;
    if (!motion.paused) this.ambient += dt;
    const amb = this.ambient;

    // damped pointer (attraction, tilt and light only); rates from config, tuned to the reference's slow,
    // weighty response to the pointer (motion-audit.md row 33)
    const pk = damp(config.stage.pointer.tiltLambda, dt);
    const tx = pointer.inside && pointer.fine ? pointer.nx : 0;
    const ty = pointer.inside && pointer.fine ? pointer.ny : 0;
    this.pnx += (tx - this.pnx) * pk;
    this.pny += (ty - this.pny) * pk;
    const gk = damp(config.stage.pointer.glowLambda, dt);
    this.glowX += ((pointer.inside ? pointer.x / this.w : 0.5) - this.glowX) * gk;
    this.glowY += ((pointer.inside ? 1 - pointer.y / this.h : 0.5) - this.glowY) * gk;

    // the thread between the page's sections follows the page every frame, shown or not, so it is drawn as far as it
    // should be when it comes into view (B13)
    this.ribbon?.track(dt, this.pageY);
    // only the thread: a transparent canvas with the thread on it
    if (this.ribbonOnly && this.ribbon) {
      if (!this.active || this.lost) return;
      this.ribbon.setEnvRotation(-this.pny * 0.16, this.pnx * 0.42 + this.envYaw);
      // 3d-high's canvas has no antialiasing of its own: the thread goes through the post pass's multisampled target
      this.ribbon.render(this.renderer, this.pageY, this.post ? this.post.sceneRT : null);
      // the thread is drawn by the same scene the governor watches (spec §4, and §7: one canvas, the governor applies
      // to the combined scene); without these samples a weak device left the journey before its second step and kept
      // 3d-low for a whole 20 s scroll at 6x CPU (register C05, 2026-12-07)
      this.governor.sample(now);
      return;
    }

    const inOpening = opening.phase !== 'done';
    const push = inOpening ? openingPush() : 1;
    if (!inOpening) this.tiltBlend = Math.min(1, this.tiltBlend + dt / 0.8);
    const tiltX = -this.pny * 0.07 * (inOpening ? 1 : this.tiltBlend);
    const tiltY = this.pnx * 0.075 * (inOpening ? 1 : this.tiltBlend);

    this.cameraPose(push);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    // a little roll through the flights (not through the venue door)
    if (!inOpening && journey.flight > 0 && journey.hero !== this.storyIdx) this.camera.rotateZ(Math.sin(Math.PI * journey.flight) * 0.05 * (journey.hero % 2 ? -1 : 1));
    this.camera.updateMatrixWorld();
    // hero one in its frame (L-36): its scene is centred in the frame, which sits lower than the screen's middle; the
    // offset grows in as the opening settles into the frame and goes while the flight to hero two leaves
    let shift = 0;
    if (journey.framed && journey.frame.h > 0) {
      const rest = journey.frame.y + journey.frame.h / 2 - this.h / 2;
      const settle = inOpening ? smoothstep(opening.endAt - HF.settleSec, opening.endAt, opening.t) : 1;
      const out = journey.hero > 0 || journey.exit > 0 ? 0 : 1 - smoothstep(0, 0.6, journey.flight);
      shift = rest * settle * out;
    }
    if (Math.abs(shift) > 0.25) {
      this.camera.setViewOffset(this.w, this.h, 0, -shift, this.w, this.h);
      this.viewShifted = true;
    } else if (this.viewShifted) {
      this.camera.clearViewOffset();
      this.viewShifted = false;
    }

    // heroes
    const cam = inOpening ? 0 : journey.cam;
    const n = this.heroes.length;
    // the story's figure, venue and transport exist only while the journey is within one hero of it; nothing is
    // built or drawn for it during the opening's beat (the first load builds them before the beat, in init)
    if (this.story && !inOpening) {
      const dist = Math.abs(cam - this.storyIdx);
      this.story.near(journey.mounted && dist < STORY_NEAR, !journey.mounted || dist > STORY_FAR);
    }
    for (let i = 0; i < n; i++) {
      const obj = this.heroes[i];
      if (!obj) continue;
      // only the hero in view and its neighbour during a flight are drawn; the opening shows the name alone
      const vis = inOpening ? false : Math.abs(cam - i) < 0.999;
      obj.visible = vis;
      if (!vis) {
        if (i === this.storyIdx) {
          hideOverlay();
          this.doorLight.intensity = 0;
        }
        continue;
      }
      const p = this.poses[i]!;
      const fIn = i === 0 ? 1 : clamp01(cam - (i - 1));
      const fOut = clamp01(cam - i);
      const u = journey.u[i] ?? 0;
      const id = journey.heroes[i];
      if (id === 'invite' && this.story) {
        this.renderer.getDrawingBufferSize(this.drawSize);
        this.story.update(u, fIn, fOut, amb, this.camera, this.w, this.h, vis && this.active && !this.lost, this.drawSize);
        // the wipe into the next hero opens out of the venue door
        if ((u > 0.9 || fOut > 0) && this.story.doorScreen(this.camera, this.w, this.h, this.anchor)) {
          wipeAnchor.hero = i;
          wipeAnchor.x = this.anchor.x;
          wipeAnchor.y = this.anchor.y;
          wipeAnchor.t = performance.now();
        }
      } else if (id === 'rings' && this.rings) {
        this.rings.tiltX = tiltX;
        this.rings.tiltY = tiltY;
        this.rings.pose(u, fIn, fOut, amb, dt);
        obj.position.add(p.obj);
      } else if (id === 'occasions' && this.occ) {
        this.occ.tiltX = tiltX * 0.6;
        this.occ.tiltY = tiltY * 0.6;
        this.occ.pose(journey.occ, fIn, journey.exit, amb);
        obj.position.add(p.obj);
      }
    }
    if (this.word) {
      const w = this.word;
      const wi = journey.heroes.indexOf('name');
      const vis = inOpening || (wi >= 0 && Math.abs(cam - wi) < 0.999);
      w.group.visible = vis;
      // in its inset frame (L-36) the word takes at most `wordFill` of the frame's width: fitted to the whole screen it
      // was cut by the frame at 768 x 1024 and 320 x 568 (the audit's A2-02, 2026-12-03)
      let scale = this.heroWordScale;
      if (journey.framed && journey.frame.w > 0 && this.w > 0) {
        const share = (scale * HERO_WORD) / this.heroVisW;
        const limit = HF.wordFill * (journey.frame.w / this.w);
        if (share > limit) scale *= limit / share;
        // and at most `wordHeightFill` of the frame's height (letters with their rise and bevel): on a phone turned
        // sideways the frame is short and the letters were cut at its top and bottom (2026-12-03)
        if (journey.frame.h > 0 && this.h > 0) {
          const visH = (this.heroVisW * this.h) / this.w;
          const hShare = (scale * w.height * WORD_RISE) / visH;
          const hLimit = HF.wordHeightFill * (journey.frame.h / this.h);
          if (hShare > hLimit) scale *= hLimit / hShare;
        }
      }
      if (vis) {
        w.tiltX = tiltX;
        w.tiltY = tiltY;
        const hp = this.poses[Math.max(0, wi)]!;
        if (inOpening) w.poseOpening(opening.t, opening.lockAt, push, amb, hp.obj.y, scale, hp.obj.z);
        else w.poseHero(journey.u[wi] ?? 0, clamp01(cam - wi), amb, hp.obj.y, scale, hp.obj.z);
      }
      if (this.cluster) {
        const cv = vis && !inOpening;
        this.cluster.group.visible = cv;
        if (cv) {
          const hp = this.poses[Math.max(0, wi)]!;
          this.clusterCenter.set(0, hp.obj.y, hp.obj.z);
          // a point just ahead of the camera: through the flight the cluster swirls there, beside the camera path
          this.camera.getWorldDirection(this.clusterFront);
          this.clusterFront.multiplyScalar(9).add(this.camera.position);
          this.cluster.pose(journey.u[wi] ?? 0, clamp01(cam - wi), amb, dt, this.clusterCenter, this.clusterFront, scale, this.pnx, this.pny, scrollState.velocity, this.time);
        }
      }
    }

    // colour worlds and the wipe
    let fromId: string;
    let toId: string;
    let wipe: number;
    let ox: number;
    let oy: number;
    if (inOpening) {
      fromId = 'opening';
      toId = journey.mounted ? (journey.heroes[0] ?? 'name') : 'opening';
      wipe = smoothstep(0.35, 0.95, push);
      // the new world opens through the gap in the parting word (between its two words)
      ox = 0.5;
      oy = 0.5;
      if (this.word) {
        this.word.gapWorld(this.v4).project(this.camera);
        ox = Math.min(0.9, Math.max(0.1, this.v4.x * 0.5 + 0.5));
        oy = Math.min(0.9, Math.max(0.1, this.v4.y * 0.5 + 0.5));
      }
    } else {
      fromId = journey.worldFrom;
      toId = journey.worldTo;
      wipe = journey.wipe;
      ox = journey.originX / this.w;
      oy = 1 - journey.originY / this.h;
    }
    const wf = this.world(fromId);
    const wt = this.world(toId);
    const u = this.bg.u;
    u.fromC.value.copy(wf.center);
    u.fromE.value.copy(wf.edge);
    u.toC.value.copy(wt.center);
    u.toE.value.copy(wt.edge);
    u.ring.value.copy(this.bandColor);
    u.wipe.value = wipe;
    u.origin.value.set(ox, oy);
    u.time.value = amb;
    // the pointer draws the world's own pool of light toward itself (run 3: no additive yellow glow, QA-02)
    this.hitTest();
    this.hoverK += ((stageHover.label ? 1 : 0) - this.hoverK) * damp(6, dt);
    this.glowK += ((!inOpening && pointer.inside && pointer.fine ? 1 : 0) - this.glowK) * damp(2.5, dt);
    u.glow.value = this.glowK * (1 + 0.25 * this.hoverK);
    u.glowPos.value.set(this.glowX, this.glowY);

    // the pointer turns the studio a little, so its strip lights rake across the metal; in the opening the studio
    // also turns once through the light sweep, so a real highlight travels across the letters (not an emissive wash)
    const sweepTurn = inOpening && this.word ? this.word.sweepTurn : 0;
    this.envTurn += (sweepTurn - this.envTurn) * (inOpening ? 1 : damp(3, dt));
    this.scene.environmentRotation.set(-this.pny * 0.16, this.pnx * 0.42 + this.envTurn + this.envYaw, 0);
    // the key follows the world only faintly (mostly neutral white), so paper stays ivory and metal keeps its colour
    this.c1.copy(wf.light).lerp(wt.light, wipe).lerp(WHITE, 0.8);
    this.key.color.copy(this.c1);
    this.rim.color.set(0xe4ebff);
    this.cursorLight.color.copy(this.c1);
    const focus = this.v2.copy(this.camTarget);
    const dist = this.camera.position.distanceTo(focus);
    this.v3.set(this.pnx, this.pny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    this.cursorLight.position.set(0, 0, 0);
    const lp = this.v1.copy(this.camera.position).addScaledVector(this.v3, Math.max(2, dist - 5));
    this.camera.worldToLocal(lp);
    this.cursorLight.position.copy(lp);
    // the cursor light only exists while a fine pointer is over the page (no stray hot spot otherwise)
    this.cursorLight.intensity = pointer.inside && pointer.fine ? 0.6 * (inOpening ? smoothstep(0, 1, opening.t / opening.lockAt) : 1) : 0;

    // dust: converges around the current composition
    const d = this.dust.u;
    d.time.value = amb;
    const ci = Math.min(n - 1, Math.max(0, Math.round(cam)));
    const pc = this.poses[ci];
    if (inOpening) {
      d.attract.value.set(0, 0, push > 0.5 ? (this.poses[0]?.obj.z ?? -12) : 0);
      d.attractR.value = 5.2;
      d.converge.value = 0.15 + 0.55 * smoothstep(0.3, 1, opening.t / opening.lockAt);
    } else if (pc) {
      this.v1.copy(this.poses[Math.floor(cam)]?.obj ?? pc.obj);
      if (cam % 1 > 0 && this.poses[Math.floor(cam) + 1]) this.v1.lerp(this.poses[Math.floor(cam) + 1]!.obj, cam % 1);
      // in the story the dust gathers round the phone, then along her path
      if (this.story && ci === this.storyIdx && journey.flight === 0) this.story.focus(journey.u[ci] ?? 0, this.v1);
      d.attract.value.copy(this.v1);
      const id = journey.heroes[ci];
      d.attractR.value = id === 'name' ? 5.4 : id === 'occasions' ? 4.4 : id === 'invite' ? 6 : 3.4;
      const hold = journey.u[ci] ?? 0;
      d.converge.value = journey.flight > 0 ? 0.3 * (1 - Math.sin(Math.PI * journey.flight)) : 0.45 + 0.35 * smoothstep(0, 1, hold);
    }
    // fine and quiet: the dust is a texture of the air around the object, not a field of bright dots (QA-37); in the
    // story's close-up beats it all but stops (motes next to the lens would read as blur)
    d.color.value.copy(this.dustColor).multiplyScalar(0.7);
    d.pointer.value.copy(this.camera.position).addScaledVector(this.v3, Math.max(2, dist - 1));
    d.pointerK.value = pointer.inside && pointer.fine ? 1 : 0;
    let dustK = 1;
    if (this.story && !inOpening) {
      const sd = Math.abs(cam - this.storyIdx);
      if (sd < 1) dustK = 1 - (1 - this.story.dustLevel(journey.u[this.storyIdx] ?? 0)) * (1 - sd);
    }
    d.opacity.value = inOpening ? 0.4 + 0.25 * smoothstep(0.3, 1, push) : 0.6 * dustK;

    // render
    if (!this.active || this.lost) return;
    this.renderer.info.reset();
    if (this.post) {
      this.post.render(this.renderer, this.scene, this.camera, this.time);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
    const info = this.renderer.info.render;
    // the post passes add 2 triangles each; report the scene's own load
    const passes = this.post ? (this.post.bloom ? 8 : 1) : 0;
    this.stats.tris = info.triangles - passes * 2;
    this.stats.calls = info.calls;
    this.stats.maxTris = Math.max(this.stats.maxTris, this.stats.tris);
    this.governor.sample(now);
  }

  /** which hero object is under the pointer (screen-space circles; cheap, no raycast) */
  private hitTest() {
    stageHover.label = '';
    if (!pointer.inside || !pointer.fine || opening.phase !== 'done' || journey.coverage < 0.5) return;
    const id = journey.heroes[Math.round(journey.cam)];
    const i = Math.round(journey.cam);
    if (Math.abs(journey.cam - i) > 0.2) return;
    let obj: THREE.Object3D | null = null;
    let r = 2.4;
    let label: StageHover['label'] = '';
    if (id === 'occasions' && this.occ) {
      this.occ.frontPosition(journey.occ, this.v1);
      r = 1.0;
      label = 'explore';
    } else if (id === 'rings' && this.rings) {
      obj = this.rings.group;
      r = 2.3;
      label = 'explore';
    } else return;
    if (obj) obj.getWorldPosition(this.v1);
    const center = this.v1;
    this.v2.copy(center).project(this.camera);
    const sx = (this.v2.x * 0.5 + 0.5) * this.w;
    const sy = (-this.v2.y * 0.5 + 0.5) * this.h;
    // radius in pixels: project a point r units to the side
    this.v4.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.v4.multiplyScalar(r).add(center).project(this.camera);
    const rp = Math.abs((this.v4.x * 0.5 + 0.5) * this.w - sx);
    const dx = pointer.x - sx;
    const dy = pointer.y - sy;
    if (dx * dx + dy * dy < rp * rp) stageHover.label = label;
  }

  getStats() {
    const g = this.governor.last5;
    return {
      triangles: this.stats.tris,
      maxTriangles: this.stats.maxTris,
      calls: this.stats.calls,
      dpr: this.dpr,
      bloom: !!this.post?.bloom,
      gov: `p90 ${g.p90.toFixed(1)} late ${(g.late * 100).toFixed(0)}% over ${g.over} n ${g.n}`,
    };
  }

  dispose() {
    this.disposed = true;
    this.opts.canvas.removeEventListener('webglcontextlost', this.onLostEv);
    this.opts.canvas.removeEventListener('webglcontextrestored', this.onRestoredEv);
    this.word?.dispose();
    this.cluster?.dispose();
    this.story?.dispose();
    this.rings?.dispose();
    this.occ?.dispose();
    this.ribbon?.dispose();
    this.dust.dispose();
    this.bg.dispose();
    this.post?.dispose();
    this.env?.dispose();
    this.hdriTex?.dispose();
    this.renderer.dispose();
    stageHover.label = '';
  }
}

function nextFrame(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

export { range };
