import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('saving a file inside Claude', () => {
  it('asks the app around the page, and says when it was not saved', async () => {
    const save = vi.fn().mockResolvedValueOnce({ status: 'saved' }).mockRejectedValueOnce({ code: 'declined' });
    vi.stubGlobal('claude', { use: async () => ({ save }) });
    const { blobOf, download } = await import('./download');
    await new Promise((r) => setTimeout(r));
    const file = blobOf(`data:image/png;base64,${btoa('abc')}`);
    expect([file.type, await file.text()]).toEqual(['image/png', 'abc']);
    expect(await download(file, 'a.png')).toBe(true);
    expect(save).toHaveBeenCalledWith({ filename: 'a.png', data: file });
    expect(await download(file, 'a.png')).toBe(false);
  });
});
