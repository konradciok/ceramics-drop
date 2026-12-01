'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
 *
 * There is at most one print request in flight: the automatic one and a
 * click share the same image wait, and a click while the automatic request is
 * still pending takes it over instead of queueing a second dialog. Once the
 * dialog has opened, the button prints again on purpose (a reprint).
 */
export function PrintSheetButton({ autoPrint }: { autoPrint: boolean }) {
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const [waiting, setWaiting] = useState(false);

  const requestPrint = useCallback(() => {
    if (inFlight.current) return; // the pending request opens the one dialog
    inFlight.current = true;
    setWaiting(true);
    void sheetImagesSettled().then(() => {
      inFlight.current = false;
      if (!mounted.current) return;
      setWaiting(false);
      window.print();
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    // A remount (React strict mode) finds the first request still in flight
    // and joins it, so the dialog still opens exactly once.
    if (autoPrint) requestPrint();
    return () => {
      mounted.current = false;
    };
  }, [autoPrint, requestPrint]);

  return (
    <button type="button" className="adm-btn" onClick={requestPrint} disabled={waiting}>
      {waiting ? 'Ładowanie zdjęć…' : 'Drukuj / zapisz PDF'}
    </button>
  );
}
