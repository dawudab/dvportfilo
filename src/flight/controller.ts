import { documentTitle, journey, stopForLocation, type Stop } from "@/content/journey";
import { site } from "@/content/site";
import { getMotion, subscribeMotion } from "./motion";
import { flight, getShared, setRestingPage } from "./state";
import { DWELL, FALL, LAUNCH, STILL_FADE, WAKE, flyDuration } from "./timing";

/**
 * Drives the journey from the page's own scroll. Native scrolling sets the
 * target flight position; the ship eases toward it. Text on the glass, the
 * URL, the launch, flying to a chosen stop and the black hole all read or set
 * that one position. Nothing here blocks the wheel or traps the visitor.
 */

const LAUNCHED_KEY = "dv-launched";
/** How quickly the ship closes on the scroll position: higher is snappier. */
const FOLLOW = 5.5;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Along a leg the ship slows into each stop but never quite stops. */
const legEase = (u: number) => 0.15 * u + 0.85 * smooth(0, 1, u);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Tween = { from: number; to: number; start: number; duration: number; done?: () => void };

export function startFlight(): () => void {
  const stops = journey();
  const last = stops.length - 1;
  const root = document.documentElement;
  const sections = stops.map((_, i) => document.querySelector<HTMLElement>(`[data-stop="${i}"]`)!);
  const glasses = sections.map((s) => s.querySelector<HTMLElement>("[data-glass]")!);
  const details = sections.map((s) => s.querySelector<HTMLElement>("[data-details]"));
  const passages = Array.from(document.querySelectorAll<HTMLElement>("[data-passage]"));
  const fade = document.getElementById("flight-fade")!;
  const cue = document.getElementById("scroll-cue");

  let tops: number[] = [];
  let heights: number[] = [];
  let dwells: number[] = [];
  function measure() {
    tops = sections.map((s) => s.getBoundingClientRect().top + window.scrollY);
    heights = sections.map((s) => s.offsetHeight);
    dwells = stops.map((s, i) => (heights[i] * DWELL[s.scene]) / Number(sections[i].dataset.span));
  }

  /** The target flight position for a scroll offset, and progress through a stop's dwell. */
  function positionAt(y: number) {
    let i = 0;
    while (i < last && y >= tops[i + 1]) i++;
    const local = y - tops[i];
    if (local < dwells[i]) return { f: i, dwell: clamp01(local / dwells[i]) };
    if (i === last) return { f: last + clamp01((local - dwells[i]) / ((heights[i] * FALL) / Number(sections[i].dataset.span))), dwell: 1 };
    return { f: i + legEase(clamp01((local - dwells[i]) / (heights[i] - dwells[i]))), dwell: 1 };
  }

  /** The scroll offset that holds the ship at stop i (or part way along its leg). */
  function scrollFor(i: number, along = 0) {
    if (along <= 0) return tops[i];
    // Invert the leg's easing numerically: it is monotonic.
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (legEase(mid) < along) lo = mid;
      else hi = mid;
    }
    return tops[i] + dwells[i] + lo * (heights[i] - dwells[i]);
  }

  // ---------- state ----------
  let launched = false;
  let launchStart = -1;
  let tween: Tween | null = null;
  let wakeStart = -1;
  let riseStart = -1;
  let urlStop = -1;
  let shown = -1; // motion off: the stop whose still is on screen
  let fadeStart = -1;
  let cueShown = false;
  let previous = performance.now();
  const presence = new Array(stops.length).fill(-1);
  let focusOnArrival = -1;
  const passageOpacity = new Array(passages.length).fill(-1);
  let detailsShown = -1;

  try {
    launched = sessionStorage.getItem(LAUNCHED_KEY) === "1";
  } catch {
    /* storage blocked: the launch plays again on reload */
  }

  function markLaunched() {
    launched = true;
    flight.power = 1;
    try {
      sessionStorage.setItem(LAUNCHED_KEY, "1");
    } catch {
      /* see above */
    }
  }

  function setUrl(stop: Stop, push: boolean) {
    const href = stop.href;
    if (`${location.pathname}${location.hash}` !== href) history[push ? "pushState" : "replaceState"](null, "", href);
    document.title = documentTitle(stop, site.name);
    sections.forEach((s, i) => s.toggleAttribute("data-current", stops[i] === stop));
    urlStop = stops.indexOf(stop);
  }

  function scrollTo(y: number) {
    window.scrollTo({ top: y, behavior: "instant" });
  }

  function flyTo(stop: Stop, push: boolean) {
    const i = stops.indexOf(stop);
    setUrl(stop, push);
    if (i > 0) markLaunched();
    endLaunch();
    const to = scrollFor(i);
    if (!flight.motion) {
      tween = null;
      scrollTo(to);
      return;
    }
    tween = { from: window.scrollY, to, start: performance.now(), duration: flyDuration(Math.abs(flight.f - i)) * 1000 };
  }

  function startLaunch() {
    if (!flight.motion) {
      markLaunched();
      flyTo(stops[1], true);
      return;
    }
    launchStart = performance.now();
    flight.launch = 0;
    tween = null;
  }

  function endLaunch() {
    if (launchStart < 0) return;
    launchStart = -1;
    flight.launch = -1;
    markLaunched();
  }

  function skipLaunch() {
    endLaunch();
    tween = null;
    scrollTo(scrollFor(0, LAUNCH.endsAt));
    showCue(true);
  }

  function showCue(show: boolean) {
    if (!cue || cueShown === show) return;
    cueShown = show;
    cue.toggleAttribute("data-show", show);
  }

  // ---------- input ----------
  const SCROLL_KEYS = new Set(["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "]);
  let usingKeys = false;
  function onInput(e: Event) {
    usingKeys = e.type === "keydown";
    if (e instanceof KeyboardEvent && (e.key === "Tab" || e.key === "Shift" || e.metaKey || e.ctrlKey || e.altKey)) return;
    if (launchStart >= 0 && performance.now() - launchStart > LAUNCH.skipGrace * 1000) {
      // The key that skips the launch shouldn't also throw the ship a screen onward.
      if (e instanceof KeyboardEvent && SCROLL_KEYS.has(e.key)) e.preventDefault();
      skipLaunch();
      return;
    }
    // Taking the controls cancels a flight to a chosen stop.
    if (tween && (!(e instanceof KeyboardEvent) || SCROLL_KEYS.has(e.key))) tween = null;
    showCue(false);
  }

  function onClick(e: MouseEvent) {
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[data-fly]");
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const key = link.dataset.fly!;
    if (key === "begin") {
      if (!launched) startLaunch();
      else flyTo(stops[1], true);
      return;
    }
    if (key === "fall") {
      endLaunch();
      const end = document.documentElement.scrollHeight - window.innerHeight;
      if (flight.motion) tween = { from: window.scrollY, to: end, start: performance.now(), duration: 2600 };
      else scrollTo(end);
      return;
    }
    const stop = stops.find((s) => s.key === key);
    if (!stop) return;
    flyTo(stop, true);
    // Chosen from the keyboard: focus follows the ship to the stop.
    if (usingKeys) focusOnArrival = stops.indexOf(stop);
  }

  function onFlyRequest(e: Event) {
    const stop = stops.find((s) => s.key === (e as CustomEvent<string>).detail);
    if (stop) flyTo(stop, true);
  }

  function onPopState() {
    flyTo(stopForLocation(location.pathname, location.hash, stops), false);
  }

  function onMotion() {
    flight.motion = getMotion() === "on";
    if (!flight.motion) endLaunch();
  }

  // ---------- the loop ----------
  let frame = 0;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;

    // The launch: instruments wake, then the ship pulls away from the title.
    if (launchStart >= 0) {
      const t = (now - launchStart) / 1000;
      flight.launch = t;
      flight.power = 0.15 + 0.85 * smooth(0.1, 1.6, t);
      const depart = (t - LAUNCH.departAt) / (LAUNCH.duration - LAUNCH.departAt);
      scrollTo(depart <= 0 ? 0 : scrollFor(0, LAUNCH.endsAt * easeInOut(clamp01(depart))));
      if (t >= LAUNCH.duration) {
        endLaunch();
        showCue(true);
      }
    } else if (tween) {
      const t = clamp01((now - tween.start) / tween.duration);
      scrollTo(tween.from + (tween.to - tween.from) * easeInOut(t));
      if (t >= 1) tween = null;
    }

    const y = window.scrollY;
    const target = positionAt(y);

    // However the ship moves on (wheel, keys, the scroll bar), the scroll cue has done its job.
    if (cueShown && launchStart < 0 && target.f > LAUNCH.endsAt + 0.1) showCue(false);

    // Scrolling down from the title begins the journey.
    if (!launched && launchStart < 0 && target.f > 0) startLaunch();

    // The black hole: reaching the end of the page pulls the ship in, then it wakes at the start.
    if (wakeStart < 0 && riseStart < 0 && target.f >= last + 0.995) wakeStart = now;
    if (wakeStart >= 0) {
      const t = (now - wakeStart) / 1000 / WAKE.fall;
      flight.wake = clamp01(t);
      fade.style.opacity = String(smooth(0.35, 1, t));
      if (t >= 1) {
        wakeStart = -1;
        riseStart = now;
        flight.wake = 0;
        scrollTo(0);
        setUrl(stops[0], false);
        flight.f = 0;
      }
    } else if (riseStart >= 0) {
      const t = (now - riseStart) / 1000 / WAKE.rise;
      fade.style.opacity = String(1 - smooth(0, 1, t));
      if (t >= 1) riseStart = -1;
    }

    // The ship eases toward the scroll position. Motion off: finished stills, faded between.
    const before = flight.f;
    if (flight.motion) {
      flight.f += (target.f - flight.f) * (1 - Math.exp(-FOLLOW * dt));
      if (Math.abs(target.f - flight.f) < 1e-4) flight.f = target.f;
    } else {
      const nearest = Math.min(Math.round(target.f), last);
      if (shown < 0) shown = nearest;
      if (nearest !== shown && fadeStart < 0) fadeStart = now;
      if (fadeStart >= 0) {
        const t = (now - fadeStart) / 1000 / STILL_FADE;
        fade.style.opacity = String(t < 1 ? t : Math.max(0, 2 - t));
        if (t >= 1 && shown !== nearest) shown = nearest;
        if (t >= 2) fadeStart = -1;
      }
      flight.f = shown;
    }
    flight.velocity = dt > 0 ? (flight.f - before) / dt : 0;

    // Text on the glass: each stop's text shows while the ship is at that stop.
    for (let i = 0; i <= last; i++) {
      let p: number;
      if (!flight.motion) p = shown === i ? 1 : 0;
      else if (i === 0) p = (launchStart >= 0 ? 1 - smooth(0, 0.8, flight.launch) : 1) * (1 - smooth(0.03, 0.1, flight.f));
      else p = 1 - smooth(0.06, 0.2, Math.abs(flight.f - i));
      if (wakeStart >= 0) p = 0;
      p = Math.round(p * 100) / 100;
      if (p !== presence[i]) {
        presence[i] = p;
        glasses[i].style.opacity = String(p);
        glasses[i].style.visibility = p > 0 ? "visible" : "hidden";
        // Arriving, the hologram flickers on (CSS).
        glasses[i].toggleAttribute("data-arrived", p === 1);
      }
      if (i === focusOnArrival && p === 1) {
        focusOnArrival = -1;
        const heading = glasses[i].querySelector<HTMLElement>("h1, h2");
        heading?.setAttribute("tabindex", "-1");
        heading?.focus({ preventScroll: true });
      }
    }
    // At a stop with details, the main screen rests on them.
    const at = presence.indexOf(1);
    setRestingPage(at >= 0 && details[at] ? "details" : "flight");
    const showing = getShared().page === "details" ? at : -1;
    if (showing !== detailsShown) {
      details[detailsShown]?.removeAttribute("data-shown");
      details[showing]?.setAttribute("data-shown", "");
      detailsShown = showing;
    }
    // The sun's passages, one after another through its dwell.
    const sunIndex = stops.findIndex((s) => s.scene === "sun");
    const dwell = Math.round(flight.f) === sunIndex && target.f <= sunIndex ? target.dwell : flight.f > sunIndex ? 1 : 0;
    passages.forEach((el, j) => {
      const n = passages.length;
      const into = dwell * n - j;
      const fadeIn = j === 0 ? 1 : smooth(-0.05, 0.15, into);
      const fadeOut = j === n - 1 ? 1 : 1 - smooth(0.85, 1.05, into);
      const o = Math.round(fadeIn * fadeOut * 100) / 100;
      if (o !== passageOpacity[j]) {
        passageOpacity[j] = o;
        el.style.opacity = String(o);
        // Hidden when faded out; otherwise as its details are.
        el.style.visibility = o > 0 ? "" : "hidden";
      }
    });

    // The address follows the ship, without adding history entries.
    if (!tween && launchStart < 0 && wakeStart < 0) {
      const nearest = Math.min(Math.round(flight.motion ? target.f : shown), last);
      if (nearest !== urlStop) setUrl(stops[nearest], false);
    }
  }

  // ---------- start ----------
  measure();
  flight.motion = getMotion() === "on";
  const opening = stopForLocation(location.pathname, location.hash, stops);
  const openingIndex = stops.indexOf(opening);
  if (openingIndex > 0) markLaunched();
  flight.power = launched ? 1 : 0.15;
  scrollTo(scrollFor(openingIndex));
  flight.f = openingIndex;
  shown = openingIndex;
  setUrl(opening, false);
  root.toggleAttribute("data-flight-ready", true);

  // When the page's height changes (a rotated phone, a resized window), keep the
  // scroll at the same place on the route.
  let measuredHeight = document.body.scrollHeight;
  const resize = new ResizeObserver(() => {
    if (document.body.scrollHeight === measuredHeight) return;
    const at = positionAt(window.scrollY).f;
    measure();
    measuredHeight = document.body.scrollHeight;
    const i = Math.min(Math.floor(at), last);
    if (!tween && launchStart < 0) scrollTo(scrollFor(i, at - i));
  });
  resize.observe(document.body);
  const unsubscribeMotion = subscribeMotion(onMotion);
  const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  // Keys aren't passive: a key that skips the launch is kept from scrolling too.
  inputs.forEach((type) => window.addEventListener(type, onInput, { passive: type !== "keydown" }));
  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("dv:fly", onFlyRequest);
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    unsubscribeMotion();
    inputs.forEach((type) => window.removeEventListener(type, onInput));
    document.removeEventListener("click", onClick);
    window.removeEventListener("popstate", onPopState);
    window.removeEventListener("dv:fly", onFlyRequest);
    root.removeAttribute("data-flight-ready");
    glasses.forEach((g) => g.style.removeProperty("opacity"));
    glasses.forEach((g) => g.style.removeProperty("visibility"));
    passages.forEach((p) => p.removeAttribute("style"));
    details[detailsShown]?.removeAttribute("data-shown");
    setRestingPage("flight");
    fade.style.opacity = "0";
  };
}
