import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DispatchForm } from "@/components/dispatch-form";
import { DispatchPaymentPanel } from "@/components/dispatch-payment-panel";
import { requireUser } from "@/lib/auth/guard";
import { todayISO } from "@/lib/format";
import { getDispatchById, listDispatchPayments } from "@/lib/services/dispatch";
import { getFinishedStock, listProducts } from "@/lib/services/product";

export const metadata: Metadata = { title: "Edit dispatch" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

const stockKey = (productId: number, micron: number) => `${productId}:${micron}`;

export default async function EditDispatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireUser();

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const run = await getDispatchById(id);
  if (!run) notFound();

  const query = await searchParams;
  const ok = first(query.ok);
  const error = first(query.error);

  const [products, finished, payments] = await Promise.all([
    listProducts({ includeArchived: true, limit: 500 }),
    getFinishedStock(),
    listDispatchPayments(id),
  ]);

  const stockByKey = new Map(
    finished.map((line) => [stockKey(line.productId, line.micron), line.stockPieces]),
  );

  const options = products
    .map((product) => ({
      id: product.id,
      name: product.name,
      variants: product.variants
        .map((variant) => {
          const current =
            product.id === run.productId && variant.micron === run.micron;
          const net = stockByKey.get(stockKey(product.id, variant.micron)) ?? 0;
          return {
            micron: variant.micron,
            weightG: variant.weightG,
            salePrice: variant.salePrice,
            wholesalePrice: variant.wholesalePrice,
            // The dispatch being edited is already deducted from stock, so add its
            // own quantity back for the "available before this dispatch" figure.
            availablePieces: current ? net + run.quantity : net,
          };
        })
        .filter(
          (variant) =>
            variant.availablePieces > 0 ||
            (product.id === run.productId && variant.micron === run.micron),
        ),
    }))
    .filter((product) => product.variants.length > 0);

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/dispatch"
          className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          ← Back to Dispatch
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Edit dispatch
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {run.productName} · {run.micron} µm · {run.recipient}
        </p>
      </header>

      {ok && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
        >
          {ok.slice(0, 200)}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {error.slice(0, 200)}
        </div>
      )}

      {options.length === 0 ? (
        <section className="card px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-900">This product has no micron sizes.</p>
          <p className="mt-1 text-sm text-slate-500">
            Add a micron and piece weight before editing this dispatch.
          </p>
          <Link href="/dispatch" className="btn-secondary mt-5">
            Back to dispatch
          </Link>
        </section>
      ) : (
        <DispatchForm
          mode="edit"
          products={options}
          today={todayISO()}
          initial={{
            id: run.id,
            dispatchDate: run.dispatchDate,
            recipient: run.recipient,
            recipientGstNo: run.recipientGstNo,
            recipientAddress: run.recipientAddress,
            boxCount: run.boxCount,
            productId: run.productId,
            micron: run.micron,
            quantity: run.quantity,
            channel: run.channel,
            ratePerPiece: run.ratePerPiece,
            baseAmount: run.baseAmount,
            gstPct: run.gstPct,
            dueDate: run.dueDate,
            reminderStartDays: run.reminderStartDays,
            reminderIntervalDays: run.reminderIntervalDays,
            notes: run.notes,
          }}
        />
      )}

      <DispatchPaymentPanel dispatch={run} payments={payments} />
    </div>
  );
}
