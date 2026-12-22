// How long the rail takes to pass from one project to the next.
export const ROLL_STEP_MS = 4500;

// One full trip: out to the last project and back to the first.
export function rollPeriod(projectCount: number): number {
  return 2 * Math.max(1, projectCount - 1) * ROLL_STEP_MS;
}

// Position of the rail between the first project (0) and the last (1): it eases out
// to the last one, comes back to the first, and repeats.
export function rollProgress(elapsedMs: number, periodMs: number): number {
  if (periodMs <= 0) return 0;
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * elapsedMs) / periodMs);
}
