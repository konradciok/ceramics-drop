import { test, expect, type Page } from '@playwright/test';
import { resetCart, appendToCart, dismissConsent, mockGeowidget, sel } from './helpers/checkout';

/**
 * Free-shipping threshold (plan B6): 500 zł / 120 € / 110 £, measured on the
 * pieces' value after any promo. The cart shows what is still missing with a
 * progress bar; adding pieces from the "same parcel" strip crosses the line and
 * the summary turns to free delivery. Hermetic: E2E_CERAMIC_SALE_FIXTURE makes
 * every piece available. @ci-safe — /api/checkout is never called.
 */

const PIECE = 'k01';
const THRESHOLD = { pln: 500, eur: 120 } as const;

/** "1 239 zł" / "88 €" → number */
function money(text: string | null): number {
  const n = Number((text ?? '').replace(/[^\d,.-]/g, '').replace(',', '.'));
  expect(Number.isFinite(n), `not a price: ${text}`).toBe(true);
  return n;
}

async function openCart(page: Page, path: string): Promise<void> {
  await resetCart(page);
  await page.goto(path.replace('/koszyk', '') || '/');
  await appendToCart(page, PIECE);
  await page.goto(path);
  await dismissConsent(page);
  await expect(page.locator(sel.cartLine)).toHaveCount(1);
}

/** Below the line: the missing amount and the bar agree with the summary subtotal. */
async function expectProgress(page: Page, threshold: number, unit: RegExp): Promise<number> {
  const subtotal = money(await page.getByTestId('summary-subtotal').textContent());
  expect(subtotal).toBeLessThan(threshold);
  const block = page.getByTestId('free-ship-form');
  await expect(block).toHaveAttribute('data-unlocked', 'false');
  await expect(block).toContainText(String(threshold - subtotal));
  await expect(block).toContainText(unit);
  const bar = block.getByRole('progressbar');
  await expect(bar).toHaveAttribute('aria-valuemax', String(threshold));
  await expect(bar).toHaveAttribute('aria-valuenow', String(subtotal));
  await expect(page.getByTestId('summary-shipping')).not.toHaveText(/Gratis|Free/i);
  return subtotal;
}

/** Add strip pieces until the threshold is reached (the strip puts gap-closers first). */
async function addUntilUnlocked(page: Page): Promise<void> {
  const block = page.getByTestId('free-ship-form');
  for (let i = 0; i < 3; i += 1) {
    if ((await block.getAttribute('data-unlocked')) === 'true') return;
    const lines = await page.locator(sel.cartLine).count();
    await page.locator('[data-testid="cart-addon"]').first().getByTestId('cart-addon-add').click();
    await expect(page.locator(sel.cartLine)).toHaveCount(lines + 1);
  }
  await expect(block).toHaveAttribute('data-unlocked', 'true');
}

test.describe('free-shipping threshold @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await mockGeowidget(page, context);
  });

  test('PLN: shows what is missing, then free delivery once an add-on crosses 500 zł', async ({ page }) => {
    await openCart(page, '/koszyk');
    await expectProgress(page, THRESHOLD.pln, /zł/);
    await addUntilUnlocked(page);

    const block = page.getByTestId('free-ship-form');
    await expect(block).toHaveAttribute('data-unlocked', 'true');
    await expect(block.getByRole('progressbar')).toHaveCount(0);
    expect(money(await page.getByTestId('summary-subtotal').textContent())).toBeGreaterThanOrEqual(THRESHOLD.pln);
    await expect(page.getByTestId('summary-shipping')).toHaveText('Gratis');
    // Total = pieces only: no delivery fee left in it.
    expect(money(await page.getByTestId('summary-total').textContent())).toBe(
      money(await page.getByTestId('summary-subtotal').textContent()),
    );
  });

  test('a percent code: the prompt asks for enough that the discounted top-up still qualifies', async ({ page }) => {
    await openCart(page, '/koszyk');
    // k01 = 95 zł; −10% previews 9.50 zł off. The net gap is 414.50 zł, but a
    // top-up is discounted too: 500 / 0.9 − 95 = 460.56 → ask for 461 zł.
    await page.route('**/api/promo/validate', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, code: 'TEN', discount: 950, rule: { kind: 'percent', percent: 10 } }),
      }),
    );
    await page.locator(sel.promoToggle).click();
    await page.locator(sel.promoInput).fill('ten');
    await page.locator(sel.promoApply).click();
    await expect(page.locator(sel.promoDiscountRow)).toBeVisible();
    await expect(page.getByTestId('free-ship-form')).toContainText('461 zł');
  });

  test('EUR: the missing amount is in euro against 120 €', async ({ page }) => {
    await openCart(page, '/en/koszyk');
    await expectProgress(page, THRESHOLD.eur, /€/);
    await addUntilUnlocked(page);
    await expect(page.getByTestId('summary-shipping')).toHaveText('Free');
  });

  test('phones: the folded summary carries the progress line; desktop does not', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openCart(page, '/koszyk');
    const inSummary = page.getByTestId('free-ship-summary');
    await expect(inSummary).toBeHidden();
    await page.getByTestId('summary-toggle').click();
    await expect(inSummary).toBeVisible();
    await expect(inSummary).toContainText('zł');

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(inSummary).toBeHidden();
    await expect(page.getByTestId('free-ship-form')).toBeVisible();
  });

  test('PDP and the delivery page quote the threshold', async ({ page }) => {
    // Polish pages first: visiting /en makes the locale stick for unprefixed URLs.
    await page.goto(`/kubki/${PIECE}`);
    await expect(page.getByTestId('pdp-free-shipping')).toContainText('500 zł');
    await page.goto('/dostawa-i-zwroty');
    await expect(page.getByTestId('shipping-free-from')).toContainText('500 zł');

    await page.goto('/en/kubki/' + PIECE);
    await expect(page.getByTestId('pdp-free-shipping')).toContainText('120 €');
    await page.goto('/en/dostawa-i-zwroty');
    await expect(page.getByTestId('shipping-free-from')).toContainText('120 €');
  });
});
