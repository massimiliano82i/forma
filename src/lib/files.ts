export function slugName(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || 'forma';
}

export async function saveFile(filename: string, blob: Blob): Promise<void> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    const payload: ShareData = { files: [file], title: filename };
    try {
      if (nav.canShare(payload)) {
        await nav.share(payload);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

let captureHandler: (() => Promise<Blob | null>) | null = null;

export function setCaptureHandler(handler: (() => Promise<Blob | null>) | null) {
  captureHandler = handler;
}

export function captureCanvas(): Promise<Blob | null> {
  return captureHandler ? captureHandler() : Promise.resolve(null);
}
