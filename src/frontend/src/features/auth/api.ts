import { api } from '../../shared/api/client.ts';
import type { Me } from '../../shared/api/types.ts';
import { clearSession, device, saveDevice, session, setMe, setTokens } from '../../shared/lib/session.ts';
import { queryClient } from '../../shared/api/query.ts';
import { outbox } from '../../shared/offline/outbox.ts';
import { t } from '../../shared/i18n/index.ts';

type Tokens = { accessToken: string; refreshToken: string };

async function finish(tokens: Tokens) {
  queryClient.clear(); // a session that expired never went through logout(): the last account's screens may still be in memory
  setTokens(tokens);
  setMe(await api<Me>('GET', '/me'));
}

export async function pinLogin(tenantSlug: string, staffCode: string, pin: string) {
  await finish(await api<Tokens>('POST', '/auth/pin-login', { body: { tenantSlug, staffCode, pin } }));
  Object.assign(device, { tenantSlug, staffCode });
  saveDevice();
}

/**
 * The saved profile is only fetched at sign-in, so it can go stale (outlet renamed or added, another sign-in in this browser).
 * Re-read it once per app start; offline, the saved one stays. A different person or business means the restored screens are someone else's.
 */
export async function refreshMe() {
  if (!session.accessToken || !session.me) return;
  const prev = session.me;
  const me = await api<Me>('GET', '/me').catch(() => null);
  if (!me) return;
  if (me.id !== prev.id || me.tenantId !== prev.tenantId) queryClient.clear();
  setMe(me);
}

export async function ownerLogin(email: string, password: string) {
  await finish(await api<Tokens>('POST', '/auth/login', { body: { email, password } }));
}

/** Returns false when the person chose to stay because unsent work is still saved only on this device. */
export async function logout(): Promise<boolean> {
  if (outbox.items.length && !confirm(t('off.logoutWarn', { n: outbox.items.length }))) return false;
  const rt = session.refreshToken;
  if (rt) await api('POST', '/auth/logout', { body: { refreshToken: rt } }).catch(() => undefined);
  clearSession();
  queryClient.clear();
  return true;
}
