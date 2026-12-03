import { test, expect, type Page } from '@playwright/test';
import {
  resetCart,
  appendToCart,
  goToCart,
  dismissConsent,
  fillContact,
  mockGeowidget,
  mockLockerSelection,
  sel,
} from './helpers/checkout';

/**
 * The step after a successful /api/checkout: the delivery form makes way for
 * a read-only recap, the payment heading takes focus, and the pay button names
 * the amount. Hermetic: one ceramic independent of live stock, the Geowidget
 * stubbed, /api/checkout intercepted and Stripe.js blocked — the Payment
 * Element itself never loads, only the app's own UI around it is asserted.
 * @ci-safe — display assertions only.
 */

const PIECE = 'k01';

async function reachPaymentStep(
  page: Page,
  {
    delayMs = 0,
    onCheckout,
    pieces = [PIECE],
  }: { delayMs?: number; onCheckout?: (body: Record<string, unknown>) => void; pieces?: string[] } = {},
): Promise<void> {
  await page.context().route(/js\.stripe\.com/i, (route) => route.abort());
  await page.route('**/api/inventory', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ sold: [], showroom: [], available: pieces, activeDrops: [] }),
    }),
  );
  await page.route('**/api/checkout', async (route) => {
    onCheckout?.(route.request().postDataJSON() as Record<string, unknown>);
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ client_secret: 'pi_e2e_secret_e2e' }) });
  });
  await resetCart(page);
  await page.goto('/');
  for (const piece of pieces) await appendToCart(page, piece);
  await goToCart(page);
  await dismissConsent(page);
  const country = page.getByTestId('delivery-country');
  if ((await country.count()) > 0 && (await country.inputValue()) !== 'PL') await country.selectOption('PL');
  await fillContact(page, 'anna@example.com');
  await page.locator('[data-testid="choose-locker"]').click();
  await mockLockerSelection(page);
  await page.locator(sel.checkoutButton).click();
}

test.describe('payment step @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await mockGeowidget(page, context);
  });

  test('a read-only delivery recap replaces the form and the payment heading takes focus', async ({ page }) => {
    await reachPaymentStep(page);

    const recap = page.getByTestId('delivery-recap');
    await expect(recap).toBeVisible();
    await expect(recap).toContainText('WAW20A');
    await expect(recap).toContainText('Łopuszańska 38B');
    await expect(recap).toContainText('anna@example.com');
    await expect(page.locator('#delivery-form')).toHaveCount(0);

    await expect(page.getByTestId('payment-heading')).toBeFocused();
    await expect(page.getByTestId('payment-heading')).toBeInViewport();
  });

  test('delivery and contact are locked while the checkout request runs', async ({ page }) => {
    await reachPaymentStep(page, { delayMs: 1500 });
    // In flight: the point and the contact the request carries cannot change.
    await expect(page.getByTestId('change-locker')).toBeDisabled();
    await expect(page.locator('#cart-root input[name="email"]')).toBeDisabled();
    const recap = page.getByTestId('delivery-recap');
    await expect(recap).toContainText('WAW20A');
    await expect(recap).toContainText('anna@example.com');
  });

  test('the pay button names the amount it charges', async ({ page }) => {
    await reachPaymentStep(page);
    const total = (await page.locator('.sum-total .v').textContent())?.trim() ?? '';
    expect(total).not.toBe('');
    await expect(page.locator(sel.paymentSubmit)).toHaveText(`Zapłać ${total}`);
  });

  test('on a phone the per-parcel note survives the hand-over from the delivery form to the summary', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await reachPaymentStep(page);
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    // The delivery form — and the copy of the note under its options — is gone.
    await expect(page.getByTestId('delivery-per-parcel')).toHaveCount(0);
    // So the summary's copy, hidden on phones while the form was up, is back.
    const toggle = page.getByTestId('summary-toggle');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await expect(page.getByTestId('summary-per-parcel')).toBeVisible();
    await expect(page.getByTestId('summary-per-parcel')).toHaveText(/całą paczkę/);
  });

  test('the chosen InPost locker shows its address before payment', async ({ page }) => {
    await page.route('**/api/inventory', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ sold: [], showroom: [], available: [PIECE], activeDrops: [] }),
      }),
    );
    await resetCart(page);
    await page.goto('/');
    await appendToCart(page, PIECE);
    await goToCart(page);
    await dismissConsent(page);
    const country = page.getByTestId('delivery-country');
    if ((await country.count()) > 0 && (await country.inputValue()) !== 'PL') await country.selectOption('PL');
    await page.locator('[data-testid="choose-locker"]').click();
    await mockLockerSelection(page);
    await expect(page.locator(sel.selectedLocker)).toContainText('Łopuszańska 38B');
  });
});

