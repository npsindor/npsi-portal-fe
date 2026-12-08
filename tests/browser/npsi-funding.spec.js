import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

// NPSI Funding (owner, 2026-12-08): Core Team members pay ₹500 / ₹1,000 a month on /core-team or My NPSI Funding; the
// super admin verifies, approves / rejects, refunds and reports under Admin → NPSI Funding.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const TEAM = { event: null, sections: [{ key: 'CORE_TEAM', label: 'Core Team', labelHi: 'कोर टीम', heading: 'Core Team', headingHi: 'कोर टीम', isCoreTeam: true, members: [] }] };
const NOW = { year: 2026, month: 12 };
const payment = (o = {}) => ({
  id: 'p-1',
  reference: 'NPSF-AAAA000001',
  kind: 'PAYMENT',
  memberName: 'Ram Patidar',
  membershipId: 'NPSI-MEM-000001',
  familyId: 'NPSI-FAM-000001',
  memberMobile: '9876500001',
  memberEmail: 'ram@example.com',
  amount: 500,
  currency: 'INR',
  periodYear: 2026,
  periodMonth: 12,
  gateway: 'SIMULATED',
  gatewayOrderId: 'order_sim_1',
  gatewayPaymentId: null,
  gatewayRefundId: null,
  paymentMethod: null,
  paymentStatus: 'CREATED',
  approvalStatus: 'PENDING',
  refundedAmount: 0,
  failureReason: null,
  rejectionReason: null,
  adminRemarks: null,
  reviewedAt: null,
  paidAt: null,
  createdAt: '2026-12-08T05:00:00.000Z',
  updatedAt: '2026-12-08T05:00:00.000Z',
  receiptAvailable: false,
  ...o,
});
const overview = (o = {}) => ({
  eligible: true,
  reason: null,
  enabled: true,
  amounts: [500, 1000],
  purpose: 'NPSI monthly contribution',
  gateway: { name: 'SIMULATED', keyId: null, testMode: true, webhookConfigured: false },
  member: { name: 'Ram Patidar', membershipId: 'NPSI-MEM-000001', familyId: 'NPSI-FAM-000001', mobile: '9876500001', email: 'ram@example.com' },
  currentPeriod: NOW,
  year: 2026,
  months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, state: i === 10 ? 'APPROVED' : 'NOT_PAID', amount: i === 10 ? 1000 : null, payable: i !== 10 })),
  payments: [],
  ...o,
});
const order = (amount, gateway = 'SIMULATED') => ({
  payment: payment({ amount, gateway }),
  checkout: {
    gateway,
    keyId: gateway === 'RAZORPAY' ? 'rzp_test_abc' : null,
    testMode: true,
    orderId: 'order_sim_1',
    amountPaise: amount * 100,
    currency: 'INR',
    name: 'NPS Indore',
    description: 'NPSI Funding — December 2026',
    prefill: { name: 'Ram Patidar', email: 'ram@example.com', contact: '+919876500001' },
    notes: { reference: 'NPSF-AAAA000001' },
  },
});

test('/core-team → Monthly Funding: a visitor is asked to log in', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN, 'GET /event-members/teams': TEAM });
  await page.goto('/core-team');
  const section = page.locator('#monthly-funding');
  await expect(section.getByRole('heading', { name: 'Monthly Funding' })).toBeVisible();
  await expect(section.getByRole('link', { name: 'Log in to contribute' })).toHaveAttribute('href', `/login?returnTo=${encodeURIComponent('/core-team#monthly-funding')}`);
  await expect(section.getByRole('button', { name: /Pay ₹/ })).toHaveCount(0);
});

test('/core-team: a member who is not in the Core Team sees why they cannot pay', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /event-members/teams': TEAM, 'GET /npsi-funding/me': overview({ eligible: false, reason: 'x', member: null }) });
  await page.goto('/core-team');
  await expect(page.getByTestId('funding-not-eligible')).toHaveText('NPSI Funding is for NPSI Core Team members.');
  await expect(page.getByRole('button', { name: /Pay ₹/ })).toHaveCount(0);
});

