import type { MenuItem, Modifier, ModifierGroup } from '../../shared/api/types.ts';

/** Pure order rules, kept out of components so they are unit-testable. */

export const groupsOf = (item: MenuItem, all: ModifierGroup[]) => all.filter((g) => item.modifierGroupIds.includes(g.id));
export const hasChoices = (item: MenuItem) => item.modifierGroupIds.length > 0;

/** Order-level "Jain table": pre-pick the Jain modifier on every item that offers one. */
export function jainDefaults(item: MenuItem, all: ModifierGroup[]): Modifier[] {
  return groupsOf(item, all).filter((g) => g.kind === 'dietary')
    .flatMap((g) => g.modifiers.filter((m) => /^jain$/i.test(m.name)).slice(0, g.maxSelect));
}

/** True when some group still needs a choice before the item can be added. */
export function missingRequired(item: MenuItem, all: ModifierGroup[], picked: Modifier[]): boolean {
  return groupsOf(item, all).some((g) => picked.filter((m) => m.groupId === g.id).length < g.minSelect);
}

export const unitPrice = (item: MenuItem, picked: Modifier[]) => item.basePricePaise + picked.reduce((a, m) => a + m.priceDeltaPaise, 0);

/** Two taps on the same dish with the same choices merge into one line (qty+1) instead of cluttering the ticket. */
export const signature = (menuItemId: string, modifierIds: string[], note: string | null) =>
  `${menuItemId}|${[...modifierIds].sort().join(',')}|${note ?? ''}`;
