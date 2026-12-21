import type { StoreCallbacks } from '@/shared/game/StoreCallbacks';
import type { SubwayBuilderApi } from '@/shared/game/SubwayBuilderApi';

// Which game is active: its city, the loaded save file and the playthrough's session
// id. The session id survives autosaves and "save as", so it names one playthrough
// across the files the game keeps rotating. Every read is optional and never throws.
export class GameSession {
  constructor(
    private readonly api: SubwayBuilderApi,
    private readonly storeCallbacks: null | StoreCallbacks,
  ) {}

  cityCode(): null | string {
    const fromApi = this.api.utils?.getCityCode?.();
    const code =
      fromApi && fromApi.length > 0 ? fromApi : this.readStore((state) => state.cityCode);

    return code && code.length > 0 ? code : null;
  }

  saveId(): null | string {
    const id = this.readStore((state) => state.currentSaveInfo?.id);

    return id && id.length > 0 ? id : null;
  }

  sessionId(): null | string {
    try {
      const id = this.api.gameState?.getGameSessionId?.();

      return typeof id === 'string' && id.length > 0 ? id : null;
    } catch {
      return null;
    }
  }

  private readStore(
    pick: (state: ReturnType<StoreCallbacks['getState']>) => string | undefined,
  ): null | string {
    try {
      return pick(this.storeCallbacks?.getState() ?? {}) ?? null;
    } catch {
      return null;
    }
  }
}
