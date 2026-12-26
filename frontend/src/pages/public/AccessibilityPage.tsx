import { Accessibility } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { PublicInfoPageLayout } from '../../components/layout/PublicInfoPageLayout';

export function AccessibilityPage() {
  const { t } = useLanguage();
  return (
    <PublicInfoPageLayout
      icon={<Accessibility className="h-6 w-6" aria-hidden="true" />}
      content={t.legalInfo.accessibility}
    />
  );
}
