import { assumedPixelsPerMillimetre, units } from "./units.js";

const rulerNumbers = { cm: 10, in: 4 };
const rulerTicksPerNumber = { cm: 10, in: 8 };

const calibrationObjects = [
  {
    id: "card",
    name: "Any card",
    shape: "card",
    realSizeMillimetres: [85.6, 53.98],
    widthMillimetres: 85.6,
    heightMillimetres: 53.98,
    isMeasuredByHeight: true,
    canRunOffScreen: true,
  },
  {
    id: "euro-2",
    name: "€2 coin",
    shape: "coin",
    widthMillimetres: 25.75,
    heightMillimetres: 25.75,
    metal: "euro-2",
  },
  {
    id: "euro-1",
    name: "€1 coin",
    shape: "coin",
    widthMillimetres: 23.25,
    heightMillimetres: 23.25,
    metal: "euro-1",
  },
  {
    id: "quarter",
    name: "US quarter",
    shape: "coin",
    widthMillimetres: 24.26,
    heightMillimetres: 24.26,
    metal: "quarter",
  },
  {
    id: "a4",
    name: "A4 paper",
    shape: "paper",
    realSizeMillimetres: [210, 297],
    widthMillimetres: 210,
    heightMillimetres: 50,
    isHiddenOnSmallScreens: true,
  },
  {
    id: "ruler",
    name: "A ruler",
    shape: "ruler",
    widthMillimetres: 100,
    heightMillimetres: 14,
    canRunOffScreen: true,
  },
];

export class Calibration {
  constructor(root, { onDone }) {
    this.root = root;
    this.onDone = onDone;
    this.doneButton = root.querySelector("#calibration-done");
    this.hasAdjusted = false;
    this.picker = root.querySelector("#calibration-objects");
    this.pad = root.querySelector("#calibration-pad");
    this.drawing = root.querySelector("#calibration-drawing");
    this.handles = root.querySelectorAll(".calibration-handle");
    this.sizeInput = root.querySelector("#calibration-size");
    this.readout = root.querySelector("#calibration-readout");
    this.realSize = root.querySelector("#calibration-real-size");
    this.unitSwitch = root.querySelector("#calibration-unit-switch");
    this.pixelsPerMillimetre = assumedPixelsPerMillimetre;
    this.calibrationObject = calibrationObjects[0];
    this.unit = units.cm;
    this.drag = null;

    this.buildPicker();
    this.bindEvents();
  }

  isChoiceVisible(id) {
    const label = this.picker.querySelector(`input[value="${id}"]`).closest("label");
    return label.offsetParent !== null;
  }

  open({ pixelsPerMillimetre, isAlreadyCalibrated, unit }) {
    this.pixelsPerMillimetre = pixelsPerMillimetre;
    this.hasAdjusted = isAlreadyCalibrated;
    this.unit = unit;
    this.selectObject("card");
  }

  setUnit(unit) {
    this.unit = unit;
    if (!this.root.hidden) {
      this.selectObject(this.calibrationObject.id);
    }
  }

  buildPicker() {
    for (const calibrationObject of calibrationObjects) {
      const label = document.createElement("label");
      label.className = "object-choice";
      label.classList.toggle("is-hidden-on-small-screens", Boolean(calibrationObject.isHiddenOnSmallScreens));
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "calibration-object";
      input.value = calibrationObject.id;
      const text = document.createElement("span");
      text.textContent = calibrationObject.name;
      label.append(input, text);
      this.picker.append(label);
    }
  }

  bindEvents() {
    this.picker.addEventListener("change", (event) => {
      this.selectObject(event.target.value);
    });
    this.sizeInput.addEventListener("input", () => {
      this.adjust(Number(this.sizeInput.value));
    });
    this.root.querySelector("#calibration-smaller").addEventListener("click", () => {
      this.adjust(this.pixelsPerMillimetre - this.fineStep());
    });
    this.root.querySelector("#calibration-bigger").addEventListener("click", () => {
      this.adjust(this.pixelsPerMillimetre + this.fineStep());
    });
    this.doneButton.addEventListener("click", () => {
      this.onDone(this.pixelsPerMillimetre);
    });

    for (const handle of this.handles) {
      handle.addEventListener("pointerdown", (event) => this.startDrag(event, handle));
      handle.addEventListener("pointermove", (event) => this.moveDrag(event));
      handle.addEventListener("pointerup", (event) => this.endDrag(event));
      handle.addEventListener("pointercancel", (event) => this.endDrag(event));
    }

    const redrawRulerInNewColors = () => {
      if (!this.root.hidden && this.calibrationObject.shape === "ruler") {
        this.render();
      }
    };
    new MutationObserver(redrawRulerInNewColors).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redrawRulerInNewColors);

