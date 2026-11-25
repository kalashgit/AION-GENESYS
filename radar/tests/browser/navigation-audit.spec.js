// U02.03 audit: accessible names, touch targets, visible focus and keyboard / TV-remote navigation on every page.
import { test, expect } from '@playwright/test';

const routes = ['radar', 'charts', 'intelligence', 'portfolio', 'strategies', 'sources', 'alerts', 'calendar', 'settings'];
const audit = () => {
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]'); };
  const name = el => (el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || '').trim();
  const items = [...document.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(visible);
  // A checkbox inside its label is hit through the label, so the label is the target.
  const target = el => (el.type === 'checkbox' && el.closest('label')) || el;
  const size = el => target(el).getBoundingClientRect();
  return { count: items.length, unnamed: items.filter(el => !name(el)).map(el => el.outerHTML.slice(0, 80)),
    below24: items.filter(el => size(el).height < 24 || size(el).width < 24).map(el => `${name(el).slice(0, 30)} ${Math.round(size(el).width)}x${Math.round(size(el).height)}`),
    below44: items.filter(el => size(el).height < 44 && el.type !== 'search' && el.tagName !== 'TEXTAREA').map(el => name(el).slice(0, 30)) };
};

for (const [device, viewport, touch] of [['phone', { width: 390, height: 844 }, 44], ['TV', { width: 1920, height: 1080 }, 24]]) {
  test(`${device}: every control is named and reachable, with ${touch}px targets`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      await page.goto(`/#${route}`);
      await page.waitForTimeout(300);
      const result = await page.evaluate(audit);
      expect(result.count, route).toBeGreaterThan(5);
      expect(result.unnamed, `${route} unnamed controls`).toEqual([]);
      expect(result.below24, `${route} targets under 24px`).toEqual([]);
      if (touch === 44) expect(result.below44, `${route} phone targets under 44px`).toEqual([]);
    }
  });
}

test('TV remote: arrows move along the navigation, Enter opens the page, focus is always visible', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/#radar');
  await page.locator('.primary-nav a[data-route="radar"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.primary-nav a[data-route="charts"]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.primary-nav a').last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#sources$/);
  await page.locator('.rail a').first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.rail a').nth(1)).toBeFocused();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const shown = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return document.activeElement === document.body || (s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || s.boxShadow !== 'none'; });
    expect(shown, `focus indicator at tab ${i}`).toBe(true);
  }
});
