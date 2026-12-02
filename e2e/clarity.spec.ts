import { test, expect, type BrowserContext, type Page } from '@playwright/test';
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
 * no GTM container, so `window.clarity` never exists on its own. Tests that
 * need it install a recording stub standing in for the consent-gated GTM tag,
 * and that stub arrives LATE, as the real one does: GTM loads after hydration,
 * so the first page events come before the SDK.
 *
 * Covered: funnel events and the checkout upgrade delivered after a delayed
 * SDK, session tags (also re-sent on a mid-page accept), no personal data in
 * any call, the masking attributes, and nothing forwarded once the consent
 * cookie is withdrawn while an SDK is still loaded (another tab's withdrawal).
 * Stripe.js is blocked and /api/checkout intercepted, as in payment-step.spec.ts.
 */

const PIECE = 'k01';
const EMAIL = 'anna@example.com';
/** How long after page load the stub "GTM tag" creates window.clarity. */
const SDK_DELAY_MS = 1200;

/**
 * Install the recording stub `delayMs` after each page load, or (with
 * `onConsent`) that long after the visitor accepts in the banner.
 */
async function stubClarity(page: Page, { delayMs = SDK_DELAY_MS, onConsent = false } = {}): Promise<void> {
  await page.addInitScript(
    ({ delayMs, onConsent }) => {
      const install = () =>
        setTimeout(() => {
          const calls: unknown[][] = JSON.parse(sessionStorage.getItem('e2e_clarity') ?? '[]');
          (window as unknown as { clarity: (...args: unknown[]) => void }).clarity = (...args: unknown[]) => {
            calls.push(args);
            sessionStorage.setItem('e2e_clarity', JSON.stringify(calls));
          };
        }, delayMs);
      if (!onConsent) install();
      else
        window.addEventListener('ciok-consent-change', (e) => {
          if ((e as CustomEvent<{ value: string }>).detail?.value === 'granted') install();
        });
    },
    { delayMs, onConsent },
  );
}

async function grantConsent(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  await context.addCookies([{ name: 'ciok_consent', value: 'granted', url: baseURL ?? 'http://localhost:3000' }]);
}

const clarityCalls = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e_clarity') ?? '[]') as unknown[][]);

const clarityEvents = async (page: Page) =>
  (await clarityCalls(page)).filter((c) => c[0] === 'event').map((c) => c[1]);

const dataLayerHas = (page: Page, name: string) =>
  page.evaluate(
    (n) => ((window as unknown as { dataLayer?: Array<{ event?: string }> }).dataLayer ?? []).some((e) => e?.event === n),
    name,
  );

// The PDP's buy button has no test id (only tiles do); the mobile sticky bar
// can repeat it, so take the first.
const addOnPdp = (page: Page) => page.getByRole('button', { name: 'Dodaj do koszyka' }).first().click();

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

  test('consented events that come before a late SDK are delivered, with the upgrade and no personal data', async ({ page, context, baseURL }) => {
    await grantConsent(context, baseURL);
    await stubClarity(page);
    await resetCart(page);

    await page.goto(`/kubki/${PIECE}`);
    // view_item is pushed before the SDK exists; it must still arrive.
    await expect.poll(() => dataLayerHas(page, 'view_item')).toBe(true);
    expect(await page.evaluate(() => typeof (window as { clarity?: unknown }).clarity)).toBe('undefined');
    await expect.poll(() => clarityEvents(page), { message: 'queued view_item delivered', timeout: 10_000 }).toContain('view_item');
    await expect.poll(() => clarityCalls(page)).toContainEqual(['set', 'currency', 'pln']);
    await expect.poll(async () => (await clarityCalls(page)).find((c) => c[0] === 'set' && c[1] === 'drop')?.[2]).toContain('drop-2');

    await addOnPdp(page);
    await expect.poll(() => clarityEvents(page), { message: 'add_to_cart' }).toContain('add_to_cart');

    await goToCart(page);
    await expect(page.locator(sel.cartLine).first()).toBeVisible();
    await expect.poll(() => clarityEvents(page), { message: 'view_cart', timeout: 10_000 }).toContain('view_cart');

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
    await expect.poll(() => clarityCalls(page)).toContainEqual(['upgrade', 'begin_checkout']);

    // Names only: nothing the buyer typed or the payment id ever reaches Clarity.
    const sent = JSON.stringify(await clarityCalls(page));
    expect(sent).not.toContain(EMAIL);
    expect(sent).not.toContain('WAW20A');
    expect(sent).not.toContain('pi_e2e');
  });

  test('a withdrawal in another tab stops this tab forwarding to its still-loaded SDK', async ({ page, context, baseURL }) => {
    await grantConsent(context, baseURL);
    await stubClarity(page, { delayMs: 0 });
    await resetCart(page);

    await page.goto(`/kubki/${PIECE}`);
    await expect.poll(() => clarityEvents(page), { timeout: 10_000 }).toContain('view_item');

    // The other tab rewrote the shared cookie; this tab did not reload.
    await page.evaluate(() => { document.cookie = 'ciok_consent=denied; path=/'; });
    await addOnPdp(page);
    await expect.poll(() => dataLayerHas(page, 'add_to_cart')).toBe(true);
    await page.waitForTimeout(600);
    expect(await clarityEvents(page)).not.toContain('add_to_cart');
  });

  test('accepting mid-page sends the session tags, without replaying earlier events', async ({ page }) => {
    await stubClarity(page, { delayMs: 300, onConsent: true });
    await resetCart(page);

    await page.goto(`/kubki/${PIECE}`);
    await expect.poll(() => dataLayerHas(page, 'view_item')).toBe(true);
    await page.locator('[role="dialog"].consent .consent-accept').click();

    await expect.poll(() => clarityCalls(page), { timeout: 10_000 }).toContainEqual(['set', 'currency', 'pln']);
    expect((await clarityCalls(page)).some((c) => c[0] === 'set' && c[1] === 'drop')).toBe(true);
    // view_item came before consent: dropped, never replayed.
    expect(await clarityEvents(page)).not.toContain('view_item');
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
