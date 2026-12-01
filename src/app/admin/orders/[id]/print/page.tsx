/**
 * Printable one-page order sheet: the pieces with photos, then recipient,
 * phone, address, pickup-point code and the bare parcel size. Laid out for
 * A4 via the `.adm-sheet` print styles in admin.css; the browser's print
 * dialog is the PDF export ("Zapisz jako PDF"). Long orders flow onto a
 * second page.
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOrder } from '@/lib/admin/data';
import { buildOrderSheet } from '@/lib/admin/order-sheet';
import { formatDateTime, deliveryLabel, shortId } from '../../../ui';
import { PrintSheetButton } from './PrintSheetButton';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ auto?: string }>;
};

// The document title is the file name Chrome suggests for "Save as PDF".
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `zamowienie-${shortId(id)}` };
}

export default async function OrderPrintPage({ params, searchParams }: Props) {
  const [{ id }, { auto }] = await Promise.all([params, searchParams]);
  const order = await getOrder(id);
  if (!order) notFound();

  const sheet = buildOrderSheet(order);
  const isPickup = sheet.deliveryMethod === 'odbior';
  // Denser photo grid for bigger orders, so the sheet stays one page up to ~24 pieces.
  const n = sheet.items.length;
  const density = n > 15 ? ' adm-sheet-items--compact' : n > 8 ? ' adm-sheet-items--dense' : '';

  return (
    <>
      <div className="adm-print-toolbar">
        <Link className="adm-back" href={`/admin/orders/${order.id}`}>← Zamówienie</Link>
        <PrintSheetButton autoPrint={auto === '1'} />
      </div>

      <article className="adm-sheet">
        <header className="adm-sheet-head">
          <h1>
            Zamówienie <span className="adm-mono">{shortId(sheet.orderId)}</span>
          </h1>
          <span>{formatDateTime(sheet.createdAt)}</span>
        </header>

        <section>
          <h2>Produkty ({sheet.items.length})</h2>
          <ul className={`adm-sheet-items${density}`}>
            {sheet.items.map((it, i) => (
              <li key={`${it.id}-${i}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.image ? <img src={it.image} alt="" /> : <div className="adm-sheet-noimg" />}
                <div className="adm-sheet-item-label">{it.label}</div>
                <div className="adm-sheet-item-id">{it.id}</div>
              </li>
            ))}
          </ul>
        </section>

        <section className="adm-sheet-ship">
          <h2>Wysyłka</h2>
          <dl>
            <dt>Imię i nazwisko</dt>
            <dd>{sheet.recipientName ?? '—'}</dd>
            <dt>Telefon</dt>
            <dd>{sheet.phone ?? '—'}</dd>
            {sheet.address ? (
              <>
                <dt>Adres</dt>
                <dd>{sheet.address}</dd>
              </>
            ) : null}
            <dt>Dostawa</dt>
            <dd>{deliveryLabel(sheet.deliveryMethod)}</dd>
            {sheet.pointCode ? (
              <>
                <dt>Paczkomat</dt>
                <dd>
                  <span className="adm-sheet-big adm-mono">{sheet.pointCode}</span>
                  {sheet.pointDetails ? <div className="adm-sheet-point-details">{sheet.pointDetails}</div> : null}
                </dd>
              </>
            ) : null}
            {!isPickup ? (
              <>
                <dt>Gabaryt</dt>
                <dd>
                  <span className="adm-sheet-big">{sheet.parcel ?? '—'}</span>
                  {sheet.parcelNeedsReview ? <span className="adm-sheet-review"> · do sprawdzenia</span> : null}
                </dd>
              </>
            ) : null}
          </dl>
        </section>
      </article>
    </>
  );
}
