/** Runs writes for one key (an order) strictly in order, so rapid taps can never reach the server out of sequence. */
const tails = new Map<string, Promise<unknown>>();

export function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const run = (tails.get(key) ?? Promise.resolve()).catch(() => undefined).then(fn);
  tails.set(key, run);
  run.finally(() => { if (tails.get(key) === run) tails.delete(key); }).catch(() => undefined);
  return run;
}
