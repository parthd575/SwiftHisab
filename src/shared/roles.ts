export const ROLES = ['owner', 'manager', 'cashier', 'captain'] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = { captain: 1, cashier: 2, manager: 3, owner: 4 };

export function roleAtLeast(role: Role, min: Role): boolean {
  return RANK[role] >= RANK[min];
}
