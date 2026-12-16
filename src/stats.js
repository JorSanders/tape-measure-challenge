import { ratingFor, units } from "./units.js";

const attemptsKey = "tape-measure-challenge.attempts";
const maximumStoredAttempts = 10000;

export function loadAttempts() {
  let stored = null;
  try {
    stored = localStorage.getItem(attemptsKey);
  } catch (error) {
    console.warn("Could not read your stats from storage", error);
    return [];
  }
  if (!stored) {
    return [];
  }
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter(isValidAttempt) : [];
  } catch (error) {
    console.warn("Your saved stats were unreadable, starting fresh", error);
    return [];
  }
}

function isValidAttempt(attempt) {
  return (
    attempt &&
    Number.isFinite(attempt.time) &&
    units[attempt.unitId] !== undefined &&
    Number.isFinite(attempt.target) &&
    Number.isFinite(attempt.targetMillimetres) &&
    Number.isFinite(attempt.pulledMillimetres)
  );
}

function writeAttempts(attempts) {
  try {
    localStorage.setItem(attemptsKey, JSON.stringify(attempts));
    return true;
  } catch (error) {
    console.warn("Could not save your stats", error);
    return false;
  }
}

export function saveAttempt(attempt) {
  const attempts = loadAttempts();
  attempts.push(attempt);
  writeAttempts(attempts.slice(-maximumStoredAttempts));
  return attempts;
}

export function saveAttempts(attempts) {
  return writeAttempts(attempts.slice(-maximumStoredAttempts));
}

export function clearAttempts() {
  return writeAttempts([]);
}

export function errorPercentage(attempt) {
  return Math.abs((attempt.pulledMillimetres - attempt.targetMillimetres) / attempt.targetMillimetres) * 100;
}

export function targetIn(unit, attempt) {
  return attempt.targetMillimetres / unit.millimetres;
}

export function pulledIn(unit, attempt) {
  return attempt.pulledMillimetres / unit.millimetres;
}

export function differenceIn(unit, attempt) {
  return unit.round(pulledIn(unit, attempt)) - unit.round(targetIn(unit, attempt));
}

export function ratingOf(unit, attempt) {
  return ratingFor(unit, differenceIn(unit, attempt)) ?? "Further off";
}

const adjustmentMillimetres = 2;

export function attemptsInUnit(attempts, unit) {
  return attempts.filter((attempt) => attempt.unitId === unit.id);
}

function missMillimetres(attempt) {
  return Math.abs(attempt.pulledMillimetres - attempt.targetMillimetres);
}

export function adjustments(attempts) {
  const tracked = attempts.filter((attempt) => Number.isFinite(attempt.firstStopMillimetres));
  const adjusted = tracked.filter(
    (attempt) => Math.abs(attempt.pulledMillimetres - attempt.firstStopMillimetres) >= adjustmentMillimetres,
  );
  const closer = adjusted.filter(
    (attempt) => missMillimetres(attempt) < Math.abs(attempt.firstStopMillimetres - attempt.targetMillimetres),
  ).length;
  return { tracked, adjusted, closer, further: adjusted.length - closer };
}

export function timedAttempts(attempts) {
  return attempts.filter((attempt) => Number.isFinite(attempt.durationMilliseconds));
}
