import { assumedPixelsPerMillimetre } from "./units.js";

const calibrationObjects = [
  {
    id: "card",
    name: "Bank card",
    detail: "Any bank, credit or ID card works, they are all 85.6 by 53.98 mm. Line up the top left corner and resize until the drawing hides behind your card.",
    shape: "card",
    widthMillimetres: 85.6,
    heightMillimetres: 53.98,
  },
  {
    id: "euro-2",
    name: "€2 coin",
    detail: "25.75 mm across. Put the coin over the drawing and resize until the edge just hides behind it.",
    shape: "coin",
    widthMillimetres: 25.75,
    heightMillimetres: 25.75,
    metal: "euro-2",
  },
  {
    id: "euro-1",
    name: "€1 coin",
    detail: "23.25 mm across. Put the coin over the drawing and resize until the edge just hides behind it.",
    shape: "coin",
    widthMillimetres: 23.25,
    heightMillimetres: 23.25,
    metal: "euro-1",
  },
  {
    id: "quarter",
    name: "US quarter",
    detail: "24.26 mm across. Put the coin over the drawing and resize until the edge just hides behind it.",
    shape: "coin",
    widthMillimetres: 24.26,
    heightMillimetres: 24.26,
    metal: "quarter",
  },
  {
    id: "a4",
    name: "A4 paper",
    detail: "The short edge is 210 mm. Hold the sheet against the screen with its corner on the top left of the drawing. Needs a laptop or bigger.",
    shape: "paper",
    widthMillimetres: 210,
    heightMillimetres: 50,
  },
  {
    id: "ruler",
    name: "A ruler",
    detail: "Hold it against the screen and match 0 to 10 cm.",
    shape: "ruler",
    widthMillimetres: 100,
    heightMillimetres: 14,
  },
];

const padInset = 24;

export class Calibration {
  constructor(root, { onDone }) {
    this.root = root;
    this.onDone = onDone;
    this.doneButton = root.querySelector("#calibration-done");
    this.hasAdjusted = false;
    this.picker = root.querySelector("#calibration-objects");
    this.detail = root.querySelector("#calibration-detail");
    this.pad = root.querySelector("#calibration-pad");
    this.drawing = root.querySelector("#calibration-drawing");
    this.handle = root.querySelector("#calibration-handle");
    this.sizeInput = root.querySelector("#calibration-size");
    this.readout = root.querySelector("#calibration-readout");
    this.pixelsPerMillimetre = assumedPixelsPerMillimetre;
    this.calibrationObject = calibrationObjects[0];
    this.activePointerId = null;

    this.buildPicker();
    this.bindEvents();
  }

  open({ pixelsPerMillimetre, isAlreadyCalibrated }) {
    this.pixelsPerMillimetre = pixelsPerMillimetre;
    this.hasAdjusted = isAlreadyCalibrated;
    this.doneButton.disabled = !isAlreadyCalibrated;
    this.selectObject("card");
  }

  buildPicker() {
    for (const calibrationObject of calibrationObjects) {
      const label = document.createElement("label");
      label.className = "object-choice";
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
      if (this.hasAdjusted) {
        this.onDone(this.pixelsPerMillimetre);
      }
    });

    this.handle.addEventListener("pointerdown", (event) => this.startDrag(event));
    this.handle.addEventListener("pointermove", (event) => this.moveDrag(event));
    this.handle.addEventListener("pointerup", (event) => this.endDrag(event));
    this.handle.addEventListener("pointercancel", (event) => this.endDrag(event));

    window.addEventListener("resize", () => {
      if (!this.root.hidden) {
        this.updateLimits();
        this.render();
      }
    });
  }

  isUpright() {
    return this.calibrationObject.shape === "card" && window.matchMedia("(max-width: 37.5rem)").matches;
  }

  drawnSize() {
    const { widthMillimetres, heightMillimetres } = this.calibrationObject;
    if (this.isUpright()) {
      return { widthMillimetres: heightMillimetres, heightMillimetres: widthMillimetres };
    }
    return { widthMillimetres, heightMillimetres };
  }

  fineStep() {
    return 0.5 / this.drawnSize().widthMillimetres;
  }

  selectObject(id) {
    const found = calibrationObjects.find((calibrationObject) => calibrationObject.id === id);
    if (!found) {
      throw new Error(`Unknown calibration object: ${id}`);
    }
    this.calibrationObject = found;
    const radio = this.picker.querySelector(`input[value="${id}"]`);
    radio.checked = true;
    this.detail.textContent = found.detail;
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
      const chip = document.createElement("span");
      chip.className = "card-chip";
      const number = document.createElement("span");
      number.className = "card-number";
      number.textContent = "1234 5678 9012 3456";
      return [chip, number];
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
    const availableWidth = this.pad.clientWidth - padInset * 2;
    const largestFit = availableWidth / this.drawnSize().widthMillimetres;
    this.maximumPixelsPerMillimetre = Math.max(2, Math.min(12, largestFit));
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
    this.doneButton.disabled = false;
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
    const { widthMillimetres, heightMillimetres } = this.drawnSize();
    const width = widthMillimetres * this.pixelsPerMillimetre;
    const height = heightMillimetres * this.pixelsPerMillimetre;
    this.drawing.classList.toggle("is-upright", this.isUpright());
    this.pad.style.setProperty("--drawing-width", `${width}px`);
    this.pad.style.setProperty("--drawing-height", `${height}px`);
    this.pad.style.setProperty("--pixels-per-millimetre", String(this.pixelsPerMillimetre));
    this.sizeInput.value = String(this.pixelsPerMillimetre);

    if (this.calibrationObject.shape === "ruler") {
      this.drawRuler(width, height);
    }

    const pixelsPerCentimetre = (this.pixelsPerMillimetre * 10).toFixed(1);
    const atLimit = this.pixelsPerMillimetre >= this.maximumPixelsPerMillimetre - 0.001;
    if (!this.hasAdjusted) {
      this.readout.textContent = "Drag the handle or the slider until it matches, then you can play.";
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
    for (let millimetre = 0; millimetre <= 100; millimetre += 1) {
      const x = margin + millimetre * this.pixelsPerMillimetre;
      const isCentimetre = millimetre % 10 === 0;
      const tickLength = isCentimetre ? height : millimetre % 5 === 0 ? height * 0.65 : height * 0.4;
      context.fillRect(x - 0.5, 0, 1, tickLength);
      if (isCentimetre) {
        context.fillText(String(millimetre / 10), x, height + 2);
      }
    }
  }

  startDrag(event) {
    this.activePointerId = event.pointerId;
    this.handle.setPointerCapture(event.pointerId);
    this.handle.classList.add("is-dragging");
  }

  moveDrag(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    const drawingLeft = this.drawing.getBoundingClientRect().left;
    const width = event.clientX - drawingLeft;
    this.adjust(width / this.drawnSize().widthMillimetres);
  }

  endDrag(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    this.activePointerId = null;
    this.handle.classList.remove("is-dragging");
  }
}
