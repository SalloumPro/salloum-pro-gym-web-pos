"use client";

import { useState } from "react";
import { IconDownload } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { exportReportElementToPdf } from "@/lib/export-report-pdf";

export function PrintButton({
  label = "Export PDF",
  documentName,
}: {
  label?: string;
  /** Optional override; otherwise read from the report document. */
  documentName?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  return (
    <div className="no-print flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="secondary"
        icon={<IconDownload />}
        disabled={pending}
        onClick={() => {
          const report = document.querySelector(
            ".report-print-document",
          ) as HTMLElement | null;
          if (!report) {
            setError("Report content not found.");
            return;
          }

          const name =
            documentName ||
            report.dataset.reportFilename ||
            document.title ||
            "report";

          setError("");
          setPending(true);
          void exportReportElementToPdf(report, name)
            .catch((err: unknown) => {
              const message =
                err instanceof Error && err.message
                  ? err.message
                  : "Could not export PDF. Try again.";
              setError(message);
              console.error("PDF export failed:", err);
            })
            .finally(() => {
              setPending(false);
            });
        }}
      >
        {pending ? "Exporting…" : label}
      </Button>
      {error ? <p className="max-w-xs text-right text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
