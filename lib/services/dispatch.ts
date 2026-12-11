import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/format";
import {
  isReminderDue,
  nextReminderDate,
  receiptBalance,
  receiptStatus,
  type ReceiptStatus,
} from "@/lib/receipts";

export type DispatchChannel = "sale" | "wholesale";

export type DispatchRow = {
  id: number;
  dispatchDate: string;
  recipient: string;
  recipientGstNo: string | null;
  recipientAddress: string | null;
  boxCount: number | null;
  productId: number;
  productName: string;
  micron: number;
  pieceWeightG: number;
  quantity: number;
  channel: DispatchChannel;
  ratePerPiece: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  amount: number | null;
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

export type DispatchPayment = {
  id: number;
  dispatchId: number;
  paymentDate: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type DispatchInput = {
  dispatchDate: string;
  recipient: string;
  recipientGstNo: string | null;
  recipientAddress: string | null;
  boxCount: number | null;
  productId: number;
  productName: string;
  micron: number;
  pieceWeightG: number;
  quantity: number;
  channel: DispatchChannel;
  ratePerPiece: number | null;
  baseAmount: number | null;
  gstPct: number;
  gstAmount: number;
  amount: number | null;
  dueDate: string | null;
  reminderStartDays: number;
  reminderIntervalDays: number;
  notes: string | null;
  createdBy: number;
};

export type DispatchFilters = {
  search?: string;
  productId?: number;
  channel?: DispatchChannel;
  from?: string;
  to?: string;
  limit?: number;
};

export type DispatchSummary = {
  dispatches: number;
  pieces: number;
  amount: number;
  paid: number;
  outstanding: number;
  overdue: number;
  salePieces: number;
  wholesalePieces: number;
  saleAmount: number;
  wholesaleAmount: number;
};

export type DispatchDateRange = {
  from?: string;
  to?: string;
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

type DispatchDbRow = {
  id: number;
  dispatch_date: string;
  recipient: string;
  recipient_gst_no: string | null;
  recipient_address: string | null;
  box_count: number | null;
  product_id: number;
  product_name: string;
  micron: number;
  piece_weight_g: string | number;
  quantity: number | string;
  channel: DispatchChannel;
  rate_per_piece: string | number | null;
  base_amount: string | number | null;
  gst_pct: string | number;
  gst_amount: string | number;
  amount: string | number | null;
  due_date: string | null;
  reminder_start_days: number;
  reminder_interval_days: number;
  last_reminded_on: string | null;
  paid_amount: string | number;
  notes: string | null;
  created_by_name: string | null;
};

const DISPATCH_SELECT = `
  select d.id,
         to_char(d.dispatch_date, 'YYYY-MM-DD') as dispatch_date,
         d.recipient,
         d.recipient_gst_no,
         d.recipient_address,
         d.box_count,
         d.product_id,
         d.product_name,
         d.micron,
         d.piece_weight_g::text as piece_weight_g,
         d.quantity,
         d.channel,
         d.rate_per_piece::text as rate_per_piece,
         d.base_amount::text as base_amount,
         d.gst_pct::text as gst_pct,
         d.gst_amount::text as gst_amount,
         d.amount::text as amount,
         to_char(d.due_date, 'YYYY-MM-DD') as due_date,
         d.reminder_start_days,
         d.reminder_interval_days,
         to_char(d.last_reminded_on, 'YYYY-MM-DD') as last_reminded_on,
         coalesce(p.paid_amount, 0)::text as paid_amount,
         d.notes,
         u.name as created_by_name
    from dispatches d
    left join users u on u.id = d.created_by
    left join (
      select dispatch_id, sum(amount) as paid_amount
        from dispatch_payments
       group by dispatch_id
    ) p on p.dispatch_id = d.id
`;

function mapDispatch(row: DispatchDbRow): DispatchRow {
  const amount = numOrNull(row.amount);
  const paidAmount = num(row.paid_amount);
  const status = receiptStatus({
    totalAmount: amount,
    paidAmount,
    dueDate: row.due_date,
    today: todayISO(),
  });
  const settled = amount !== null && receiptBalance(amount, paidAmount) <= 0.005;
  const nextReminder = nextReminderDate({
    receiptDate: row.dispatch_date,
    startDays: num(row.reminder_start_days),
    intervalDays: num(row.reminder_interval_days),
    lastRemindedOn: row.last_reminded_on,
    paid: settled || amount === null,
  });

  return {
    id: row.id,
    dispatchDate: row.dispatch_date,
    recipient: row.recipient,
    recipientGstNo: row.recipient_gst_no,
    recipientAddress: row.recipient_address,
    boxCount: row.box_count === null ? null : num(row.box_count),
    productId: row.product_id,
    productName: row.product_name,
    micron: num(row.micron),
    pieceWeightG: num(row.piece_weight_g),
    quantity: num(row.quantity),
    channel: row.channel,
    ratePerPiece: numOrNull(row.rate_per_piece),
    baseAmount: numOrNull(row.base_amount),
    gstPct: num(row.gst_pct),
    gstAmount: num(row.gst_amount),
    amount,
    dueDate: row.due_date,
    reminderStartDays: num(row.reminder_start_days),
    reminderIntervalDays: num(row.reminder_interval_days),
    lastRemindedOn: row.last_reminded_on,
    paidAmount,
    outstandingAmount: receiptBalance(amount, paidAmount),
    status,
    nextReminderDate: nextReminder,
    notes: row.notes,
    createdByName: row.created_by_name,
  };
}

export async function listDispatches(
  filters: DispatchFilters = {},
): Promise<DispatchRow[]> {
  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const placeholder = `$${params.length}`;
    conditions.push(
      `(d.recipient ilike ${placeholder} or d.product_name ilike ${placeholder} or coalesce(d.recipient_address, '') ilike ${placeholder} or coalesce(d.notes, '') ilike ${placeholder})`,
    );
  }

  if (filters.productId) {
    params.push(filters.productId);
    conditions.push(`d.product_id = $${params.length}`);
  }

  if (filters.channel) {
    params.push(filters.channel);
    conditions.push(`d.channel = $${params.length}`);
  }

  if (filters.from) {
    params.push(filters.from);
    conditions.push(`d.dispatch_date >= $${params.length}::date`);
  }

  if (filters.to) {
    params.push(filters.to);
    conditions.push(`d.dispatch_date <= $${params.length}::date`);
  }

  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
  params.push(limit);

  const rows = await db.query<DispatchDbRow>(
    `${DISPATCH_SELECT}
     ${conditions.length ? `where ${conditions.join(" and ")}` : ""}
      order by d.dispatch_date desc, d.id desc
      limit $${params.length}`,
    params,
  );

  return rows.map(mapDispatch);
}

export async function getDispatchById(id: number): Promise<DispatchRow | null> {
  const db = await getDb();
  const rows = await db.query<DispatchDbRow>(
    `${DISPATCH_SELECT} where d.id = $1 limit 1`,
    [id],
  );
  return rows[0] ? mapDispatch(rows[0]) : null;
}

export async function getRecentDispatches(limit = 5): Promise<DispatchRow[]> {
  return listDispatches({ limit });
}

export async function getDispatchSummary(
  range: DispatchDateRange = {},
): Promise<DispatchSummary> {
  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (range.from) {
    params.push(range.from);
    conditions.push(`d.dispatch_date >= $${params.length}::date`);
  }

  if (range.to) {
    params.push(range.to);
    conditions.push(`d.dispatch_date <= $${params.length}::date`);
  }

  params.push(todayISO());

  const rows = await db.query<{
    dispatches: number | string;
    pieces: number | string;
    amount: number | string;
    paid: number | string;
    outstanding: number | string;
    overdue: number | string;
    sale_pieces: number | string;
    wholesale_pieces: number | string;
    sale_amount: number | string;
    wholesale_amount: number | string;
  }>(
    `with paid as (
       select dispatch_id, sum(amount) as amount
         from dispatch_payments
        group by dispatch_id
     )
     select count(*)::int as dispatches,
            coalesce(sum(d.quantity), 0)::int as pieces,
            coalesce(sum(d.amount), 0)::text as amount,
            coalesce(sum(coalesce(p.amount, 0)), 0)::text as paid,
            coalesce(sum(greatest(coalesce(d.amount, 0) - coalesce(p.amount, 0), 0)), 0)::text as outstanding,
            count(*) filter (
              where coalesce(d.amount, 0) - coalesce(p.amount, 0) > 0.005
                and d.due_date is not null
                and d.due_date < $${params.length}::date
            )::int as overdue,
            coalesce(sum(case when d.channel = 'sale' then d.quantity else 0 end), 0)::int as sale_pieces,
            coalesce(sum(case when d.channel = 'wholesale' then d.quantity else 0 end), 0)::int as wholesale_pieces,
            coalesce(sum(case when d.channel = 'sale' then d.amount else 0 end), 0)::text as sale_amount,
            coalesce(sum(case when d.channel = 'wholesale' then d.amount else 0 end), 0)::text as wholesale_amount
       from dispatches d
       left join paid p on p.dispatch_id = d.id
      ${conditions.length ? `where ${conditions.join(" and ")}` : ""}`,
    params,
  );

  const row = rows[0];
  return {
    dispatches: num(row?.dispatches),
    pieces: num(row?.pieces),
    amount: num(row?.amount),
    paid: num(row?.paid),
    outstanding: num(row?.outstanding),
    overdue: num(row?.overdue),
    salePieces: num(row?.sale_pieces),
    wholesalePieces: num(row?.wholesale_pieces),
    saleAmount: num(row?.sale_amount),
    wholesaleAmount: num(row?.wholesale_amount),
  };
}

export async function createDispatch(input: DispatchInput): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: number }>(
    `insert into dispatches
       (dispatch_date, recipient, recipient_gst_no, recipient_address, box_count,
        product_id, product_name, micron, piece_weight_g, quantity, channel,
        rate_per_piece, base_amount, gst_pct, gst_amount, amount, due_date,
        reminder_start_days, reminder_interval_days, notes, created_by)
     values ($1::date, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17::date, $18, $19, $20, $21)
     returning id`,
    [
      input.dispatchDate,
      input.recipient,
      input.recipientGstNo,
      input.recipientAddress,
      input.boxCount,
      input.productId,
      input.productName,
      input.micron,
      input.pieceWeightG,
      input.quantity,
      input.channel,
      input.ratePerPiece,
      input.baseAmount,
      input.gstPct,
      input.gstAmount,
      input.amount,
      input.dueDate,
      input.reminderStartDays,
      input.reminderIntervalDays,
      input.notes,
      input.createdBy,
    ],
  );

  return num(rows[0]?.id);
}

