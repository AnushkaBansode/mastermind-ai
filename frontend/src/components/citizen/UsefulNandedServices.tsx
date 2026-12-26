import { ExternalLink, MapPin } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { VERIFIED_NANDED_LINKS } from '../../data/nandedServices';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';

/**
 * Compact, clearly separated external links section containing ONLY verified
 * official Nanded district public institution domains.
 * Never claims MASTERmind AI is owned, operated, or endorsed by these bodies.
 */
export function UsefulNandedServices() {
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].home;

  return (
    <section
      aria-labelledby="useful-nanded-services-heading"
      className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-5"
    >
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF4F5] text-[#0E7478]">
          <MapPin className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h2
            id="useful-nanded-services-heading"
            className="hc-text text-sm font-bold text-[#0F354D]"
          >
            {copy.usefulLinksTitle}
          </h2>
          <p className="hc-muted text-[11px] text-[#556977]">{copy.usefulLinksSubtitle}</p>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-[#EEF2F4]">
        {VERIFIED_NANDED_LINKS.map((link) => (
          <li key={link.id}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${link.label[language]} (${copy.externalLinkAria})`}
              className="group flex items-start justify-between gap-2 py-2.5 text-left transition-colors hover:text-[#0E7478]"
            >
              <div className="min-w-0">
                <p className="hc-text text-xs font-semibold text-[#1A2B36] group-hover:text-[#0E7478]">
                  {link.label[language]}
                </p>
                <p className="hc-muted text-[11px] leading-snug text-[#647885]">
                  {link.subtitle[language]}
                </p>
              </div>
              <ExternalLink
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7B8E9B] group-hover:text-[#0E7478]"
                aria-hidden="true"
              />
            </a>
          </li>
        ))}
      </ul>

      <p className="hc-muted mt-3 border-t border-[#EEF2F4] pt-2.5 text-[11px] leading-relaxed text-[#647885]">
        {copy.usefulLinksDisclaimer}
      </p>
    </section>
  );
}
