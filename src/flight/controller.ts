import { documentTitle, journey, stopForLocation, type Stop } from "@/content/journey";
import { holdInClouds, worldSpans } from "./holds";
import { site } from "@/content/site";
import { subscribeLayout } from "@/ui/layout";
import { getMotion, subscribeMotion } from "./motion";
import { dropPage, flight, flightMoved, getShared } from "./state";
import { face, startLooking } from "./look";
import { getSpeed } from "./throttle";
import { DWELL, FALL, LAUNCH, SPEEDS, STILL_FADE, WAKE, flyDuration } from "./timing";

/**
 * Drives the journey from the page's own scroll. Native scrolling sets the
 * target flight position; the ship eases toward it. The stops' cards, the
 * URL, the launch, flying to a chosen stop and the black hole all read or set
 * that one position. Nothing here blocks the wheel or traps the visitor.
 */

const LAUNCHED_KEY = "dv-launched";
/** How quickly the ship closes on the scroll position, at Cruise: higher is snappier. */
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
  const spans = worldSpans(stops);
  const root = document.documentElement;
  const sections = stops.map((_, i) => document.querySelector<HTMLElement>(`[data-stop="${i}"]`)!);
  const cards = sections.map((s) => s.querySelector<HTMLElement>("[data-card]")!);
  const details = sections.map((s) => s.querySelector<HTMLElement>("[data-details]"));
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

  /** The target flight position for a scroll offset. */
  function positionAt(y: number) {
    let i = 0;
    while (i < last && y >= tops[i + 1]) i++;
    const local = y - tops[i];
    if (local < dwells[i]) return { f: i };
    if (i === last) return { f: last + clamp01((local - dwells[i]) / ((heights[i] * FALL) / Number(sections[i].dataset.span))) };
    return { f: i + legEase(clamp01((local - dwells[i]) / (heights[i] - dwells[i]))) };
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
  let place = 0; // where the last frame's scroll was
  const presence = new Array(stops.length).fill(-1);
  let focusOnArrival = -1;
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

  /** Flies the scroll to `to`, where it holds the ship at stop `course`. */
  function fly(to: number, seconds: number, course: number | null) {
    tween = { from: window.scrollY, to, start: performance.now(), duration: (seconds / SPEEDS[getSpeed()].pace) * 1000 };
    flight.course = course;
  }

  function endFlight() {
    tween = null;
    flight.course = null;
  }

  function flyTo(stop: Stop, push: boolean) {
    const i = stops.indexOf(stop);
    // Under way, the pilot looks ahead.
    face("center");
    setUrl(stop, push);
    if (i > 0) markLaunched();
    endLaunch();
    const to = scrollFor(i);
    if (!flight.motion) {
      endFlight();
      scrollTo(to);
      return;
    }
    fly(to, flyDuration(Math.abs(flight.f - i)), i);
  }

  function startLaunch() {
    if (!flight.motion) {
      markLaunched();
      flyTo(stops[1], true);
      return;
    }
    launchStart = performance.now();
    flight.launch = 0;
    endFlight();
  }

  function endLaunch() {
    if (launchStart < 0) return;
    launchStart = -1;
    flight.launch = -1;
    markLaunched();
  }

  function skipLaunch() {
    endLaunch();
    endFlight();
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
    if (tween && (!(e instanceof KeyboardEvent) || SCROLL_KEYS.has(e.key))) endFlight();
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
      if (flight.motion) fly(end, 2.6, null);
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
    if (!stop) return;
    dropPage();
    flyTo(stop, true);
  }

  function onPopState() {
    // Back first closes an open page (phones give each its own history entry).
    if (dropPage()) return;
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
      if (t >= 1) endFlight();
    }

    place = window.scrollY;
    const target = positionAt(place);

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
      flight.f += (target.f - flight.f) * (1 - Math.exp(-FOLLOW * SPEEDS[getSpeed()].pace * dt));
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
    flight.f = holdInClouds(flight.f, spans);
    flight.velocity = dt > 0 ? (flight.f - before) / dt : 0;
    if (flight.f !== before) flightMoved();

    // The stops' cards: each shows while the ship is at that stop.
    for (let i = 0; i <= last; i++) {
      let p: number;
      // Motion off: the still shows its card only once the ship is there, not while it waits in the clouds.
      if (!flight.motion) p = shown === i && flight.f === shown ? 1 : 0;
      else if (i === 0) p = (launchStart >= 0 ? 1 - smooth(0, 0.8, flight.launch) : 1) * (1 - smooth(0.03, 0.1, flight.f));
      else p = 1 - smooth(0.06, 0.2, Math.abs(flight.f - i));
      if (wakeStart >= 0) p = 0;
      p = Math.round(p * 100) / 100;
      if (p !== presence[i]) {
        presence[i] = p;
        cards[i].style.opacity = String(p);
        cards[i].style.visibility = p > 0 ? "visible" : "hidden";
        // Arriving, the card flickers on (CSS).
        cards[i].toggleAttribute("data-arrived", p === 1);
      }
      if (i === focusOnArrival && p === 1) {
        focusOnArrival = -1;
        const heading = cards[i].querySelector<HTMLElement>("h1, h2");
        heading?.setAttribute("tabindex", "-1");
        heading?.focus({ preventScroll: true });
      }
    }
    // Pictures load as the ship nears their stop.
    sections.forEach((s, i) => !s.dataset.near && Math.abs(target.f - i) < 1.2 && (s.dataset.near = ""));
    // A stop's details show while they are open at that stop.
    const showing = getShared().page === "details" ? presence.indexOf(1) : -1;
    if (showing !== detailsShown) {
      details[detailsShown]?.removeAttribute("data-shown");
      details[showing]?.setAttribute("data-shown", "");
      detailsShown = showing;
    }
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
  flightMoved();
  root.toggleAttribute("data-flight-ready", true);

  // When the page's height changes (a rotated phone, a resized window), keep the
  // scroll, and any flight under way, at the same places on the route. By now the
  // browser may have moved the scroll itself, so the last frame's place counts.
  let measuredHeight = document.body.scrollHeight;
  function keepPlace() {
    if (document.body.scrollHeight === measuredHeight) return;
    const [at, from, to] = [place, tween?.from ?? 0, tween?.to ?? 0].map((y) => positionAt(y).f);
    const scrollAt = (f: number) => scrollFor(Math.min(Math.floor(f), last), f - Math.min(Math.floor(f), last));
    measure();
    measuredHeight = document.body.scrollHeight;
    if (tween) Object.assign(tween, { from: scrollAt(from), to: scrollAt(to) });
    if (launchStart < 0) scrollTo(scrollAt(at));
  }
  // Before the next frame reads the scroll; the observer catches changes without a resize.
  window.addEventListener("resize", keepPlace);
  const resize = new ResizeObserver(keepPlace);
  resize.observe(document.body);
  const unsubscribeMotion = subscribeMotion(onMotion);
  let stopLooking = startLooking();
  const unsubscribeLayout = subscribeLayout(() => {
    stopLooking();
    stopLooking = startLooking();
  });
  const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  // Keys aren't passive: a key that skips the launch is kept from scrolling too.
  inputs.forEach((type) => window.addEventListener(type, onInput, { passive: type !== "keydown" }));
  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("dv:fly", onFlyRequest);
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", keepPlace);
    resize.disconnect();
    unsubscribeMotion();
    unsubscribeLayout();
    stopLooking();
    inputs.forEach((type) => window.removeEventListener(type, onInput));
    document.removeEventListener("click", onClick);
    window.removeEventListener("popstate", onPopState);
    window.removeEventListener("dv:fly", onFlyRequest);
    root.removeAttribute("data-flight-ready");
    cards.forEach((g) => g.style.removeProperty("opacity"));
    cards.forEach((g) => g.style.removeProperty("visibility"));
    details[detailsShown]?.removeAttribute("data-shown");
    fade.style.opacity = "0";
  };
}