export async function updateDispatch(id: number, input: DispatchInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `update dispatches
        set dispatch_date = $1::date,
            recipient = $2,
            recipient_gst_no = $3,
            recipient_address = $4,
            box_count = $5,
            product_id = $6,
            product_name = $7,
            micron = $8,
            piece_weight_g = $9,
            quantity = $10,
            channel = $11,
            rate_per_piece = $12,
            base_amount = $13,
            gst_pct = $14,
            gst_amount = $15,
            amount = $16,
            due_date = $17::date,
            reminder_start_days = $18,
            reminder_interval_days = $19,
            notes = $20,
            updated_at = now()
      where id = $21`,
    [
      input.dispatchDate,
      input.recipient,
      input.recipientGstNo,
      input.recipientAddress,
      input.boxCount,
      input.productId,
      input.productName,
      input.micron,
      input.pieceWeightG,
      input.quantity,
      input.channel,
      input.ratePerPiece,
      input.baseAmount,
      input.gstPct,
      input.gstAmount,
      input.amount,
      input.dueDate,
      input.reminderStartDays,
      input.reminderIntervalDays,
      input.notes,
      id,
    ],
  );
}

export async function listDispatchPayments(dispatchId: number): Promise<DispatchPayment[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    dispatch_id: number;
    payment_date: string;
    amount: string | number;
    method: string;
    reference: string | null;
    notes: string | null;
    created_by_name: string | null;
  }>(
    `select p.id,
            p.dispatch_id,
            to_char(p.payment_date, 'YYYY-MM-DD') as payment_date,
            p.amount::text as amount,
            p.method,
            p.reference,
            p.notes,
            u.name as created_by_name
       from dispatch_payments p
       left join users u on u.id = p.created_by
      where p.dispatch_id = $1
      order by p.payment_date desc, p.id desc`,
    [dispatchId],
  );

  return rows.map((row) => ({
    id: row.id,
    dispatchId: row.dispatch_id,
    paymentDate: row.payment_date,
    amount: num(row.amount),
    method: row.method,
    reference: row.reference,
    notes: row.notes,
    createdByName: row.created_by_name,
  }));
}

