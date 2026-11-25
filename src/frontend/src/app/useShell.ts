import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Languages, LogOut, Moon, Plus, Keyboard, Settings } from 'lucide-vue-next';
import { roleAtLeast } from '@pos/shared';
import { navItems, settingsDigit } from './nav.ts';
import { homePath } from '../shared/lib/profile.ts';
import { helpOpen, paletteOpen, useShortcuts, usePaletteSource, type PaletteItem, type Shortcut } from '../shared/lib/shortcuts.ts';
import { setLang, t, type Lang } from '../shared/i18n/index.ts';
import { role, session } from '../shared/lib/session.ts';
import { useTheme } from '../shared/lib/prefs.ts';
import { logout } from '../features/auth/api.ts';
import { useNewTakeaway } from '../features/order/actions.ts';

const SETTINGS = [['appearance', 'set.appearance'], ['business', 'set.business'], ['tax', 'set.tax'], ['print', 'set.print'], ['kitchen', 'set.kitchen'], ['subscription', 'sub.title']] as const;
const LANGS: [Lang, string][] = [['en', 'English'], ['gu', 'ગુજરાતી'], ['hi', 'हिन्दी']];

/** App-wide shortcuts (Alt+number navigation, "/" search, "?" help) and the palette's built-in commands. */
export function useShell() {
  const router = useRouter(), route = useRoute();
  const live = () => route.path !== '/login' && !!session.me;
  const can = (min?: string) => !min || (!!role() && roleAtLeast(role()!, min as 'cashier'));
  const { toggle } = useTheme();
  const newTakeaway = useNewTakeaway();
  const pages = computed(() => navItems.value.filter((n) => can(n.min)));

  // Browser-style back everywhere, including installed (standalone) mode where there is no back button: Cmd+← on Mac, Alt+← on Windows/Linux.
  // With no earlier page in the app (fresh load, deep link) it goes to the home screen instead of leaving the app.
  const back = () => { if (router.options.history.state.back) router.back(); else if (route.path !== homePath()) router.push(homePath()); };

  const shortcuts: Shortcut[] = [
    ...['ctrl+arrowleft', 'alt+arrowleft'].map((keys): Shortcut => ({ keys, label: 'sc.back', group: 'sc.g.global', run: back, when: live })),
    { keys: '/', label: 'sc.search.open', group: 'sc.g.global', run: () => { paletteOpen.value = true; }, when: live },
    { keys: '?', label: 'sc.help', group: 'sc.g.global', run: () => { helpOpen.value = true; }, when: live },
    // Registered once for the maximum number of items; `when` hides the ones this business type does not have.
    ...Array.from({ length: 9 }, (_, i): Shortcut => ({ keys: `alt+${i + 1}`, get label() { return navItems.value[i]?.go ?? 'sc.go.settings'; }, group: 'sc.g.global', run: () => { router.push(navItems.value[i] ? navItems.value[i]!.to : '/settings'); }, when: () => live() && (i < navItems.value.length ? can(navItems.value[i]!.min) : i === navItems.value.length) })),
  ];
  useShortcuts(shortcuts);

  usePaletteSource((): PaletteItem[] => !live() ? [] : [
    ...pages.value.map((n) => ({ id: `go:${n.to}`, label: t(n.label), group: 'cp.go' as const, ...(n.digit ? { hint: `@alt+${n.digit}` } : {}), icon: n.icon, keywords: n.to, run: () => { router.push(n.to); } })),
    ...SETTINGS.filter(([id]) => id === 'appearance' || can('manager')).map(([id, k]) => ({ id: `set:${id}`, label: t(k), group: 'cp.settings' as const, icon: Settings, keywords: 'settings', run: () => { router.push(`/settings/${id}`); } })),
    ...(can('cashier') ? [{ id: 'act:takeaway', label: t('cp.takeaway'), group: 'cp.actions' as const, icon: Plus, keywords: 'counter new order', run: () => newTakeaway.mutate() }] : []),
    { id: 'act:theme', label: t('cp.theme'), group: 'cp.actions', icon: Moon, keywords: 'dark light mode theme', run: toggle },
    ...LANGS.map(([c, name]) => ({ id: `lang:${c}`, label: t('cp.lang', { l: name }), group: 'cp.actions' as const, icon: Languages, keywords: 'language', run: () => setLang(c) })),
    { id: 'act:keys', label: t('cp.shortcuts'), group: 'cp.actions', icon: Keyboard, keywords: 'help keys', run: () => { helpOpen.value = true; } },
    { id: 'act:out', label: t('cp.signout'), group: 'cp.actions', icon: LogOut, keywords: 'logout', run: async () => { if (await logout()) router.replace('/login'); } },
  ]);
}
