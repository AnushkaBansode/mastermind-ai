import { FileText } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { PublicInfoPageLayout } from '../../components/layout/PublicInfoPageLayout';

export function TermsOfUsePage() {
  const { t } = useLanguage();
  return (
    <PublicInfoPageLayout
      icon={<FileText className="h-6 w-6" aria-hidden="true" />}
      content={t.legalInfo.terms}
    />
  );
}
