// Moves like something with weight: it gathers speed, and comes to rest without
// overshooting. Returns where it is and how fast it is going after this step.
export function spring(
  at: number,
  speed: number,
  goal: number,
  firmness: number,
  ms: number
): [number, number] {
  const dt = ms / 1000;
  const off = at - goal;
  const pull = (speed + firmness * off) * dt;
  const fade = Math.exp(-firmness * dt);
  return [goal + (off + pull) * fade, (speed - firmness * pull) * fade];
}
