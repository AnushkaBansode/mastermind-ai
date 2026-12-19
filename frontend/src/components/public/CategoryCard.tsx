import { Link } from 'react-router-dom';
import { ArrowRight, Clock, FolderKanban, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';

export interface GroupedCategoryItem {
  categoryName: string;
  subcategoryCount: number;
  minSlaDays: number | null;
  maxSlaDays: number | null;
  hasSensitive: boolean;
  sampleSubcategories: string[];
}

interface CategoryCardProps {
  item: GroupedCategoryItem;
}

export function CategoryCard({ item }: CategoryCardProps) {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].categories;

  const slaLabel =
    item.minSlaDays !== null && item.maxSlaDays !== null
      ? item.minSlaDays === item.maxSlaDays
        ? `${copy.slaPrefix} ${item.minSlaDays} ${copy.slaDaysSuffix}`
        : `${copy.slaPrefix} ${item.minSlaDays}–${item.maxSlaDays} ${copy.slaDaysSuffix}`
      : null;

  return (
    <div className="hc-card flex h-full flex-col rounded-xl border border-[#D5DCE4] bg-white p-4 shadow-xs transition-colors hover:border-[#0F766E]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D5DCE4] bg-[#F1F4F7] text-[#0B1F3A]">
          <FolderKanban className="h-4 w-4" aria-hidden="true" />
        </div>
        {item.hasSensitive ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
            <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{copy.sensitiveTag}</span>
          </span>
        ) : null}
      </div>

      <h3 className="hc-text mt-3 text-sm font-bold leading-snug text-[#0B1F3A]">
        {item.categoryName}
      </h3>

      <p className="hc-muted mt-1 text-xs text-[#4A5B70]">
        {item.subcategoryCount} {copy.subcategoriesSuffix}
      </p>

      {item.sampleSubcategories.length > 0 ? (
        <p className="hc-muted mt-1.5 line-clamp-2 flex-1 text-[11px] leading-relaxed text-[#64748B]">
          {item.sampleSubcategories.join(' · ')}
        </p>
      ) : (
        <div className="flex-1" />
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
        {slaLabel ? (
          <span className="hc-muted inline-flex items-center gap-1 text-[11px] font-medium text-[#4A5B70]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {slaLabel}
          </span>
        ) : (
          <span />
        )}
        <Link
          to="/submit"
          className="hc-accent inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <span>{copy.fileInCategory}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
