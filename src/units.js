export const assumedPixelsPerMillimetre = 96 / 25.4;

export function guessPixelsPerMillimetre() {
  const hasTouchScreen = window.matchMedia("(pointer: coarse)").matches;
  const shortestSide = Math.min(window.screen.width, window.screen.height);
  if (hasTouchScreen && shortestSide < 600) {
    return 6.2;
  }
  if (hasTouchScreen) {
    return 5.2;
  }
  if (/Macintosh/.test(navigator.userAgent) && window.devicePixelRatio >= 2) {
    return 5;
  }
  return 4;
}

const pixelsPerMillimetreKey = "tape-measure-challenge.pixels-per-millimetre";
const unitKey = "tape-measure-challenge.unit";
const calibratedScreenKey = "tape-measure-challenge.calibrated-screen";

const quarterSymbols = ["", "¼", "½", "¾"];

function roundToStep(value, step) {
  return Math.round(value / step) * step;
}

function formatCentimetres(value) {
  const rounded = roundToStep(value, 0.5);
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} cm`;
}

function formatInches(value) {
  const quarters = Math.round(roundToStep(value, 0.25) * 4);
  const wholeInches = Math.floor(quarters / 4);
  const fraction = quarterSymbols[quarters % 4];
  if (wholeInches === 0 && fraction) {
    return `${fraction} in`;
  }
  return `${wholeInches}${fraction} in`;
}

function formatOneDecimal(value, symbol) {
  return `${Number(value.toFixed(1))} ${symbol}`;
}

export const units = {
  cm: {
    id: "cm",
    millimetres: 10,
    minimumTarget: 3,
    maximumTarget: 60,
    step: 0.5,
    closeWithin: 1,
    round: (value) => roundToStep(value, 0.5),
    format: formatCentimetres,
    formatPrecise: (value) => formatOneDecimal(value, "cm"),
    formatTarget: (value) => `${value} cm`,
  },
  in: {
    id: "in",
    millimetres: 25.4,
    minimumTarget: 2,
    maximumTarget: 24,
    step: 0.25,
    closeWithin: 0.5,
    round: (value) => roundToStep(value, 0.25),
    format: formatInches,
    formatPrecise: (value) => formatOneDecimal(value, "in"),
    formatTarget: (value) => (value === 1 ? "1 inch" : `${value} inches`),
  },
};

export function ratingFor(unit, roundedDifference) {
  const distance = Math.abs(roundedDifference);
  if (distance === 0) {
    return "Perfect";
  }
  if (distance <= unit.step) {
    return "Great";
  }
  if (distance <= unit.closeWithin) {
    return "Close";
  }
  return null;
}

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn(`Could not read ${key} from storage`, error);
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn(`Could not save ${key} to storage`, error);
  }
}

export function loadPixelsPerMillimetre() {
  const stored = Number.parseFloat(readStorage(pixelsPerMillimetreKey));
  if (!Number.isFinite(stored) || stored < 1 || stored > 20) {
    return null;
  }
  return stored;
}

export function savePixelsPerMillimetre(pixelsPerMillimetre) {
  writeStorage(pixelsPerMillimetreKey, String(pixelsPerMillimetre));
}

export function loadCalibratedScreen() {
  const stored = readStorage(calibratedScreenKey);
  if (!stored) {
    return null;
  }
  try {
    const { devicePixelRatio, longestSide, shortestSide } = JSON.parse(stored);
    if (![devicePixelRatio, longestSide, shortestSide].every(Number.isFinite)) {
      return null;
    }
    return { devicePixelRatio, longestSide, shortestSide };
  } catch (error) {
    console.warn("Could not read the calibrated screen from storage", error);
    return null;
  }
}

export function saveCalibratedScreen(screen) {
  writeStorage(calibratedScreenKey, JSON.stringify(screen));
}

export function loadUnit() {
  const stored = readStorage(unitKey);
  if (stored && units[stored]) {
    return units[stored];
  }
  return livesInInchCountry() ? units.in : units.cm;
}

const inchTimeZonePrefixes = [
  "America/New_York",
  "America/Detroit",
  "America/Kentucky/",
  "America/Indiana/",
  "America/Chicago",
  "America/Menominee",
  "America/North_Dakota/",
  "America/Denver",
  "America/Boise",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "America/Juneau",
  "America/Sitka",
  "America/Metlakatla",
  "America/Yakutat",
  "America/Nome",
  "America/Adak",
  "America/Puerto_Rico",
  "Pacific/Honolulu",
  "Pacific/Guam",
  "US/",
  "Africa/Monrovia",
  "Asia/Yangon",
  "Asia/Rangoon",
];

function livesInInchCountry() {
  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch (error) {
    console.warn("Could not read the time zone, defaulting to centimetres", error);
    return false;
  }
  return inchTimeZonePrefixes.some((prefix) => timeZone === prefix || timeZone.startsWith(prefix));
}

export function saveUnit(unit) {
  writeStorage(unitKey, unit.id);
}

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function wait(milliseconds) {
  const duration = prefersReducedMotion() ? 0 : milliseconds;
  return new Promise((resolve) => setTimeout(resolve, duration));
}
