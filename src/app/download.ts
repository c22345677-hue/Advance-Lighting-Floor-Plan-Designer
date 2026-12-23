// Hands the person a file. In a browser that's an ordinary download. Shown inside Claude, where a
// page can't download by itself, the app around it is asked to save the file.
interface HostSaver {
  save(r: { filename: string; data: Blob }): Promise<unknown>;
}
let host: HostSaver | null = null;
const claude = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude;
// Asked for ahead of time: a save has to follow the click that wants it at once.
void claude
  ?.use?.('downloads')
  .then((d) => (host = d as HostSaver | null))
  .catch(() => {});

/** False when it wasn't saved (they said no, or the app around the page can't). */
export async function download(data: Blob, filename: string): Promise<boolean> {
  if (host) {
    try {
      await host.save({ filename, data });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** A picture from a canvas's data address, as a file. */
export function blobOf(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',') as [string, string];
  return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: /:(.*?);/.exec(head)?.[1] });
}
