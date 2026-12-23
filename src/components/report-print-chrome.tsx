import { Suspense, type ReactNode } from "react";
import { AutoExportReportPdf } from "@/components/auto-export-report-pdf";
import { ReportDocumentTitle } from "@/components/report-document-title";
import type { StoreReportBranding } from "@/lib/store-branding";
import {
  buildReportDocumentName,
  formatReportCreatedLabel,
} from "@/lib/store-branding";

export function ReportPrintShell({
  title,
  filters,
  branding,
  children,
}: {
  title: string;
  filters: string[];
  branding: StoreReportBranding;
  children: ReactNode;
}) {
  const createdAt = new Date();
  const createdLabel = formatReportCreatedLabel(createdAt);
  const appliedFilters = filters.filter(Boolean);
  const headerMeta = [createdLabel, ...appliedFilters];
  const documentName = buildReportDocumentName(title, appliedFilters, createdAt);

  return (
    <div className="report-print-document" data-report-filename={documentName}>
      <ReportDocumentTitle name={documentName} />
      <Suspense fallback={null}>
        <AutoExportReportPdf />
      </Suspense>

      <header className="report-print-header print-only mb-4 border-b border-black/20 pb-3">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0 text-left text-sm leading-snug text-black">
            <p className="font-semibold">{branding.businessName || "—"}</p>
            {branding.phone ? <p>{branding.phone}</p> : null}
            {branding.address ? <p className="whitespace-pre-wrap">{branding.address}</p> : null}
          </div>
          <div className="max-w-[50%] shrink-0 text-right text-sm leading-snug text-black">
            <p className="text-base font-semibold">{title}</p>
            <ul className="mt-1 space-y-0.5 text-xs text-black/70">
              {headerMeta.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </header>

      {children}

      {branding.receiptNote ? (
        <footer className="report-print-footer print-only mt-6 border-t border-black/20 pt-3 text-center text-xs leading-snug text-black/80">
          <p className="whitespace-pre-wrap">{branding.receiptNote}</p>
        </footer>
      ) : null}
    </div>
  );
}
