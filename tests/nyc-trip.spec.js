// @ts-check
// The unlisted New York trip page (/new-york-trip-itinerary/). ?now= simulates a New York moment.
import { test, expect } from '@playwright/test';

const PAGE = '/new-york-trip-itinerary/';

test.describe('New York trip page', () => {
  test('is unlisted', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('body')).not.toContainText('Hampton');
  });

  test('opens on the NYC day and shows what is next', async ({ page }) => {
    await page.goto(`${PAGE}?now=2026-12-04T09:40`);
    await expect(page.locator('[role=tab][aria-selected=true]')).toHaveText(/Fri 4/);
    await expect(page.locator('#nextbar')).toBeVisible();
    await expect(page.locator('#nb-text')).toContainText('Supreme, 190 Bowery');
    await expect(page.locator('#nb-leave')).toContainText('leave in 57 min');
    await expect(page.locator('#stop-fri-breakfast')).toHaveClass(/is-now/);
  });

  test('check-offs and swaps persist, swapped legs fall back to plain directions', async ({ page }) => {
    await page.goto(`${PAGE}?now=2026-12-03T12:00`);
    await page.locator('#stop-thu-lga .done-btn').click();
    const card = page.locator('#stop-thu-supreme-bk');
    await card.locator('.swap-btn').click();
    await card.locator('[data-swap="1"]').click();
    await expect(page.locator('#stop-thu-supreme-bk h3')).toHaveText('Domino Park');
    await expect(page.locator('#timeline .leg.generic')).toHaveCount(2);
    await page.reload();
    await expect(page.locator('#stop-thu-lga .done-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#stop-thu-supreme-bk h3')).toHaveText('Domino Park');
    await page.locator('#reset-day').click();
    await expect(page.locator('#stop-thu-supreme-bk h3')).toHaveText('Supreme Brooklyn');
  });

  test('every Google Maps link is well formed', async ({ page }) => {
    await page.goto(`${PAGE}?now=2026-12-03T12:00`);
    for (const day of ['thu', 'fri', 'sat']) {
      await page.locator(`#tab-${day}`).click();
      const hrefs = await page.locator('a[href*="google.com/maps"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(hrefs.length).toBeGreaterThan(5);
      for (const h of hrefs) {
        expect(h).toMatch(/^https:\/\/www\.google\.com\/maps\/(search\/\?api=1&query=.+|dir\/\?api=1&origin=-?\d+\.\d+%2C-?\d+\.\d+&destination=.+&travelmode=(walking|transit|driving))$/);
      }
    }
  });

  test('tabs work from the keyboard', async ({ page }) => {
    await page.goto(`${PAGE}?now=2026-12-03T12:00`);
    await page.locator('#tab-thu').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#tab-fri')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#tab-fri')).toBeFocused();
  });
});
