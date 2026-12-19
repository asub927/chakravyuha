export {
  createInitialCombatState as createInitialState,
  serializeCombatState as serializeState,
  stepSimulation,
  resetInputBuffers,
} from "../combat";
export type { CombatState as GameState, FrameInput, CombatEvent } from "../combat";