"use client";

import { useEffect } from "react";

/** Sets the browser/PDF document name while a report is open. */
export function ReportDocumentTitle({ name }: { name: string }) {
  useEffect(() => {
    const previous = document.title;
    document.title = name;
    return () => {
      document.title = previous;
    };
  }, [name]);

  return null;
}
