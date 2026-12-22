/** A small seeded random number source, so generated skies, cities and dust are the same on every visit. */
export function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
