import { expect, test } from '@playwright/test';
import { MEMBER, mockApi } from './mock-api.js';

// Both contacts are required (owner, 2026-12-06): an email sign-up verifies its mobile, a mobile sign-up adds its email,
// and the profile isn't 100% until both are there.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const step = (key, done) => ({ key, done, weight: 10, link: key === 'mobileVerified' ? '/portal/settings#mobile' : '/portal/settings#email', optional: false });

test('email sign-up: verifying the mobile is required: the dashboard asks for it (no "Not now") and it is the next step', async ({ page }) => {
  await lang(page, 'en');
  const emailUser = { ...MEMBER, phone: '9876500011', phoneVerified: false };
  await mockApi(page, {
    'GET /auth/me': emailUser,
    'GET /me/profile-completion': { percent: 80, steps: [step('mobileVerified', false), step('email', true)], next: step('mobileVerified', false) },
  });
  await page.goto('/portal');
  const card = page.getByRole('region', { name: 'Verify your mobile number' });
  await expect(card).toBeVisible();
  await expect(card).not.toContainText('optional');
  await expect(card.getByRole('button', { name: 'Not now' })).toHaveCount(0);
  await expect(page.getByText('Next: Add and verify your mobile number').first()).toBeVisible();
  await expect(page.getByTestId('optional-steps')).toHaveCount(0);
  await expect(page.getByText('80%').first()).toBeVisible();
  // Settings offers it too.
  await page.goto('/portal/settings');
  await expect(page.getByRole('region', { name: 'Verify your mobile number' })).toBeVisible();
});

test('mobile sign-up without an email: the profile is not complete, adding the email is the next step (Hindi)', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, {
    'GET /auth/me': { ...MEMBER, email: null, phoneVerified: true },
    'GET /me/profile-completion': { percent: 90, steps: [step('mobileVerified', true), step('email', false)], next: step('email', false) },
  });
  await page.goto('/portal');
  await expect(page.getByRole('region', { name: /अपना मोबाइल नंबर सत्यापित करें/ })).toHaveCount(0);
  await expect(page.getByText('अगला कदम: अपना ईमेल जोड़ें (पंजीकरण प्रमाण पत्र उसी पर भेजा जाता है)').first()).toBeVisible();
  await expect(page.getByTestId('optional-steps')).toHaveCount(0);
});
