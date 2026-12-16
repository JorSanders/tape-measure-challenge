import { Calibration } from "./calibration.js";
import { Game } from "./game.js";
import { currentScreen, isSameScreen, watchScreen } from "./screen-watch.js";
import { seedAttempts } from "./seed.js";
import { StatsView } from "./stats-view.js";
import {
  assumedPixelsPerMillimetre,
  guessPixelsPerMillimetre,
  loadCalibratedScreen,
  loadPixelsPerMillimetre,
  loadUnit,
  saveCalibratedScreen,
  savePixelsPerMillimetre,
  saveUnit,
  units,
} from "./units.js";

history.scrollRestoration = "manual";

const screens = {
  calibration: document.querySelector("#calibration-screen"),
  game: document.querySelector("#game-screen"),
};
const statsSection = document.querySelector("#stats-section");
const unitButtons = document.querySelectorAll("[data-unit]");
const calibrationStatus = document.querySelector("#calibration-status");
const screenNotice = document.querySelector("#screen-notice");

let pixelsPerMillimetre = loadPixelsPerMillimetre();
let unit = loadUnit();

function showScreen(name) {
  for (const [screenName, screen] of Object.entries(screens)) {
    const isActive = screenName === name;
    screen.hidden = !isActive;
    screen.classList.toggle("is-entering", isActive);
  }
  statsSection.hidden = name !== "game";
  document.body.classList.toggle("is-playing", name === "game");
  window.scrollTo(0, 0);
}

function updateCalibrationStatus() {
  calibrationStatus.textContent =
    pixelsPerMillimetre === null ? "Not calibrated yet" : `1 cm is ${(pixelsPerMillimetre * 10).toFixed(1)} px here`;
}

function updateUnitButtons() {
  for (const button of unitButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.unit === unit.id));
  }
}

function updateScreenNotice() {
  screenNotice.hidden = calibratedScreen === null || isSameScreen(calibratedScreen, currentScreen());
}

function rememberScreen() {
  calibratedScreen = currentScreen();
  saveCalibratedScreen(calibratedScreen);
  updateScreenNotice();
}

function startGame() {
  showScreen("game");
  game.start({ pixelsPerMillimetre, unit });
  statsView.render(unit);
}

function finishCalibration(newPixelsPerMillimetre) {
  pixelsPerMillimetre = newPixelsPerMillimetre;
  savePixelsPerMillimetre(pixelsPerMillimetre);
  rememberScreen();
  updateCalibrationStatus();
  startGame();
}

function openCalibration() {
  showScreen("calibration");
  calibration.open({
    pixelsPerMillimetre: pixelsPerMillimetre ?? guessPixelsPerMillimetre(),
    isAlreadyCalibrated: pixelsPerMillimetre !== null,
    unit,
  });
}

const calibration = new Calibration(screens.calibration, { onDone: finishCalibration });
const game = new Game({ gameScreen: screens.game, onAttemptSaved: () => statsView.render(unit) });
const statsView = new StatsView(statsSection, { onCleared: () => game.refreshAfterStatsChange() });

window.seed = (count = 40) => {
  if (!seedAttempts(unit, count)) {
    return "Couldn't save the seeded pulls, your browser blocked storage.";
  }
  statsView.render(unit);
  game.refreshAfterStatsChange();
  return `Added ${count} fake pulls in ${unit.id}. Delete all stats to remove them.`;
};

for (const button of unitButtons) {
  button.addEventListener("click", () => {
    const chosen = units[button.dataset.unit];
    if (!chosen || chosen === unit) {
      return;
    }
    unit = chosen;
    saveUnit(unit);
    updateUnitButtons();
    calibration.setUnit(unit);
    game.setUnit(unit);
    statsView.render(unit);
  });
}

document.querySelector("#recalibrate-button").addEventListener("click", openCalibration);
document.querySelector("#screen-notice-recalibrate").addEventListener("click", openCalibration);
document.querySelector("#screen-notice-dismiss").addEventListener("click", rememberScreen);

const skippedCalibrationEarlier =
  pixelsPerMillimetre !== null && Math.abs(pixelsPerMillimetre - assumedPixelsPerMillimetre) < 0.0001;
if (skippedCalibrationEarlier) {
  pixelsPerMillimetre = null;
}

let calibratedScreen = loadCalibratedScreen();
if (pixelsPerMillimetre !== null && calibratedScreen === null) {
  rememberScreen();
}
watchScreen(updateScreenNotice);
updateScreenNotice();

updateUnitButtons();
updateCalibrationStatus();
if (pixelsPerMillimetre === null) {
  openCalibration();
} else {
  startGame();
}
