import { api } from '../../shared/api/client.ts';
import { useAction } from '../../shared/api/action.ts';
import { outletKey, outletPath } from '../../shared/api/query.ts';
import { t } from '../../shared/i18n/index.ts';
import { toast } from '../../shared/lib/toast.ts';

/** One save action for every outlet-level setting. The server accepts partial bodies and merges nested settings. */
export function useOutletPatch(quiet = false) {
  return useAction((body: object, key) => api('PATCH', outletPath(''), { body, key }), {
    invalidate: () => [outletKey('')], onSuccess: () => { if (!quiet) toast(t('mg.saved')); },
  });
}
