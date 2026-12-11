import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/format";
import {
  isReminderDue,
  nextReminderDate,
  receiptBalance,
  receiptStatus,
  type ReceiptStatus,
} from "@/lib/receipts";

export type MaterialType = {
  id: number;
  name: string;
  active: boolean;
};

export type MaterialTypeUsage = MaterialType & {
  receiptCount: number;
  productionCount: number;
};

export type Supplier = {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  gstNo: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  receiptCount: number;
};

export type MaterialStockRow = {
  materialTypeId: number;
  materialType: string;
  micron: number;
  stockKg: number;
  valueInr: number;
  receiptCount: number;
  lastReceipt: string | null;
};

export type MaterialSummary = {
  totalKg: number;
  totalValue: number;
  groups: number;
  receipts: number;
  lastReceipt: string | null;
};

export type ReceiptRow = {
  id: number;
  receiptDate: string;
  billNo: string;
  supplierId: number | null;
  supplierName: string | null;
  supplierPhone: string | null;
  materialTypeId: number;
  materialType: string;
  micron: number;
  weightKg: number;
  enteredUnit: "kg" | "ton";
  enteredWeight: number;
  rollCount: number | null;
  ratePerKg: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  totalAmount: number | null;
  dueDate: string | null;
  reminderStartDays: number;
  reminderIntervalDays: number;
  lastRemindedOn: string | null;
  paidAmount: number;
  outstandingAmount: number;
  status: ReceiptStatus;
  nextReminderDate: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type ReceiptPayment = {
  id: number;
  receiptId: number;
  paymentDate: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type ReceiptInput = {
  receiptDate: string;
  billNo: string;
  supplierId: number | null;
  materialTypeId: number;
  micron: number;
  weightKg: number;
  enteredUnit: "kg" | "ton";
  enteredWeight: number;
  rollCount: number | null;
  ratePerKg: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  totalAmount: number | null;
  dueDate: string | null;
  reminderStartDays: number;
  reminderIntervalDays: number;
  notes: string | null;
  createdBy: number;
};

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function listMaterialTypes(includeInactive = false): Promise<MaterialType[]> {
  const db = await getDb();
  return db.query<MaterialType>(
    `select id, name, active
       from material_types
      ${includeInactive ? "" : "where active = true"}
      order by name asc`,
  );
}

export async function listMaterialTypesWithUsage(): Promise<MaterialTypeUsage[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    active: boolean;
    receipt_count: number | string;
    production_count: number | string;
  }>(
    `select mt.id,
            mt.name,
            mt.active,
            (select count(*)::int from material_receipts r
              where r.material_type_id = mt.id) as receipt_count,
            (select count(*)::int from production_runs p
              where p.material_type_id = mt.id) as production_count
       from material_types mt
      order by mt.active desc, mt.name asc`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    active: row.active,
    receiptCount: num(row.receipt_count),
    productionCount: num(row.production_count),
  }));
}

export async function listSuppliers(includeInactive = false): Promise<Supplier[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    phone: string | null;
    email: string | null;
    gst_no: string | null;
    address: string | null;
    notes: string | null;
    active: boolean;
    receipt_count: number | string;
  }>(
    `select s.id, s.name, s.phone, s.email, s.gst_no, s.address, s.notes, s.active,
            count(r.id)::int as receipt_count
       from suppliers s
       left join material_receipts r on r.supplier_id = s.id
      ${includeInactive ? "" : "where s.active = true"}
      group by s.id
      order by s.name asc`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    gstNo: row.gst_no,
    address: row.address,
    notes: row.notes,
    active: row.active,
    receiptCount: num(row.receipt_count),
  }));
}

/**
 * Raw material currently in stock, grouped by type + micron.
 *
 * Stock is derived: total receipts minus material consumed by production.
 * Edits and deletes in either area recalculate this automatically.
 */
