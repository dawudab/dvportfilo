/**
 * Scene controller: maps the current route (and, on /tour/, the scroll
 * position) to a scene state, animates between states, and draws frames
 * only when something changes or an orbit is moving.
 *
 * Routes are the source of truth. This only reflects where the visitor is.
 */
import type { gsap as GSAP } from "gsap";
import type { ScrollTrigger as ST } from "gsap/ScrollTrigger";
import { FlightRenderer, layoutFor, lerpState, type SceneKind, type SceneState, type Viewport } from "./flight";
import { ARRIVE_FLAG, getMotion, registerBlackHole, subscribeMotion } from "./bus";

type Gsap = typeof GSAP;
type ScrollTriggerT = typeof ST;

/** Size of one art pixel in CSS px. Whole numbers only, to keep edges crisp. */
export function pixelScale(width: number) {
  return width >= 1024 ? 3 : 2;
}

interface TourStop {
  el: HTMLElement;
  scene: SceneKind;
  key: string;
  center: number;
  state: SceneState;
}

const smoothstep = (t: number) => t * t * (3 - 2 * t);

export class SceneController {
  private renderer: FlightRenderer;
  private vp!: Viewport;
  private scale = 2;
  private state!: SceneState;
  private kind: SceneKind | "tour" = "index";
  private cam = { x: 0, y: 0 };
  private camTo?: { x: (v: number) => void; y: (v: number) => void };
  private raf = 0;
  private dirty = false;
  private lastDraw = 0;
  private drawCosts: number[] = [];
  private tour: TourStop[] = [];
  private tourTrigger?: ST;
  private tourProxy = { f: 0 };
  private tourIndex = -1;
  /** When the tour was set up: jumps right after load (e.g. to a #stop) land without flying. */
  private tourStart = 0;
  private finale = false;
  private cleanups: (() => void)[] = [];
  private resizeTimer?: number;
  private lastSize = { w: 0, h: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    private gsap: Gsap,
    private ScrollTrigger: ScrollTriggerT,
  ) {
    this.renderer = new FlightRenderer(canvas);
    this.camTo = {
      x: gsap.quickTo(this.cam, "x", { duration: 1.2, ease: "power3.out", onUpdate: () => this.request() }),
      y: gsap.quickTo(this.cam, "y", { duration: 1.2, ease: "power3.out", onUpdate: () => this.request() }),
    };

    const onResize = () => {
      const w = document.documentElement.clientWidth;
      // Ignore small height changes from mobile browser bars.
      if (w === this.lastSize.w && Math.abs(window.innerHeight - this.lastSize.h) < 120) return;
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.relayout(), 150);
    };
    const onPointer = (e: PointerEvent) => {
      if (!this.motionOn() || (this.kind !== "home" && this.kind !== "tour")) return;
      this.camTo?.x(((e.clientX / window.innerWidth) - 0.5) * -6);
      this.camTo?.y(((e.clientY / window.innerHeight) - 0.5) * -4);
    };
    const onVisible = () => {
      if (!document.hidden) this.request();
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisible);
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      window.addEventListener("pointermove", onPointer, { passive: true });
    }
    const unMotion = subscribeMotion(() => this.onMotionChange());
    registerBlackHole(() => this.playBlackHole());
    this.cleanups.push(
      () => window.removeEventListener("resize", onResize),
      () => window.removeEventListener("pointermove", onPointer),
      () => document.removeEventListener("visibilitychange", onVisible),
      unMotion,
      () => registerBlackHole(null),
    );
  }

  private motionOn() {
    return getMotion() === "on";
  }

  // ---------- measuring ----------

  private measure(): Viewport {
    const cssW = document.documentElement.clientWidth;
    const cssH = window.innerHeight;
    this.lastSize = { w: cssW, h: cssH };
    const s = pixelScale(cssW);
    this.scale = s;
    const W = Math.ceil(cssW / s);
    const H = Math.ceil(cssH / s);
    const header = (document.querySelector("header")?.getBoundingClientRect().height ?? 0) / s;
    const el = document.querySelector<HTMLElement>("[data-scene-window]");
    let win = { x: 0, y: header, w: W, h: H - header };
    if (this.readKind() === "tour") {
      win = { x: 0, y: header, w: W, h: (H - header) * 0.62 };
    } else if (el) {
      const r = el.getBoundingClientRect();
      win = { x: r.left / s, y: (r.top + window.scrollY) / s, w: r.width / s, h: r.height / s };
    }
    return { W, H, win, compact: cssW < 768 };
  }

  private readKind(): SceneKind | "tour" {
    const raw = document.querySelector<HTMLElement>("[data-scene]")?.dataset.scene ?? "index";
    const head = raw.split(":")[0];
    const known = ["home", "planet", "project", "sun", "index", "blackhole", "tour"];
    return (known.includes(head) ? head : "index") as SceneKind | "tour";
  }

  private applyViewport() {
    this.vp = this.measure();
    this.renderer.resize(this.vp);
    this.canvas.style.width = `${this.vp.W * this.scale}px`;
    this.canvas.style.height = `${this.vp.H * this.scale}px`;
  }

  private targetFor(kind: SceneKind | "tour"): SceneState {
    if (kind === "tour") {
      this.setupTour();
      return this.tourStateAt(this.tourF());
    }
    return layoutFor(kind, this.vp);
  }

  // ---------- routes ----------

  /** Called on first load and on every route change. */
  routeChanged(first: boolean) {
    this.teardownTour();
    this.finale = false;
    this.kind = this.readKind();
    const prevSize = `${this.vp?.W}x${this.vp?.H}`;
    const vp = this.measure();
    if (first || `${vp.W}x${vp.H}` !== prevSize) this.applyViewport();
    else this.vp = vp;
    const target = this.targetFor(this.kind);

    // The flag only matters for a full page load; a client-side arrival
    // already continues from the black hole's state.
    let arriving = false;
    try {
      arriving = sessionStorage.getItem(ARRIVE_FLAG) === "1";
      sessionStorage.removeItem(ARRIVE_FLAG);
    } catch {
      /* storage blocked */
    }

    if (first) {
      if (arriving && this.motionOn()) {
        const big = Math.max(400, Math.max(this.vp.W, this.vp.H) * 1.2);
        this.state = { ...target, bhR: big, bhPull: 1, fade: 1 };
        this.tweenTo(target, 1.8, "power2.out");
      } else {
        this.state = { ...target };
        this.draw(performance.now());
      }
      this.canvas.dataset.ready = "true";
      this.request();
      return;
    }

    if (!this.motionOn()) {
      this.fadeSwap(() => (this.state = { ...target }));
      return;
    }
    const travel =
      Math.hypot(target.planetX - this.state.planetX, target.planetY - this.state.planetY) / this.vp.W +
      Math.abs(Math.log((target.planetR + 1) / (this.state.planetR + 1)));
    this.tweenTo(target, 1.1, "power2.inOut");
    if (travel > 0.35) {
      this.gsap.fromTo(
        this.state,
        { stretch: 0 },
        { stretch: 0.4, duration: 0.55, yoyo: true, repeat: 1, ease: "sine.inOut", onUpdate: () => this.request() },
      );
    }
  }

  private tweenTo(target: SceneState, duration: number, ease: string) {
    const { stretch: _ignored, ...rest } = target;
    void _ignored;
    this.gsap.killTweensOf(this.state);
    this.state.stretch = 0;
    this.gsap.to(this.state, { ...rest, duration, ease, onUpdate: () => this.request() });
  }

  /** Reduced motion: swap stills with a short fade. */
  private fadeSwap(apply: () => void) {
    this.gsap.killTweensOf(this.state);
    this.canvas.dataset.ready = "false";
    window.setTimeout(() => {
      apply();
      this.draw(performance.now());
      this.canvas.dataset.ready = "true";
    }, 220);
  }

  private relayout() {
    this.applyViewport();
    if (this.kind === "tour") {
      this.teardownTour();
      this.setupTour();
      this.state = this.tourStateAt(this.tourF());
    } else {
      this.gsap.killTweensOf(this.state);
      this.state = layoutFor(this.kind, this.vp);
    }
    this.request();
  }

  private onMotionChange() {
    if (!this.motionOn()) {
      this.gsap.killTweensOf(this.state);
      this.gsap.killTweensOf(this.tourProxy);
      this.cam.x = 0;
      this.cam.y = 0;
      this.state = this.kind === "tour" ? this.tourStateAt(Math.round(this.tourF())) : layoutFor(this.kind, this.vp);
    }
    this.request();
  }

  // ---------- tour ----------

  private setupTour() {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-stop]"));
    this.tour = els.map((el) => ({
      el,
      key: el.dataset.stop ?? "",
      scene: (el.dataset.stopScene ?? "home") as SceneKind,
      center: 0,
      state: layoutFor((el.dataset.stopScene ?? "home") as SceneKind, this.vp),
    }));
    this.measureTour();
    this.tourTrigger = this.ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: () => this.onTourScroll(),
      onRefresh: () => this.measureTour(),
    });
    this.tourProxy.f = this.tourF();
    this.tourIndex = Math.round(this.tourProxy.f);
    this.tourStart = performance.now();
  }

  private teardownTour() {
    this.tourTrigger?.kill();
    this.tourTrigger = undefined;
    this.gsap.killTweensOf(this.tourProxy);
    this.tour = [];
  }

  /**
   * Each stop's scroll anchor is where an #anchor jump puts it: its section's
   * top just under the header. The last anchor is clamped to the end of the
   * page so the final stop is always reachable.
   */
  private measureTour() {
    // Match the browser: an #anchor jump stops scroll-padding-top above the section.
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    for (const s of this.tour) {
      const r = s.el.getBoundingClientRect();
      s.center = Math.min(max, Math.max(0, r.top + window.scrollY - pad));
    }
  }

  /** Continuous position along the tour: 0 = first stop, n-1 = last. */
  private tourF(): number {
    const n = this.tour.length;
    if (n === 0) return 0;
    const probe = window.scrollY;
    if (probe <= this.tour[0].center) return 0;
    for (let i = 0; i < n - 1; i++) {
      const a = this.tour[i].center;
      const b = this.tour[i + 1].center;
      if (probe < b) return b > a ? i + (probe - a) / (b - a) : i + 1;
    }
    return n - 1;
  }

  private tourStateAt(f: number): SceneState {
    const n = this.tour.length;
    if (n === 0) return layoutFor("home", this.vp);
    const i = Math.max(0, Math.min(n - 1, Math.floor(f)));
    const t = Math.max(0, Math.min(1, f - i));
    const a = this.tour[i];
    const b = this.tour[Math.min(n - 1, i + 1)];
    const s = lerpState(a.state, b.state, smoothstep(t));
    // Stars stretch on the long hops: launch → planet, and planet → sun.
    const longHop = (a.scene === "home" && b.scene === "planet") || (a.scene !== "sun" && b.scene === "sun");
    s.stretch = longHop && this.motionOn() ? Math.sin(Math.PI * t) * 0.45 : 0;
    return s;
  }

  private onTourScroll() {
    if (this.finale || this.tour.length === 0) return;
    const f = this.tourF();
    if (!this.motionOn()) {
      const i = Math.round(f);
      if (i !== this.tourIndex) {
        this.tourIndex = i;
        this.fadeSwap(() => (this.state = this.tourStateAt(i)));
      }
      return;
    }
    if (performance.now() - this.tourStart < 1500 && Math.abs(f - this.tourProxy.f) > 1.2) {
      this.gsap.killTweensOf(this.tourProxy);
      this.tourProxy.f = f;
      this.state = this.tourStateAt(f);
      this.request();
      return;
    }
    this.gsap.to(this.tourProxy, {
      f,
      duration: 0.6,
      ease: "power3.out",
      overwrite: true,
      onUpdate: () => {
        if (this.finale) return;
        this.state = this.tourStateAt(this.tourProxy.f);
        this.request();
      },
    });
  }

  // ---------- black hole finale ----------

  private playBlackHole(): Promise<void> {
    return new Promise((resolve) => {
      this.finale = true;
      this.gsap.killTweensOf(this.tourProxy);
      this.gsap.killTweensOf(this.state);
      const { win, W, H } = this.vp;
      if (this.state.bhR < 1) {
        this.state.bhX = win.x + win.w / 2;
        this.state.bhY = win.y + win.h * 0.45;
        this.state.bhR = 2;
      }
      const big = Math.max(400, Math.max(W, H) * 1.2);
      this.gsap.to(this.state, {
        bhR: big,
        bhPull: 1,
        stretch: 0,
        duration: 1.6,
        ease: "power3.in",
        onUpdate: () => this.request(),
        onComplete: () => {
          try {
            sessionStorage.setItem(ARRIVE_FLAG, "1");
          } catch {
            /* storage blocked: arrival simply skips the reveal */
          }
          this.state.fade = 1;
          this.request();
          resolve();
        },
      });
    });
  }

  // ---------- drawing ----------

  /** Ambient motion (orbits, parallax) keeps the loop alive while motion is on. */
  private ambient() {
    return this.motionOn() && !this.renderer.lowQuality && this.state.orbit > 0.2 && this.state.planetR > 1;
  }

  /** Ask for a frame because something changed. Always drawn. */
  request() {
    this.dirty = true;
    this.schedule();
  }

  private schedule() {
    if (this.raf) return;
    this.raf = requestAnimationFrame((ts) => this.tick(ts));
  }

  private tick(ts: number) {
    this.raf = 0;
    if (document.hidden) return;
    // Changes draw at full rate; ambient-only frames (orbits) run at ~30fps.
    if (this.dirty || (this.ambient() && ts - this.lastDraw >= 33)) {
      this.dirty = false;
      this.draw(ts);
    }
    if (this.ambient()) this.schedule();
  }

  private draw(ts: number) {
    const t0 = performance.now();
    try {
      const time = this.motionOn() ? ts / 1000 : 0;
      this.renderer.draw(this.state, time, this.cam);
    } catch (err) {
      // Graphics are optional. Hide the canvas and leave the page as is.
      this.canvas.dataset.ready = "false";
      console.warn("Scene stopped", err);
      this.destroy();
      return;
    }
    this.lastDraw = ts;
    this.watchPerformance(performance.now() - t0);
  }

  /** Drop the extra layers automatically if frames get expensive. */
  private watchPerformance(cost: number) {
    if (this.renderer.lowQuality) return;
    this.drawCosts.push(cost);
    if (this.drawCosts.length < 40) return;
    const avg = this.drawCosts.reduce((a, b) => a + b, 0) / this.drawCosts.length;
    this.drawCosts = [];
    if (avg > 12) {
      this.renderer.lowQuality = true;
      document.documentElement.dataset.sceneQuality = "low";
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.resizeTimer);
    this.teardownTour();
    this.gsap.killTweensOf(this.state);
    this.gsap.killTweensOf(this.cam);
    for (const c of this.cleanups) c();
    this.cleanups = [];
  }
}
