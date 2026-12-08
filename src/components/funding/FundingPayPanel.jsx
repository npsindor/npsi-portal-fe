import { useMemo, useState } from 'react';
import { CheckCircle2, IndianRupee, Loader2, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { fundingApi } from '@/api/npsiFundingApi';
import { openRazorpay } from '@/lib/razorpay';
import { fundingCopy, fundingError, monthLabel, rupees } from '@/lib/funding-copy';
import { useLang } from '@/lib/i18n';

const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

// Pay ₹500 / Pay ₹1,000 for a month. The server creates the order (member, member id and family id from the login),
// Razorpay Checkout takes the payment, and the server verifies it before it counts. On a development / test server
// without Razorpay keys a "Test payment" dialog stands in for Checkout.
export default function FundingPayPanel({ overview, onPaid }) {
  const { lang } = useLang();
  const t = fundingCopy[lang] || fundingCopy.en;
  const payable = useMemo(() => (overview?.months || []).filter((month) => month.payable), [overview]);
  const current = overview?.currentPeriod;
  const defaultMonth =
    payable.find((month) => overview.year === current?.year && month.month === current?.month)?.month ?? payable[payable.length - 1]?.month ?? '';
  const [month, setMonth] = useState(defaultMonth);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [simulated, setSimulated] = useState(null); // { order, resolve }
  const chosen = payable.some((row) => row.month === Number(month)) ? Number(month) : defaultMonth;
  const thisMonth = overview?.months?.find((row) => overview.year === current?.year && row.month === current?.month);

  const finish = async (order, answer) => {
    setBusy('verify');
    const payment = await fundingApi.verify(order.payment.id, answer);
    setDone(payment);
    onPaid?.(payment);
  };

  const pay = async (amount) => {
    setError('');
    setDone(null);
    setBusy(String(amount));
    let order = null;
    try {
      order = await fundingApi.createOrder({ amount, year: overview.year, month: chosen, idempotencyKey: newKey() });
      if (order.checkout.gateway === 'SIMULATED') {
        const answer = await new Promise((resolve, reject) => setSimulated({ order, resolve, reject }));
        await finish(order, answer);
      } else {
        setBusy('checkout');
        const answer = await openRazorpay(order.checkout);
        await finish(order, answer);
      }
    } catch (cause) {
      if (order && cause && !(cause instanceof Error)) {
        await fundingApi.fail(order.payment.id, { reason: cause.reason === 'DISMISSED' ? 'Payment window closed by the member.' : String(cause.reason).slice(0, 400), gatewayPaymentId: cause.gatewayPaymentId }).catch(() => {});
        setError(t.failed);
      } else setError(fundingError(lang, cause));
      onPaid?.(null);
    } finally {
      setBusy('');
      setSimulated(null);
    }
  };

  const simulate = async (success) => {
    const { order, resolve, reject } = simulated;
    setSimulated(null);
    if (!success) return reject({ reason: 'Test payment failed.' });
    try {
      resolve(await fundingApi.simulated(order.payment.id));
    } catch (cause) {
      reject(cause);
    }
  };

  if (!overview) return null;
  if (!overview.eligible) return <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground" data-testid="funding-not-eligible">{t.notEligible}</p>;
  if (!overview.enabled) return <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">{t.paused}</p>;
  if (!overview.gateway?.name) return <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">{t.noGateway}</p>;

  return (
    <div className="space-y-4" data-testid="funding-pay">
      {overview.member && (
        <dl className="grid gap-2 rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">{t.member}</dt><dd className="font-semibold">{overview.member.name}</dd></div>
          <div><dt className="text-xs text-muted-foreground">{t.memberId}</dt><dd className="font-mono">{overview.member.membershipId || '—'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">{t.familyId}</dt><dd className="font-mono">{overview.member.familyId || '—'}</dd></div>
        </dl>
      )}
      {thisMonth && ['APPROVED', 'PENDING'].includes(thisMonth.state) && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" data-testid="funding-month-paid">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {thisMonth.state === 'APPROVED' ? t.monthPaid : t.monthPending} — {monthLabel(current.month, current.year, lang)}
        </p>
      )}
      {payable.length > 0 && (
        <>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t.chooseMonth}</span>
            <select
              id="funding-month"
              className="h-11 w-full rounded-xl border border-border bg-card px-3 text-sm sm:w-64"
              value={chosen}
              onChange={(event) => setMonth(Number(event.target.value))}
              disabled={Boolean(busy)}
            >
              {payable.map((row) => (
                <option key={row.month} value={row.month}>{monthLabel(row.month, overview.year, lang)}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {overview.amounts.map((amount) => (
              <button
                key={amount}
                type="button"
                disabled={Boolean(busy)}
                onClick={() => pay(amount)}
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-maroon px-5 text-base font-bold text-cream shadow-sm transition hover:bg-maroon-dark disabled:opacity-60"
              >
                {busy === String(amount) ? <Loader2 className="h-5 w-5 animate-spin" /> : <IndianRupee className="h-5 w-5" aria-hidden="true" />}
                {t.pay(rupees(amount))}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t.payingFor(monthLabel(chosen, overview.year, lang))}</p>
        </>
      )}
      {overview.gateway.testMode && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />{t.testMode}</p>}
      {(busy === 'checkout' || busy === 'verify') && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{busy === 'verify' ? t.processing : t.opening}</p>
      )}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {done && (
        <div role="status" data-testid="funding-success" className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
          <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" aria-hidden="true" />{t.successTitle}</p>
          <p className="mt-1">{t.successText(rupees(done.amount), monthLabel(done.periodMonth, done.periodYear, lang), done.reference)}</p>
        </div>
      )}
      <Dialog open={Boolean(simulated)} onOpenChange={(open) => { if (!open && simulated) simulate(false); }}>
        <DialogContent className="max-w-sm">
          <DialogTitle>{t.simTitle}</DialogTitle>
          <DialogDescription>{simulated ? t.simText(rupees(simulated.order.payment.amount)) : ''}</DialogDescription>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="rounded-full border border-border px-4 py-2 text-sm font-semibold" onClick={() => simulate(false)}>{t.simFail}</button>
            <button type="button" className="rounded-full bg-maroon px-4 py-2 text-sm font-semibold text-cream" onClick={() => simulate(true)}>{t.simPay}</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
