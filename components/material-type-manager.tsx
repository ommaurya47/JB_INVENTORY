import {
  addMaterialTypeAction,
  removeMaterialTypeAction,
  restoreMaterialTypeAction,
} from "@/app/(app)/material-in/actions";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import type { MaterialTypeUsage } from "@/lib/services/material";

type Props = {
  types: MaterialTypeUsage[];
  returnTo: string;
};

function usageLabel(type: MaterialTypeUsage): string {
  const parts: string[] = [];
  if (type.receiptCount > 0) {
    parts.push(`${type.receiptCount} receipt${type.receiptCount === 1 ? "" : "s"}`);
  }
  if (type.productionCount > 0) {
    parts.push(`${type.productionCount} production run${type.productionCount === 1 ? "" : "s"}`);
  }
  return parts.length > 0 ? `Used by ${parts.join(" and ")}` : "Not used yet";
}

export function MaterialTypeManager({ types, returnTo }: Props) {
  const active = types.filter((type) => type.active);
  const archived = types.filter((type) => !type.active);

  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">Material types</h2>
      <p className="mt-1 text-sm text-slate-500">
        Add types, remove the ones you no longer use, or restore an archived type. Types used by
        old receipts or production are archived so history stays correct.
      </p>

      <form action={addMaterialTypeAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="returnTo" value={returnTo} />
        <div className="flex-1">
          <label htmlFor="new-type-name" className="label">
            New material type
          </label>
          <input
            id="new-type-name"
            name="name"
            type="text"
            required
            maxLength={60}
            placeholder="e.g. PETG"
            className="field mt-1.5"
          />
        </div>
        <button type="submit" className="btn-secondary">
          Add material type
        </button>
      </form>

      {types.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No material types yet. Add the first one above.</p>
      ) : (
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {[...active, ...archived].map((type) => (
            <div
              key={type.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {type.name}
                  {!type.active && (
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                      Archived
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-400">{usageLabel(type)}</p>
              </div>

              {type.active ? (
                <form action={removeMaterialTypeAction} className="shrink-0">
                  <input type="hidden" name="id" value={type.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <ConfirmSubmitButton
                    message={
                      type.receiptCount + type.productionCount > 0
                        ? `Archive "${type.name}"? It will disappear from new receipts, but old records keep it.`
                        : `Remove "${type.name}"? No receipts or production runs use it.`
                    }
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Remove
                  </ConfirmSubmitButton>
                </form>
              ) : (
                <form action={restoreMaterialTypeAction} className="shrink-0">
                  <input type="hidden" name="id" value={type.id} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button
                    type="submit"
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                  >
                    Restore
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
