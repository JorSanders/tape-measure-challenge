import { differenceLabel, drawDotChart, drawScatterChart, sideOf } from "./charts.js";
import {
  adjustments,
  attemptsInUnit,
  clearAttempts,
  differenceIn,
  loadAttempts,
  pulledIn,
  ratingOf,
  targetIn,
  timedAttempts,
} from "./stats.js";

const attemptsBeforeHint = 3;
const minimumAdjustedPulls = 3;
const ratingTiles = [
  { rating: "Perfect", id: "perfect" },
  { rating: "Great", id: "great" },
  { rating: "Close", id: "close" },
  { rating: "Further off", id: "further" },
];
const startsNextPull = "Starts counting from your next pull.";

function signedDifference(unit, difference) {
  const rounded = unit.round(difference);
  if (rounded === 0) {
    return "0";
  }
  return `${rounded > 0 ? "+" : "−"}${unit.format(Math.abs(rounded))}`;
}

function signedNumber(value) {
  const rounded = Number(value.toFixed(2));
  if (rounded === 0) {
    return "0";
  }
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}`;
}

function usuallyOff(unit, value) {
  const rounded = unit.round(value);
  return rounded === 0 ? "spot on" : `${unit.format(rounded)} off`;
}

function unitNamePlural(unit) {
  return unit.id === "cm" ? "centimetres" : "inches";
}

function formatDate(time) {
  return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function median(values) {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function offIn(unit, attempt) {
  return pulledIn(unit, attempt) - targetIn(unit, attempt);
}

function attemptTooltip(unit, attempt, extra = []) {
  const difference = differenceIn(unit, attempt);
  return [
    { value: unit.format(unit.round(pulledIn(unit, attempt))), label: `for ${unit.formatTarget(Math.round(targetIn(unit, attempt)))}` },
    { value: differenceLabel(unit, difference), label: ratingOf(unit, attempt), key: sideOf(difference) },
    ...extra,
    { value: formatDate(attempt.time), label: "" },
  ];
}

export class StatsView {
  constructor(root, { onCleared }) {
    this.root = root;
    this.onCleared = onCleared;
    this.unit = null;
    const find = (selector) => root.querySelector(selector);
    this.empty = find("#stats-empty");
    this.content = find("#stats-content");
    this.scatterChart = find("#chart-scatter");
    this.totalTile = find("#tile-total");
    this.ratingTiles = ratingTiles.map(({ rating, id }) => ({
      rating,
      count: find(`#tile-${id}`),
      share: find(`#tile-${id}-share`),
    }));
    this.adjustmentsText = find("#adjustments-text");
    this.adjustmentsChart = find("#chart-adjustments");
    this.speedText = find("#speed-text");
    this.speedChart = find("#chart-speed");
    this.hint = document.querySelector("#stats-hint");

    find("#stats-clear").addEventListener("click", () => this.clear());

    let rootWidth = 0;
    new ResizeObserver(() => {
      if (this.root.clientWidth === rootWidth) {
        return;
      }
      rootWidth = this.root.clientWidth;
      if (!this.root.hidden && this.unit) {
        this.render(this.unit);
      }
    }).observe(root);
  }

  render(unit) {
    this.unit = unit;
    const allAttempts = loadAttempts();
    const attempts = attemptsInUnit(allAttempts, unit);
    this.hint.hidden = allAttempts.length < attemptsBeforeHint;
    this.empty.hidden = attempts.length > 0;
    this.content.hidden = attempts.length === 0;
    if (attempts.length === 0) {
      this.empty.textContent =
        allAttempts.length === 0
          ? "Nothing yet. Pull a tape first."
          : `No attempts in ${unitNamePlural(unit)} yet.`;
      return;
    }
    drawScatterChart(this.scatterChart, attempts, unit);
    this.renderTiles(attempts, unit);
    this.renderAdjustments(attempts, unit);
    this.renderSpeed(attempts, unit);
  }

  renderTiles(attempts, unit) {
    this.totalTile.textContent = attempts.length;
    for (const tile of this.ratingTiles) {
      const count = attempts.filter((attempt) => ratingOf(unit, attempt) === tile.rating).length;
      tile.count.textContent = count;
      tile.share.textContent = `${Math.round((count / attempts.length) * 100)}%`;
    }
  }

  renderAdjustments(attempts, unit) {
    const result = adjustments(attempts);
    const enough = result.adjusted.length >= minimumAdjustedPulls;
    this.adjustmentsChart.hidden = !enough;
    if (!enough) {
      this.adjustmentsText.textContent = `Shows up after ${minimumAdjustedPulls} pulls where you move the tape after letting go. So far: ${result.adjusted.length}.`;
      return;
    }
    this.adjustmentsText.textContent = `Adjusted ${result.adjusted.length} of ${result.tracked.length} pulls: ${result.closer} closer, ${result.further} further off. Lines run from first let go to lock in.`;
    const ordered = [...result.adjusted].sort((first, second) => first.time - second.time);
    const firstOff = (attempt) => (attempt.firstStopMillimetres - attempt.targetMillimetres) / unit.millimetres;
    drawDotChart(this.adjustmentsChart, {
      label: "For every adjusted pull, how far off you were when you first let go and when you locked in",
      points: ordered.map((attempt, index) => ({
        x: index + 1,
        y: offIn(unit, attempt),
        className: `chart-dot-${sideOf(differenceIn(unit, attempt))}`,
        tooltip: attemptTooltip(unit, attempt, [
          { value: signedDifference(unit, firstOff(attempt)), label: "when you first let go" },
        ]),
      })),
      segments: ordered.map((attempt, index) => ({
        x1: index + 1,
        x2: index + 1,
        y1: firstOff(attempt),
        y2: offIn(unit, attempt),
        className: "chart-adjustment",
      })),
      xRange: { low: 1, high: Math.max(2, ordered.length), step: 1 },
      xPadding: 0.6,
      xTicks: ordered.length <= 10 ? ordered.map((attempt, index) => index + 1) : [1, Math.round(ordered.length / 2), ordered.length],
      xFormat: (value) => `#${value}`,
      xTitle: "Adjusted pull",
      yTitle: `Off (${unit.id})`,
      yFormat: signedNumber,
      zeroLabel: "Spot on",
    });
  }

  renderSpeed(attempts, unit) {
    const timed = timedAttempts(attempts);
    this.speedChart.hidden = timed.length === 0;
    if (timed.length === 0) {
      this.speedText.textContent = startsNextPull;
      return;
    }
    const secondsOf = (attempt) => attempt.durationMilliseconds / 1000;
    const typicalMiss = (group) => median(group.map((attempt) => Math.abs(offIn(unit, attempt))));
    const split = median(timed.map(secondsOf));
    const quick = timed.filter((attempt) => secondsOf(attempt) <= split);
    const careful = timed.filter((attempt) => secondsOf(attempt) > split);
    this.speedText.textContent =
      careful.length === 0
        ? `About ${split.toFixed(1)} s per pull.`
        : `Under ${split.toFixed(1)} s: usually ${usuallyOff(unit, typicalMiss(quick))}. Slower: ${usuallyOff(unit, typicalMiss(careful))}.`;
    drawDotChart(this.speedChart, {
      label: "How long each pull took against how far off it was",
      points: timed.map((attempt) => ({
        x: secondsOf(attempt),
        y: offIn(unit, attempt),
        className: `chart-dot-${sideOf(differenceIn(unit, attempt))}`,
        tooltip: attemptTooltip(unit, attempt, [{ value: `${secondsOf(attempt).toFixed(1)} s`, label: "to lock in" }]),
      })),
      xFormat: (value) => `${value}s`,
      xTitle: "Seconds to lock in",
      yTitle: `Off (${unit.id})`,
      yFormat: signedNumber,
      zeroLabel: "Spot on",
    });
  }

  clear() {
    const confirmed = window.confirm("Delete all your attempts? This can't be undone.");
    if (!confirmed) {
      return;
    }
    if (!clearAttempts()) {
      window.alert("Couldn't clear your stats, your browser blocked storage.");
      return;
    }
    this.render(this.unit);
    this.onCleared();
  }
}
