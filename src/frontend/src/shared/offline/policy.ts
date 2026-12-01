/**
 * Which writes may be saved on the device and replayed later. Only operations whose ids are made on the device and whose reply the
 * screen does not need (so the answer "saved" is enough). Everything else says "needs internet" until its offline form exists.
 */
const ID = '[^/]+';
const RULES: [method: string, path: RegExp][] = [
  ['POST', new RegExp(`^/outlets/${ID}/orders$`)],
  ['POST', new RegExp(`^/outlets/${ID}/orders/${ID}/items$`)],
  ['PATCH', new RegExp(`^/outlets/${ID}/orders/${ID}/items/${ID}$`)],
  ['POST', new RegExp(`^/outlets/${ID}/orders/${ID}/items/${ID}/void$`)],
  ['PATCH', new RegExp(`^/outlets/${ID}/orders/${ID}$`)],
  ['POST', new RegExp(`^/outlets/${ID}/orders/${ID}/invoice$`)],
  ['POST', new RegExp(`^/outlets/${ID}/orders/${ID}/payments$`)],
  ['POST', new RegExp(`^/outlets/${ID}/items$`)],
  ['PATCH', new RegExp(`^/outlets/${ID}/items/${ID}$`)],
  ['DELETE', new RegExp(`^/outlets/${ID}/items/${ID}$`)],
  ['POST', new RegExp(`^/outlets/${ID}/categories$`)],
  ['PATCH', new RegExp(`^/outlets/${ID}/categories/${ID}$`)],
  ['DELETE', new RegExp(`^/outlets/${ID}/categories/${ID}$`)],
  ['POST', new RegExp(`^/outlets/${ID}/stock/movements$`)],
  ['POST', new RegExp(`^/outlets/${ID}/customers$`)],
  ['POST', new RegExp(`^/outlets/${ID}/customers/${ID}/payments$`)],
  ['PATCH', new RegExp(`^/outlets/${ID}/customers/${ID}$`)],
];

export const canQueue = (method: string, path: string) => RULES.some(([m, re]) => m === method && re.test(path.split('?')[0]!));
