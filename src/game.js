import { TapeMeasure } from "./tape.js";
import { ratingFor, wait } from "./units.js";
import { errorPercentage, loadAttempts, saveAttempt } from "./stats.js";

const recentTargetsToAvoid = 3;

export class Game {
  constructor({ gameScreen, onAttemptSaved }) {
    this.gameScreen = gameScreen;
    this.onAttemptSaved = onAttemptSaved;
    this.attemptLabel = gameScreen.querySelector("#attempt-label");
    this.prompt = gameScreen.querySelector("#prompt");
    this.promptLine = gameScreen.querySelector(".prompt-line");
    this.targetText = gameScreen.querySelector("#target-text");
    this.hintText = gameScreen.querySelector("#hint-text");
    this.narrowNotice = gameScreen.querySelector("#narrow-notice");
    this.result = gameScreen.querySelector("#result");
    this.resultHeadline = gameScreen.querySelector("#result-headline");
    this.resultDetail = gameScreen.querySelector("#result-detail");
    this.resultBadge = gameScreen.querySelector("#result-badge");

    this.tape = new TapeMeasure(gameScreen.querySelector("#stage"), {
      onLengthChange: (millimetres) => this.handleLengthChange(millimetres),
      onSubmit: () => this.measure(),
      onAction: () => (this.state === "revealed" ? this.next() : this.measure()),
    });

    this.unit = null;
    this.pendingUnit = null;
    this.pixelsPerMillimetre = 0;
    this.recentTargets = [];
    this.sessionCount = 0;
    this.target = null;
    this.state = "idle";

    const stage = gameScreen.querySelector("#stage");
    let stageSize = "";
    new ResizeObserver(() => {
      const size = `${stage.clientWidth}x${stage.clientHeight}`;
      if (size === stageSize) {
        return;
      }
      stageSize = size;
      this.handleResize();
    }).observe(stage);
  }

  start({ pixelsPerMillimetre, unit }) {
    this.pixelsPerMillimetre = pixelsPerMillimetre;
    this.unit = unit;
    this.pendingUnit = null;
    this.recentTargets = [];
    this.target = null;
    this.tape.configure({ pixelsPerMillimetre, unit });
    this.tape.reset();
    this.startRound();
  }

  convertedTarget(targetMillimetres) {
    const nearest = Math.round(targetMillimetres / this.unit.millimetres);
    return Math.min(this.largestTarget(), Math.max(this.unit.minimumTarget, nearest));
  }

  largestTarget() {
    const fits = Math.floor(this.tape.maximumMillimetres / this.unit.millimetres - 0.3);
    return Math.min(this.unit.maximumTarget, fits);
  }

