"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { exportReportElementToPdf } from "@/lib/export-report-pdf";

export const REPORT_PDF_EXPORT_MESSAGE = "report-pdf-export";

function notifyExportResult(ok: boolean, error?: string) {
  const payload = { type: REPORT_PDF_EXPORT_MESSAGE, ok, error };
  const targetOrigin = window.location.origin;

  if (window.opener && !window.opener.closed) {
    window.opener.postMessage(payload, targetOrigin);
    return;
  }

  if (window.parent && window.parent !== window) {
    window.parent.postMessage(payload, targetOrigin);
  }
}

export function AutoExportReportPdf() {
  const searchParams = useSearchParams();
  const started = useRef(false);

  useEffect(() => {
    if (searchParams.get("export") !== "pdf") return;
    if (started.current) return;
    started.current = true;

    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        const report = document.querySelector(
          ".report-print-document",
        ) as HTMLElement | null;

        if (!report) {
          if (!cancelled) notifyExportResult(false, "Report content not found.");
          return;
        }

        const name =
          report.dataset.reportFilename || document.title || "report";

        try {
          await exportReportElementToPdf(report, name);
          if (!cancelled) {
            notifyExportResult(true);
            // Close export popup after download starts.
            if (window.opener && !window.opener.closed) {
              window.setTimeout(() => window.close(), 300);
            }
          }
        } catch (err) {
          console.error("Auto PDF export failed:", err);
          if (!cancelled) {
            notifyExportResult(
              false,
              err instanceof Error && err.message
                ? err.message
                : "Could not export PDF.",
            );
          }
        }
      })();
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchParams]);

  return null;
}
