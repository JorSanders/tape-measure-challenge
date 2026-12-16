import { differenceIn, pulledIn, ratingOf, targetIn } from "./stats.js";

const svgNamespace = "http://www.w3.org/2000/svg";

function createSvgElement(name, attributes = {}, parent = null) {
  const created = document.createElementNS(svgNamespace, name);
  for (const [attribute, value] of Object.entries(attributes)) {
    created.setAttribute(attribute, String(value));
  }
  if (parent) {
    parent.append(created);
  }
  return created;
}

function niceMaximum(value) {
  if (value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const nice = [1, 2, 2.5, 5, 10].find((step) => normalized <= step);
  return nice * magnitude;
}

function niceCeiling(value, tickCount) {
  const step = niceMaximum(value / tickCount);
  return Math.ceil(value / step) * step;
}

function tickValues(maximum, count) {
  const step = niceMaximum(maximum / count);
  const values = [];
  for (let value = 0; value <= maximum + step / 1000; value += step) {
    values.push(Number(value.toFixed(6)));
  }
  return values;
}

function formatDate(time) {
  return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function prepareContainer(container, height) {
  container.replaceChildren();
  const width = Math.max(280, container.clientWidth);
  const svg = createSvgElement("svg", {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    class: "chart-svg",
    role: "img",
  });
  const tooltip = document.createElement("div");
  tooltip.className = "chart-tooltip";
  tooltip.hidden = true;
  container.append(svg, tooltip);
  return { svg, tooltip, width };
}

function showTooltip(tooltip, container, x, y, lines) {
  const rows = lines.map(({ value, label, key }) => {
    const row = document.createElement("div");
    row.className = "chart-tooltip-row";
    if (key) {
      const swatch = document.createElement("span");
      swatch.className = `chart-key chart-key-${key}`;
      row.append(swatch);
    }
    const strong = document.createElement("strong");
    strong.textContent = value;
    row.append(strong);
    if (label) {
      const span = document.createElement("span");
      span.textContent = label;
      row.append(span);
    }
    return row;
  });
  tooltip.replaceChildren(...rows);
  tooltip.hidden = false;
  const containerWidth = container.clientWidth;
  const tooltipWidth = tooltip.offsetWidth;
  const left = x + 14 + tooltipWidth > containerWidth ? x - 14 - tooltipWidth : x + 14;
  tooltip.style.left = `${Math.max(0, left)}px`;
  tooltip.style.top = `${Math.max(0, y - tooltip.offsetHeight / 2)}px`;
}

function hideTooltip(tooltip) {
  tooltip.hidden = true;
}

function drawHorizontalGrid(svg, { left, right, top, bottom }, maximum, count, format) {
  const grid = createSvgElement("g", { class: "chart-grid" }, svg);
  for (const value of tickValues(maximum, count)) {
    const y = bottom - (value / maximum) * (bottom - top);
    createSvgElement("line", { x1: left, x2: right, y1: y, y2: y, class: value === 0 ? "chart-baseline" : "chart-gridline" }, grid);
    const label = createSvgElement("text", { x: left - 8, y, class: "chart-tick", "text-anchor": "end", "dominant-baseline": "middle" }, grid);
    label.textContent = format(value);
  }
}

function pointerPosition(event, svg) {
  const box = svg.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

function addKeyboardStepping(svg, count, showIndex, hide) {
  let focusedIndex = count - 1;
  svg.setAttribute("tabindex", "0");
  svg.addEventListener("focus", () => showIndex(focusedIndex));
  svg.addEventListener("blur", hide);
  svg.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      focusedIndex = Math.max(0, focusedIndex - 1);
    } else if (event.key === "ArrowRight") {
      focusedIndex = Math.min(count - 1, focusedIndex + 1);
    } else if (event.key === "Home") {
      focusedIndex = 0;
    } else if (event.key === "End") {
      focusedIndex = count - 1;
    } else {
      return;
    }
    event.preventDefault();
    showIndex(focusedIndex);
  });
}

