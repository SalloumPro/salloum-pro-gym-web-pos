import { Children, Fragment, isValidElement, type ReactNode } from "react";

export type SortDir = "asc" | "desc";
export type SortState = { index: number; dir: SortDir } | null;

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 250, 500] as const;
export const DEFAULT_PAGE_SIZE = 25;

type ElementProps = { children?: ReactNode; sortValue?: unknown; "data-sort"?: unknown };

/** Flattens arrays and fragments into a list of valid elements. */
export function flattenElements(node: ReactNode): React.ReactElement<ElementProps>[] {
  const out: React.ReactElement<ElementProps>[] = [];
  Children.forEach(node, (child) => {
    if (!isValidElement<ElementProps>(child)) return;
    if (child.type === Fragment) out.push(...flattenElements(child.props.children));
    else out.push(child);
  });
  return out;
}

/** Plain text of a React node tree, honouring explicit `sortValue` / `data-sort` props. */
export function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (isValidElement<ElementProps>(node)) {
    const explicit = node.props.sortValue ?? node.props["data-sort"];
    if (explicit != null) return String(explicit);
    return textOf(node.props.children);
  }
  return "";
}

export function cellSortText(cell: React.ReactElement<ElementProps>): string {
  return textOf(cell).replace(/\s+/g, " ").trim();
}

const NUMBER_RE = /^(?:[A-Z]{3}\s|[$€£]\s?)?(-?[\d,]*\.?\d+)(?:\s?[A-Z]{3}|%)?$/i;
const DATE_RE = /^(?:[A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/;
const EMPTY = new Set(["", "—", "-", "–"]);

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

type Parsed = { kind: "empty" } | { kind: "number" | "date"; value: number } | { kind: "text"; value: string };

export function parseSortable(raw: string): Parsed {
  const s = raw.trim();
  if (EMPTY.has(s)) return { kind: "empty" };
  const num = NUMBER_RE.exec(s);
  if (num) {
    const n = Number(num[1].replace(/,/g, ""));
    if (Number.isFinite(n)) return { kind: "number", value: n };
  }
  if (DATE_RE.test(s)) {
    const t = Date.parse(s);
    if (!Number.isNaN(t)) return { kind: "date", value: t };
  }
  return { kind: "text", value: s };
}

/** Compares two cell texts; empty values always sort last regardless of direction. */
export function compareSortable(a: string, b: string, dir: SortDir): number {
  const pa = parseSortable(a);
  const pb = parseSortable(b);
  if (pa.kind === "empty" || pb.kind === "empty") {
    if (pa.kind === pb.kind) return 0;
    return pa.kind === "empty" ? 1 : -1;
  }
  let result: number;
  if (pa.kind !== "text" && pa.kind === pb.kind) {
    result = pa.value - (pb as { value: number }).value;
  } else {
    result = collator.compare(a, b);
  }
  return dir === "asc" ? result : -result;
}

export function nextSort(prev: SortState, index: number): SortState {
  if (!prev || prev.index !== index) return { index, dir: "asc" };
  if (prev.dir === "asc") return { index, dir: "desc" };
  return null;
}
