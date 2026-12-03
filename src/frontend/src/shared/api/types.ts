import type { BusinessType, Role, Unit } from '@pos/shared';

export type { Role };
export type Names = Record<string, string>;
export type TableStatus = 'vacant' | 'occupied' | 'bill_printed' | 'cleaning';
export type VegType = 'veg' | 'non_veg' | 'egg' | 'jain';
export type KotStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';
export type PayMethod = 'cash' | 'upi' | 'card' | 'other' | 'credit';

export interface Me { email?: string | null; impersonating?: boolean; businessType: BusinessType; id: string; name: string; staffCode?: string | null; role: Role; tenantId: string; tenantSlug: string | null; outlets: { id: string; name: string }[] }
export interface Outlet {
  id: string; name: string; address: string | null; gstin: string | null; fssaiNumber: string | null; taxMode: 'regular' | 'composition';
  pricesIncludeTax: boolean; serviceChargeEnabled: boolean; serviceChargeBps: number; invoicePrefix: string; upiVpa: string | null; timezone: string;
  phone: string | null; logo: string | null; defaultGstBps: number; roundOff: boolean; settings: unknown; allowNegativeStock: boolean;
}
/** Everything here is computed by the server (Indian time): the device never works dates out from its own clock. */
export interface Subscription {
  plan: 'free' | 'pro'; status: 'trial' | 'active' | 'past_due' | 'cancelled' | 'grace' | 'expired';
  today: string; endsOn: string; graceEndsOn: string; // YYYY-MM-DD
  daysLeft: number; graceDaysLeft: number; readOnly: boolean;
  accountEmail: string | null; // the admin's sign-in email: how the business account is known
}
export interface Station { id: string; name: string }
export interface StaffUser { id: string; name: string; email: string | null; staffCode: string | null; role: Role; active: boolean; outletIds: string[] }
export interface ItemRow extends MenuItem { description: string | null; sort: number }
export interface Floor { id: string; name: string; sort: number }
export interface TableRow {
  id: string; floorId: string; name: string; seats: number; status: TableStatus; statusChangedAt: string;
  activeOrderId: string | null; orderOpenedAt: string | null; runningTotalPaise: number | null;
}
export interface Modifier { id: string; groupId: string; name: string; names: Names; priceDeltaPaise: number }
export interface ModifierGroup { id: string; name: string; kind: 'dietary' | 'addon' | 'variant'; minSelect: number; maxSelect: number; modifiers: Modifier[] }
export interface MenuItem {
  id: string; name: string; names: Names; basePricePaise: number; gstRateBps: number; hsnSac: string; vegType: VegType; isAvailable: boolean;
  stationId: string | null; categoryId: string | null; modifierGroupIds: string[]; isFavourite: boolean;
  kind: 'dish' | 'product' | 'service' | 'part'; unit: Unit; barcode: string | null; mrpPaise: number | null; purchasePricePaise: number | null;
  trackStock: boolean; stockQty: number; reorderLevel: number | null;
}
export type JobStatus = 'received' | 'inspecting' | 'estimate' | 'approved' | 'in_progress' | 'ready' | 'delivered' | 'cancelled';
export interface Job {
  id: string; jobNo: number; status: JobStatus; orderId: string; odometerKm: number | null; complaint: string | null; promisedAt: string | null; approvedAt: string | null; createdAt: string;
  orderStatus?: 'open' | 'billed' | 'settled' | 'cancelled'; vehicleId: string; regNo: string; make: string | null; model: string | null; customerId: string | null; ownerName: string | null; ownerPhone: string | null; subtotalPaise: number;
}
export interface Vehicle { id: string; regNo: string; make: string | null; model: string | null; year: number | null; customerId: string | null; ownerName: string | null; ownerPhone: string | null; lastJobAt: string | null }
export interface VehicleDetail extends Vehicle { notes: string | null; jobs: { id: string; jobNo: number; status: JobStatus; odometerKm: number | null; complaint: string | null; createdAt: string; totalPaise: number | null }[] }
export interface Customer { id: string; name: string; phone: string | null; gstin: string | null; notes: string | null; balancePaise: number }
export interface LedgerEntry { id: string; kind: 'sale_credit' | 'payment' | 'credit_reversal'; amountPaise: number; orderId: string | null; method: string | null; note: string | null; createdAt: string }
export interface StockRow { id: string; name: string; unit: Unit; barcode: string | null; stockQty: number; reorderLevel: number | null; purchasePricePaise: number | null; basePricePaise: number; mrpPaise: number | null }
export interface Category { id: string; name: string; names: Names; items: MenuItem[] }
export interface Menu { stations: { id: string; name: string }[]; modifierGroups: ModifierGroup[]; categories: Category[]; uncategorized: MenuItem[]; popular: string[] }

