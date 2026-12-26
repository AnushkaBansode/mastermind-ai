import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { PublicInfoPageLayout } from '../../components/layout/PublicInfoPageLayout';

export function PrivacyPolicyPage() {
  const { t } = useLanguage();
  return (
    <PublicInfoPageLayout
      icon={<ShieldCheck className="h-6 w-6" aria-hidden="true" />}
      content={t.legalInfo.privacy}
    />
  );
}
