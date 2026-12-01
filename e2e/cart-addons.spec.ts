import { test, expect, type Page } from '@playwright/test';
import { resetCart, appendToCart, goToCart, dismissConsent, mockGeowidget, fillContact, mockLockerSelection, sel } from './helpers/checkout';

/**
 * "Same parcel" add-ons (plan B5): the cart offers up to three pieces from the
 * live catalogue; adding one grows the subtotal while the delivery fee stays
 * flat. Hermetic: E2E_CERAMIC_SALE_FIXTURE (playwright.config.ts) makes every
 * piece available, so /api/inventory is real unless a test narrows it.
 * @ci-safe — /api/checkout is never called.
 */

const PIECE = 'k01';
const strip = '[data-testid="cart-addons"]';
const card = '[data-testid="cart-addon"]';

/** "1 239,00 zł" → 1239 */
function money(text: string | null): number {
  const n = Number((text ?? '').replace(/[^\d,.-]/g, '').replace(/\s/g, '').replace(',', '.'));
  expect(Number.isFinite(n), `not a price: ${text}`).toBe(true);
  return n;
}

async function openCartWith(page: Page, ids: string[]): Promise<void> {
  await resetCart(page);
  await page.goto('/');
  for (const id of ids) await appendToCart(page, id);
  await goToCart(page);
  await dismissConsent(page);
  await expect(page.locator(sel.cartLine)).toHaveCount(ids.filter((id) => !id.startsWith('giftcard:')).length);
}

/** App events in window.dataLayer on the current page (ignores GTM/consent noise). */
function dataLayerEvents(page: Page, name: string) {
  return page.evaluate((name) => {
    const dl = (window as unknown as { dataLayer?: Array<Record<string, unknown>> }).dataLayer ?? [];
    return dl.filter((e) => e && e.event === name) as Array<{ ecommerce?: { items?: Array<Record<string, unknown>> } }>;
  }, name);
}

test.describe('cart add-ons @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await mockGeowidget(page, context);
  });

  test('adding a piece from the strip grows the subtotal, not the delivery fee', async ({ page }) => {
    await openCartWith(page, [PIECE]);
    await expect(page.locator(strip)).toBeVisible();
    const cards = page.locator(card);
    const count = await cards.count();
    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThanOrEqual(3);
    const shown = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-product-id')));
    expect(shown).not.toContain(PIECE);

    // The strip's own list view fires once.
    await expect.poll(async () =>
      (await dataLayerEvents(page, 'view_item_list')).filter((e) => e.ecommerce?.items?.[0]?.item_list_id === 'cart_addons').length,
    ).toBe(1);

    const first = cards.first();
    const id = await first.getAttribute('data-product-id');
    const price = money(await first.getByTestId('cart-addon-price').textContent());
    const subtotal = money(await page.getByTestId('summary-subtotal').textContent());
    const shipping = await page.getByTestId('summary-shipping').textContent();

    await first.getByTestId('cart-addon-add').click();

    await expect(page.locator(sel.cartLine)).toHaveCount(2);
    await expect(page.locator(`${sel.cartLine}[data-product-id="${id}"]`)).toBeVisible();
    await expect(page.locator(`${card}[data-product-id="${id}"]`)).toHaveCount(0);
    await expect.poll(async () => money(await page.getByTestId('summary-subtotal').textContent())).toBeCloseTo(subtotal + price, 2);
    await expect(page.getByTestId('summary-shipping')).toHaveText(shipping ?? '');

    const adds = await dataLayerEvents(page, 'add_to_cart');
    expect(adds).toHaveLength(1);
    expect(adds[0]?.ecommerce?.items?.[0]).toMatchObject({ item_id: id, item_list_id: 'cart_addons' });
    // A refill after the add does not re-send the list view.
    expect(
      (await dataLayerEvents(page, 'view_item_list')).filter((e) => e.ecommerce?.items?.[0]?.item_list_id === 'cart_addons'),
    ).toHaveLength(1);
  });

  test('keyboard add keeps focus in the strip, then on the new line when the strip is gone', async ({ page }) => {
    // Discover one candidate, then narrow inventory to it so it is the last card.
    await openCartWith(page, [PIECE]);
    const only = await page.locator(card).first().getAttribute('data-product-id');
    expect(only).toBeTruthy();
    await page.route('**/api/inventory', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ sold: [], showroom: [], available: [PIECE, only], activeDrops: [] }),
      }),
    );
    await page.reload();
    await expect(page.locator(card)).toHaveCount(1);

    await page.locator(card).getByTestId('cart-addon-add').focus();
    await page.keyboard.press('Enter');

    await expect(page.locator(strip)).toHaveCount(0);
    await expect(page.locator(sel.cartLine)).toHaveCount(2);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.closest('[data-testid="cart-line"]')?.getAttribute('data-product-id') ?? document.activeElement?.tagName))
      .toBe(only);
  });

  test('keyboard add moves focus to the next card while cards remain', async ({ page }) => {
    await openCartWith(page, [PIECE]);
    const cards = page.locator(card);
    test.skip((await cards.count()) < 2, 'needs two candidates');
    await cards.first().getByTestId('cart-addon-add').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(sel.cartLine)).toHaveCount(2);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid')))
      .toBe('cart-addon-add');
  });

  test('a failed checkout brings the strip back without a second list view', async ({ page }) => {
    // Held POST: while it is in flight the strip must be gone (submitting).
    let releaseCheckout!: () => void;
    const held = new Promise<void>((resolve) => { releaseCheckout = resolve; });
    await page.route('**/api/checkout', async (route) => {
      await held;
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'server_error' }) });
    });
    await openCartWith(page, [PIECE]);
    await expect(page.locator(strip)).toBeVisible();
    const listViews = async () =>
      (await dataLayerEvents(page, 'view_item_list')).filter((e) => e.ecommerce?.items?.[0]?.item_list_id === 'cart_addons').length;
    await expect.poll(listViews).toBe(1);

    const country = page.getByTestId('delivery-country');
    if ((await country.count()) > 0 && (await country.inputValue()) !== 'PL') await country.selectOption('PL');
    await fillContact(page, 'anna@example.com');
    await page.locator('[data-testid="choose-locker"]').click();
    await mockLockerSelection(page);
    await page.locator(sel.checkoutButton).click();

    await expect(page.locator(strip)).toHaveCount(0);
    releaseCheckout();
    await expect(page.locator(strip)).toBeVisible();
    expect(await listViews()).toBe(1);
  });

  test('a cart holding a gift card never offers add-ons', async ({ page }) => {
    await openCartWith(page, [PIECE, 'giftcard:gc-200']);
    // Inventory has loaded (the line survived the prune) — the strip still stays away.
    await page.waitForLoadState('networkidle');
    await expect(page.locator(strip)).toHaveCount(0);
  });
});

test.describe('cart add-ons on a phone @ci', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the strip scrolls sideways without widening the page', async ({ page, context }) => {
    await mockGeowidget(page, context);
    await openCartWith(page, [PIECE]);
    await expect(page.locator(strip)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const add = page.locator(card).first().getByTestId('cart-addon-add');
    const box = await add.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});
