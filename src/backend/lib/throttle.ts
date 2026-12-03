import type { FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { AppError } from './errors.ts';

/**
 * The caller's real address. Only the header our own edge sets (Cloudflare overwrites cf-connecting-ip) is believed; X-Forwarded-For
 * can be written by anyone, so it is ignored. This holds only while the API cannot be reached except through that edge.
 */
export function clientIp(req: FastifyRequest): string {
  const v = config.clientIpHeader ? req.headers[config.clientIpHeader] : undefined;
  return typeof v === 'string' && v ? v : req.ip;
}

const WINDOW_MS = 15 * 60_000;
const hits = new Map<string, { n: number; until: number }>(); // in memory: the API runs as one process

/**
 * Counts a guess before it is checked (so parallel guesses cannot slip through) and refuses once there are more than `max` in 15 minutes.
 * Call `forget` after a correct one.
 */
export function guess(key: string, max: number, now = Date.now()): void {
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
  let h = hits.get(key);
  if (!h || h.until <= now) hits.set(key, h = { n: 0, until: now + WINDOW_MS });
  if (++h.n > max) throw new AppError(429, 'too_many_attempts', 'Too many failed attempts. Try again in 15 minutes.');
}
export const forget = (key: string) => { hits.delete(key); };

/** The next stored state of an account after a wrong secret. A lock that has run out starts the count again. */
export function afterFailure(u: { failedAttempts: number; lockedUntil: Date | null }, max: number) {
  const expired = !!u.lockedUntil && u.lockedUntil <= new Date();
  const failedAttempts = (expired ? 0 : u.failedAttempts) + 1;
  return { failedAttempts, lockedUntil: failedAttempts >= max ? new Date(Date.now() + WINDOW_MS) : null };
}

/**
 * Guesses allowed per 15 minutes. One caller gets few, so a stranger cannot lock the real person out; the whole account gets more, as a
 * backstop against guessing from many addresses. PINs are short, so their backstop is tighter than the one for passwords.
 */
export const LIMITS = { perCaller: 5, passwordAccount: 50, pinAccount: 15 } as const;
