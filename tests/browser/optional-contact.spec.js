import { expect, test } from '@playwright/test';
import { MEMBER, mockApi } from './mock-api.js';

// One proven contact is enough: an email sign-up may skip the mobile, a mobile sign-up may skip the email.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const step = (key, done, optional = false) => ({ key, done, weight: 10, link: key === 'mobileVerified' ? '/portal/settings#mobile' : '/portal/settings', optional });

test('email sign-up: mobile verification is optional on the dashboard ("Not now" hides it) and not the next step', async ({ page }) => {
  await lang(page, 'en');
  const emailUser = { ...MEMBER, phone: null, phoneVerified: false };
  await mockApi(page, {
    'GET /auth/me': emailUser,
    'GET /me/profile-completion': { percent: 50, steps: [step('mobileVerified', false, true), step('registrationSubmitted', false), step('email', true)], next: step('registrationSubmitted', false) },
  });
  await page.goto('/portal');
  const card = page.getByRole('region', { name: 'Verify your mobile number (optional)' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('You signed up with your email, so this is optional.');
  await expect(page.getByText('Next: Submit your registration with payment').first()).toBeVisible();
  await expect(page.getByTestId('optional-steps')).toContainText('Mobile verified');
  await card.getByRole('button', { name: 'Not now' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: /Verify your mobile number/ })).toHaveCount(0);
  // Settings still offers it.
  await page.goto('/portal/settings');
  await expect(page.getByRole('region', { name: 'Verify your mobile number (optional)' })).toBeVisible();
});

test('mobile sign-up: adding an email is optional (Hindi)', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, {
    'GET /auth/me': { ...MEMBER, email: null, phoneVerified: true },
    'GET /me/profile-completion': { percent: 60, steps: [step('mobileVerified', true), step('email', false, true), step('photo', false)], next: step('photo', false) },
  });
  await page.goto('/portal');
  await expect(page.getByRole('region', { name: /अपना मोबाइल नंबर सत्यापित करें/ })).toHaveCount(0);
  const optional = page.getByTestId('optional-steps');
  await expect(optional).toContainText('अपना ईमेल जोड़ें');
  await expect(optional).toContainText('वैकल्पिक');
  await expect(page.getByText('अगला कदम: प्रोफ़ाइल फोटो जोड़ें').first()).toBeVisible();
});
