import { Download } from 'lucide-react';
import { fundingApi } from '@/api/npsiFundingApi';
import { dateTime, fundingCopy, monthLabel, rupees } from '@/lib/funding-copy';
import { useLang } from '@/lib/i18n';

const STATE_STYLE = {
  APPROVED: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  PENDING: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  REJECTED: 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
  REFUNDED: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
  NOT_PAID: 'border-border bg-muted/40 text-muted-foreground',
};

// The year's months (approved / awaiting approval / rejected / refunded / not paid).
export function FundingMonths({ overview }) {
  const { lang } = useLang();
  const t = fundingCopy[lang] || fundingCopy.en;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-label={t.monthsTitle(overview.year)}>
      {overview.months.map((row) => (
        <li key={row.month} data-testid="funding-month" className={`rounded-xl border p-3 text-sm ${STATE_STYLE[row.state] || STATE_STYLE.NOT_PAID}`}>
          <span className="block font-semibold">{monthLabel(row.month, null, lang)}</span>
          <span className="block text-xs">{t.states[row.state] || row.state}{row.amount ? ` · ${rupees(row.amount)}` : ''}</span>
        </li>
      ))}
    </ul>
  );
}

// The member's payments (and refunds) with receipts for approved ones.
export function FundingHistory({ payments, onError }) {
  const { lang } = useLang();
  const t = fundingCopy[lang] || fundingCopy.en;
  if (!payments?.length) return <p className="text-sm text-muted-foreground">{t.noHistory}</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-gold/30 bg-card">
      <table className="w-full min-w-[720px] text-left text-sm" aria-label={t.historyTitle}>
        <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-3">{t.thRef}</th>
            <th className="px-4 py-3">{t.thMonth}</th>
            <th className="px-4 py-3 text-right">{t.thAmount}</th>
            <th className="px-4 py-3">{t.thPayment}</th>
            <th className="px-4 py-3">{t.thApproval}</th>
            <th className="px-4 py-3">{t.thDate}</th>
            <th className="px-4 py-3">{t.thReceipt}</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((row) => (
            <tr key={row.id} data-testid="funding-history-row" className="border-b border-border last:border-0">
              <td className="px-4 py-3 font-mono text-xs">{row.reference}{row.kind !== 'PAYMENT' && <span className="ml-1 rounded bg-muted px-1.5 py-0.5 font-sans">{t.kinds[row.kind]}</span>}</td>
              <td className="px-4 py-3">{monthLabel(row.periodMonth, row.periodYear, lang)}</td>
              <td className={`px-4 py-3 text-right font-semibold tabular-nums ${row.amount < 0 ? 'text-sky-700' : ''}`}>{row.amount < 0 ? `−${rupees(-row.amount)}` : rupees(row.amount)}</td>
              <td className="px-4 py-3">{t.paymentStatus[row.paymentStatus] || row.paymentStatus}</td>
              <td className="px-4 py-3">
                {t.approvalStatus[row.approvalStatus] || row.approvalStatus}
                {row.rejectionReason && <span className="block text-xs text-muted-foreground">{t.reason}: {row.rejectionReason}</span>}
              </td>
              <td className="px-4 py-3 text-xs text-muted-foreground">{dateTime(row.paidAt || row.createdAt, lang)}</td>
              <td className="px-4 py-3">
                {row.receiptAvailable ? (
                  <button type="button" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold hover:bg-muted" onClick={() => fundingApi.receipt(row.id, row.reference).catch(onError)}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />{t.receipt}
                  </button>
                ) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
