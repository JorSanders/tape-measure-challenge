export function currentScreen() {
  return {
    devicePixelRatio: window.devicePixelRatio,
    longestSide: Math.max(window.screen.width, window.screen.height),
    shortestSide: Math.min(window.screen.width, window.screen.height),
  };
}

export function isSameScreen(firstScreen, secondScreen) {
  return (
    Math.abs(firstScreen.devicePixelRatio - secondScreen.devicePixelRatio) < 0.001 &&
    firstScreen.longestSide === secondScreen.longestSide &&
    firstScreen.shortestSide === secondScreen.shortestSide
  );
}

export function watchScreen(onChange) {
  let resolutionQuery = null;

  function listenForResolutionChange() {
    resolutionQuery?.removeEventListener("change", handleResolutionChange);
    resolutionQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    resolutionQuery.addEventListener("change", handleResolutionChange);
  }

  function handleResolutionChange() {
    listenForResolutionChange();
    onChange();
  }

  listenForResolutionChange();
  window.addEventListener("resize", onChange);
  if ("onchange" in window.screen) {
    window.screen.addEventListener("change", onChange);
  }
}
