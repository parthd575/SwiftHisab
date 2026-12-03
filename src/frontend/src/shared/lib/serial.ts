/** Runs writes for one key (an order) strictly in order, so rapid taps can never reach the server out of sequence. */
interface Job { tag?: string; started: boolean; replaced: boolean }
const tails = new Map<string, Promise<unknown>>();
const newest = new Map<string, Job>();
const versions = new Map<string, number>();

/**
 * `tag` marks a write that sets a value outright (one line's quantity). If the write queued just before it has the same tag and has not
 * been sent yet, only the newer one is sent: the older resolves with nothing. A different write in between keeps both.
 */
export function serial<T>(key: string, fn: () => Promise<T>): Promise<T>;
export function serial<T>(key: string, fn: () => Promise<T>, tag: string | undefined): Promise<T | undefined>;
export function serial<T>(key: string, fn: () => Promise<T>, tag?: string): Promise<T | undefined> {
  const previous = newest.get(key);
  if (tag && previous?.tag === tag && !previous.started) previous.replaced = true;
  const job: Job = { tag, started: false, replaced: false };
  newest.set(key, job);
  versions.set(key, writeVersion(key) + 1);
  const run = (tails.get(key) ?? Promise.resolve()).catch(() => undefined).then(() => { job.started = true; return job.replaced ? undefined : fn(); });
  tails.set(key, run);
  run.finally(() => { if (tails.get(key) === run) { tails.delete(key); newest.delete(key); } }).catch(() => undefined);
  return run;
}
/** True while writes for this key are still waiting or being sent. */
export const writing = (key: string) => tails.has(key);
/** Goes up with every write, so a read can tell that one was made while it was on its way. */
export const writeVersion = (key: string) => versions.get(key) ?? 0;

/**
 * A read that must not undo what the person just did: an answer that was asked for before the latest write, or arrives while writes are
 * still going out, is already old, so what is on screen is kept. The refresh after the last write brings the server's copy.
 */
export async function readBetweenWrites<T>(key: string, load: () => Promise<T>, current: () => T | undefined): Promise<T> {
  const before = writeVersion(key);
  const fresh = await load();
  return writing(key) || writeVersion(key) !== before ? current() ?? fresh : fresh;
}