export async function getMaterialStock(): Promise<MaterialStockRow[]> {
  const db = await getDb();
  const rows = await db.query<{
    material_type_id: number;
    material_type: string;
    micron: number;
    stock_kg: string | number;
    value_inr: string | number;
    receipt_count: number | string;
    last_receipt: string | null;
  }>(
    `with receipt_totals as (
       select r.material_type_id,
              r.micron,
              sum(r.weight_kg) as receipt_kg,
              sum(r.weight_kg * coalesce(r.rate_per_kg, 0)) as receipt_value,
              count(*)::int as receipt_count,
              max(r.receipt_date) as last_receipt
         from material_receipts r
        group by r.material_type_id, r.micron
     ),
     consumed as (
       select p.material_type_id,
              p.material_micron as micron,
              sum(p.material_weight_kg) as consumed_kg
         from production_runs p
        group by p.material_type_id, p.material_micron
     )
     select mt.id as material_type_id,
            mt.name as material_type,
            rt.micron,
            greatest(rt.receipt_kg - coalesce(c.consumed_kg, 0), 0)::text as stock_kg,
            case
              when rt.receipt_kg > 0 then
                (rt.receipt_value
                  * greatest(rt.receipt_kg - coalesce(c.consumed_kg, 0), 0)
                  / rt.receipt_kg)::text
              else '0'
            end as value_inr,
            rt.receipt_count,
            to_char(rt.last_receipt, 'YYYY-MM-DD') as last_receipt
       from receipt_totals rt
       join material_types mt on mt.id = rt.material_type_id
       left join consumed c
         on c.material_type_id = rt.material_type_id
        and c.micron = rt.micron
      order by mt.name asc, rt.micron asc`,
  );

  return rows.map((row) => ({
    materialTypeId: row.material_type_id,
    materialType: row.material_type,
    micron: num(row.micron),
    stockKg: num(row.stock_kg),
    valueInr: num(row.value_inr),
    receiptCount: num(row.receipt_count),
    lastReceipt: row.last_receipt,
  }));
}

export async function getMaterialSummary(): Promise<MaterialSummary> {
  const rows = await getMaterialStock();

  return rows.reduce<MaterialSummary>(
    (summary, row) => ({
      totalKg: summary.totalKg + row.stockKg,
      totalValue: summary.totalValue + row.valueInr,
      groups: summary.groups + 1,
      receipts: summary.receipts + row.receiptCount,
      lastReceipt:
        !summary.lastReceipt || (row.lastReceipt && row.lastReceipt > summary.lastReceipt)
          ? row.lastReceipt
          : summary.lastReceipt,
    }),
    { totalKg: 0, totalValue: 0, groups: 0, receipts: 0, lastReceipt: null },
  );
}

export type ReceiptFilters = {
  search?: string;
  typeId?: number;
  micron?: number;
  from?: string;
  to?: string;
  limit?: number;
};

const RECEIPT_SELECT = `
  select r.id,
         to_char(r.receipt_date, 'YYYY-MM-DD') as receipt_date,
         r.bill_no,
         r.supplier_id,
         s.name as supplier_name,
         s.phone as supplier_phone,
         r.material_type_id,
         mt.name as material_type,
         r.micron,
         r.weight_kg::text as weight_kg,
         r.entered_unit,
         r.entered_weight::text as entered_weight,
         r.roll_count,
         r.rate_per_kg::text as rate_per_kg,
         r.base_amount::text as base_amount,
         r.gst_pct::text as gst_pct,
         r.gst_amount::text as gst_amount,
         r.total_amount::text as total_amount,
         to_char(r.due_date, 'YYYY-MM-DD') as due_date,
         r.reminder_start_days,
         r.reminder_interval_days,
         to_char(r.last_reminded_on, 'YYYY-MM-DD') as last_reminded_on,
         coalesce(p.paid_amount, 0)::text as paid_amount,
         r.notes,
         u.name as created_by_name
    from material_receipts r
    join material_types mt on mt.id = r.material_type_id
    left join suppliers s on s.id = r.supplier_id
    left join users u on u.id = r.created_by
    left join (
      select receipt_id, sum(amount) as paid_amount
        from receipt_payments
       group by receipt_id
    ) p on p.receipt_id = r.id
`;

type ReceiptQueryRow = {
  id: number;
  receipt_date: string;
  bill_no: string;
  supplier_id: number | null;
  supplier_name: string | null;
  supplier_phone: string | null;
  material_type_id: number;
  material_type: string;
  micron: number;
  weight_kg: string | number;
  entered_unit: "kg" | "ton";
  entered_weight: string | number;
  roll_count: number | null;
  rate_per_kg: string | number | null;
  base_amount: string | number | null;
  gst_pct: string | number;
  gst_amount: string | number;
  total_amount: string | number | null;
  due_date: string | null;
  reminder_start_days: number;
  reminder_interval_days: number;
  last_reminded_on: string | null;
  paid_amount: string | number;
  notes: string | null;
  created_by_name: string | null;
};