export interface PickedModifier { id: string; groupId: string; group: string; kind: string; name: string; priceDeltaPaise: number }
export interface OrderItem {
  id: string; menuItemId: string; name: string; qty: number; unitPricePaise: number; modifiers: PickedModifier[];
  unit: Unit; kind?: string; modifierTotalPaise: number; gstRateBps: number; hsnSac: string; vegType: VegType; course: number; status: 'pending' | 'fired' | 'voided'; kotId: string | null; note: string | null; stationId: string | null;
}
export interface Payment { id: string; kind: 'payment' | 'refund'; method: PayMethod; amountPaise: number; status: 'pending' | 'captured' | 'failed'; createdAt: string }
export interface Order {
  id: string; status: 'open' | 'billed' | 'settled' | 'cancelled'; channel: string; tableId: string | null; table: { id: string; name: string } | null;
  pax: number | null; customerId: string | null; customer: { id: string; name: string; phone: string | null; balancePaise: number } | null; openedAt: string; items: OrderItem[]; payments: Payment[];
  invoices: { id: string; documentType: string; originalInvoiceId: string | null; number: string; totalPaise: number; discountPaise: number; taxablePaise: number; cgstPaise: number; sgstPaise: number }[];
  estimate: { grossPaise: number; serviceChargePaise: number; taxPaise: number; totalPaise: number };
}
export interface Invoice { id: string; number: string; totalPaise: number; discountPaise: number; serviceChargePaise: number; taxablePaise: number; cgstPaise: number; sgstPaise: number; roundOffPaise: number }
export interface Bill { order: Order; invoice: Invoice | null; paidPaise: number; balancePaise: number | null }
export interface Kot {
  id: string; kotNumber: number; status: KotStatus; stationId: string | null; orderId: string; createdAt: string; tableName: string | null; channel: string;
  items: { id: string; name: string; qty: number; modifiers: PickedModifier[]; note: string | null; vegType: VegType; course: number }[];
}
export interface DailyClose {
  date: string; netSalesPaise: number; variancePaise: number; cashExpectedInDrawerPaise: number; openOrders: number;
  sales: { invoiceCount: number; totalPaise: number; discountPaise: number };
  collections: Record<string, { paidPaise: number; refundedPaise: number; netPaise: number }>;
  exceptions: { voidedAfterKotPaise: number; counts: Record<string, number> };
}

export interface Overview {
  range: { from: string; to: string; days: number }; previous: { from: string; to: string };
  kpis: Kpis; previousKpis: Kpis;
  daily: { date: string; netPaise: number; bills: number; paidBills: number }[]; previousDaily: { date: string; netPaise: number; bills: number; paidBills: number }[];
  hourly: { hour: number; netPaise: number; bills: number }[];
  topItems: { name: string; qty: number; revenuePaise: number }[];
  payments: { method: string; netPaise: number }[]; channels: { channel: string; netPaise: number; bills: number }[];
  exceptions: { counts: Record<string, number>; voidedAfterKotPaise: number }; openOrders: number;
}
export interface Kpis { netSalesPaise: number; bills: number; paidBills: number; avgBillPaise: number; discountPaise: number; taxPaise: number }

export interface InvoiceFull {
  id: string; number: string; documentType: 'tax_invoice' | 'bill_of_supply' | 'credit_note'; issuedAt: string;
  grossPaise: number; discountPaise: number; serviceChargePaise: number; cgstPaise: number; sgstPaise: number; roundOffPaise: number; totalPaise: number;
  customer: { name?: string; phone?: string; gstin?: string };
  seller: { name: string; address?: string | null; phone?: string | null; gstin?: string | null; fssaiNumber?: string | null };
  lines: { name: string; qty: number; unitPricePaise: number; grossPaise: number; hsnSac: string; gstRateBps: number; modifiers?: { name: string }[] }[];
  taxBreakup: { slabs: { rateBps: number; taxablePaise: number; cgstPaise: number; sgstPaise: number }[] };
}

export interface OutletDocument { kind: 'gst' | 'fssai'; filename: string; mime: string; sizeBytes: number; uploadedAt: string }