test('/core-team: a Core Team member pays ₹500 (test gateway); the server verifies it; the confirmation shows', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /event-members/teams': TEAM,
    'GET /npsi-funding/me': overview(),
    'POST /npsi-funding/orders': order(500),
    'POST /npsi-funding/orders/p-1/simulated-payments': { gatewayPaymentId: 'pay_sim_1', gatewaySignature: 'a'.repeat(64) },
    'POST /npsi-funding/orders/p-1/verifications': payment({ paymentStatus: 'PAID', gatewayPaymentId: 'pay_sim_1', paidAt: '2026-12-08T05:01:00.000Z' }),
  });
  await page.goto('/core-team');
  const section = page.locator('#monthly-funding');
  await expect(section.getByText('NPSI-MEM-000001')).toBeVisible();
  await expect(section.getByText('NPSI-FAM-000001')).toBeVisible();
  await expect(section.getByText('Test mode: no real money is collected.')).toBeVisible();
  await expect(page.locator('#funding-month')).toHaveValue('12');
  await expect(section.getByRole('button', { name: 'Pay ₹1,000' })).toBeVisible();
  await section.getByRole('button', { name: 'Pay ₹500' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Simulate a payment of ₹500?');
  await dialog.getByRole('button', { name: 'Pay (test)' }).click();
  await expect(page.getByTestId('funding-success')).toContainText('Your ₹500 contribution for December 2026 is received (NPSF-AAAA000001)');
  const sent = calls.find((call) => call.key === 'POST /npsi-funding/orders').body;
  expect(sent).toMatchObject({ amount: 500, year: 2026, month: 12 });
  expect(sent.idempotencyKey).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  expect(Object.keys(sent).sort()).toEqual(['amount', 'idempotencyKey', 'month', 'year']); // never a member or family id
  expect(calls.find((call) => call.key === 'POST /npsi-funding/orders/p-1/verifications').body).toEqual({ gatewayPaymentId: 'pay_sim_1', gatewaySignature: 'a'.repeat(64) });
});

test('a failed or closed checkout closes the order and says so; the member can try again', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /event-members/teams': TEAM,
    'GET /npsi-funding/me': overview(),
    'POST /npsi-funding/orders': order(1000),
    'POST /npsi-funding/orders/p-1/failures': payment({ paymentStatus: 'FAILED' }),
  });
  await page.goto('/core-team');
  await page.getByRole('button', { name: 'Pay ₹1,000' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fail (test)' }).click();
  await expect(page.locator('#monthly-funding').getByRole('alert')).toHaveText('The payment was not completed. You can try again.');
  expect(calls.find((call) => call.key === 'POST /npsi-funding/orders/p-1/failures').body.reason).toBe('Test payment failed.');
  await expect(page.getByRole('button', { name: 'Pay ₹1,000' })).toBeEnabled();
});

test('Razorpay Checkout: its signed answer is sent to the server for verification', async ({ page }) => {
  await lang(page, 'en');
  // A stand-in for checkout.js: answers like Razorpay after a successful payment.
  await page.addInitScript(() => {
    window.Razorpay = function Razorpay(options) {
      this.on = () => {};
      this.open = () => {
        window.__razorpayOptions = { key: options.key, order_id: options.order_id, amount: options.amount, currency: options.currency };
        setTimeout(() => options.handler({ razorpay_payment_id: 'pay_live_1', razorpay_order_id: options.order_id, razorpay_signature: 'b'.repeat(64) }), 50);
      };
    };
  });
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /event-members/teams': TEAM,
    'GET /npsi-funding/me': overview({ gateway: { name: 'RAZORPAY', keyId: 'rzp_test_abc', testMode: true, webhookConfigured: true } }),
    'POST /npsi-funding/orders': order(1000, 'RAZORPAY'),
    'POST /npsi-funding/orders/p-1/verifications': payment({ amount: 1000, paymentStatus: 'PAID', gatewayPaymentId: 'pay_live_1' }),
  });
  await page.goto('/core-team');
  await page.getByRole('button', { name: 'Pay ₹1,000' }).click();
  await expect(page.getByTestId('funding-success')).toContainText('₹1,000');
  expect(await page.evaluate(() => window.__razorpayOptions)).toEqual({ key: 'rzp_test_abc', order_id: 'order_sim_1', amount: 100000, currency: 'INR' });
  expect(calls.find((call) => call.key === 'POST /npsi-funding/orders/p-1/verifications').body).toEqual({ gatewayPaymentId: 'pay_live_1', gatewaySignature: 'b'.repeat(64) });
});

