// The visualization enlarges the Sun. Keep its warning zone inside the Earth launch corridor.
// Game-space altitude above the photosphere. The outer zone gives the pilot
// time to turn around before hull damage starts.
export function solarExposure(altitude, radius) {
  return Math.max(0, Math.min(1, 1 - altitude / Math.min(4, radius * .22)));
}

export function heatLevel(heat) {
  return heat >= 100 ? 4 : heat >= 80 ? 3 : heat >= 50 ? 2 : heat >= 25 ? 1 : 0;
}

export function advanceHeat(heat, exposure, dt) {
  if (exposure <= 0) return { heat: Math.max(0, heat - 27 * dt), damage: 0 };
  // Heat rises more sharply near the visible surface than at the edge.
  const rate = 6 + 25 * exposure + 32 * exposure * exposure;
  const hotSeconds = Math.max(0, dt - (100 - heat) / rate);
  return { heat: Math.min(100, heat + rate * dt), damage: hotSeconds * (4 + 8 * exposure) };
}
