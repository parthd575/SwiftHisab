import type { ColumnType, Generated } from 'kysely';

/** jsonb: read as parsed value, write as JSON string. */
export type Json = ColumnType<any, string, string>;
/** jsonb column with a database default (optional on insert). */
export type JsonOpt = ColumnType<any, string | undefined, string>;
/** nullable jsonb column. */
export type JsonNull = ColumnType<any, string | null | undefined, string | null>;
type G<T> = Generated<T>;

export interface TenantsTable {
  id: string; slug: string; name: string; createdAt: G<Date>;
  businessType: G<'restaurant' | 'garage' | 'kirana'>;
  suspendedAt: G<Date | null>; contactPhone: G<string | null>; city: G<string | null>; notes: G<string | null>;
  plan: G<'free' | 'pro'>; subscriptionStatus: G<'trial' | 'active' | 'past_due' | 'cancelled'>; subscriptionEndsAt: G<Date>;
}

export interface PlatformAuditTable { id: string; adminId: string; clientId: string | null; action: string; detail: Json; at: G<Date> }

export interface OutletsTable {
  id: string; tenantId: string; name: string; address: string | null; stateCode: G<string>;
  gstin: string | null; fssaiNumber: string | null; taxMode: G<'regular' | 'composition'>;
  pricesIncludeTax: G<boolean>; serviceChargeEnabled: G<boolean>; serviceChargeBps: G<number>;
  invoicePrefix: G<string>; upiVpa: string | null; timezone: G<string>; createdAt: G<Date>;
  phone: string | null; logo: string | null; defaultGstBps: G<number>; roundOff: G<boolean>; settings: JsonOpt; allowNegativeStock: G<boolean>;
}

export interface UsersTable {
  id: string; tenantId: string; name: string; email: string | null; passwordHash: string | null;
  staffCode: string | null; pinHash: string | null; role: 'owner' | 'manager' | 'cashier' | 'captain';
  active: G<boolean>; failedAttempts: G<number>; lockedUntil: Date | null; createdAt: G<Date>;
}

export interface UserOutletsTable { tenantId: string; userId: string; outletId: string }

export interface RefreshTokensTable {
  id: string; tenantId: string; userId: string; tokenHash: string; expiresAt: Date;
  revokedAt: Date | null; createdAt: G<Date>;
}

export interface FloorsTable { id: string; tenantId: string; outletId: string; name: string; sort: G<number> }
export interface StationsTable { id: string; tenantId: string; outletId: string; name: string }

export interface DiningTablesTable {
  id: string; tenantId: string; outletId: string; floorId: string; name: string; seats: G<number>;
  status: G<'vacant' | 'occupied' | 'bill_printed' | 'cleaning'>; statusChangedAt: G<Date>;
}

export interface CategoriesTable {
  id: string; tenantId: string; outletId: string; name: string; names: JsonOpt; sort: G<number>;
  archivedAt: Date | null;
}

export interface ModifierGroupsTable {
  id: string; tenantId: string; outletId: string; name: string; kind: G<'dietary' | 'addon' | 'variant'>;
  minSelect: G<number>; maxSelect: G<number>; archivedAt: Date | null;
}

export interface ModifiersTable {
  id: string; tenantId: string; groupId: string; name: string; names: JsonOpt;
  priceDeltaPaise: G<number>; sort: G<number>;
}

export interface MenuItemsTable {
  id: string; tenantId: string; outletId: string; categoryId: string | null; stationId: string | null;
  name: string; names: JsonOpt; description: string | null; basePricePaise: number; gstRateBps: G<number>;
  hsnSac: G<string>; vegType: G<'veg' | 'non_veg' | 'egg' | 'jain'>; isAvailable: G<boolean>; isFavourite: G<boolean>;
  sort: G<number>; archivedAt: Date | null; createdAt: G<Date>;
  kind: G<'dish' | 'product' | 'service' | 'part'>; unit: G<Unit>; barcode: G<string | null>; mrpPaise: G<number | null>; purchasePricePaise: G<number | null>;
  trackStock: G<boolean>; stockQty: G<number>; reorderLevel: G<number | null>;
}

type Unit = import('@pos/shared').Unit;

