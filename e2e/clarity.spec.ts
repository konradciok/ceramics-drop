import { test, expect, type Page } from '@playwright/test';
import {
  resetCart,
  goToCart,
  dismissConsent,
  fillContact,
  mockGeowidget,
  mockLockerSelection,
  sel,
} from './helpers/checkout';

/**
 * Microsoft Clarity bridge (B1, `src/lib/clarity.ts`). The hermetic build has
 * no GTM container, so `window.clarity` never exists on its own; each test
 * that needs it installs a recording stub, which stands in for the
 * consent-gated GTM tag. Asserts the funnel events and the checkout upgrade
 * reach it, that no personal data does, and that the personal-data containers
 * carry the masking attribute. Stripe.js is blocked and /api/checkout is
 * intercepted, as in payment-step.spec.ts.
 */

const PIECE = 'k01';
const EMAIL = 'anna@example.com';

async function stubClarity(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const calls: unknown[][] = JSON.parse(sessionStorage.getItem('e2e_clarity') ?? '[]');
    (window as unknown as { clarity: (...args: unknown[]) => void }).clarity = (...args: unknown[]) => {
      calls.push(args);
      sessionStorage.setItem('e2e_clarity', JSON.stringify(calls));
    };
  });
}

// The PDP's buy button has no test id (only tiles do); the mobile sticky bar
// can repeat it, so take the first.
const addOnPdp = (page: Page) => page.getByRole('button', { name: 'Dodaj do koszyka' }).first().click();

const clarityCalls = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e_clarity') ?? '[]') as unknown[][]);

const clarityEvents = async (page: Page) =>
  (await clarityCalls(page)).filter((c) => c[0] === 'event').map((c) => c[1]);

test.describe('Clarity bridge @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await mockGeowidget(page, context);
    await page.context().route(/js\.stripe\.com/i, (route) => route.abort());
    await page.route('**/api/inventory', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ sold: [], showroom: [], available: [PIECE], activeDrops: [] }),
      }),
    );
    await page.route('**/api/checkout', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ client_secret: 'pi_e2e_secret_e2e' }) }),
    );
  });

  test('funnel events and the checkout upgrade reach Clarity, without personal data', async ({ page }) => {
    await stubClarity(page);
    await resetCart(page);

    await page.goto(`/kubki/${PIECE}`);
    // view_item fires after hydration; only then is the add button live.
    await expect.poll(() => clarityEvents(page), { message: 'view_item on the PDP' }).toContain('view_item');
    const calls = await clarityCalls(page);
    expect(calls).toContainEqual(['set', 'currency', 'pln']);
    expect(calls.some((c) => c[0] === 'set' && c[1] === 'drop')).toBe(true);

    await dismissConsent(page);
    await addOnPdp(page);
    await expect.poll(() => clarityEvents(page), { message: 'add_to_cart' }).toContain('add_to_cart');

    await goToCart(page);
    await expect(page.locator(sel.cartLine).first()).toBeVisible();
    await expect.poll(() => clarityEvents(page), { message: 'view_cart' }).toContain('view_cart');

    // The delivery form echoes personal data as text: masked as a whole.
    await expect(page.locator('#delivery-form')).toHaveAttribute('data-clarity-mask', 'true');

    const country = page.getByTestId('delivery-country');
    if ((await country.count()) > 0 && (await country.inputValue()) !== 'PL') await country.selectOption('PL');
    await fillContact(page, EMAIL);
    await page.locator('[data-testid="choose-locker"]').click();
    await mockLockerSelection(page);
    await page.locator(sel.checkoutButton).click();

    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    await expect(page.getByTestId('delivery-recap')).toHaveAttribute('data-clarity-mask', 'true');
    await expect.poll(() => clarityEvents(page), { message: 'begin_checkout' }).toContain('begin_checkout');
    expect(await clarityCalls(page)).toContainEqual(['upgrade', 'begin_checkout']);

    // Names only: nothing the buyer typed or the order id ever reaches Clarity.
    const sent = JSON.stringify(await clarityCalls(page));
    expect(sent).not.toContain(EMAIL);
    expect(sent).not.toContain('WAW20A');
    expect(sent).not.toContain('pi_e2e');
  });

  test('without the consent-gated tag, nothing creates window.clarity', async ({ page }) => {
    await resetCart(page);
    await page.goto(`/kubki/${PIECE}`);
    await dismissConsent(page);
    await addOnPdp(page);
    await goToCart(page);
    await expect(page.locator(sel.cartLine).first()).toBeVisible();
    expect(await page.evaluate(() => typeof (window as { clarity?: unknown }).clarity)).toBe('undefined');
  });
});
