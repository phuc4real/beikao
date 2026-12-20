/**
 * Lightweight damped harmonic oscillator helper for 3D card/hand physics.
 * Always clamps `rawDelta` to at most 0.05s so backgrounded tabs never explode.
 */
export interface SpringState {
  value: number;
  velocity: number;
}

export function createSpring(initial = 0): SpringState {
  return { value: initial, velocity: 0 };
}

export function stepSpring(
  state: SpringState,
  target: number,
  stiffness: number,
  damping: number,
  rawDelta: number,
): number {
  const dt = Math.min(Math.max(rawDelta, 0), 0.05);
  if (dt === 0) return state.value;

  const accel = (target - state.value) * stiffness - state.velocity * damping;
  state.velocity += accel * dt;
  state.value += state.velocity * dt;

  if (Math.abs(target - state.value) < 1e-4 && Math.abs(state.velocity) < 1e-4) {
    state.value = target;
    state.velocity = 0;
  }

  return state.value;
}
