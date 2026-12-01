'use client';

import { useEffect } from 'react';

/** Resolves once every product photo on the sheet has loaded (or failed). */
function sheetImagesSettled(): Promise<void> {
  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.adm-sheet img'));
  return Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  ).then(() => undefined);
}

/**
 * "Drukuj / zapisz PDF" for the order sheet. With `autoPrint` (the detail
 * page opens the sheet with `?auto=1`) it opens the print dialog by itself,
 * but only after the photos load — printing earlier leaves blank tiles.
 */
export function PrintSheetButton({ autoPrint }: { autoPrint: boolean }) {
  useEffect(() => {
    if (!autoPrint) return;
    let cancelled = false;
    void sheetImagesSettled().then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
    };
  }, [autoPrint]);

  return (
    <button type="button" className="adm-btn" onClick={() => window.print()}>
      Drukuj / zapisz PDF
    </button>
  );
}