test.describe('back from a redirect payment, unpaid @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await mockGeowidget(page, context);
  });

  /** Reach the payment step, then come back from the bank unpaid: the order still holds the piece. */
  async function backFromBank(
    page: Page,
    edit: (body: Record<string, unknown>) => { status: number; body: Record<string, unknown>; delayMs?: number },
  ) {
    const checkouts: Array<Record<string, unknown>> = [];
    const edits: Array<Record<string, unknown>> = [];
    await reachPaymentStep(page, { onCheckout: (body) => checkouts.push(body) });
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    await page.unroute('**/api/inventory');
    await page.route('**/api/inventory', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ sold: [], showroom: [], available: [], activeDrops: [] }),
      }),
    );
    await page.route('**/api/checkout/edit', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      edits.push(body);
      const answer = edit(body);
      if (answer.delayMs) await new Promise((resolve) => setTimeout(resolve, answer.delayMs));
      await route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) });
    });
    await reloadSettled(page);
    return { checkouts, edits };
  }

  async function reloadSettled(page: Page) {
    const inventory = page.waitForResponse('**/api/inventory');
    await page.reload();
    await inventory;
    await page.waitForTimeout(500);
  }

  async function payAgain(page: Page) {
    await dismissConsent(page);
    await fillContact(page, 'anna@example.com');
    if ((await page.locator('[data-testid="choose-locker"]').count()) > 0) {
      await page.locator('[data-testid="choose-locker"]').click();
      await mockLockerSelection(page);
    }
    await page.locator(sel.checkoutButton).click();
  }

  test('the cart keeps the pieces, across another reload, and pays under the attempt that now holds them', async ({ page }) => {
    const { checkouts, edits } = await backFromBank(page, () => ({ status: 200, body: { ok: true, transferred: 1 } }));
    expect(edits).toHaveLength(1);
    expect(edits[0].orderId).toBe(checkouts[0].attemptId);
    expect(edits[0].clientSecret).toBe('pi_e2e_secret_e2e');
    expect(edits[0].nextAttemptId).toBe(await page.evaluate(() => localStorage.getItem('acc_checkout_attempt_v1')));
    await expect(page.locator(sel.cartLine)).toHaveCount(1);

    // Another remount before paying: the hold is remembered, not reclaimed again.
    await reloadSettled(page);
    expect(edits).toHaveLength(1);
    await expect(page.locator(sel.cartLine)).toHaveCount(1);

    await payAgain(page);
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    expect(checkouts).toHaveLength(2);
    expect(checkouts[1].attemptId).toBe(edits[0].nextAttemptId);
  });

  test('an unsettled reclaim keeps the pieces and is retried, and awaited, before the next checkout', async ({ page }) => {
    let calls = 0;
    const { checkouts, edits } = await backFromBank(page, () => {
      calls += 1;
      return calls === 1
        ? { status: 503, body: { error: 'edit_failed' } }
        : { status: 200, body: { ok: true, transferred: 1 }, delayMs: 1500 };
    });
    expect(edits).toHaveLength(1);
    await expect(page.locator(sel.cartLine)).toHaveCount(1);

    await payAgain(page);
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    expect(edits).toHaveLength(2);
    expect(edits[1].nextAttemptId).toBe(edits[0].nextAttemptId);
    expect(checkouts).toHaveLength(2);
    expect(checkouts[1].attemptId).toBe(edits[1].nextAttemptId);
  });

  test('a reclaim whose answer was lost keeps the pieces when the resend finds the order already retired', async ({ page }) => {
    let calls = 0;
    const { edits } = await backFromBank(page, () => {
      calls += 1;
      // The first transfer went through but its answer never arrived.
      return calls === 1 ? { status: 503, body: {} } : { status: 409, body: { error: 'order_not_pending' } };
    });
    await reloadSettled(page);
    expect(edits).toHaveLength(2);
    expect(edits[1].nextAttemptId).toBe(edits[0].nextAttemptId);
    await expect(page.locator(sel.cartLine)).toHaveCount(1);
  });

  test('a live hold keeps its attempt even when another tab rotated the shared id', async ({ page }) => {
    const { checkouts, edits } = await backFromBank(page, () => ({ status: 200, body: { ok: true, transferred: 1 } }));
    await page.evaluate(() => localStorage.setItem('acc_checkout_attempt_v1', crypto.randomUUID()));
    await reloadSettled(page);
    await expect(page.locator(sel.cartLine)).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('acc_checkout_attempt_v1'))).toBe(edits[0].nextAttemptId);
    await payAgain(page);
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    expect(checkouts[1].attemptId).toBe(edits[0].nextAttemptId);
  });

  test('a lapsed hold (nothing transferred) is not exempt: the taken piece is pruned', async ({ page }) => {
    await backFromBank(page, () => ({ status: 200, body: { ok: true, transferred: 0 } }));
    await expect(page.locator(sel.cartLine)).toHaveCount(0);
  });
});

