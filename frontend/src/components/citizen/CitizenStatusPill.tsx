import { useLanguage } from '../../context/LanguageContext';
import type { GrievanceStatus } from '../../types/grievance';

const PILL_STYLES: Record<GrievanceStatus, string> = {
  DRAFT: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
  SUBMITTED: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
  TRIAGED: 'border-[#99D5CC] bg-[#E6F4F1] text-[#0F766E]',
  ASSIGNED: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#0B1F3A]',
  IN_PROGRESS: 'border-[#99D5CC] bg-[#E6F4F1] text-[#0F766E]',
  WAITING_FOR_CITIZEN: 'border-amber-300 bg-amber-50 text-amber-900',
  HUMAN_REVIEW: 'border-amber-300 bg-amber-50 text-amber-900',
  RESOLVED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  CLOSED: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
};

export function CitizenStatusPill({ status }: { status: GrievanceStatus }) {
  const { t } = useLanguage();
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PILL_STYLES[status]}`}
    >
      {t.statuses[status]}
    </span>
  );
}
