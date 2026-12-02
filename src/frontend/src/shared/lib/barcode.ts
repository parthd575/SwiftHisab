/** Reading barcodes with the camera, and matching what was read against products. */
export const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] as const;

export interface Reader { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
interface ReaderClass { new (o: { formats: string[] }): Reader; getSupportedFormats(): Promise<string[]> }

/**
 * The browser's own detector where it has one (Android Chrome); elsewhere (iPhone, Firefox) ZXing compiled to WebAssembly,
 * loaded only when the camera is first opened and served from our own site rather than the library's default CDN.
 */
export async function barcodeReader(): Promise<Reader> {
  const native = (globalThis as { BarcodeDetector?: ReaderClass }).BarcodeDetector;
  if (native) {
    const has = await native.getSupportedFormats().catch(() => [] as string[]);
    if (has.includes('ean_13')) return new native({ formats: FORMATS.filter((f) => has.includes(f)) });
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
  await prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) }, fireImmediately: true });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

/** A UPC-A code and the same code written as EAN-13 differ only by a leading zero, and readers disagree on which to report. */
export function findByBarcode<T extends { barcode?: string | null }>(items: T[], code: string): T | undefined {
  const twin = code.length === 13 && code.startsWith('0') ? code.slice(1) : code.length === 12 ? `0${code}` : null;
  return items.find((i) => i.barcode === code) ?? (twin ? items.find((i) => i.barcode === twin) : undefined);
}

/** A code held in front of the camera is read many times a second; it counts again only after it has been out of view. */
export function repeatGuard(gapMs = 1500) {
  const seen = new Map<string, number>();
  return (code: string, now = Date.now()) => {
    const last = seen.get(code); seen.set(code, now);
    return last === undefined || now - last > gapMs;
  };
}