  chooseTarget() {
    const minimum = this.unit.minimumTarget;
    const maximum = this.largestTarget();
    const avoid = this.recentTargets.slice(-recentTargetsToAvoid);
    let candidate = minimum;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      candidate = minimum + Math.floor(Math.random() * (maximum - minimum + 1));
      if (!avoid.includes(`${this.unit.id}:${candidate}`)) {
        break;
      }
    }
    this.recentTargets.push(`${this.unit.id}:${candidate}`);
    return candidate;
  }

  setUnit(unit) {
    if (unit === this.unit) {
      this.pendingUnit = null;
      return;
    }
    if (this.state === "pulling" || this.state === "too-narrow") {
      const targetMillimetres = this.target === null ? null : this.target * this.unit.millimetres;
      this.unit = unit;
      this.tape.configure({ pixelsPerMillimetre: this.pixelsPerMillimetre, unit });
      this.startRound({ targetMillimetres });
      return;
    }
    this.pendingUnit = unit;
  }

  updateBar(attempts) {
    this.attemptLabel.textContent = `Pull ${attempts.length + 1}`;
  }

  startRound({ targetMillimetres = null } = {}) {
    if (this.pendingUnit) {
      this.unit = this.pendingUnit;
      this.pendingUnit = null;
      this.tape.configure({ pixelsPerMillimetre: this.pixelsPerMillimetre, unit: this.unit });
    }
    this.result.hidden = true;
    this.tape.hideAction();
    this.updateBar(loadAttempts());

    const fits = this.largestTarget() >= this.unit.minimumTarget + 1;
    this.narrowNotice.hidden = fits;
    this.promptLine.hidden = !fits;
    this.hintText.hidden = !fits;
    if (!fits) {
      this.state = "too-narrow";
      this.tape.setInteractive(false);
      return;
    }

    this.target = targetMillimetres === null ? this.chooseTarget() : this.convertedTarget(targetMillimetres);
    this.targetText.textContent = this.unit.formatTarget(this.target);
    this.prompt.classList.remove("is-entering");
    void this.prompt.offsetWidth;
    this.prompt.classList.add("is-entering");
    this.hintText.textContent =
      this.sessionCount === 0
        ? "Grab the hook and pull. The numbers are on the other side, so no peeking."
        : "Same deal. Pull, then measure.";

    this.state = "pulling";
    this.tape.setInteractive(true);
    if (this.sessionCount === 0) {
      wait(500).then(() => this.tape.hint());
    }
  }

  handleLengthChange(millimetres) {
    if (this.state !== "pulling") {
      return;
    }
    if (millimetres < 3) {
      this.tape.hideAction();
    } else {
      this.tape.showAction("Lock in");
    }
  }

  async measure() {
    if (this.state !== "pulling" || this.tape.pulledMillimetres < 3) {
      return;
    }
    this.state = "revealing";
    this.tape.hideAction();

    const previousAttempts = loadAttempts();
    const previousBest = previousAttempts.length > 0 ? Math.min(...previousAttempts.map(errorPercentage)) : null;
    const targetMillimetres = this.target * this.unit.millimetres;
    const pulledMillimetres = this.tape.pulledMillimetres;
    const attempt = {
      time: Date.now(),
      unitId: this.unit.id,
      target: this.target,
      targetMillimetres,
      pulledMillimetres,
      vertical: this.tape.vertical,
      maximumMillimetres: this.tape.maximumMillimetres,
      firstStopMillimetres: this.tape.firstStopMillimetres,
      durationMilliseconds: this.tape.firstTouchTime === null ? null : Date.now() - this.tape.firstTouchTime,
    };
    const attempts = saveAttempt(attempt);
    this.onAttemptSaved();
    this.sessionCount += 1;

    const guess = this.unit.round(pulledMillimetres / this.unit.millimetres);
    const difference = guess - this.target;
    const rating = ratingFor(this.unit, difference);
    const error = errorPercentage(attempt);
    const targetText = this.unit.formatTarget(this.target);
    const differenceText = `${this.unit.format(Math.abs(difference))} ${difference > 0 ? "over" : "short"}`;
    const exactPulled = pulledMillimetres / this.unit.millimetres;
    const exactDifference = Number((exactPulled - this.target).toFixed(1));
    const isPerfect = rating === "Perfect";
    const perfectText =
      exactDifference === 0
        ? "spot on"
        : `${this.unit.formatPrecise(Math.abs(exactDifference))} ${exactDifference > 0 ? "over" : "short"}`;
    const pulledText = isPerfect ? this.unit.formatPrecise(exactPulled) : this.unit.format(guess);

    let headline = differenceText;
    if (isPerfect) {
      headline = `Perfect, ${perfectText}`;
    } else if (rating) {
      headline = `${rating}, ${differenceText}`;
    }

    await this.tape.reveal({
      targetMillimetres,
      targetLabel: `Target ${targetText}`,
      guessLabel: `You ${pulledText}`,
      differenceLabel: isPerfect ? headline : differenceText,
      tipLabel: headline,
    });

    this.resultHeadline.textContent = headline;
    this.resultDetail.textContent = `You pulled ${pulledText}, the target was ${targetText}.`;

    this.resultBadge.hidden = previousBest === null || error >= previousBest;
    this.result.hidden = false;
    this.attemptLabel.textContent = `Pull ${attempts.length}`;

    this.state = "revealed";
    this.tape.showAction("Go again");
    this.tape.focusAction();
  }

  async next() {
    if (this.state !== "revealed") {
      return;
    }
    this.state = "retracting";
    this.tape.hideAction();
    this.result.hidden = true;
    await this.tape.retract();
    this.startRound();
    this.tape.focusHook();
  }

  handleResize() {
    if (this.gameScreen.hidden || !this.unit) {
      return;
    }
    this.tape.layout();
    if (this.state === "too-narrow") {
      this.startRound();
    }
  }

  refreshAfterStatsChange() {
    if (this.state === "pulling" || this.state === "too-narrow") {
      this.updateBar(loadAttempts());
    }
  }
}