test('My NPSI Funding: the year\'s months, the history and an approved payment\'s receipt', async ({ page }) => {
  await lang(page, 'en');
  const approved = payment({ id: 'p-9', reference: 'NPSF-APPROVED01', amount: 1000, periodMonth: 11, paymentStatus: 'PAID', approvalStatus: 'APPROVED', receiptAvailable: true, gatewayPaymentId: 'pay_9', paidAt: '2026-11-05T05:00:00.000Z' });
  const rejected = payment({ id: 'p-8', reference: 'NPSF-REJECTED01', periodMonth: 10, paymentStatus: 'PAID', approvalStatus: 'REJECTED', rejectionReason: 'Paid twice' });
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /npsi-funding/me': overview({ payments: [approved, rejected] }) });
  await page.route('**/api/v1/npsi-funding/payments/p-9/receipt', (route) =>
    route.fulfill({ status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="NPSI-Funding-Receipt-NPSF-APPROVED01.pdf"' }, body: '%PDF-1.4 test' }),
  );
  await page.goto('/portal/npsi-funding');
  await expect(page.getByRole('heading', { level: 1, name: 'My NPSI Funding' })).toBeVisible();
  await expect(page.getByTestId('funding-month')).toHaveCount(12);
  await expect(page.getByTestId('funding-month').nth(10)).toContainText('Approved · ₹1,000');
  const rows = page.getByTestId('funding-history-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Reason: Paid twice');
  const download = page.waitForEvent('download');
  await rows.nth(0).getByRole('button', { name: 'Receipt' }).click();
  expect((await download).suggestedFilename()).toBe('NPSI-Funding-Receipt-NPSF-APPROVED01.pdf');
  await expect(rows.nth(1).getByRole('button', { name: 'Receipt' })).toHaveCount(0);
});

test('Hindi: the Core Team section and pay buttons', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /event-members/teams': TEAM, 'GET /npsi-funding/me': overview() });
  await page.goto('/core-team');
  await expect(page.getByRole('heading', { name: 'मासिक फंडिंग' })).toBeVisible();
  await expect(page.getByRole('button', { name: '₹500 भुगतान करें' })).toBeVisible();
  await expect(page.getByRole('button', { name: '₹1,000 भुगतान करें' })).toBeVisible();
});

test('phone (390px): the two pay buttons stack and fit the screen', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /event-members/teams': TEAM, 'GET /npsi-funding/me': overview() });
  await page.goto('/core-team');
  const [a, b] = await Promise.all(['Pay ₹500', 'Pay ₹1,000'].map((name) => page.getByRole('button', { name }).boundingBox()));
  expect(b.y).toBeGreaterThan(a.y);
  expect(a.x + a.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// ---- Super admin --------------------------------------------------------------------------------------------------

const DASHBOARD = {
  year: 2026,
  currentPeriod: NOW,
  total: { approvedCount: 3, approvedAmount: 2500, pendingCount: 1, pendingAmount: 500, rejectedCount: 1, rejectedAmount: 1000, failedCount: 0, refundedAmount: 0, netAmount: 2500, byAmount: { 500: { count: 1, amount: 500 }, 1000: { count: 2, amount: 2000 } } },
  months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, approvedCount: 0, approvedAmount: i === 11 ? 2500 : 0, pendingCount: 0, pendingAmount: 0, rejectedCount: 0, rejectedAmount: 0, failedCount: 0, refundedAmount: 0, netAmount: 0, byAmount: {} })),
  thisMonth: { month: 12, approvedCount: 3, approvedAmount: 2500, pendingCount: 1, pendingAmount: 500, rejectedCount: 0, rejectedAmount: 0, failedCount: 0, refundedAmount: 0, netAmount: 2500, byAmount: {} },
  pendingVerification: { count: 1, amount: 500 },
  recent: [],
  settings: { gateway: { name: 'SIMULATED', testMode: true } },
};