export function drawScatterChart(container, attempts, unit) {
  const height = 320;
  const { svg, tooltip, width } = prepareContainer(container, height);
  const plotRight = Math.min(width - 20, 44 + (height - 56) * 1.6);
  const plot = { left: 44, right: plotRight, top: 32, bottom: height - 40 };
  const targets = attempts.map((attempt) => targetIn(unit, attempt));
  const pulled = attempts.map((attempt) => pulledIn(unit, attempt));
  const maximum = niceCeiling(Math.max(...targets, ...pulled) * 1.05, 5);
  const xFor = (value) => plot.left + (Math.min(value, maximum) / maximum) * (plot.right - plot.left);
  const yFor = (value) => plot.bottom - (Math.min(value, maximum) / maximum) * (plot.bottom - plot.top);

  svg.setAttribute("aria-label", `What you pulled against the target, in ${unit.id === "cm" ? "centimetres" : "inches"}`);
  drawHorizontalGrid(svg, plot, maximum, 4, (value) => `${value}`);

  const xAxis = createSvgElement("g", { class: "chart-grid" }, svg);
  for (const value of tickValues(maximum, 5)) {
    const label = createSvgElement("text", { x: xFor(value), y: plot.bottom + 20, class: "chart-tick", "text-anchor": "middle" }, xAxis);
    label.textContent = `${value}`;
  }
  const xTitle = createSvgElement("text", { x: plot.right, y: plot.bottom + 36, class: "chart-axis-title", "text-anchor": "end" }, xAxis);
  xTitle.textContent = `Target (${unit.id})`;
  const yTitle = createSvgElement("text", { x: plot.left - 36, y: plot.top - 16, class: "chart-axis-title" }, xAxis);
  yTitle.textContent = `Pulled (${unit.id})`;

  createSvgElement("line", { x1: xFor(0), y1: yFor(0), x2: xFor(maximum), y2: yFor(maximum), class: "chart-reference" }, svg);
  const referenceLabel = createSvgElement("text", { x: xFor(maximum) - 4, y: yFor(maximum) + 14, class: "chart-reference-label", "text-anchor": "end" }, svg);
  referenceLabel.textContent = "Spot on";

  const dots = createSvgElement("g", {}, svg);
  const differences = attempts.map((attempt) => differenceIn(unit, attempt));
  const positions = attempts.map((attempt, index) => {
    const x = xFor(targets[index]);
    const y = yFor(pulled[index]);
    createSvgElement("circle", { cx: x, cy: y, r: 4, class: `chart-dot chart-dot-${sideOf(differences[index])}` }, dots);
    return { x, y };
  });

  const focusDot = createSvgElement("circle", { r: 7, class: "chart-focus-ring", visibility: "hidden" }, svg);
  const showIndex = (index) => {
    const attempt = attempts[index];
    const difference = differences[index];
    focusDot.setAttribute("cx", positions[index].x);
    focusDot.setAttribute("cy", positions[index].y);
    focusDot.setAttribute("visibility", "visible");
    showTooltip(tooltip, container, positions[index].x, positions[index].y, [
      { value: unit.format(unit.round(pulled[index])), label: `for ${unit.formatTarget(Math.round(targets[index]))}` },
      { value: differenceLabel(unit, difference), label: ratingOf(unit, attempt), key: sideOf(difference) },
      { value: `#${index + 1}`, label: formatDate(attempt.time) },
    ]);
  };
  const hide = () => {
    focusDot.setAttribute("visibility", "hidden");
    hideTooltip(tooltip);
  };
  const overlay = createSvgElement("rect", { x: 0, y: 0, width, height, class: "chart-overlay" }, svg);
  overlay.addEventListener("pointermove", (event) => {
    const pointer = pointerPosition(event, svg);
    let nearestIndex = -1;
    let nearestDistance = 24;
    positions.forEach((position, index) => {
      const distance = Math.hypot(position.x - pointer.x, position.y - pointer.y);
      if (distance <= nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    if (nearestIndex === -1) {
      hide();
      return;
    }
    showIndex(nearestIndex);
  });
  overlay.addEventListener("pointerleave", hide);
  addKeyboardStepping(svg, attempts.length, showIndex, hide);
}

export function sideOf(difference) {
  if (difference === 0) {
    return "neutral";
  }
  return difference > 0 ? "over" : "short";
}

export function differenceLabel(unit, difference) {
  if (difference === 0) {
    return "Spot on";
  }
  return `${unit.format(Math.abs(difference))} ${difference > 0 ? "over" : "short"}`;
}

function niceRange(minimum, maximum, count) {
  const low = Math.min(minimum, 0);
  const high = Math.max(maximum, 0);
  const step = niceMaximum((high - low || 1) / count);
  return { low: Math.floor(low / step) * step, high: Math.ceil(high / step) * step || step, step };
}

function rangeTicks({ low, high, step }) {
  const values = [];
  for (let value = low; value <= high + step / 1000; value += step) {
    values.push(Number(value.toFixed(6)));
  }
  return values;
}

export function drawDotChart(container, options) {
  const { label, points, segments = [], xTitle, yTitle, xFormat = String, yFormat = String, zeroLabel = null } = options;
  const height = options.height ?? 260;
  const { svg, tooltip, width } = prepareContainer(container, height);
  const plot = { left: 48, right: width - 16, top: 32, bottom: height - 40 };
  svg.setAttribute("aria-label", label);

  const allY = [...points.map((point) => point.y), ...segments.flatMap((segment) => [segment.y1, segment.y2])];
  const allX = [...points.map((point) => point.x), ...segments.flatMap((segment) => [segment.x1, segment.x2])];
  const yRange = options.yRange ?? niceRange(Math.min(...allY), Math.max(...allY), 4);
  const xRange = options.xRange ?? niceRange(Math.min(...allX), Math.max(...allX), 5);
  const xPadding = options.xPadding ?? 0;
  const xFor = (value) =>
    plot.left + ((value - xRange.low + xPadding) / (xRange.high - xRange.low + 2 * xPadding)) * (plot.right - plot.left);
  const yFor = (value) => plot.bottom - ((value - yRange.low) / (yRange.high - yRange.low)) * (plot.bottom - plot.top);

  const grid = createSvgElement("g", { class: "chart-grid" }, svg);
  for (const value of options.yTicks ?? rangeTicks(yRange)) {
    const y = yFor(value);
    createSvgElement("line", { x1: plot.left, x2: plot.right, y1: y, y2: y, class: "chart-gridline" }, grid);
    const tick = createSvgElement("text", { x: plot.left - 8, y, class: "chart-tick", "text-anchor": "end", "dominant-baseline": "middle" }, grid);
    tick.textContent = yFormat(value);
  }
  for (const value of options.xTicks ?? rangeTicks(xRange)) {
    const tick = createSvgElement("text", { x: xFor(value), y: plot.bottom + 20, class: "chart-tick", "text-anchor": "middle" }, grid);
    tick.textContent = xFormat(value);
  }
  if (xTitle) {
    const title = createSvgElement("text", { x: plot.right, y: plot.bottom + 36, class: "chart-axis-title", "text-anchor": "end" }, grid);
    title.textContent = xTitle;
  }
  if (yTitle) {
    const title = createSvgElement("text", { x: plot.left - 40, y: plot.top - 16, class: "chart-axis-title" }, grid);
    title.textContent = yTitle;
  }
  if (zeroLabel !== null && yRange.low < 0 && yRange.high > 0) {
    createSvgElement("line", { x1: plot.left, x2: plot.right, y1: yFor(0), y2: yFor(0), class: "chart-reference" }, svg);
    const text = createSvgElement("text", { x: plot.right - 4, y: yFor(0) - 6, class: "chart-reference-label", "text-anchor": "end" }, svg);
    text.textContent = zeroLabel;
  }

  const lines = createSvgElement("g", {}, svg);
  for (const segment of segments) {
    createSvgElement("line", {
      x1: xFor(segment.x1),
      y1: yFor(segment.y1),
      x2: xFor(segment.x2),
      y2: yFor(segment.y2),
      class: segment.className,
    }, lines);
  }

  const dots = createSvgElement("g", {}, svg);
  const positions = points.map((point) => {
    const x = xFor(point.x);
    const y = yFor(point.y);
    createSvgElement("circle", { cx: x, cy: y, r: point.radius ?? 4, class: `chart-dot ${point.className}` }, dots);
    return { x, y };
  });

  const focusDot = createSvgElement("circle", { r: 7, class: "chart-focus-ring", visibility: "hidden" }, svg);
  const showIndex = (index) => {
    focusDot.setAttribute("cx", positions[index].x);
    focusDot.setAttribute("cy", positions[index].y);
    focusDot.setAttribute("visibility", "visible");
    showTooltip(tooltip, container, positions[index].x, positions[index].y, points[index].tooltip);
  };
  const hide = () => {
    focusDot.setAttribute("visibility", "hidden");
    hideTooltip(tooltip);
  };
  const overlay = createSvgElement("rect", { x: 0, y: 0, width, height, class: "chart-overlay" }, svg);
  overlay.addEventListener("pointermove", (event) => {
    const pointer = pointerPosition(event, svg);
    let nearestIndex = -1;
    let nearestDistance = 24;
    positions.forEach((position, index) => {
      const distance = Math.hypot(position.x - pointer.x, position.y - pointer.y);
      if (distance <= nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    if (nearestIndex === -1) {
      hide();
      return;
    }
    showIndex(nearestIndex);
  });
  overlay.addEventListener("pointerleave", hide);
  if (points.length > 0) {
    addKeyboardStepping(svg, points.length, showIndex, hide);
  }
  return { xFor, yFor };
}
