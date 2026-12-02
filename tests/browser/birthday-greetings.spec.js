import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi } from './mock-api.js';

// Admin → Birthday Greetings: the Sangathan's automatic birthday email / SMS. Texts with placeholders, a live preview,
// a test email, today's birthdays with where each greeting goes, "send now"; super admin only.
const SETTINGS = {
  emailEnabled: true, smsEnabled: true, sendHour: 8,
  emailSubject: '🎂 जन्मदिन की हार्दिक शुभकामनाएँ, {name} जी!', emailBody: 'प्रिय {name} जी,\n\nशुभकामनाएँ!', smsText: 'Happy Birthday {name}!',
  defaults: { emailSubject: 'Default subject {name}', emailBody: 'Default body {name}', smsText: 'Default sms {name}' },
  placeholders: ['{name}', '{firstName}', '{sangathan}'], emailConfigured: true, smsChannel: null, automatic: true, logoUrl: 'https://npsindore.org/assets/logo-BlIkw541.png',
};
const DAY = {
  date: '2026-12-02', sendHour: 8,
  people: [
    { memberId: 'm1', familyId: 'NPSI-FAM-000012', name: 'Krishna Patidar', email: 'krishna@example.com', emailToHead: false, mobile: '9009238596', mobileToHead: false,
      emailStatus: { status: 'SENT', detail: null }, smsStatus: { status: 'SKIPPED', detail: 'SMS / WhatsApp is not set up on the server.' } },
    { memberId: 'm2', familyId: 'NPSI-FAM-000001', name: 'Drashti Patidar', email: 'head@example.com', emailToHead: true, mobile: null, mobileToHead: false,
      emailStatus: { status: 'WAITING', detail: null }, smsStatus: { status: 'WAITING', detail: null } },
  ],
};
const preview = (body) => ({ subject: body.emailSubject.replace('{name}', body.name), html: `<img src="https://npsindore.org/assets/logo-BlIkw541.png"><p>${body.emailBody.replace('{name}', body.name)}</p>`, text: '', sms: body.smsText.replace('{name}', body.name) });

test('super admin edits the texts with a live preview, saves, sends a test and sends today\'s now', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /birthday-greetings/settings': SETTINGS,
    'GET /birthday-greetings': DAY,
    'PUT /birthday-greetings/settings': { ...SETTINGS, emailSubject: 'Happy Birthday {name}!', sendHour: 7 },
    'POST /birthday-greetings/tests': { to: 'admin@example.com', sent: true, detail: null },
    'POST /birthday-greetings/runs': { date: '2026-12-02', due: true, sent: 2, failed: 0, skipped: 1 },
  });
  await page.route('**/api/v1/birthday-greetings/previews', async (route) => route.fulfill({ json: preview(JSON.parse(route.request().postData())) }));
  await page.goto('/admin');
  await page.getByRole('link', { name: 'Birthday Greetings (email / SMS)' }).first().click();
  await expect(page).toHaveURL(/\/admin\/birthday-greetings$/);
  // Channel status: email ready, SMS needs a DLT template.
  await expect(page.getByText('Email is set up')).toBeVisible();
  await expect(page.getByText(/DLT-approved template/)).toBeVisible();
  // Today's birthdays: own email, the head's email for a member without one, statuses.
  const today = page.getByRole('table', { name: "Today's birthdays" });
  await expect(today.getByRole('row', { name: /Krishna Patidar/ })).toContainText('Sent');
  await expect(today.getByRole('row', { name: /Drashti Patidar/ })).toContainText("family head's");
  // Live preview with the sample name.
  await page.getByLabel('Email subject').fill('Happy Birthday {name}!');
  await page.getByLabel('Sample name for the preview').fill('Neha Patidar');
  await expect(page.getByTestId('greeting-subject')).toHaveText('Happy Birthday Neha Patidar!');
  await expect(page.getByTestId('greeting-sms')).toHaveText('Happy Birthday Neha Patidar!');
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await page.getByLabel('Send from (India time)').selectOption('7');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => calls.find((c) => c.key === 'PUT /birthday-greetings/settings')?.body).toMatchObject({ emailSubject: 'Happy Birthday {name}!', sendHour: 7, emailEnabled: true });
  await page.getByRole('button', { name: 'Send test email to me' }).click();
  await expect(page.getByText('Test email sent to admin@example.com').first()).toBeVisible();
  await expect(page.getByTestId('greeting-automatic')).toContainText('every day from 07:00');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: "Send today's now" }).click();
  await expect(page.getByText('Sent 2, failed 0, skipped 1').first()).toBeVisible();
  // Built-in text brings the defaults back into the form.
  await page.getByRole('button', { name: 'Built-in text' }).click();
  await expect(page.getByLabel('Email subject')).toHaveValue('Default subject {name}');
});

test('Hindi labels, and a sub-admin cannot open it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'hi'));
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /birthday-greetings/settings': SETTINGS, 'GET /birthday-greetings': { ...DAY, people: [] }, 'POST /birthday-greetings/previews': { subject: 'x', html: '', text: '', sms: 'x' } });
  await page.goto('/admin/birthday-greetings');
  await expect(page.getByRole('heading', { name: /जन्मदिन बधाई संदेश/ })).toBeVisible();
  await expect(page.getByText('आज किसी का जन्मदिन नहीं है।')).toBeVisible();
  await mockApi(page, { 'GET /auth/me': { ...MEMBER, adminAccess: { areas: ['FAMILIES'], allVillages: true } } });
  await page.goto('/admin/birthday-greetings');
  await expect(page).not.toHaveURL(/\/admin\/birthday-greetings$/);
});