export interface OutletDocumentsTable { id: string; tenantId: string; outletId: string; kind: 'gst' | 'fssai'; filename: string; mime: string; sizeBytes: number; data: Buffer; uploadedBy: string | null; uploadedAt: G<Date> }
export type PoStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
export interface PurchaseOrdersTable { id: string; tenantId: string; outletId: string; vendorId: string; poNo: number; status: G<PoStatus>; expectedOn: string | null; note: string | null; orderedAt: Date | null; closedAt: Date | null; createdBy: string | null; createdAt: G<Date>; updatedAt: G<Date> }
export interface PurchaseOrderLinesTable { id: string; tenantId: string; poId: string; itemId: string; name: string; unit: string; qty: number; unitCostPaise: number; receivedQty: G<number>; sort: G<number> }
export interface PurchaseReceiptsTable { id: string; tenantId: string; outletId: string; poId: string | null; vendorId: string; billNo: string | null; billDate: string | null; amountPaise: number; note: string | null; receivedAt: G<Date>; createdBy: string | null }
export interface PurchaseReceiptLinesTable { id: string; tenantId: string; receiptId: string; poLineId: string | null; itemId: string; name: string; unit: string; qty: number; unitCostPaise: number }
export interface VendorPaymentsTable { id: string; tenantId: string; outletId: string; vendorId: string; receiptId: string | null; amountPaise: number; method: 'cash' | 'upi' | 'card' | 'bank' | 'other'; ref: string | null; note: string | null; paidAt: G<Date>; createdBy: string | null }
export interface VendorsTable { id: string; tenantId: string; name: string; phone: string | null; contactPerson: string | null; category: string | null; gstin: string | null; address: string | null; notes: string | null; archivedAt: G<Date | null>; createdAt: G<Date> }
export interface CustomersTable { id: string; tenantId: string; name: string; phone: string | null; gstin: string | null; address: string | null; notes: string | null; archivedAt: G<Date | null>; createdAt: G<Date> }
export interface LedgerEntriesTable {
  id: string; tenantId: string; outletId: string; customerId: string; kind: 'sale_credit' | 'payment' | 'credit_reversal'; amountPaise: number;
  orderId: string | null; method: string | null; note: string | null; createdBy: string | null; createdAt: G<Date>;
}
export interface StockMovementsTable {
  id: string; tenantId: string; outletId: string; itemId: string; kind: 'opening' | 'purchase' | 'sale' | 'return' | 'adjust'; qtyDelta: number;
  unitCostPaise: number | null; orderId: string | null; note: string | null; createdBy: string | null; createdAt: G<Date>; vendorId: G<string | null>;
}

export interface ItemModifierGroupsTable { tenantId: string; itemId: string; groupId: string }

export interface OrdersTable {
  id: string; tenantId: string; outletId: string; tableId: string | null;
  channel: G<'dine_in' | 'takeaway' | 'zomato' | 'swiggy' | 'counter' | 'job'>; customerId: G<string | null>;
  status: G<'open' | 'billed' | 'settled' | 'cancelled'>; captainId: string | null; pax: number | null;
  note: string | null; externalRef: string | null; openedAt: G<Date>; closedAt: Date | null;
}

export interface KotsTable {
  id: string; tenantId: string; outletId: string; orderId: string; stationId: string | null;
  kotNumber: number; status: G<'pending' | 'preparing' | 'ready' | 'served' | 'cancelled'>;
  createdBy: string | null; createdAt: G<Date>; updatedAt: G<Date>;
}

export interface OrderItemsTable {
  id: string; tenantId: string; outletId: string; orderId: string; menuItemId: string; name: string;
  qty: number; unitPricePaise: number; modifiers: JsonOpt; modifierTotalPaise: G<number>;
  gstRateBps: number; hsnSac: string; stationId: string | null; vegType: string; course: G<number>;
  status: G<'pending' | 'fired' | 'voided'>; kotId: string | null; note: string | null;
  voidReason: string | null; voidedBy: string | null; createdBy: string | null; createdAt: G<Date>; unit: G<Unit>; kind: G<string>;
}

