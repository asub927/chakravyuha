import {
  isBreachTarget,
  listStepDestinations,
  type GameState,
  type Position,
} from "../game";

export function hoverLabel(state: GameState, pos: Position): string | null {
  const onPlayer =
    pos.zone === state.player.zone &&
    (pos.zone === "sanctum" || pos.sector === state.player.sector);
  if (onPlayer) {
    return state.player.zone === "rim" ? "Wait (hold Rim)" : "Ride (spin +45°)";
  }
  if (
    listStepDestinations(state).some(
      (p) => p.zone === pos.zone && (p.zone === "sanctum" || p.sector === pos.sector),
    )
  ) {
    return "Step";
  }
  if (isBreachTarget(state, pos)) {
    if (state.breachCooldown) return "Breach (cooldown)";
    if (state.breaches <= 0) return "No Breach left";
    return "Breach (-1 charge)";
  }
  return null;
}
