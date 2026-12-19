import { Link } from 'react-router-dom';
import { ArrowRight, type LucideIcon } from 'lucide-react';

interface ServiceCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  accentClass?: string;
}

export function ServiceCard({
  icon: Icon,
  title,
  description,
  ctaLabel,
  to,
  accentClass = 'bg-[#E6F4F1] text-[#0F766E] border-[#99D5CC]',
}: ServiceCardProps) {
  return (
    <Link
      to={to}
      className="hc-card group flex h-full flex-col rounded-xl border border-[#D5DCE4] bg-white p-4 shadow-xs transition-all hover:border-[#0F766E] hover:shadow-sm"
    >
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-lg border ${accentClass}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="hc-text mt-3 text-sm font-bold text-[#0B1F3A] group-hover:text-[#0F766E]">
        {title}
      </h3>
      <p className="hc-muted mt-1 flex-1 text-xs leading-relaxed text-[#4A5B70]">
        {description}
      </p>
      <span className="hc-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E]">
        <span>{ctaLabel}</span>
        <ArrowRight
          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}
