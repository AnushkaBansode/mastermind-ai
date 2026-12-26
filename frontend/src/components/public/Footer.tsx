import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';
import { BrandEmblem } from './BrandEmblem';

export function Footer() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language];

  return (
    <footer className="hc-navy-band bg-[#0B1F3A] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-5">
          {/* Brand Summary */}
          <div className="lg:col-span-1">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <BrandEmblem className="h-9 w-9 shrink-0" />
              <span className="text-base font-extrabold tracking-tight text-white">
                MASTERmind <span className="text-[#5EEAD4]">AI</span>
              </span>
            </Link>
            <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]">
              {copy.tagline}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#5EEAD4]">
              {copy.prototypeBadge}
            </p>
          </div>

          {/* Platform */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              {copy.footer.platformHeading}
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#CBD5E1]">
              <li>
                <Link to="/about" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.about}
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.howItWorks}
                </Link>
              </li>
              <li>
                <Link to="/#services" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.services}
                </Link>
              </li>
              <li>
                <Link to="/#categories" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.categories}
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              {copy.footer.resourcesHeading}
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#CBD5E1]">
              <li>
                <Link to="/#faqs" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.faqs}
                </Link>
              </li>
              <li>
                <Link to="/help" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.help}
                </Link>
              </li>
              <li>
                <Link to="/sitemap" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.sitemap}
                </Link>
              </li>
              <li>
                <Link to="/submit" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.nav.registerGrievance}
                </Link>
              </li>
              <li>
                <Link to="/track" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.hero.ctaTrack}
                </Link>
              </li>
            </ul>
          </div>

          {/* Policies */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              {copy.footer.policiesHeading}
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#CBD5E1]">
              <li>
                <Link to="/privacy" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.privacy}
                </Link>
              </li>
              <li>
                <Link to="/terms" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.terms}
                </Link>
              </li>
              <li>
                <Link to="/accessibility" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.accessibility}
                </Link>
              </li>
            </ul>
          </div>

          {/* Portal Access */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              {copy.footer.portalsHeading}
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#CBD5E1]">
              <li>
                <Link to="/login" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.login}
                </Link>
              </li>
              <li>
                <Link to="/citizen" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.citizenPortal}
                </Link>
              </li>
              <li>
                <Link to="/officer" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.officerPortal}
                </Link>
              </li>
              <li>
                <Link to="/reviewer" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.reviewerPortal}
                </Link>
              </li>
              <li>
                <Link to="/supervisor" className="transition-colors hover:text-[#5EEAD4]">
                  {copy.footer.links.supervisorPortal}
                </Link>
              </li>
            </ul>
            <p className="mt-2 text-[11px] leading-snug text-[#94A3B8]">
              {copy.footer.staffNote}
            </p>
          </div>
        </div>

        {/* Bottom Identification Strip */}
        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-white/15 pt-6 text-xs text-[#CBD5E1] sm:flex-row sm:items-center">
          <p>{copy.footer.bottomLeft}</p>
          <p className="text-[#94A3B8]">{copy.footer.bottomRight}</p>
        </div>
      </div>
    </footer>
  );
}
