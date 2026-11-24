// Shared admin components: data table (TanStack Table: sort, filter, pagination, CSV export with audit),
// badges, verification badge, reason prompt (viewing personal data needs a reason), diff viewer, tick bar.
import { useMemo, useState, type ReactNode } from 'react';
import { useReactTable, getCoreRowModel, getSortedRowModel, getFilteredRowModel, getPaginationRowModel, flexRender, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { audit } from '../lib/db';

export function Badge({ tone, children }: { tone?: 'ok' | 'warn' | 'bad' | 'info'; children: ReactNode }) { return <span className={`badge ${tone ?? ''}`}>{children}</span>; }
export function Verify({ v, on }: { v: boolean | string | null | undefined; on?: string | null }) {
  return v === true ? <Badge tone="ok">verified{on ? ` · ${on}` : ''}</Badge> : v === 'partial' ? <Badge tone="warn">partial{on ? ` · ${on}` : ''}</Badge> : <Badge tone="bad">unverified</Badge>;
}
export function Ticks({ value, n = 30 }: { value: number; n?: number }) {
  const cols = ['#e5254f', '#ff7a45', '#ffb020', '#ffd84a', '#7bd67b', '#2fc4a0', '#3aa0ff', '#6e56cf'];
  return <div className="ticks" aria-label={`${Math.round(value * 100)}%`}>{Array.from({ length: n }, (_, i) => <i key={i} style={i < Math.round(value * n) ? { background: cols[Math.floor((i / n) * cols.length)] } : undefined} />)}</div>;
}
export function Diff({ before, after }: { before: string; after: string }) {
  const a = before.split(' '), b = after.split(' ');
  const setA = new Set(a), setB = new Set(b);
  return <p className="diff">{a.filter((w) => !setB.has(w)).length ? <del>{a.filter((w) => !setB.has(w)).join(' ')}</del> : null} {b.map((w, i) => (setA.has(w) ? <span key={i}>{w} </span> : <ins key={i}>{w} </ins>))}</p>;
}

/** CSV export with protection against CSV injection (=, +, -, @ prefixed cells are quoted with a ') and an audit row. */
export function toCSV(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => { let s = typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n');
}

export function DataTable<T extends object>({ data, columns, name, onRow, pageSize = 10 }: { data: T[]; columns: ColumnDef<T, unknown>[]; name: string; onRow?: (r: T) => void; pageSize?: number }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState('');
  const table = useReactTable({ data, columns, state: { sorting, globalFilter: filter }, onSortingChange: setSorting, onGlobalFilterChange: setFilter, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize } } });
  const exportCsv = () => {
    audit('export.csv', name, 'export from table');
    const blob = new Blob([toCSV(table.getFilteredRowModel().rows.map((r) => r.original as Record<string, unknown>))], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click();
  };
  return (
    <div className="card">
      <div className="row"><input className="field" placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter table" /><span className="muted">{table.getFilteredRowModel().rows.length} rows</span><span style={{ flex: 1 }} /><button className="btn ghost" onClick={exportCsv}>CSV</button></div>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>{table.getHeaderGroups().map((hg) => <tr key={hg.id}>{hg.headers.map((h) => <th key={h.id} onClick={h.column.getToggleSortingHandler()} aria-sort={h.column.getIsSorted() === 'asc' ? 'ascending' : h.column.getIsSorted() === 'desc' ? 'descending' : 'none'}>{flexRender(h.column.columnDef.header, h.getContext())}{{ asc: ' ↑', desc: ' ↓' }[h.column.getIsSorted() as string] ?? ''}</th>)}</tr>)}</thead>
          <tbody>{table.getRowModel().rows.map((r) => <tr key={r.id} onClick={() => onRow?.(r.original)} style={{ cursor: onRow ? 'pointer' : undefined }}>{r.getVisibleCells().map((c) => <td key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="row"><button className="btn soft" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>‹</button><span className="muted">Page {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())}</span><button className="btn soft" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>›</button></div>
    </div>
  );
}

/** Ask for a reason before showing personal data; the reason goes into the audit log. */
export function useReasonGate() {
  const [ok, setOk] = useState<Record<string, boolean>>({});
  return {
    allowed: (key: string) => ok[key],
    ask: (key: string, what: string) => {
      const reason = window.prompt(`Reason for viewing ${what} (recorded in the audit log):`);
      if (reason && reason.trim().length >= 4) { audit('view.personal', key, reason.trim()); setOk((o) => ({ ...o, [key]: true })); }
    },
  };
}

export const useMemoCols = <T,>(f: () => ColumnDef<T, unknown>[], deps: unknown[] = []) => useMemo(f, deps); // eslint-disable-line react-hooks/exhaustive-deps
