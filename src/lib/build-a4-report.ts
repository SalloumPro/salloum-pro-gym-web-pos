export type A4Table = {
  headers: string[];
  rows: string[][];
};

export type A4ProfileGroup = {
  title: string;
  fields: { label: string; value: string }[];
};

export type A4ReportModel = {
  businessName: string;
  phone: string;
  address: string;
  title: string;
  meta: string[];
  profile?: {
    sectionTitle: string;
    name: string;
    status: string;
    groups: A4ProfileGroup[];
  };
  sections: { title: string; table: A4Table }[];
  looseTables: A4Table[];
  analysisTables: A4Table[];
  footerNote: string;
};

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2014\u2013\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, " ")
    // Strip sort arrows, icons, and any non-Latin-1 characters that jsPDF renders as garbled symbols (e.g. %²%¼).
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function textOf(el: Element | null | undefined) {
  if (!el) return "";
  const clone = el.cloneNode(true) as Element;
  clone
    .querySelectorAll('[aria-hidden="true"], .no-print, [data-sort-indicator]')
    .forEach((node) => node.remove());
  return sanitizePdfText(clone.textContent || "");
}

function extractTable(table: HTMLTableElement): A4Table {
  const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
    textOf(th),
  );
  const rows = Array.from(table.querySelectorAll("tbody tr")).map((tr) =>
    Array.from(tr.querySelectorAll("td")).map((td) => textOf(td)),
  );
  return { headers, rows };
}

/** Read report data from the page — used only as data, never as a visual screenshot. */
export function extractA4ReportModel(source: HTMLElement): A4ReportModel {
  const header = source.querySelector(".report-print-header");
  const headerRow = header?.querySelector(":scope > div");
  const left = headerRow?.children[0] as HTMLElement | undefined;
  const right = headerRow?.children[1] as HTMLElement | undefined;

  const leftLines = left
    ? Array.from(left.querySelectorAll("p")).map((p) => textOf(p)).filter(Boolean)
    : [];
  const businessName = leftLines[0] || "";
  const phone = leftLines[1] || "";
  const address = leftLines.slice(2).join(", ");

  const title = textOf(right?.querySelector("p"));
  const meta = right
    ? Array.from(right.querySelectorAll("li")).map((li) => textOf(li)).filter(Boolean)
    : [];

  let profile: A4ReportModel["profile"];
  const profileRoot = source.querySelector(".customer-profile-template");
  if (profileRoot) {
    const name = textOf(profileRoot.querySelector("h4"));
    const status =
      textOf(
        Array.from(profileRoot.querySelectorAll("*")).find((el) => {
          if (!(el instanceof HTMLElement) || el.children.length > 0) return false;
          const t = textOf(el);
          return t === "Active" || t === "Inactive";
        }),
      ) || "";

    const groups: A4ProfileGroup[] = [];
    const grid = profileRoot.querySelector(".grid");
    if (grid) {
      Array.from(grid.children).forEach((groupEl) => {
        const groupTitle = textOf(groupEl.querySelector("p"));
        const fields = Array.from(groupEl.querySelectorAll("dl > div")).map((row) => ({
          label: textOf(row.querySelector("dt")),
          value: textOf(row.querySelector("dd")),
        }));
        if (groupTitle || fields.length) {
          groups.push({ title: groupTitle, fields });
        }
      });
    }

    const sectionTitle = textOf(profileRoot.closest("section")?.querySelector("h3"));
    profile = { sectionTitle, name, status, groups };
  }

  const sections: A4ReportModel["sections"] = [];
  const looseTables: A4Table[] = [];
  const usedTables = new Set<HTMLTableElement>();

  source.querySelectorAll("section").forEach((section) => {
    const sectionTitle = textOf(section.querySelector("h3"));
    const table = section.querySelector("table");
    if (!table || !(table instanceof HTMLTableElement)) return;
    if (table.classList.contains("report-analysis-table")) return;
    usedTables.add(table);
    const extracted = extractTable(table);
    if (sectionTitle) sections.push({ title: sectionTitle, table: extracted });
    else looseTables.push(extracted);
  });

  source.querySelectorAll("table").forEach((table) => {
    if (!(table instanceof HTMLTableElement)) return;
    if (usedTables.has(table)) return;
    if (table.classList.contains("report-analysis-table")) return;
    if (profileRoot?.contains(table)) return;
    looseTables.push(extractTable(table));
  });

  const analysisTables = Array.from(
    source.querySelectorAll("table.report-analysis-table"),
  )
    .filter((el): el is HTMLTableElement => el instanceof HTMLTableElement)
    .map((table) => extractTable(table));

  const footerNote = textOf(source.querySelector(".report-print-footer"));

  return {
    businessName,
    phone,
    address,
    title,
    meta,
    profile,
    sections,
    looseTables,
    analysisTables,
    footerNote,
  };
}
