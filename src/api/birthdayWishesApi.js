import { API } from './endpoints';
import { API_BASE_URL } from './apiBaseUrl';
import { apiFetch } from '@/api/base44Client';
import { getRecaptchaToken } from '@/lib/recaptcha';

// Birthday wishes: anyone sends one from a home page birthday card (logged in: under the account's name; public
// visitor: the typed name + reCAPTCHA); the family reads its wishes in the portal; the super admin moderates them.
const call = async (path, { method = 'GET', body } = {}) => {
  const response = await apiFetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { status: response.status });
  return data;
};

// A new id for one press of "Submit Wish": the same id on a retry or double click returns the same saved wish.
export const newRequestId = () =>
  globalThis.crypto?.randomUUID?.() ||
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

const query = (params) => {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '');
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

export const birthdayWishesApi = {
  send: async ({ recipientMemberId, occasion = 'BIRTHDAY', senderName, message, clientRequestId, loggedIn }) =>
    call(API.birthdayWishes, {
      method: 'POST',
      body: {
        recipientMemberId,
        occasion,
        message,
        clientRequestId,
        ...(loggedIn ? {} : { senderName, recaptchaToken: await getRecaptchaToken('birthday_wish').catch(() => undefined) }),
      },
    }),
  mine: () => call(API.myBirthdayWishes),
  // Super admin.
  list: async (filters = {}) => {
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const page = await call(`${API.birthdayWishes}${query({ order: '-createdAt', limit: 500, offset, ...filters })}`);
      rows.push(...page);
      if (page.length < 500) return rows;
    }
  },
  moderate: (id, moderationStatus, moderationNote) => call(`${API.birthdayWishes}/${encodeURIComponent(id)}`, { method: 'PATCH', body: { moderationStatus, moderationNote } }),
  remove: (id) => call(`${API.birthdayWishes}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

// Server messages in Hindi (English is shown as sent).
const HI = {
  'Birthday wishes can be sent only on the day of the birthday shown on the home page.': 'शुभकामना केवल होम पेज पर दिखाए गए जन्मदिन के दिन ही भेजी जा सकती है।',
  'Please enter your name.': 'कृपया अपना नाम लिखें।',
  'Anniversary wishes can be sent only on the day of the anniversary shown on the home page.': 'शुभकामना केवल होम पेज पर दिखाई गई वर्षगांठ के दिन ही भेजी जा सकती है।',
  'Please write your message.': 'कृपया अपना शुभकामना संदेश लिखें।',
  'You have already sent wishes to this person today. Thank you!': 'आप आज इन्हें पहले ही शुभकामनाएँ भेज चुके हैं। धन्यवाद!',
  'This request was already used for another wish. Please try again.': 'कृपया फिर से कोशिश करें।',
  'reCAPTCHA verification failed. Please try again.': 'सुरक्षा जाँच (reCAPTCHA) विफल रही। कृपया फिर से कोशिश करें।',
  'Too many requests, please try again later.': 'बहुत अधिक प्रयास हुए। कृपया थोड़ी देर बाद फिर कोशिश करें।',
};
export const wishError = (error, lang) => {
  const text = String(error?.message || '');
  if (/<|>|cannot contain/.test(text)) return lang === 'hi' ? 'संदेश में < या > चिह्न नहीं हो सकते।' : 'The message cannot contain < or > characters.';
  if (/Failed to fetch|NetworkError|Load failed|Could not reach/i.test(text))
    return lang === 'hi' ? 'सर्वर से संपर्क नहीं हो सका। कृपया फिर कोशिश करें।' : 'Could not reach the server. Please try again.';
  return lang === 'hi' ? HI[text] || 'शुभकामना नहीं भेजी जा सकी। कृपया फिर कोशिश करें।' : text || 'The wish could not be sent. Please try again.';
};