test('admin: NPSI Funding in the sidebar; the dashboard shows collections and pending verification', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /npsi-funding/admin/dashboard': DASHBOARD });
  await page.goto('/admin/npsi-funding');
  await expect(page.getByRole('heading', { level: 1, name: 'NPSI Funding' })).toBeVisible();
  const tabs = page.getByTestId('funding-tabs');
  for (const name of ['Dashboard', 'All Contributions', 'Pending Verification', 'Approved Payments', 'Rejected Payments', 'Monthly Reports', 'Funding Settings', 'Audit Log'])
    await expect(tabs.getByRole('link', { name })).toBeVisible();
  const cards = page.getByTestId('funding-cards');
  await expect(cards).toContainText('Approved collections');
  await expect(cards).toContainText('₹2,500');
  await expect(page.getByRole('link', { name: 'Open pending verification (1)' })).toHaveAttribute('href', '/admin/npsi-funding/pending');
});

test('admin: pending verification — approve one; rejecting needs a reason, which is sent', async ({ page }) => {
  await lang(page, 'en');
  const paid = (id, name) => payment({ id, memberName: name, paymentStatus: 'PAID', gatewayPaymentId: `pay_${id}`, paidAt: '2026-12-08T05:01:00.000Z' });
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /npsi-funding/admin/payments': { rows: [paid('p-1', 'Ram Patidar'), paid('p-2', 'Shyam Patidar')], total: 2, page: 1, pageSize: 25, totalAmount: 1000, totalRefunded: 0 },
    'POST /npsi-funding/admin/payments/p-1/reviews': payment({ approvalStatus: 'APPROVED' }),
    'POST /npsi-funding/admin/payments/p-2/reviews': payment({ id: 'p-2', approvalStatus: 'REJECTED' }),
  });
  await page.goto('/admin/npsi-funding/pending');
  const rows = page.getByTestId('funding-row');
  await expect(rows).toHaveCount(2);
  expect(calls.find((call) => call.key === 'GET /npsi-funding/admin/payments').query).toContain('approval=PENDING&payment=PAID');
  await expect(rows.nth(0)).toContainText('pay_p-1');
  await rows.nth(0).getByRole('button', { name: 'Approve' }).click();
  await expect.poll(() => calls.find((call) => call.key === 'POST /npsi-funding/admin/payments/p-1/reviews')?.body).toEqual({ decision: 'APPROVED', lang: 'en' });
  await rows.nth(1).getByRole('button', { name: 'Reject' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Reject payment' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter the reason for rejecting this payment.');
  await dialog.getByLabel(/Reason for rejection/).fill('Amount paid for the wrong month');
  await dialog.getByRole('button', { name: 'Reject payment' }).click();
  await expect.poll(() => calls.find((call) => call.key === 'POST /npsi-funding/admin/payments/p-2/reviews')?.body).toEqual({ decision: 'REJECTED', reason: 'Amount paid for the wrong month', lang: 'en' });
});

