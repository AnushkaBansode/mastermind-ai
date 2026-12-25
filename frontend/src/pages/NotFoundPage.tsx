import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { CelestialSkyOverlay } from '../components/common/CelestialDecor';

export function NotFoundPage() {
  const { t } = useLanguage();
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F5F3FF] px-4 py-12 dark:bg-[#0B1026]">
      <CelestialSkyOverlay />
      <div className="midnights-hero relative z-10 w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-300 bg-violet-100 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">
          404
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.errors.notFoundTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#D8DCEB]/80">
          {t.errors.notFoundSubtitle}
        </p>
        <Link
          to="/citizen/dashboard"
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#0B1026] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
        >
          {t.errors.backHomeBtn}
        </Link>
      </div>
    </div>
  );
}
