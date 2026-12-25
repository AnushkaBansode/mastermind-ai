import { AlertTriangle, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { FAQAccordion } from '../../components/public/FAQAccordion';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';
import { UsefulNandedServices } from '../../components/citizen/UsefulNandedServices';

export function NandedHelpSupportPage() {
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].help;
  const configuredEmail = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim();

  return (
    <NandedCitizenLayout>
      <div>
        <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
          {copy.pageTitle}
        </h1>
        <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>
      </div>

      {/* Emergency Notice */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-[#FFFBEB] p-5 text-amber-950">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold">{copy.emergencyTitle}</h2>
          <p className="mt-1 text-xs leading-relaxed">{copy.emergencyBody}</p>
        </div>
      </div>

      {/* Simple Guides */}
      <div id="submit-guide" className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {copy.guides.map((guide, idx) => (
          <section
            key={guide.title}
            id={idx === 1 ? 'track-guide' : idx === 2 ? 'after-submit' : undefined}
            className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-5"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0E7478]" aria-hidden="true" />
              <div>
                <h2 className="hc-text text-sm font-bold text-[#0F354D]">{guide.title}</h2>
                <p className="hc-muted mt-1 text-xs leading-relaxed text-[#556977]">
                  {guide.body}
                </p>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* FAQs */}
      <section className="mt-8">
        <h2 className="hc-text mb-4 text-lg font-bold text-[#0F354D]">{copy.faqTitle}</h2>
        <FAQAccordion items={copy.faqs} />
      </section>

      {/* Privacy + Contact + Verified Local Links */}
      <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0E7478]" aria-hidden="true" />
              <div>
                <h2 className="hc-text text-sm font-bold text-[#0F354D]">{copy.privacyTitle}</h2>
                <p className="hc-muted mt-1 text-xs leading-relaxed text-[#556977]">
                  {copy.privacyBody}
                </p>
              </div>
            </div>
          </section>

          <section className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-5">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#0E7478]" aria-hidden="true" />
              <div>
                <h2 className="hc-text text-sm font-bold text-[#0F354D]">{copy.contactTitle}</h2>
                {configuredEmail ? (
                  <a
                    href={`mailto:${configuredEmail}`}
                    className="hc-accent mt-1 inline-block text-sm font-semibold text-[#0E7478] underline"
                  >
                    {configuredEmail}
                  </a>
                ) : (
                  <p className="hc-muted mt-1 text-xs leading-relaxed text-[#556977]">
                    {copy.contactUnconfigured}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        <UsefulNandedServices />
      </div>
    </NandedCitizenLayout>
  );
}
