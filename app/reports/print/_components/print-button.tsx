"use client";

export function PrintButton() {
  return (
    <button type="button" className="btn-primary px-3 py-2 text-xs" onClick={() => window.print()}>
      Print / Save as PDF
    </button>
  );
}
