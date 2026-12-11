// Coplanar circular planet orbits; a tangential, heliocentric Hohmann transfer.
// Mean longitudes at J2000 in degrees. Output coordinates are in AU.
const radians = Math.PI / 180;
const tau = Math.PI * 2;
const marsRadius = 1.524;
const semiMajor = (1 + marsRadius) / 2;
const eccentricity = (marsRadius - 1) / (marsRadius + 1);
export const travelDays = (365.25 * semiMajor ** 1.5) / 2;
export const epoch = Date.UTC(2000, 0, 1, 12);
export function position(day, elapsed) {
  const start = 100.46 * radians + (tau * day) / 365.25;
  const earth = start + (tau * elapsed) / 365.25;
  const mars = 355.45 * radians + (tau * (day + elapsed)) / 686.98;
  const mean = (Math.PI * elapsed) / travelDays;
  let anomaly = mean;
  for (let i = 0; i < 5; i++)
    anomaly -=
      (anomaly - eccentricity * Math.sin(anomaly) - mean) /
      (1 - eccentricity * Math.cos(anomaly));
  const x = semiMajor * (Math.cos(anomaly) - eccentricity);
  const y = semiMajor * Math.sqrt(1 - eccentricity ** 2) * Math.sin(anomaly);
  return {
    earth: [Math.cos(earth), Math.sin(earth)],
    mars: [marsRadius * Math.cos(mars), marsRadius * Math.sin(mars)],
    ship: [
      x * Math.cos(start) - y * Math.sin(start),
      x * Math.sin(start) + y * Math.cos(start),
    ],
    angle: ((((mars - earth) / radians) % 360) + 360) % 360,
  };
}
export function closestApproach(day) {
  let closest = Infinity;
  for (let i = 0; i <= 720; i++) {
    const { mars, ship } = position(day, (travelDays * i) / 720);
    closest = Math.min(
      closest,
      Math.hypot(mars[0] - ship[0], mars[1] - ship[1]),
    );
  }
  return closest * 149.59787; // million km
}
