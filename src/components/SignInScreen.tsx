import { ArrowRight, CheckCircle2, FileSpreadsheet, Layers, Scale } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function SignInScreen() {
  const { signInWithGoogle, signingIn, authError, clearAuthError } = useAuth();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="glass-header sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Hisab
          </span>
          <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
            <a href="#precision" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Exact paise
            </a>
            <a href="#splits" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Split modes
            </a>
            <a href="#settlements" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Settlements
            </a>
          </nav>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="px-4 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-slate-900 text-sm font-medium hover:bg-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            <div className="lg:col-span-6">
              <p className="text-sm font-medium text-slate-500">
                Shared expenses · Indian Rupees (₹)
              </p>
              <h1
                className="mt-4 text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                Shared bills, settled to the last paisa.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Track rent, groceries, utilities, and trips with your flatmates. Every rupee is stored as exact integer paise so splits never drift and settlements stay minimal.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="mt-6 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A] flex items-start justify-between gap-3"
                >
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-xs font-medium underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors shadow-[0_8px_20px_-8px_rgba(15,23,42,0.45)] whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#ffffff"
                      d="M21.805 10.023H12v3.955h5.617c-.242 1.29-.97 2.383-2.066 3.117v2.586h3.34c1.957-1.802 3.086-4.457 3.086-7.613 0-.695-.062-1.367-.172-2.045z"
                      opacity="0.92"
                    />
                    <path
                      fill="#ffffff"
                      d="M12 22c2.785 0 5.125-.922 6.832-2.496l-3.34-2.586c-.922.617-2.102.984-3.492.984-2.684 0-4.961-1.813-5.773-4.25H2.773v2.672C4.477 19.707 7.977 22 12 22z"
                      opacity="0.82"
                    />
                    <path
                      fill="#ffffff"
                      d="M6.227 13.652A5.99 5.99 0 0 1 5.914 12c0-.574.113-1.133.313-1.652V7.676H2.773A9.985 9.985 0 0 0 2 12c0 1.61.387 3.133 1.073 4.324l3.154-2.672z"
                      opacity="0.72"
                    />
                    <path
                      fill="#ffffff"
                      d="M12 6.098c1.516 0 2.875.52 3.949 1.547l2.961-2.961C17.117 3.012 14.781 2 12 2 7.977 2 4.477 4.293 2.773 7.676l3.454 2.672C7.039 7.91 9.316 6.098 12 6.098z"
                      opacity="0.96"
                    />
                  </svg>
                  <span>{signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
              <p className="mt-4 text-xs text-slate-500 max-w-md leading-relaxed">
                Sign in with a verified Google account to create groups, invite flatmates by code, and sync expenses in real time.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
                <div id="precision" className="scroll-mt-24 pb-6 border-b border-slate-900/[0.06]">
                  <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                    <Scale className="w-4 h-4 text-[#047857] shrink-0" />
                    <span>Integer paise arithmetic</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Every amount is stored as whole paise (₹1.00 = 100 paise). Odd splits distribute leftover paise deterministically so ledgers balance.
                  </p>
                </div>

                <div id="splits" className="scroll-mt-24 pb-6 border-b border-slate-900/[0.06]">
                  <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                    <Layers className="w-4 h-4 text-slate-700 shrink-0" />
                    <span>Four live split modes</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Switch between equal, exact rupee amounts, percentages validated to 100%, and weighted shares with live split previews.
                  </p>
                </div>

                <div id="settlements" className="scroll-mt-24 pb-6 border-b border-slate-900/[0.06]">
                  <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#B84438] shrink-0" />
                    <span>Minimum-transfer settlements</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    See the fewest possible repayments needed to clear a group. Record partial or full UPI, bank, cash, or card settlements anytime.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
                    <FileSpreadsheet className="w-4 h-4 text-slate-700 shrink-0" />
                    <span>Activity log & CSV export</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Every group keeps a chronological history of edits and repayments, with one-click CSV ledger export for your records.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
