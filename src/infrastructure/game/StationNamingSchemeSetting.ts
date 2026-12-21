import type { StationNamingScheme } from '@/domain/naming/RoadStationName';

const SETTING_KEY = 'stationNamingScheme';
const SCHEMES: readonly StationNamingScheme[] = ['cross-street', 'intersection'];

interface SettingResponse {
  success?: boolean;
  value?: unknown;
}

// The game's "Station naming" setting. It lives in the main process, so it is read over
// the preload bridge (an async `{success, value}` envelope) and cached; an unset or
// unreadable setting is the game's default, the cross street.
export class StationNamingSchemeSetting {
  private scheme: StationNamingScheme = 'cross-street';

  current(): StationNamingScheme {
    return this.scheme;
  }

  async refresh(): Promise<void> {
    const bridge = window.electron;
    if (typeof bridge?.getSetting !== 'function') {
      return;
    }
    try {
      const response = (await bridge.getSetting(SETTING_KEY)) as null | SettingResponse;
      const value = response?.success ? response.value : undefined;
      this.scheme = SCHEMES.find((scheme) => scheme === value) ?? 'cross-street';
    } catch {
      this.scheme = 'cross-street';
    }
  }
}