test('admin: all contributions — search, filters and sorting go to the server; the payment dialog shows the audit log', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /npsi-funding/admin/payments': { rows: [payment({ paymentStatus: 'PAID', approvalStatus: 'APPROVED', receiptAvailable: true })], total: 1, page: 1, pageSize: 25, totalAmount: 500, totalRefunded: 0 },
    'GET /npsi-funding/admin/payments/p-1': {
      payment: payment({ paymentStatus: 'PAID', approvalStatus: 'APPROVED', receiptAvailable: true }),
      adjustments: [],
      auditLogs: [{ id: 'l1', action: 'APPROVED', actorType: 'ADMIN', fromStatus: 'PAID/PENDING', toStatus: 'PAID/APPROVED', remarks: null, createdAt: '2026-12-08T06:00:00.000Z' }],
      memberHistory: [],
    },
    'POST /npsi-funding/admin/payments/p-1/adjustments': { status: 201, body: { payment: payment(), adjustment: null } },
  });
  await page.goto('/admin/npsi-funding/all');
  await page.getByPlaceholder(/Search name, mobile/).fill('Ram');
  await page.getByLabel('Amount').selectOption('1000');
  await page.getByRole('button', { name: 'Amount', exact: true }).click();
  await expect.poll(() => calls.filter((call) => call.key === 'GET /npsi-funding/admin/payments').at(-1)?.query).toMatch(/q=Ram.*amount=1000.*sort=amount&direction=desc/);
  await page.getByTestId('funding-row').getByRole('button', { name: 'View' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('funding-audit')).toContainText('APPROVED · ADMIN · PAID/PENDING → PAID/APPROVED');
  await dialog.getByLabel('Reason').fill('Member asked for a refund');
  await dialog.getByLabel(/^Amount \(₹/).fill('200');
  await dialog.getByRole('button', { name: 'Record' }).click();
  await expect.poll(() => calls.find((call) => call.key === 'POST /npsi-funding/admin/payments/p-1/adjustments')?.body).toEqual({ type: 'REFUND', reason: 'Member asked for a refund', amount: 200 });
});

test('admin: reports (month by month, member-wise) and the PDF; settings are saved', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /npsi-funding/admin/reports': {
      year: 2026,
      months: DASHBOARD.months,
      total: DASHBOARD.total,
      members: [{ userId: 'u-member', name: 'Ram Patidar', membershipId: 'NPSI-MEM-000001', familyId: 'NPSI-FAM-000001', mobile: '9876500001', months: [...Array(11).fill('NOT_PAID'), 'APPROVED'], approvedMonths: 1, total: 500 }],
    },
    'GET /npsi-funding/admin/settings': { enabled: true, amounts: [500, 1000], eligibility: 'CORE_TEAM', purpose: 'NPSI monthly contribution', receiptNote: 'Thank you', gateway: { name: 'SIMULATED', keyId: null, testMode: true, webhookConfigured: false } },
    'PUT /npsi-funding/admin/settings': { enabled: true, amounts: [1000], eligibility: 'CORE_TEAM', purpose: 'NPSI monthly contribution', receiptNote: 'Thank you', gateway: {} },
  });
  await page.route('**/api/v1/npsi-funding/admin/reports/pdf**', (route) =>
    route.fulfill({ status: 200, headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="NPSI-Funding-Report-2026.pdf"' }, body: '%PDF-1.4' }),
  );
  await page.goto('/admin/npsi-funding/reports');
  await expect(page.getByTestId('funding-report-months').locator('tbody tr')).toHaveCount(13);
  await expect(page.getByTestId('funding-report-members')).toContainText('Ram Patidar');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF report' }).click();
  expect((await download).suggestedFilename()).toBe('NPSI-Funding-Report-2026.pdf');
  await page.getByTestId('funding-tabs').getByRole('link', { name: 'Funding Settings' }).click();
  await expect(page.getByTestId('funding-gateway')).toHaveText('Simulated (development / test server, no money).');
  await page.getByLabel('₹500').uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect.poll(() => calls.find((call) => call.key === 'PUT /npsi-funding/admin/settings')?.body).toMatchObject({ amounts: [1000], eligibility: 'CORE_TEAM', enabled: true });
  await expect(page.getByRole('status')).toHaveText('Saved.');
});

test('a member cannot open Admin → NPSI Funding', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': MEMBER });
  await page.goto('/admin/npsi-funding/pending');
  await expect(page.getByRole('heading', { level: 1, name: 'NPSI Funding' })).toHaveCount(0);
});
