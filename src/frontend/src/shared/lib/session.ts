import { reactive, ref } from 'vue';
import type { Me, Role } from '../api/types.ts';

/** Per-device settings survive logout so a shared tablet remembers the outlet; credentials do not. */
/**
 * A super admin "opening" a client runs in its own tab: that tab keeps the borrowed session in sessionStorage (flagged with
 * pos.imp), so it never touches the saved sign-in of whoever else uses this browser.
 */
export const IMPERSONATION = 'impersonation';
const store = (): Storage => { try { return sessionStorage.getItem('pos.imp') ? sessionStorage : localStorage; } catch { return localStorage; } };
const read = <T>(k: string, d: T): T => { try { return JSON.parse(store().getItem(k) ?? '') as T; } catch { return d; } };
const write = (k: string, v: unknown) => { try { store().setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

export const device = reactive({
  tenantSlug: read('pos.tenantSlug', ''), staffCode: read('pos.staffCode', ''), outletId: read('pos.outletId', ''),
});
export function saveDevice() { write('pos.tenantSlug', device.tenantSlug); write('pos.staffCode', device.staffCode); write('pos.outletId', device.outletId); }

export const session = reactive({
  accessToken: read<string | null>('pos.at', null),
  refreshToken: read<string | null>('pos.rt', null),
  me: read<Me | null>('pos.me', null),
});

export const role = (): Role | null => session.me?.role ?? null;
export const isAuthed = () => !!session.refreshToken && !!session.me;
/** The outlet in use: the one saved on this device if the signed-in business has it, else its first outlet. A saved id from another sign-in is never used. */
export const outletId = () => {
  const outs = session.me?.outlets;
  if (!outs) return device.outletId;
  return outs.some((o) => o.id === device.outletId) ? device.outletId : outs[0]?.id ?? '';
};
/** Name of the outlet in use, for the app shell. */
export const outletName = () => session.me?.outlets.find((o) => o.id === outletId())?.name ?? '';

export function setTokens(t: { accessToken: string; refreshToken: string }) {
  session.accessToken = t.accessToken; session.refreshToken = t.refreshToken;
  write('pos.at', t.accessToken); write('pos.rt', t.refreshToken);
}
export function setMe(me: Me) {
  session.me = me; write('pos.me', me);
  if (me.tenantSlug) device.tenantSlug = me.tenantSlug; // any login teaches the device its outlet code
  if (!me.outlets.some((o) => o.id === device.outletId)) device.outletId = me.outlets[0]?.id ?? '';
  saveDevice();
}
/** A rename in settings shows in the app shell at once, without waiting for the next sign-in. */
export function renameOutlet(id: string, name: string) {
  if (session.me) setMe({ ...session.me, outlets: session.me.outlets.map((o) => (o.id === id ? { ...o, name } : o)) });
}
/** True when the server ended the session (refresh refused), so the login screen can say why instead of just appearing. */
export const sessionExpired = ref(false);

export function clearSession() {
  session.accessToken = session.refreshToken = null; session.me = null;
  for (const k of ['pos.at', 'pos.rt', 'pos.me']) store().removeItem(k);
}

/** SwiftHisab staff sign in separately from any business: their own token, never mixed with a business session. */
export const adminSession = reactive({ token: read<string | null>('pos.admin', null), name: read<string>('pos.adminName', '') });
export const isAdmin = () => !!adminSession.token;
export function setAdmin(token: string, name: string) { adminSession.token = token; adminSession.name = name; write('pos.admin', token); write('pos.adminName', name); }
export function clearAdmin() { adminSession.token = null; adminSession.name = ''; for (const k of ['pos.admin', 'pos.adminName']) localStorage.removeItem(k); }

/** Start a borrowed (super admin) session in this tab. The caller then reloads into the app. */
export function startImpersonation(accessToken: string) {
  sessionStorage.setItem('pos.imp', '1');
  session.accessToken = accessToken; session.refreshToken = IMPERSONATION; write('pos.at', accessToken); write('pos.rt', IMPERSONATION);
}
export const isImpersonating = () => session.refreshToken === IMPERSONATION;
/** Leave the borrowed session: forget it and close the tab (or go back to the admin screens if the browser will not close it). */
export function endImpersonation() {
  clearSession(); try { sessionStorage.removeItem('pos.imp'); } catch { /* nothing to remove */ }
  window.close(); window.location.replace('/admin');
}
