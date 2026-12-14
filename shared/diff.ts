// Server/test entry for the line diff (Kit). One implementation, shared with the browser (public/js/diff.js).
// @ts-ignore -- plain JS module
import { lineDiff as jsLineDiff, hunks as jsHunks } from "../public/js/diff.js";

export type DiffRow = { type: "ctx" | "add" | "del"; oldNo: number | null; newNo: number | null; text: string };

export function lineDiff(oldText: string | null, newText: string): DiffRow[] {
  return jsLineDiff(oldText, newText) as DiffRow[];
}

export function hunks(rows: DiffRow[], context = 3): (DiffRow | { type: "skip"; count: number })[] {
  return jsHunks(rows, context);
}

export function diffStat(oldText: string | null, newText: string): { added: number; removed: number } {
  const rows = lineDiff(oldText, newText);
  return { added: rows.filter((r) => r.type === "add").length, removed: rows.filter((r) => r.type === "del").length };
}
