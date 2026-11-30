import { test, expect, type Page } from '@playwright/test';
import { sel } from './helpers/checkout';

/**
 * The /sklep quick-view lightbox must show the whole card (@ci, hermetic —
 * E2E_CERAMIC_SALE_FIXTURE makes every piece purchasable, so tiles open it).
 *
 * Desktop: a square photo used to set an inline aspect-ratio of 1/1 on .lb-img,
 * which widened the photo column, squeezed .lb-body and clipped Add to cart and
 * the product-page link below the card.
 * Phone: the capped card squeezed the photo row, so the photo covered the
 * eyebrow, title and price.
 */

// m05 (small plate) has a 1:1 photo; k33 (mug) a portrait one.
const PIECES = ['talerze-male/m05', 'kubki/k33'];

async function openPiece(page: Page, path: string) {
  await page.locator(`${sel.productTile}:has(.tile-link[href$="/${path}"])`).first().click();
  const card = page.locator('.lb.open .lb-card');
  await expect(card).toBeVisible();
  // The layout settles once the photo has loaded (its ratio is measured onLoad).
  await expect
    .poll(() => card.locator('.lb-img img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  return card;
}

async function closeLightbox(page: Page) {
  await page.locator('.lb.open .lb-close').click();
  await expect(page.locator('.lb.open')).toHaveCount(0);
}

test.describe('@ci lightbox layout', () => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
    test(`desktop ${viewport.width}x${viewport.height}: nothing clipped, columns side by side`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/en/sklep');
      for (const path of PIECES) {
        const card = await openPiece(page, path);
        const m = await card.evaluate((el) => {
          const r = (s: string) => el.querySelector(s)!.getBoundingClientRect();
          const c = el.getBoundingClientRect();
          return {
            path: location.pathname,
            scroll: el.scrollHeight - el.clientHeight,
            cardBottom: c.bottom,
            addBottom: r('.lb-add').bottom,
            linkBottom: r('.lb-permalink').bottom,
            imgRight: r('.lb-img').right,
            bodyLeft: r('.lb-body').left,
            bodyWidth: r('.lb-body').width,
            cardWidth: c.width,
          };
        });
        expect(m.scroll, path).toBeLessThanOrEqual(1);
        expect(m.addBottom, path).toBeLessThanOrEqual(m.cardBottom + 1);
        expect(m.linkBottom, path).toBeLessThanOrEqual(m.cardBottom + 1);
        expect(m.imgRight, path).toBeLessThanOrEqual(m.bodyLeft + 0.5);
        // 1fr / 0.92fr of the card: the text column keeps its share.
        expect(m.bodyWidth / m.cardWidth, path).toBeGreaterThan(0.47);
        await closeLightbox(page);
      }
    });
  }

  test('phone: the photo sits above the text and Add to cart is reachable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en/sklep');
    for (const path of PIECES) {
      const card = await openPiece(page, path);
      const m = await card.evaluate((el) => {
        const r = (s: string) => el.querySelector(s)!.getBoundingClientRect();
        return { imgBottom: r('.lb-img').bottom, bodyTop: r('.lb-body').top, imgWidth: r('.lb-img').width, imgHeight: r('.lb-img').height };
      });
      expect(m.imgBottom, path).toBeLessThanOrEqual(m.bodyTop + 0.5);
      // Single column: the photo spans the sheet at a real height.
      expect(m.imgWidth, path).toBeGreaterThan(380);
      expect(m.imgHeight, path).toBeGreaterThan(300);
      const add = card.locator('.lb-add');
      await add.scrollIntoViewIfNeeded();
      await expect(add).toBeInViewport();
      await closeLightbox(page);
    }
  });
});
