import { loadAttempts, saveAttempts } from "./stats.js";

function randomBetween(low, high) {
  return low + Math.random() * (high - low);
}

function randomWhole(low, high) {
  return Math.floor(randomBetween(low, high + 1));
}

export function seedAttempts(unit, count) {
  const now = Date.now();
  const spacing = 3 * 60 * 1000;
  const seeded = [];
  for (let index = 0; index < count; index += 1) {
    const target = randomWhole(unit.minimumTarget, Math.min(unit.maximumTarget, unit.id === "cm" ? 20 : 8));
    const targetMillimetres = target * unit.millimetres;
    const bias = targetMillimetres * 0.06;
    const pulledMillimetres = Math.max(5, targetMillimetres + bias + randomBetween(-1, 1) * targetMillimetres * 0.15);
    const adjusted = Math.random() < 0.3;
    const firstStopMillimetres = adjusted ? pulledMillimetres + randomBetween(-15, 15) : pulledMillimetres;
    seeded.push({
      time: now - (count - index) * spacing,
      unitId: unit.id,
      target,
      targetMillimetres,
      pulledMillimetres,
      vertical: true,
      maximumMillimetres: 180,
      firstStopMillimetres,
      durationMilliseconds: Math.round(randomBetween(1200, 6000)),
    });
  }
  return saveAttempts([...loadAttempts(), ...seeded]);
}
