import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath, useOutletQuery } from '../../shared/api/query.ts';
import { session } from '../../shared/lib/session.ts';
import type { OutletDocument } from '../../shared/api/types.ts';

export const MAX_DOC_BYTES = 2 * 1024 * 1024;
export const DOC_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export const useDocuments = () => useOutletQuery<OutletDocument[]>(() => '/documents');

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });
}

export const useUploadDocument = () => useAction(async (i: { kind: 'gst' | 'fssai'; file: File }, key) =>
  api('PUT', outletPath(`/documents/${i.kind}`), { key, body: { filename: i.file.name, mime: i.file.type, data: await toBase64(i.file) } }), { invalidate: () => [outletKey('documents')] });

export const useRemoveDocument = () => useAction((kind: 'gst' | 'fssai', key) => api('DELETE', outletPath(`/documents/${kind}`), { key }), { invalidate: () => [outletKey('documents')] });

/** Open the stored file in a new tab. It needs the sign-in token, so it is fetched and shown from a blob URL. */
export async function openDocument(kind: 'gst' | 'fssai'): Promise<void> {
  const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/v1${outletPath(`/documents/${kind}/file`)}`, { headers: { authorization: `Bearer ${session.accessToken}` } });
  if (!res.ok) throw new Error('Could not open the file');
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
