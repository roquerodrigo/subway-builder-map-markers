import { afterEach, describe, expect, it, vi } from 'vitest';

import { downloadTextFile } from '@/infrastructure/backup/TextFileDownload';

import { itemAt } from '../support/itemAt';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('downloadTextFile', () => {
  it('downloads the contents under the file name through a temporary link', async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:markers');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, {
      createObjectURL,
      revokeObjectURL,
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('map-markers.json');
      expect(this.href).toBe('blob:markers');
      expect(document.body.contains(this)).toBe(true);
    });

    downloadTextFile('map-markers.json', '{"markers":[]}');

    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a')).toBeNull();
    expect(await itemAt(createObjectURL.mock.calls, 0)[0].text()).toBe('{"markers":[]}');
    expect(itemAt(createObjectURL.mock.calls, 0)[0].type).toBe('application/json');
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:markers');
  });
});