function mapReceipt(row: ReceiptQueryRow): ReceiptRow {
  const totalAmount = numOrNull(row.total_amount);
  const paidAmount = num(row.paid_amount);
  const status = receiptStatus({
    totalAmount,
    paidAmount,
    dueDate: row.due_date,
    today: todayISO(),
  });
  const settled = totalAmount !== null && receiptBalance(totalAmount, paidAmount) <= 0.005;
  const nextReminder = nextReminderDate({
    receiptDate: row.receipt_date,
    startDays: num(row.reminder_start_days),
    intervalDays: num(row.reminder_interval_days),
    lastRemindedOn: row.last_reminded_on,
    paid: settled || totalAmount === null,
  });

  return {
    id: row.id,
    receiptDate: row.receipt_date,
    billNo: row.bill_no,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    supplierPhone: row.supplier_phone,
    materialTypeId: row.material_type_id,
    materialType: row.material_type,
    micron: num(row.micron),
    weightKg: num(row.weight_kg),
    enteredUnit: row.entered_unit,
    enteredWeight: num(row.entered_weight),
    rollCount: row.roll_count === null ? null : num(row.roll_count),
    ratePerKg: numOrNull(row.rate_per_kg),
    baseAmount: numOrNull(row.base_amount),
    gstPct: num(row.gst_pct),
    gstAmount: num(row.gst_amount),
    totalAmount,
    dueDate: row.due_date,
    reminderStartDays: num(row.reminder_start_days),
    reminderIntervalDays: num(row.reminder_interval_days),
    lastRemindedOn: row.last_reminded_on,
    paidAmount,
    outstandingAmount: receiptBalance(totalAmount, paidAmount),
    status,
    nextReminderDate: nextReminder,
    notes: row.notes,
    createdByName: row.created_by_name,
  };
}

export async function listReceipts(filters: ReceiptFilters = {}): Promise<ReceiptRow[]> {
  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const placeholder = `$${params.length}`;
    conditions.push(
      `(r.bill_no ilike ${placeholder} or coalesce(s.name, '') ilike ${placeholder} or mt.name ilike ${placeholder} or coalesce(r.notes, '') ilike ${placeholder})`,
    );
  }

  if (filters.typeId) {
    params.push(filters.typeId);
    conditions.push(`r.material_type_id = $${params.length}`);
  }

  if (filters.micron) {
    params.push(filters.micron);
    conditions.push(`r.micron = $${params.length}`);
  }

  if (filters.from) {
    params.push(filters.from);
    conditions.push(`r.receipt_date >= $${params.length}::date`);
  }

  if (filters.to) {
    params.push(filters.to);
    conditions.push(`r.receipt_date <= $${params.length}::date`);
  }

  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
  params.push(limit);

  const rows = await db.query<ReceiptQueryRow>(
    `${RECEIPT_SELECT}
     ${conditions.length ? `where ${conditions.join(" and ")}` : ""}
      order by r.receipt_date desc, r.id desc
      limit $${params.length}`,
    params,
  );

  return rows.map(mapReceipt);
}

export async function getReceiptById(id: number): Promise<ReceiptRow | null> {
  const db = await getDb();
  const rows = await db.query<ReceiptQueryRow>(
    `${RECEIPT_SELECT} where r.id = $1 limit 1`,
    [id],
  );
  return rows[0] ? mapReceipt(rows[0]) : null;
}

export async function getRecentReceipts(limit = 5): Promise<ReceiptRow[]> {
  return listReceipts({ limit });
}

export type ReceiptPaymentSummary = {
  billed: number;
  paid: number;
  outstanding: number;
  overdue: number;
};

/** Money totals across every material bill, including partial payments. */
export async function getReceiptPaymentSummary(): Promise<ReceiptPaymentSummary> {
  const db = await getDb();
  const rows = await db.query<{
    billed: string | number;
    paid: string | number;
    outstanding: string | number;
    overdue: number | string;
  }>(
    `with paid as (
       select receipt_id, sum(amount) as amount
         from receipt_payments
        group by receipt_id
     )
     select coalesce(sum(coalesce(r.total_amount, 0)), 0)::text as billed,
            coalesce(sum(coalesce(p.amount, 0)), 0)::text as paid,
            coalesce(sum(greatest(coalesce(r.total_amount, 0) - coalesce(p.amount, 0), 0)), 0)::text as outstanding,
            count(*) filter (
              where coalesce(r.total_amount, 0) - coalesce(p.amount, 0) > 0.005
                and r.due_date is not null
                and r.due_date < $1::date
            )::int as overdue
       from material_receipts r
       left join paid p on p.receipt_id = r.id`,
    [todayISO()],
  );

  const row = rows[0];
  return {
    billed: num(row?.billed),
    paid: num(row?.paid),
    outstanding: num(row?.outstanding),
    overdue: num(row?.overdue),
  };
}

