import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HandCoins, LogIn } from 'lucide-react';
import FundingPayPanel from '@/components/funding/FundingPayPanel';
import { FundingHistory } from '@/components/funding/FundingHistory';
import { fundingApi } from '@/api/npsiFundingApi';
import { useAuth } from '@/lib/AuthContext';
import { fundingCopy, fundingError } from '@/lib/funding-copy';
import { useLang } from '@/lib/i18n';

// /core-team → Monthly Funding: Core Team members pay ₹500 or ₹1,000 here; others see why they can't. The history and
// receipts are also under My NPSI Funding in the member portal.
export default function CoreTeamFunding() {
  const { lang } = useLang();
  const t = fundingCopy[lang] || fundingCopy.en;
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => fundingApi.me().then(setOverview).catch((cause) => setError(fundingError(lang, cause))), [lang]);
  useEffect(() => { if (isAuthenticated) load(); }, [isAuthenticated, load]);

  return (
    <section id="monthly-funding" aria-labelledby="monthly-funding-title" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
      <div className="premium-card space-y-4 p-5 sm:p-8">
        <div>
          <h2 id="monthly-funding-title" className="flex items-center gap-2 font-display text-2xl font-semibold text-maroon"><HandCoins className="h-6 w-6 text-gold-dark" aria-hidden="true" />{t.sectionTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.sectionSub}</p>
        </div>
        {!isLoadingAuth && !isAuthenticated && (
          <div className="space-y-2">
            <Link to={`/login?returnTo=${encodeURIComponent('/core-team#monthly-funding')}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-maroon px-5 text-sm font-bold text-cream">
              <LogIn className="h-4 w-4" aria-hidden="true" />{t.loginToPay}
            </Link>
            <p className="text-xs text-muted-foreground">{t.loginNote}</p>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {overview && <FundingPayPanel overview={overview} onPaid={() => load()} />}
        {overview?.eligible && overview.payments.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">{t.historyTitle}</h3>
              <Link to="/portal/npsi-funding" className="text-sm font-semibold text-maroon underline-offset-4 hover:underline">{t.myTitle}</Link>
            </div>
            <FundingHistory payments={overview.payments.slice(0, 5)} onError={(cause) => setError(fundingError(lang, cause))} />
          </div>
        )}
      </div>
    </section>
  );
}
