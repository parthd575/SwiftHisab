import { api } from '../../shared/api/client.ts';
import type { Me } from '../../shared/api/types.ts';
import { clearSession, device, saveDevice, session, setMe, setTokens } from '../../shared/lib/session.ts';
import { queryClient } from '../../shared/api/query.ts';

type Tokens = { accessToken: string; refreshToken: string };

async function finish(tokens: Tokens) {
  setTokens(tokens);
  setMe(await api<Me>('GET', '/me'));
}

export async function pinLogin(tenantSlug: string, staffCode: string, pin: string) {
  await finish(await api<Tokens>('POST', '/auth/pin-login', { body: { tenantSlug, staffCode, pin } }));
  Object.assign(device, { tenantSlug, staffCode });
  saveDevice();
}

export async function ownerLogin(email: string, password: string) {
  await finish(await api<Tokens>('POST', '/auth/login', { body: { email, password } }));
}

export async function logout() {
  const rt = session.refreshToken;
  if (rt) await api('POST', '/auth/logout', { body: { refreshToken: rt } }).catch(() => undefined);
  clearSession();
  queryClient.clear();
}
