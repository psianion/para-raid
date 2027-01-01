import type { DaemonMode } from "../types";

/** `onChange` fires once per real transition, whoever caused it: an operator,
 *  the quota scanner or the RAM valve. */
export function createModeController(onChange?: (mode: DaemonMode) => void) {
  let current: DaemonMode = "running";
  const set = (next: DaemonMode) => {
    if (next === current) return;
    current = next;
    onChange?.(next);
  };
  return {
    mode: () => current,
    isPaused: () => current === "paused",
    pause() { set("paused"); },
    resume() { set("running"); },
  };
}
export type ModeController = ReturnType<typeof createModeController>;
