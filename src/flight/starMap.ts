/**
 * The star map's drawing: the route as a spiral, from Home at its rim to the
 * black hole at its center, with the stops evenly spaced along it. In -1..1,
 * x right and y down. The dial on the dash, the star map page on phones and
 * the hologram all draw this.
 */
const TURNS = 1.35;
const RIM = 0.8;
const CORE = 0.16;
const START = -Math.PI * 0.78;
const SAMPLES = 480;

export type MapPoint = { x: number; y: number };

export function starRoute(stops: number) {
  const line: MapPoint[] = [];
  const lengths = [0];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const angle = START + t * TURNS * Math.PI * 2;
    const radius = RIM + (CORE - RIM) * t;
    line.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
    if (i) lengths.push(lengths[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  }
  /** The point at a flight position: stop n at n. */
  const at = (f: number): MapPoint => {
    const length = Math.min(Math.max(f / (stops - 1), 0), 1) * lengths[SAMPLES];
    let i = 1;
    while (i < SAMPLES && lengths[i] < length) i++;
    const t = (length - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return { x: line[i - 1].x + (line[i].x - line[i - 1].x) * t, y: line[i - 1].y + (line[i].y - line[i - 1].y) * t };
  };
  return { line, at, points: Array.from({ length: stops }, (_, i) => at(i)) };
}