export type DispatchPaymentInput = {
  dispatchId: number;
  paymentDate: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  createdBy: number;
};

export async function createDispatchPayment(input: DispatchPaymentInput): Promise<void> {
  const db = await getDb();
  await db.query(
    `insert into dispatch_payments
       (dispatch_id, payment_date, amount, method, reference, notes, created_by)
     values ($1, $2::date, $3, $4, $5, $6, $7)`,
    [
      input.dispatchId,
      input.paymentDate,
      input.amount,
      input.method,
      input.reference,
      input.notes,
      input.createdBy,
    ],
  );
}

export async function deleteDispatchPayment(id: number): Promise<number | null> {
  const db = await getDb();
  const rows = await db.query<{ dispatch_id: number }>(
    "delete from dispatch_payments where id = $1 returning dispatch_id",
    [id],
  );
  return rows[0]?.dispatch_id ?? null;
}

export async function deleteDispatch(id: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from dispatches where id = $1", [id]);
}

/** Dispatches whose amount still to receive is due for a reminder today. */
export async function listDueDispatchReminders(): Promise<DispatchRow[]> {
  const dispatches = await listDispatches({ limit: 500 });
  const today = todayISO();

  return dispatches
    .filter(
      (dispatch) =>
        dispatch.amount !== null &&
        dispatch.outstandingAmount > 0.005 &&
        isReminderDue(dispatch.nextReminderDate, today),
    )
    .sort((a, b) => (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31"));
}

export async function markDispatchReminded(dispatchId: number, date: string): Promise<void> {
  const db = await getDb();
  await db.query(
    "update dispatches set last_reminded_on = $2::date, updated_at = now() where id = $1",
    [dispatchId, date],
  );
}
