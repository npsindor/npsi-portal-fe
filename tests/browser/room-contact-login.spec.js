import { expect, test } from '@playwright/test';
import { mockApi, NOT_LOGGED_IN } from './mock-api.js';

// A logged-out visitor gets room listings without the owner's contact (the server leaves it out) and is asked to log in.
test('room hunting: contacts withheld for logged-out visitors show a login hint (en/hi)', async ({ page }) => {
  for (const lang of ['en', 'hi']) {
    await page.addInitScript((code) => localStorage.setItem('pss_lang', code), lang);
    await mockApi(page, {
      'GET /auth/me': NOT_LOGGED_IN,
      'GET /room-hunting/listings': {
        total: 1, page: 1, pageSize: 12,
        items: [{ id: 'l1', reference: 'RL-1', propertyType: '1 BHK', availableFor: 'FAMILY', rentAmount: 5000, area: 'Rau', address: null, photos: [], contactName: 'Owner O.', mobile: null, email: null, contactHidden: false, loginToSeeContact: true, status: 'AVAILABLE', postedAt: '2026-12-01T00:00:00.000Z' }],
      },
    });
    await page.goto('/room-hunting');
    await expect(page.getByText(lang === 'hi' ? 'संपर्क विवरण देखने के लिए लॉगिन करें।' : 'Log in to see the contact details.')).toBeVisible();
    await expect(page.getByRole('link', { name: /^\d{10}$/ })).toHaveCount(0);
  }
});
