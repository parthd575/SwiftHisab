import { Type } from '@sinclair/typebox';

export const Uuid = Type.String({ format: 'uuid' });
export const OutletParams = Type.Object({ outletId: Uuid });
export const OutletIdParams = <K extends string>(name: K) =>
  Type.Object({ outletId: Uuid, [name]: Uuid } as { outletId: typeof Uuid } & Record<K, typeof Uuid>);
export const Approval = Type.Object({
  staffCode: Type.String({ minLength: 1, maxLength: 20 }),
  pin: Type.String({ pattern: '^[0-9]{4,6}$' }),
});
export const Names = Type.Record(Type.String({ pattern: '^[a-z]{2}$' }), Type.String({ maxLength: 200 }));

/** Drops undefined keys so PATCH bodies only touch provided fields. */
export function clean<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