    window.addEventListener("resize", () => {
      if (!this.root.hidden) {
        if (!this.isChoiceVisible(this.calibrationObject.id)) {
          this.selectObject("card");
          return;
        }
        this.updateLimits();
        this.render();
      }
    });
  }

  measuredMillimetres() {
    const { widthMillimetres, heightMillimetres, isMeasuredByHeight } = this.calibrationObject;
    return isMeasuredByHeight ? heightMillimetres : widthMillimetres;
  }

  realSizeText() {
    const sizesInMillimetres = this.calibrationObject.realSizeMillimetres ?? [this.measuredMillimetres()];
    const sizes = sizesInMillimetres.map((millimetres) => Number((millimetres / this.unit.millimetres).toFixed(2)));
    return `Real size: ${sizes.join(" × ")} ${this.unit.id}`;
  }

  fineStep() {
    return 2 / this.measuredMillimetres();
  }

  selectObject(id) {
    const found = calibrationObjects.find((calibrationObject) => calibrationObject.id === id);
    if (!found) {
      throw new Error(`Unknown calibration object: ${id}`);
    }
    this.calibrationObject = found.shape === "ruler" ? { ...found, widthMillimetres: rulerNumbers[this.unit.id] * this.unit.millimetres } : found;
    const radio = this.picker.querySelector(`input[value="${id}"]`);
    radio.checked = true;
    const isRuler = found.shape === "ruler";
    this.realSize.hidden = isRuler;
    this.unitSwitch.hidden = !isRuler;
    if (!isRuler) {
      this.realSize.textContent = this.realSizeText();
    }
    this.drawing.className = `calibration-drawing calibration-${found.shape}`;
    if (found.metal) {
      this.drawing.dataset.metal = found.metal;
    } else {
      delete this.drawing.dataset.metal;
    }
    this.drawing.replaceChildren(...this.drawingParts(found));
    this.updateLimits();
    this.render();
  }

  drawingParts(calibrationObject) {
    if (calibrationObject.shape === "card") {
      const label = document.createElement("span");
      label.className = "card-label";
      label.textContent = "Loyalty card";
      const barcode = document.createElement("span");
      barcode.className = "card-barcode";
      return [label, barcode];
    }
    if (calibrationObject.shape === "ruler") {
      const canvas = document.createElement("canvas");
      canvas.className = "ruler-canvas";
      return [canvas];
    }
    if (calibrationObject.shape === "paper") {
      const label = document.createElement("span");
      label.className = "paper-label";
      label.textContent = "A4, short edge";
      return [label];
    }
    return [];
  }

  updateLimits() {
    const largestPixelsPerMillimetre = 12;
    if (this.calibrationObject.canRunOffScreen) {
      this.maximumPixelsPerMillimetre = largestPixelsPerMillimetre;
    } else {
      const handleRoom = 16;
      const availableWidth = this.pad.clientWidth - this.drawing.offsetLeft - handleRoom;
      const largestFit = availableWidth / this.calibrationObject.widthMillimetres;
      this.maximumPixelsPerMillimetre = Math.max(2, Math.min(largestPixelsPerMillimetre, largestFit));
    }
    this.minimumPixelsPerMillimetre = 1.5;
    this.sizeInput.min = String(this.minimumPixelsPerMillimetre);
    this.sizeInput.max = String(this.maximumPixelsPerMillimetre);
    this.pixelsPerMillimetre = this.clamp(this.pixelsPerMillimetre);
  }

  clamp(pixelsPerMillimetre) {
    return Math.min(this.maximumPixelsPerMillimetre, Math.max(this.minimumPixelsPerMillimetre, pixelsPerMillimetre));
  }

  adjust(pixelsPerMillimetre) {
    this.hasAdjusted = true;
    this.setPixelsPerMillimetre(pixelsPerMillimetre);
  }

  setPixelsPerMillimetre(pixelsPerMillimetre) {
    if (!Number.isFinite(pixelsPerMillimetre)) {
      return;
    }
    this.pixelsPerMillimetre = this.clamp(pixelsPerMillimetre);
    this.render();
  }

  render() {
    const { widthMillimetres, heightMillimetres } = this.calibrationObject;
    const width = widthMillimetres * this.pixelsPerMillimetre;
    const height = heightMillimetres * this.pixelsPerMillimetre;
    this.pad.style.setProperty("--drawing-width", `${width}px`);
    this.pad.style.setProperty("--drawing-height", `${height}px`);
    this.pad.style.setProperty("--pixels-per-millimetre", String(this.pixelsPerMillimetre));
    this.sizeInput.value = String(this.pixelsPerMillimetre);

    if (this.calibrationObject.shape === "ruler") {
      this.drawRuler(width, height);
    }

    const pixelsPerCentimetre = (this.pixelsPerMillimetre * 10).toFixed(1);
    const atLimit = this.pixelsPerMillimetre >= this.maximumPixelsPerMillimetre - 0.001;
    if (!this.hasAdjusted && this.calibrationObject.isMeasuredByHeight) {
      this.readout.textContent = "Hold your card against the left edge and match the height. The rest can run off the screen.";
    } else if (!this.hasAdjusted && this.calibrationObject.shape === "ruler") {
      this.readout.textContent = "Match the numbered marks you can see. The rest can run off the screen.";
    } else if (!this.hasAdjusted) {
      this.readout.textContent = "Hold the real object against the drawing to compare.";
    } else if (atLimit) {
      this.readout.textContent = "That's as big as it goes on this screen. If it still doesn't match, pick something smaller.";
    } else {
      this.readout.textContent = `1 cm is ${pixelsPerCentimetre} pixels on this screen.`;
    }
  }

  drawRuler(width, height) {
    const canvas = this.drawing.querySelector("canvas");
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const margin = 12;
    canvas.width = Math.ceil((width + margin * 2) * pixelRatio);
    canvas.height = Math.ceil((height + 16) * pixelRatio);
    canvas.style.width = `${width + margin * 2}px`;
    canvas.style.height = `${height + 16}px`;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.fillStyle = getComputedStyle(this.drawing).color;
    context.font = "600 11px Montserrat, system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "top";
    const ticksPerNumber = rulerTicksPerNumber[this.unit.id];
    const tickMillimetres = this.unit.millimetres / ticksPerNumber;
    const tickCount = rulerNumbers[this.unit.id] * ticksPerNumber;
    for (let tick = 0; tick <= tickCount; tick += 1) {
      const x = margin + tick * tickMillimetres * this.pixelsPerMillimetre;
      const isNumbered = tick % ticksPerNumber === 0;
      const isHalfway = tick % (ticksPerNumber / 2) === 0;
      const isQuarter = this.unit.id === "in" && tick % 2 === 0;
      const tickLength = isNumbered ? height : isHalfway ? height * 0.65 : isQuarter ? height * 0.5 : height * 0.4;
      context.fillRect(x - 0.5, 0, 1, tickLength);
      if (isNumbered) {
        context.fillText(String(tick / ticksPerNumber), x, height + 2);
      }
    }
  }

  startDrag(event, handle) {
    const side = handle.dataset.side;
    const isHorizontal = side === "left" || side === "right";
    this.drag = {
      pointerId: event.pointerId,
      handle,
      isHorizontal,
      outwardDirection: side === "right" || side === "bottom" ? 1 : -1,
      startPosition: isHorizontal ? event.clientX : event.clientY,
      startPixelsPerMillimetre: this.pixelsPerMillimetre,
      draggedSideMillimetres: isHorizontal ? this.calibrationObject.widthMillimetres : this.calibrationObject.heightMillimetres,
    };
    handle.setPointerCapture(event.pointerId);
    handle.classList.add("is-dragging");
  }

  moveDrag(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) {
      return;
    }
    const position = this.drag.isHorizontal ? event.clientX : event.clientY;
    const grownPixels = (position - this.drag.startPosition) * this.drag.outwardDirection;
    this.adjust(this.drag.startPixelsPerMillimetre + grownPixels / this.drag.draggedSideMillimetres);
  }

  endDrag(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) {
      return;
    }
    this.drag.handle.classList.remove("is-dragging");
    this.drag = null;
  }
}