test.describe('editing delivery from the payment step @ci', () => {
  test.beforeEach(async ({ page, context }) => {
    await mockGeowidget(page, context);
  });

  test('"Zmień" brings the form back as it was, and the next checkout runs under the attempt that holds the pieces', async ({ page }) => {
    const checkouts: Array<Record<string, unknown>> = [];
    const edits: Array<Record<string, unknown>> = [];
    await page.route('**/api/checkout/edit', async (route) => {
      edits.push(route.request().postDataJSON() as Record<string, unknown>);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, transferred: 1 }) });
    });
    await reachPaymentStep(page, { onCheckout: (body) => checkouts.push(body) });
    await expect(page.getByTestId('delivery-recap')).toBeVisible();

    await page.getByTestId('edit-delivery').click();
    await expect(page.locator('#delivery-form')).toBeVisible();
    await expect(page.getByTestId('delivery-recap')).toHaveCount(0);
    await expect(page.locator('#cart-root input[name="email"]')).toHaveValue('anna@example.com');
    await expect(page.getByTestId('selected-locker')).toContainText('WAW20A');
    await expect(page.locator('#cart-root input[name="firstName"]')).toBeFocused();

    // The server is told which order to retire, with the secret that proves it
    // is the buyer's, and which (unsent) attempt takes over the hold.
    expect(edits).toHaveLength(1);
    expect(edits[0].orderId).toBe(checkouts[0].attemptId);
    expect(edits[0].clientSecret).toBe('pi_e2e_secret_e2e');
    expect(edits[0].nextAttemptId).not.toBe(edits[0].orderId);

    await page.getByTestId('change-locker').click();
    await mockLockerSelection(page, 'KRA010');
    await page.locator(sel.checkoutButton).click();
    await expect(page.getByTestId('delivery-recap')).toContainText('KRA010');
    expect(checkouts).toHaveLength(2);
    expect(checkouts[1].attemptId).toBe(edits[0].nextAttemptId);
    expect(checkouts[1].target_point).toBe('KRA010');

    // One checkout journey: begin_checkout is not counted twice.
    const beginCheckouts = await page.evaluate(
      () =>
        (((window as unknown as { dataLayer?: Array<{ event?: string }> }).dataLayer ?? []).filter(
          (e) => e?.event === 'begin_checkout',
        )).length,
    );
    expect(beginCheckouts).toBe(1);
  });

  test('a failed send after "Zmień" keeps the attempt that holds the pieces, even across a cart change', async ({ page }) => {
    const checkouts: Array<Record<string, unknown>> = [];
    const edits: Array<Record<string, unknown>> = [];
    await page.route('**/api/checkout/edit', async (route) => {
      edits.push(route.request().postDataJSON() as Record<string, unknown>);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, transferred: 2 }) });
    });
    await reachPaymentStep(page, { pieces: [PIECE, 'k02'], onCheckout: (body) => checkouts.push(body) });
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    await page.getByTestId('edit-delivery').click();
    await expect(page.locator('#delivery-form')).toBeVisible();

    // The first send under the held attempt never reaches the server.
    let dropped = false;
    await page.route('**/api/checkout', async (route) => {
      if (dropped) return route.fallback();
      dropped = true;
      await route.abort('failed');
    });
    await page.locator(sel.checkoutButton).click();
    await expect.poll(() => dropped).toBe(true);
    await expect(page.locator('.pay-error')).toBeVisible();

    // A cart change now must not swap the id: the hold is still under it.
    await page.locator(`${sel.cartLine} .rm`).last().click();
    await expect(page.locator(sel.cartLine)).toHaveCount(1);
    await page.locator(sel.checkoutButton).click();
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    expect(checkouts).toHaveLength(2);
    expect(checkouts[1].attemptId).toBe(edits[0].nextAttemptId);
  });

  test('a payment already under way keeps the payment step and says why', async ({ page }) => {
    await page.route('**/api/checkout/edit', (route) =>
      route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'payment_in_progress' }) }),
    );
    await reachPaymentStep(page);
    await page.getByTestId('edit-delivery').click();
    await expect(page.locator('.pay-error')).toContainText('Płatność jest już w toku');
    await expect(page.getByTestId('delivery-recap')).toBeVisible();
    await expect(page.locator('#delivery-form')).toHaveCount(0);
  });
});
