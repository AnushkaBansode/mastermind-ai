import { AlertTriangle, ArrowLeftRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PreviewRoleKey } from './DevPreviewContext';

const PREVIEW_LINKS: Array<{ role: PreviewRoleKey; to: string; label: string }> = [
  { role: 'OFFICER', to: '/preview/officer/dashboard', label: 'Officer' },
  { role: 'SUPERVISOR', to: '/preview/department/dashboard', label: 'Department' },
  { role: 'HUMAN_REVIEWER', to: '/preview/human-review/dashboard', label: 'Human Review' },
  { role: 'ADMIN', to: '/preview/admin/dashboard', label: 'Admin / Collector' },
];

/**
 * Unmistakable top banner rendered ONLY inside development-only preview routes.
 * Clearly distinguishes synthetic mock data from live backend records.
 */
export function DevPreviewBanner({ role }: { role: PreviewRoleKey }) {
  return (
    <div
      role="status"
      aria-label="Development preview notice"
      className="border-b border-amber-400 bg-amber-100 px-4 py-2 text-amber-950"
    >
      <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            DEVELOPMENT-ONLY PREVIEW ·{' '}
            <span className="font-normal">
              Showing <strong>synthetic DEMO DATA</strong> (DEMO-NND-*). Does not bypass
              production auth or access real complaints.
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ArrowLeftRight className="h-3 w-3 text-amber-800" aria-hidden="true" />
          {PREVIEW_LINKS.filter((l) => l.role !== role).map((link) => (
            <Link
              key={link.role}
              to={link.to}
              className="inline-flex shrink-0 items-center rounded-lg border border-amber-500 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-50"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
