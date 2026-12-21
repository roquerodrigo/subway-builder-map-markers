// The preload bridge the game exposes to the renderer: `invoke` reaches the main
// process's per-mod storage channels, `getSetting` the player's game settings.
export interface ElectronBridge {
  getSetting?: (key: string) => Promise<unknown>;
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
}
