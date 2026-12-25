/**
 * The work terminal on screen, for the parts of the game that type a command into it (골든 타임 moving to
 * the next problem's folder). Null while no terminal window is open.
 */
export const terminalBridge = {
  type: null as ((cmd: string) => Promise<void>) | null,
}
