import { useCallback, useEffect, useState } from 'react';
import { HandCoins, Loader2 } from 'lucide-react';
import FundingPayPanel from '@/components/funding/FundingPayPanel';
import { FundingHistory, FundingMonths } from '@/components/funding/FundingHistory';
import { fundingApi } from '@/api/npsiFundingApi';
import { fundingCopy, fundingError } from '@/lib/funding-copy';
import { useLang } from '@/lib/i18n';

// Member portal → My NPSI Funding: pay this month (or a missed one), the year's months, history and receipts.
export default function MyNpsiFunding() {
  const { lang } = useLang();
  const t = fundingCopy[lang] || fundingCopy.en;
  const [year, setYear] = useState(null);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => fundingApi.me(year ?? undefined).then(setOverview).catch((cause) => setError(fundingError(lang, cause))), [year, lang]);
  useEffect(() => { load(); }, [load]);

  if (!overview) return <div className="flex justify-center py-16">{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <Loader2 className="h-6 w-6 animate-spin text-maroon" />}</div>;
  const years = [overview.currentPeriod.year, overview.currentPeriod.year - 1];
  return (
    <div className="space-y-8">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-maroon"><HandCoins className="h-7 w-7 text-gold-dark" aria-hidden="true" />{t.myTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.mySub}</p>
      </header>
      <section className="premium-card space-y-4 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">{t.sectionTitle}</h2>
        <FundingPayPanel key={`${overview.year}`} overview={overview} onPaid={() => load()} />
      </section>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">{t.monthsTitle(overview.year)}</h2>
          <label className="text-sm">
            <span className="sr-only">{t.year}</span>
            <select aria-label={t.year} className="h-10 rounded-xl border border-border bg-card px-3" value={overview.year} onChange={(event) => setYear(Number(event.target.value))}>
              {years.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <FundingMonths overview={overview} />
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">{t.historyTitle}</h2>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <FundingHistory payments={overview.payments} onError={(cause) => setError(fundingError(lang, cause))} />
      </section>
    </div>
  );
}
