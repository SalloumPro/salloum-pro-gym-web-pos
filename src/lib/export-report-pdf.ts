import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  extractA4ReportModel,
  type A4ReportModel,
  type A4Table,
} from "@/lib/build-a4-report";

/** Fixed A4 margins in mm — content always spans the full printable width. */
const MARGIN_X = 10;
const MARGIN_Y = 12;

function drawHeader(pdf: jsPDF, model: A4ReportModel, pageWidth: number) {
  let y = MARGIN_Y;

  pdf.setTextColor(17, 17, 17);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text(model.businessName || "-", MARGIN_X, y);

  pdf.setFontSize(15);
  pdf.text(model.title || "Report", pageWidth - MARGIN_X, y, { align: "right" });
  y += 5;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);

  const leftLines = [model.phone, model.address].filter(Boolean);
  leftLines.forEach((line) => {
    pdf.text(line, MARGIN_X, y, {
      maxWidth: pageWidth / 2 - MARGIN_X - 4,
    });
    y += 4.2;
  });

  let metaY = MARGIN_Y + 5;
  model.meta.forEach((item) => {
    pdf.setFontSize(9);
    pdf.setTextColor(68, 68, 68);
    pdf.text(item, pageWidth - MARGIN_X, metaY, { align: "right" });
    metaY += 4;
  });
  pdf.setTextColor(17, 17, 17);

  y = Math.max(y, metaY) + 2;
  pdf.setDrawColor(34, 34, 34);
  pdf.setLineWidth(0.3);
  pdf.line(MARGIN_X, y, pageWidth - MARGIN_X, y);
  return y + 6;
}

function drawProfile(
  pdf: jsPDF,
  model: NonNullable<A4ReportModel["profile"]>,
  startY: number,
  pageWidth: number,
) {
  let y = startY;
  const contentWidth = pageWidth - MARGIN_X * 2;

  if (model.sectionTitle) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(17, 17, 17);
    pdf.text(model.sectionTitle, MARGIN_X, y);
    y += 6;
  }

  const boxTop = y;
  const headerH = 14;

  pdf.setFillColor(245, 247, 251);
  pdf.setDrawColor(34, 34, 34);
  pdf.setLineWidth(0.3);
  pdf.rect(MARGIN_X, boxTop, contentWidth, headerH, "FD");

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(107, 114, 128);
  pdf.text("MEMBER PROFILE", MARGIN_X + 3, boxTop + 5);
  pdf.setTextColor(17, 17, 17);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text(model.name || "-", MARGIN_X + 3, boxTop + 11);
  pdf.setFontSize(10);
  pdf.text(model.status || "-", pageWidth - MARGIN_X - 3, boxTop + 9, {
    align: "right",
  });

  y = boxTop + headerH + 4;

  const groups = model.groups;
  const colCount = Math.max(groups.length, 1);
  const colWidth = contentWidth / colCount;
  let maxFieldY = y;

  groups.forEach((group, index) => {
    const x = MARGIN_X + index * colWidth;
    let gy = y;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text((group.title || "").toUpperCase(), x + 2, gy);
    gy += 5;
    pdf.setTextColor(17, 17, 17);

    group.fields.forEach((field) => {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(75, 85, 99);
      pdf.text(field.label, x + 2, gy);
      gy += 3.8;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(17, 17, 17);
      const lines = pdf.splitTextToSize(field.value || "-", colWidth - 6);
      pdf.text(lines, x + 2, gy);
      gy += lines.length * 4.2 + 2;
    });

    maxFieldY = Math.max(maxFieldY, gy);
  });

  const bodyH = Math.max(maxFieldY - (boxTop + headerH), 8);
  pdf.setDrawColor(34, 34, 34);
  pdf.rect(MARGIN_X, boxTop + headerH, contentWidth, bodyH, "S");

  return boxTop + headerH + bodyH + 6;
}

function drawTable(
  pdf: jsPDF,
  table: A4Table,
  startY: number,
  options?: { title?: string; centerBody?: boolean },
) {
  let y = startY;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN_X * 2;

  if (options?.title) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(17, 17, 17);
    if (options.centerBody) {
      pdf.text(options.title, pageWidth / 2, y, { align: "center" });
    } else {
      pdf.text(options.title, MARGIN_X, y);
    }
    y += 5;
  }

  const headers =
    table.headers.length > 0
      ? table.headers
      : table.rows[0]?.map((_, i) => `Column ${i + 1}`) || ["-"];

  const body =
    table.rows.length > 0
      ? table.rows.map((row) => headers.map((_, i) => row[i] || "-"))
      : [headers.map(() => "No records found.")];

  autoTable(pdf, {
    startY: y,
    head: [headers],
    body,
    // Force full printable A4 width — never follow browser/page viewport width.
    tableWidth: contentWidth,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 2.2,
      overflow: "linebreak",
      valign: "middle",
      lineWidth: 0.25,
      lineColor: [34, 34, 34],
      textColor: [17, 17, 17],
      minCellHeight: 7,
      halign: options?.centerBody ? "center" : "left",
    },
    headStyles: {
      fillColor: [238, 242, 248],
      textColor: [17, 17, 17],
      fontStyle: "bold",
      fontSize: 9,
      halign: "center",
      valign: "middle",
      lineWidth: 0.25,
      lineColor: [34, 34, 34],
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
    },
    alternateRowStyles: {
      fillColor: [255, 255, 255],
    },
  });

  const finalY =
    (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y;
  return finalY + 6;
}

/**
 * Builds an A4 PDF from report data only (not a screenshot of the page UI).
 * Columns always span the full A4 printable width on mobile and desktop.
 */
export async function exportReportElementToPdf(
  element: HTMLElement,
  fileName: string,
) {
  const safeName = (fileName || "report").replace(/\.pdf$/i, "");
  const model = extractA4ReportModel(element);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = drawHeader(pdf, model, pageWidth);

  if (model.profile) {
    y = drawProfile(pdf, model.profile, y, pageWidth);
  }

  for (const section of model.sections) {
    y = drawTable(pdf, section.table, y, { title: section.title });
  }

  for (const table of model.looseTables) {
    y = drawTable(pdf, table, y);
  }

  model.analysisTables.forEach((table, index) => {
    const pageHeight = pdf.internal.pageSize.getHeight();
    const estimatedHeight = (table.rows.length + 1) * 7.5 + (index === 0 ? 8 : 2);
    if (y + estimatedHeight > pageHeight - MARGIN_Y) {
      pdf.addPage("a4", "portrait");
      y = MARGIN_Y;
    }
    y = drawTable(pdf, table, y, {
      title: index === 0 ? "Analysis" : undefined,
      centerBody: table.rows.length <= 1,
    });
  });

  if (model.footerNote) {
    const pageHeight = pdf.internal.pageSize.getHeight();
    if (y > pageHeight - 20) {
      pdf.addPage("a4", "portrait");
      y = MARGIN_Y;
    }
    pdf.setDrawColor(34, 34, 34);
    pdf.setLineWidth(0.3);
    pdf.line(MARGIN_X, y, pageWidth - MARGIN_X, y);
    y += 5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(51, 51, 51);
    const lines = pdf.splitTextToSize(
      model.footerNote,
      pageWidth - MARGIN_X * 2,
    );
    pdf.text(lines, pageWidth / 2, y, { align: "center" });
  }

  pdf.save(`${safeName}.pdf`);
}