export async function createReceipt(input: ReceiptInput): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    `insert into material_receipts
       (receipt_date, bill_no, supplier_id, material_type_id, micron, weight_kg,
        entered_unit, entered_weight, roll_count, rate_per_kg, base_amount, gst_pct, gst_amount,
        total_amount, due_date, reminder_start_days, reminder_interval_days, notes, created_by)
     values ($1::date, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
             $13, $14, $15::date, $16, $17, $18, $19)
     returning id`,
    [
      input.receiptDate,
      input.billNo,
      input.supplierId,
      input.materialTypeId,
      input.micron,
      input.weightKg,
      input.enteredUnit,
      input.enteredWeight,
      input.rollCount,
      input.ratePerKg,
      input.baseAmount,
      input.gstPct,
      input.gstAmount,
      input.totalAmount,
      input.dueDate,
      input.reminderStartDays,
      input.reminderIntervalDays,
      input.notes,
      input.createdBy,
    ],
  );

  return num(rows[0]?.id);
}

export async function updateReceipt(id: number, input: ReceiptInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `update material_receipts
        set receipt_date = $1::date,
            bill_no = $2,
            supplier_id = $3,
            material_type_id = $4,
            micron = $5,
            weight_kg = $6,
            entered_unit = $7,
            entered_weight = $8,
            roll_count = $9,
            rate_per_kg = $10,
            base_amount = $11,
            gst_pct = $12,
            gst_amount = $13,
            total_amount = $14,
            due_date = $15::date,
            reminder_start_days = $16,
            reminder_interval_days = $17,
            notes = $18,
            updated_at = now()
      where id = $19`,
    [
      input.receiptDate,
      input.billNo,
      input.supplierId,
      input.materialTypeId,
      input.micron,
      input.weightKg,
      input.enteredUnit,
      input.enteredWeight,
      input.rollCount,
      input.ratePerKg,
      input.baseAmount,
      input.gstPct,
      input.gstAmount,
      input.totalAmount,
      input.dueDate,
      input.reminderStartDays,
      input.reminderIntervalDays,
      input.notes,
      id,
    ],
  );
}

export async function deleteReceipt(id: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from material_receipts where id = $1", [id]);
}

export async function listReceiptPayments(receiptId: number): Promise<ReceiptPayment[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    receipt_id: number;
    payment_date: string;
    amount: string | number;
    method: string;
    reference: string | null;
    notes: string | null;
    created_by_name: string | null;
  }>(
    `select p.id,
            p.receipt_id,
            to_char(p.payment_date, 'YYYY-MM-DD') as payment_date,
            p.amount::text as amount,
            p.method,
            p.reference,
            p.notes,
            u.name as created_by_name
       from receipt_payments p
       left join users u on u.id = p.created_by
      where p.receipt_id = $1
      order by p.payment_date desc, p.id desc`,
    [receiptId],
  );

  return rows.map((row) => ({
    id: row.id,
    receiptId: row.receipt_id,
    paymentDate: row.payment_date,
    amount: num(row.amount),
    method: row.method,
    reference: row.reference,
    notes: row.notes,
    createdByName: row.created_by_name,
  }));
}

export type ReceiptPaymentInput = {
  receiptId: number;
  paymentDate: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  createdBy: number;
};

export async function createReceiptPayment(input: ReceiptPaymentInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `insert into receipt_payments
       (receipt_id, payment_date, amount, method, reference, notes, created_by)
     values ($1, $2::date, $3, $4, $5, $6, $7)`,
    [
      input.receiptId,
      input.paymentDate,
      input.amount,
      input.method,
      input.reference,
      input.notes,
      input.createdBy,
    ],
  );
}

export async function deleteReceiptPayment(id: number): Promise<number | null> {
  const db = await getDb();
  const rows = await db.query<{ receipt_id: number }>(
    "delete from receipt_payments where id = $1 returning receipt_id",
    [id],
  );
  return rows[0]?.receipt_id ?? null;
}

/** Receipts whose outstanding balance is due for a reminder today. */
export async function listDuePaymentReminders(): Promise<ReceiptRow[]> {
  const receipts = await listReceipts({ limit: 500 });
  const today = todayISO();

  return receipts
    .filter(
      (receipt) =>
        receipt.totalAmount !== null &&
        receipt.outstandingAmount > 0.005 &&
        isReminderDue(receipt.nextReminderDate, today),
    )
    .sort((a, b) => (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31"));
}

export async function markReceiptReminded(receiptId: number, date: string): Promise<void> {
  const db = await getDb();
  await db.query(
    "update material_receipts set last_reminded_on = $2::date, updated_at = now() where id = $1",
    [receiptId, date],
  );
}
