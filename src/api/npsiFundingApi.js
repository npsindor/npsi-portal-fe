import { API } from './endpoints';
import { API_BASE_URL } from './apiBaseUrl';
import { apiFetch } from '@/api/base44Client';

// NPSI Funding (monthly Core Team contribution): this portal's own REST API. The member, member id and family id
// always come from the login on the server; the client only says the amount and the month.
const request = async (path, options = {}) => {
  const response = await apiFetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `FUNDING_HTTP_${response.status}`), { status: response.status });
  }
  return response.status === 204 ? null : response.json();
};
// A PDF (receipt / report) fetched with the session cookie and saved as a file.
const download = async (path, fallbackName) => {
  const response = await apiFetch(`${API_BASE_URL}${path}`, { credentials: 'include' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || `FUNDING_HTTP_${response.status}`), { status: response.status });
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const query = (values = {}) => {
  const text = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== '' && value !== undefined && value !== null && value !== 'ALL')).toString();
  return text ? `?${text}` : '';
};
const json = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });
const base = () => API.npsiFunding;
const id = (value) => encodeURIComponent(value);

export const fundingApi = {
  me: (year) => request(`${base()}/me${query({ year })}`),
  createOrder: (body) => request(`${base()}/orders`, json('POST', body)),
  verify: (paymentId, body) => request(`${base()}/orders/${id(paymentId)}/verifications`, json('POST', body)),
  fail: (paymentId, body) => request(`${base()}/orders/${id(paymentId)}/failures`, json('POST', body)),
  simulated: (paymentId) => request(`${base()}/orders/${id(paymentId)}/simulated-payments`, json('POST')),
  receipt: (paymentId, reference) => download(`${base()}/payments/${id(paymentId)}/receipt`, `NPSI-Funding-Receipt-${reference || paymentId}.pdf`),
  admin: {
    dashboard: (year) => request(`${base()}/admin/dashboard${query({ year })}`),
    payments: (filters) => request(`${base()}/admin/payments${query(filters)}`),
    payment: (paymentId) => request(`${base()}/admin/payments/${id(paymentId)}`),
    review: (paymentId, body) => request(`${base()}/admin/payments/${id(paymentId)}/reviews`, json('POST', body)),
    adjust: (paymentId, body) => request(`${base()}/admin/payments/${id(paymentId)}/adjustments`, json('POST', body)),
    reconcile: (paymentId, gatewayPaymentId) => request(`${base()}/admin/payments/${id(paymentId)}/reconciliations`, json('POST', { gatewayPaymentId })),
    receipt: (paymentId, reference) => download(`${base()}/admin/payments/${id(paymentId)}/receipt`, `NPSI-Funding-Receipt-${reference || paymentId}.pdf`),
    report: (year) => request(`${base()}/admin/reports${query({ year })}`),
    reportPdf: (year) => download(`${base()}/admin/reports/pdf${query({ year })}`, `NPSI-Funding-Report-${year}.pdf`),
    audit: (filters) => request(`${base()}/admin/audit-logs${query(filters)}`),
    settings: () => request(`${base()}/admin/settings`),
    saveSettings: (body) => request(`${base()}/admin/settings`, json('PUT', body)),
  },
};