export interface VehiclesTable { id: string; tenantId: string; customerId: string | null; regNo: string; make: string | null; model: string | null; year: number | null; notes: string | null; archivedAt: G<Date | null>; createdAt: G<Date> }
export type JobStatus = 'received' | 'inspecting' | 'estimate' | 'approved' | 'in_progress' | 'ready' | 'delivered' | 'cancelled';
export interface JobCardsTable {
  id: string; tenantId: string; outletId: string; orderId: string; vehicleId: string; jobNo: number; status: G<JobStatus>; odometerKm: number | null; complaint: string | null;
  promisedAt: Date | null; mechanicId: string | null; approvedAt: G<Date | null>; createdBy: string | null; createdAt: G<Date>; updatedAt: G<Date>;
}

export interface CountersTable { tenantId: string; outletId: string; key: string; n: G<number> }

export interface InvoicesTable {
  id: string; tenantId: string; outletId: string; orderId: string;
  documentType: 'tax_invoice' | 'bill_of_supply' | 'credit_note'; series: string; fy: string; seq: number;
  number: string; originalInvoiceId: string | null; pricesIncludeTax: boolean; grossPaise: number;
  discountPaise: G<number>; serviceChargePaise: G<number>; taxablePaise: number; cgstPaise: G<number>;
  sgstPaise: G<number>; roundOffPaise: G<number>; totalPaise: number; customer: JsonOpt; seller: Json;
  lines: Json; taxBreakup: Json; reason: string | null; issuedBy: string | null; issuedAt: G<Date>; replacesInvoiceId: G<string | null>;
}

export interface PaymentsTable {
  id: string; tenantId: string; outletId: string; orderId: string; invoiceId: string | null;
  kind: G<'payment' | 'refund'>; method: 'cash' | 'upi' | 'card' | 'other' | 'credit'; amountPaise: number;
  tenderedPaise: number | null; status: G<'pending' | 'captured' | 'failed'>; provider: string | null;
  providerRef: string | null; payload: JsonNull; createdBy: string | null; createdAt: G<Date>;
  capturedAt: Date | null;
}

export interface OrderEventsTable {
  id: string; tenantId: string; outletId: string; orderId: string; type: string; payload: JsonOpt;
  actorId: string | null; deviceId: string | null; createdAt: G<Date>;
}

export interface AuditHeadsTable { tenantId: string; lastSeq: G<number>; lastHash: G<string> }

export interface AuditLogTable {
  id: G<string>; tenantId: string; seq: number; outletId: string | null; actorId: string | null;
  approverId: string | null; action: string; entityType: string | null; entityId: string | null;
  data: JsonOpt; prevHash: string; hash: string; createdAt: Date;
}

export interface IdempotencyKeysTable {
  tenantId: string; key: string; fingerprint: string; statusCode: number | null; response: JsonNull;
  createdAt: G<Date>;
}

export interface DB {
  tenants: TenantsTable; outlets: OutletsTable; users: UsersTable; userOutlets: UserOutletsTable;
  refreshTokens: RefreshTokensTable; floors: FloorsTable; stations: StationsTable;
  diningTables: DiningTablesTable; categories: CategoriesTable; modifierGroups: ModifierGroupsTable;
  modifiers: ModifiersTable; menuItems: MenuItemsTable; itemModifierGroups: ItemModifierGroupsTable;
  orders: OrdersTable; kots: KotsTable; orderItems: OrderItemsTable; counters: CountersTable;
  invoices: InvoicesTable; payments: PaymentsTable; orderEvents: OrderEventsTable;
  purchaseOrders: PurchaseOrdersTable; purchaseOrderLines: PurchaseOrderLinesTable; purchaseReceipts: PurchaseReceiptsTable; purchaseReceiptLines: PurchaseReceiptLinesTable; vendorPayments: VendorPaymentsTable;
  outletDocuments: OutletDocumentsTable; vendors: VendorsTable; vehicles: VehiclesTable; jobCards: JobCardsTable; customers: CustomersTable; ledgerEntries: LedgerEntriesTable; stockMovements: StockMovementsTable; platformAudit: PlatformAuditTable; auditHeads: AuditHeadsTable; auditLog: AuditLogTable; idempotencyKeys: IdempotencyKeysTable;
}
