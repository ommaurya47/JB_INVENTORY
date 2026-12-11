import { getDb } from "@/lib/db";
import {
  parseStoredReportFilters,
  reportFiltersQuery,
  type DateRange,
  type ReportFilters,
} from "@/lib/reports";

/**
 * Shared report presets.
 *
 * A preset stores a date range and the active cross-report filters. Presets are
 * shared by everyone signed in, which is why names are unique case-insensitively
 * and the creator is recorded for reference only.
 */

export type ReportPreset = {
  id: number;
  name: string;
  range: DateRange;
  filters: ReportFilters;
  createdByName: string | null;
  updatedAt: string;
};

export type ReportPresetInput = {
  name: string;
  range: DateRange;
  filters: ReportFilters;
};

export async function listReportPresets(): Promise<ReportPreset[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    from_date: string;
    to_date: string;
    filter_query: string;
    created_by_name: string | null;
    updated_at: string;
  }>(
    `select rp.id,
            rp.name,
            to_char(rp.from_date, 'YYYY-MM-DD') as from_date,
            to_char(rp.to_date, 'YYYY-MM-DD') as to_date,
            rp.filter_query,
            u.name as created_by_name,
            to_char(rp.updated_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')
              as updated_at
       from report_presets rp
       left join users u on u.id = rp.created_by
      order by lower(rp.name) asc`,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    range: { from: row.from_date, to: row.to_date },
    filters: parseStoredReportFilters(row.filter_query),
    createdByName: row.created_by_name,
    updatedAt: row.updated_at,
  }));
}

/** Creates a preset, or replaces the date range and filters of one with the same name. */
export async function saveReportPreset(
  input: ReportPresetInput,
  createdBy: number,
): Promise<void> {
  const db = await getDb();
  const filterQuery = reportFiltersQuery(input.filters);

  await db.transaction(async (tx) => {
    const existing = await tx.query<{ id: number }>(
      `select id
         from report_presets
        where lower(name) = lower($1)
        limit 1`,
      [input.name],
    );

    if (existing[0]) {
      await tx.query(
        `update report_presets
            set name = $2,
                from_date = $3::date,
                to_date = $4::date,
                filter_query = $5,
                updated_at = now()
          where id = $1`,
        [
          existing[0].id,
          input.name,
          input.range.from,
          input.range.to,
          filterQuery,
        ],
      );
      return;
    }

    await tx.query(
      `insert into report_presets
         (name, from_date, to_date, filter_query, created_by)
       values ($1, $2::date, $3::date, $4, $5)`,
      [input.name, input.range.from, input.range.to, filterQuery, createdBy],
    );
  });
}

export async function getReportPresetById(
  id: number,
): Promise<(ReportPreset & { createdBy: number | null }) | null> {
  const db = await getDb();
  const rows = await db.query<{
    id: number;
    name: string;
    from_date: string;
    to_date: string;
    filter_query: string;
    created_by_name: string | null;
    updated_at: string;
    created_by: number | null;
  }>(
    `select rp.id,
            rp.name,
            to_char(rp.from_date, 'YYYY-MM-DD') as from_date,
            to_char(rp.to_date, 'YYYY-MM-DD') as to_date,
            rp.filter_query,
            u.name as created_by_name,
            to_char(rp.updated_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')
              as updated_at,
            rp.created_by
       from report_presets rp
       left join users u on u.id = rp.created_by
      where rp.id = $1
      limit 1`,
    [id],
  );

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    range: { from: row.from_date, to: row.to_date },
    filters: parseStoredReportFilters(row.filter_query),
    createdByName: row.created_by_name,
    updatedAt: row.updated_at,
    createdBy: row.created_by === null ? null : Number(row.created_by),
  };
}

export async function getReportPresetByName(name: string): Promise<{ id: number; createdBy: number | null } | null> {
  const db = await getDb();
  const rows = await db.query<{ id: number; created_by: number | null }>(
    `select id, created_by
       from report_presets
      where lower(name) = lower($1)
      limit 1`,
    [name],
  );
  const row = rows[0];
  return row ? { id: row.id, createdBy: row.created_by } : null;
}

export async function deleteReportPreset(id: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from report_presets where id = $1", [id]);
}
