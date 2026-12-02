/** A miniature of the app's append-only audit log: each entry's SHA-256 covers the one before it. */
export interface Entry { text: string; hash: string }

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function append(chain: Entry[], text: string): Promise<Entry[]> {
  return [...chain, { text, hash: await sha256(`${chain.at(-1)?.hash ?? ''}|${text}`) }];
}

/** Index of the first entry whose stored hash no longer matches its contents, or -1 when the chain holds. */
export async function firstBroken(chain: Entry[]): Promise<number> {
  let previous = '';
  for (const [i, e] of chain.entries()) {
    if ((await sha256(`${previous}|${e.text}`)) !== e.hash) return i;
    previous = e.hash;
  }
  return -1;
}
