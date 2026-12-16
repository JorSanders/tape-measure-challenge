import { prefersReducedMotion, wait } from "./units.js";

const markingInk = "#161616";
const markingRed = "#c8102e";
const markingFont = "Arial, Helvetica, sans-serif";
const markingCondensing = 0.8;
const longestTickRatio = 0.3;
const classMarks = [
  { text: "5m", millimetre: 35, frame: "box" },
  { text: "II", millimetre: 45, frame: "oval" },
];
const retractEasingPower = 2.2;
const hookBounceTime = 160;
const retractSettleTime = 350;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function animate(duration, drawFrame) {
  return new Promise((resolve) => {
    const startTime = performance.now();
    const step = (time) => {
      const progress = clamp((time - startTime) / duration, 0, 1);
      drawFrame(progress);
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

export class TapeMeasure {
  constructor(stage, { onLengthChange, onSubmit, onAction }) {
    this.stage = stage;
    this.onLengthChange = onLengthChange;
    this.onSubmit = onSubmit;
    this.onAction = onAction;
    this.track = stage.querySelector(".stage-track");
    this.actionButton = stage.querySelector(".tape-action");
    this.tipResult = stage.querySelector(".tip-result");
    this.statsHint = stage.querySelector(".stats-hint");
    this.tapeMeasure = stage.querySelector(".tape-measure");
    this.tape = stage.querySelector(".tape");
    this.canvas = stage.querySelector(".tape-markings");
    this.hook = stage.querySelector(".tape-hook");
    this.targetMarker = stage.querySelector(".marker-target");
    this.guessMarker = stage.querySelector(".marker-guess");
    this.dimension = stage.querySelector(".dimension");

    this.context = this.canvas.getContext("2d");
    if (!this.context) {
      throw new Error("This browser can't draw on a canvas, so the tape has no markings.");
    }

    this.pixelsPerMillimetre = 96 / 25.4;
    this.unit = null;
    this.length = 0;
    this.desiredLength = 0;
    this.minimumLength = 0;
    this.maximumLength = 0;
    this.interactive = false;
    this.activePointerId = null;
    this.dragOffset = 0;
    this.firstTouchTime = null;
    this.firstStopMillimetres = null;
    this.animationFrame = null;
    this.lastFrameTime = 0;
    this.vertical = true;
    this.scale = 1;
    this.trackOffset = 0;
    this.lengthAxisSize = 0;

    this.bindEvents();
  }

  bindEvents() {
    this.tape.addEventListener("pointerdown", (event) => this.startDrag(event));
    this.stage.querySelector(".tape-housing").addEventListener("pointerdown", (event) => this.startDrag(event));
    this.tape.addEventListener("pointermove", (event) => this.moveDrag(event));
    this.tape.addEventListener("pointerup", (event) => this.endDrag(event));
    this.tape.addEventListener("pointercancel", (event) => this.endDrag(event));
    this.hook.addEventListener("keydown", (event) => this.handleKey(event));
    this.actionButton.addEventListener("click", () => this.onAction());
  }

  showAction(label) {
    this.actionButton.textContent = label;
    this.actionButton.disabled = false;
    this.actionButton.classList.add("is-visible");
    this.positionAction();
    this.statsHint.classList.toggle("is-visible", this.tipResult.classList.contains("is-visible"));
  }

  hideAction() {
    this.actionButton.disabled = true;
    this.actionButton.classList.remove("is-visible");
    this.statsHint.classList.remove("is-visible");
  }

  focusAction() {
    this.actionButton.focus({ preventScroll: true });
  }

  positionAction() {
    const gap = 14;
    const hookPosition = this.lengthAxisSize - (this.slotX + this.length);
    const halfHeight = this.actionButton.offsetHeight / 2;
    const tapeLeftEdge = this.trackOffset + (64 + 8) * this.scale;
    const besideTape = tapeLeftEdge - gap;
    this.actionButton.style.left = `${besideTape - this.actionButton.offsetWidth / 2}px`;
    if (!this.tipResult.classList.contains("is-visible")) {
      this.actionButton.style.top = `${Math.max(halfHeight + 4, hookPosition)}px`;
      return;
    }
    const tipHalfHeight = this.tipResult.offsetHeight / 2;
    const tipCentre = Math.max(tipHalfHeight + 4, hookPosition - tipHalfHeight - 2);
    this.tipResult.style.left = `${besideTape}px`;
    this.tipResult.style.top = `${tipCentre}px`;
    this.actionButton.style.top = `${tipCentre + tipHalfHeight + 10 + halfHeight}px`;
    this.positionStatsHint();
  }

  positionStatsHint() {
    if (this.statsHint.hidden) {
      return;
    }
    const stageBox = this.stage.getBoundingClientRect();
    const buttonBox = this.actionButton.getBoundingClientRect();
    const left = buttonBox.right - stageBox.left - this.statsHint.offsetWidth;
    this.statsHint.style.left = `${Math.max(8, left)}px`;
    this.statsHint.style.top = `${buttonBox.bottom - stageBox.top + 10}px`;
  }

  configure({ pixelsPerMillimetre, unit }) {
    this.pixelsPerMillimetre = pixelsPerMillimetre;
    this.unit = unit;
    this.layout();
  }

  layout() {
    const stageWidth = this.stage.clientWidth;
    const stageHeight = this.stage.clientHeight;
    const scale = clamp(Math.min(stageWidth / 420, stageHeight / 640), 0.7, 1);
    this.scale = scale;
    this.stage.style.setProperty("--scale", String(scale));
    const housingInset = 20;
    this.lengthAxisSize = stageHeight;
    this.trackOffset = stageWidth - housingInset - (64 + 140) * scale;
    this.track.style.width = `${stageHeight}px`;
    this.track.style.height = `${300 * scale}px`;
    this.track.style.transform = `translate(${this.trackOffset}px, ${stageHeight}px) rotate(-90deg)`;
    const tapeLeftEdge = this.trackOffset + (64 + 8) * scale;
    this.stage.parentElement.style.setProperty("--tape-column", `${Math.round(stageWidth - tapeLeftEdge + 16)}px`);
    this.slotX = (16 + 140) * scale;
    this.tuck = 24 * scale;
    this.minimumLength = 6 * scale;
    this.maximumLength = Math.max(this.minimumLength, this.lengthAxisSize - this.slotX - 28 * scale);
    this.tape.style.left = `${this.slotX - this.tuck}px`;
    this.length = clamp(this.length, this.minimumLength, this.maximumLength);
    this.desiredLength = clamp(this.desiredLength, this.minimumLength, this.maximumLength);
    this.applyLength();
    this.drawMarkings();
  }

  get maximumMillimetres() {
    return this.maximumLength / this.pixelsPerMillimetre;
  }

  get pulledMillimetres() {
    return this.desiredLength / this.pixelsPerMillimetre;
  }

  setInteractive(interactive) {
    this.interactive = interactive;
    this.stage.classList.toggle("is-interactive", interactive);
    this.hook.tabIndex = interactive ? 0 : -1;
    this.hook.setAttribute("aria-disabled", String(!interactive));
  }

  focusHook() {
    this.hook.focus({ preventScroll: true });
  }

  pointerPosition(event) {
    const stageBox = this.stage.getBoundingClientRect();
    return this.lengthAxisSize - (event.clientY - stageBox.top - this.stage.clientTop);
  }

  startDrag(event) {
    if (!this.interactive || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.tape.setPointerCapture(event.pointerId);
    this.dragOffset = this.pointerPosition(event) - (this.slotX + this.length);
    this.stage.classList.add("is-dragging");
    this.firstTouchTime ??= Date.now();
  }

  moveDrag(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    this.setDesiredLength(this.pointerPosition(event) - this.slotX - this.dragOffset);
  }

  endDrag(event) {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    this.activePointerId = null;
    this.stage.classList.remove("is-dragging");
    this.firstStopMillimetres ??= this.pulledMillimetres;
  }

  handleKey(event) {
    if (!this.interactive) {
      return;
    }
    const millimetre = this.pixelsPerMillimetre;
    const steps = {
      ArrowUp: millimetre,
      ArrowRight: millimetre,
      ArrowDown: -millimetre,
      ArrowLeft: -millimetre,
      PageUp: millimetre * 10,
      PageDown: -millimetre * 10,
    };
    if (event.key in steps) {
      this.firstTouchTime ??= Date.now();
      const multiplier = event.shiftKey ? 10 : 1;
      this.setDesiredLength(this.desiredLength + steps[event.key] * multiplier);
    } else if (event.key === "Home") {
      this.setDesiredLength(this.minimumLength);
    } else if (event.key === "End") {
      this.setDesiredLength(this.maximumLength);
    } else if (event.key === "Enter") {
      this.onSubmit();
    } else {
      return;
    }
    event.preventDefault();
  }

  setDesiredLength(length, { notify = true } = {}) {
    this.desiredLength = clamp(length, this.minimumLength, this.maximumLength);
    if (notify) {
      this.onLengthChange(this.pulledMillimetres);
    }
    if (this.animationFrame === null) {
      this.lastFrameTime = performance.now();
      this.animationFrame = requestAnimationFrame((time) => this.followDesiredLength(time));
    }
  }

  followDesiredLength(time) {
    const elapsedSeconds = Math.min(0.05, (time - this.lastFrameTime) / 1000);
    this.lastFrameTime = time;
    const smoothing = prefersReducedMotion() ? 1 : 1 - Math.exp(-elapsedSeconds * 28);
    this.length += (this.desiredLength - this.length) * smoothing;
    if (Math.abs(this.desiredLength - this.length) < 0.1) {
      this.length = this.desiredLength;
    }
    this.applyLength();
    if (this.length === this.desiredLength) {
      this.animationFrame = null;
      return;
    }
    this.animationFrame = requestAnimationFrame((nextTime) => this.followDesiredLength(nextTime));
  }

  settle() {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
    this.length = this.desiredLength;
    this.applyLength();
  }

  applyLength() {
    this.tape.style.width = `${this.length + this.tuck}px`;
    if (this.actionButton.classList.contains("is-visible")) {
      this.positionAction();
    }
  }

  async hint() {
    if (!this.interactive || prefersReducedMotion()) {
      return;
    }
    this.setDesiredLength(this.minimumLength + 18, { notify: false });
    await wait(320);
    if (this.activePointerId === null && this.interactive) {
      this.setDesiredLength(this.minimumLength, { notify: false });
    }
  }

  async reveal({ targetMillimetres, targetLabel, guessLabel, differenceLabel, tipLabel }) {
    this.setInteractive(false);
    this.settle();
    this.tape.classList.add("is-flipped");
    await wait(800);

    const targetX = this.slotX + targetMillimetres * this.pixelsPerMillimetre;
    const guessX = this.slotX + this.length;
    this.targetMarker.style.left = `${targetX}px`;
    this.targetMarker.querySelector(".marker-value").textContent = targetLabel;
    this.guessMarker.style.left = `${guessX}px`;
    this.guessMarker.querySelector(".marker-value").textContent = guessLabel;
    this.dimension.style.left = `${Math.min(targetX, guessX)}px`;
    this.dimension.style.width = `${Math.abs(targetX - guessX)}px`;
    this.dimension.dataset.from = guessX < targetX ? "left" : "right";
    this.dimension.classList.toggle("is-tiny", Math.abs(targetX - guessX) < 4);
    this.dimension.classList.toggle("is-close", Math.abs(targetX - guessX) < 40);
    this.stage.dataset.targetSide = targetX < guessX ? "before" : "after";
    this.stage.classList.toggle("is-near-target", Math.abs(targetX - guessX) < 64);
    this.tipResult.textContent = tipLabel;
    this.tipResult.classList.add("is-visible");
    this.positionAction();
    this.dimension.querySelector(".dimension-label").textContent = differenceLabel;

    this.stage.classList.add("is-revealed");
    await wait(900);
  }

  async retract() {
    this.stage.classList.remove("is-revealed");
    this.tipResult.classList.remove("is-visible");
    this.tape.classList.add("is-retracting");
    await wait(250);

    const startLength = this.length;
    const distance = startLength - this.minimumLength;
    const isAnimated = distance > 0 && !prefersReducedMotion();

    if (isAnimated) {
      const duration = clamp(280 + distance * 0.5, 320, 900);
      const whipDegrees = Math.min(0.5, distance / 1200);
      this.tape.style.transformOrigin = `${this.tuck}px 50%`;
      await animate(duration, (progress) => {
        const sway = Math.sin(progress * Math.PI * 6) * Math.sin(progress * Math.PI);
        this.length = startLength - distance * Math.pow(progress, retractEasingPower);
        this.tape.style.transform = `rotate(${whipDegrees * sway}deg)`;
        this.applyLength();
      });
      this.tape.style.transform = "";
      this.tape.style.transformOrigin = "";
    }

    this.length = this.minimumLength;
    this.desiredLength = this.minimumLength;
    this.firstTouchTime = null;
    this.firstStopMillimetres = null;
    this.applyLength();

    this.tapeMeasure.classList.remove("is-snapping");
    void this.tapeMeasure.offsetWidth;
    this.tapeMeasure.classList.add("is-snapping");

    this.tape.classList.add("is-resetting");
    this.tape.classList.remove("is-flipped", "is-retracting");
    void this.tape.offsetWidth;
    this.tape.classList.remove("is-resetting");

    if (isAnimated) {
      const bounce = Math.min(3 * this.scale, distance * 0.03);
      await animate(hookBounceTime, (progress) => {
        this.length = this.minimumLength + bounce * Math.sin(progress * Math.PI) * (1 - progress);
        this.applyLength();
      });
    }
    await wait(retractSettleTime - hookBounceTime);
  }

  reset() {
    this.stage.classList.remove("is-revealed", "is-dragging");
    this.tape.classList.add("is-resetting");
    this.tape.classList.remove("is-flipped", "is-retracting");
    void this.tape.offsetWidth;
    this.tape.classList.remove("is-resetting");
    this.length = this.minimumLength;
    this.desiredLength = this.minimumLength;
    this.firstTouchTime = null;
    this.firstStopMillimetres = null;
    this.applyLength();
  }

  drawMarkings() {
    if (!this.unit) {
      return;
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.ceil(this.maximumLength + this.tuck + 8);
    const height = this.tape.clientHeight;
    this.canvas.width = Math.ceil(width * pixelRatio);
    this.canvas.height = Math.ceil(height * pixelRatio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    const context = this.context;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.textAlign = "center";
    context.textBaseline = "alphabetic";

    if (this.unit.id === "cm") {
      this.drawMetric(width, height);
    } else {
      this.drawImperial(width, height);
    }
  }

  drawTick(x, length, thickness, height) {
    this.context.fillStyle = markingInk;
    this.context.fillRect(x - thickness / 2, 0, thickness, length);
    this.context.fillRect(x - thickness / 2, height - length, thickness, length);
  }

  drawLabel(text, x, height, { fontSize, color = markingInk, frame = "none" }) {
    const context = this.context;
    context.save();
    context.font = `700 ${fontSize}px ${markingFont}`;
    context.translate(x, height / 2);
    context.rotate(Math.PI);
    context.scale(markingCondensing, 1);
    const digits = context.measureText("0123456789");
    const glyphHeight = digits.actualBoundingBoxAscent + digits.actualBoundingBoxDescent;
    const frameWidth = context.measureText(text).width + fontSize * 0.5;
    const frameHeight = Math.min(height * (1 - 2 * longestTickRatio), glyphHeight + fontSize * 0.5);
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = fontSize * 0.09;
    if (frame === "filled") {
      context.fillRect(-frameWidth / 2, -frameHeight / 2, frameWidth, frameHeight);
      context.globalCompositeOperation = "destination-out";
    } else if (frame === "box") {
      context.strokeRect(-frameWidth / 2, -frameHeight / 2, frameWidth, frameHeight);
    } else if (frame === "oval") {
      context.beginPath();
      context.ellipse(0, 0, frameWidth / 2, frameHeight / 2, 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.fillText(text, 0, digits.actualBoundingBoxAscent - glyphHeight / 2);
    context.restore();
  }

  drawMetric(width, height) {
    const spacing = this.pixelsPerMillimetre;
    const thickness = clamp(spacing * 0.24, 0.8, 1.6);
    const count = Math.floor(width / spacing);
    for (let millimetre = 1; millimetre <= count; millimetre += 1) {
      const x = width - millimetre * spacing;
      if (millimetre % 10 === 0) {
        this.drawTick(x, height * longestTickRatio, thickness * 1.5, height);
        const centimetre = millimetre / 10;
        const isDecimetre = centimetre % 10 === 0;
        this.drawLabel(String(centimetre), x, height, {
          fontSize: height * (isDecimetre ? 0.46 : 0.42),
          color: isDecimetre ? markingRed : markingInk,
        });
      } else if (millimetre % 5 === 0) {
        this.drawTick(x, height * 0.21, thickness * 1.2, height);
      } else {
        this.drawTick(x, height * 0.13, thickness, height);
      }
    }
    const hasRoomForClassMarks = spacing * 10 >= height * 0.62;
    if (hasRoomForClassMarks) {
      for (const { text, millimetre, frame } of classMarks) {
        this.drawLabel(text, width - millimetre * spacing, height, { fontSize: height * 0.2, frame });
      }
    }
  }

  drawImperial(width, height) {
    const spacing = (25.4 / 16) * this.pixelsPerMillimetre;
    const thickness = clamp(spacing * 0.17, 0.8, 1.6);
    const count = Math.floor(width / spacing);
    const fontSize = height * 0.46;
    const tickLengths = [
      [16, longestTickRatio],
      [8, 0.24],
      [4, 0.18],
      [2, 0.13],
      [1, 0.09],
    ];
    for (let sixteenth = 1; sixteenth <= count; sixteenth += 1) {
      const x = width - sixteenth * spacing;
      const [divisor, ratio] = tickLengths.find(([candidate]) => sixteenth % candidate === 0);
      this.drawTick(x, height * ratio, divisor === 16 ? thickness * 1.5 : thickness, height);
      if (divisor === 16) {
        const inch = sixteenth / 16;
        const isStudSpacing = inch % 16 === 0;
        const color = isStudSpacing ? markingRed : markingInk;
        if (inch % 12 === 0) {
          this.drawLabel(`${inch / 12}F`, x, height, { fontSize, color, frame: "filled" });
        } else {
          this.drawLabel(String(inch), x, height, { fontSize, color, frame: isStudSpacing ? "filled" : "none" });
        }
      }
    }
  }
}
