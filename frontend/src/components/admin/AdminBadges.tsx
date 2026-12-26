import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import type { GrievanceStatus, UrgencyLevel } from '../../types/grievance';

const STATUS_STYLE: Record<GrievanceStatus, string> = {
  DRAFT: 'border-amber-300 bg-amber-50 text-amber-900',
  SUBMITTED: 'border-amber-300 bg-amber-50 text-amber-900',
  TRIAGED: 'border-amber-300 bg-amber-50 text-amber-900',
  ASSIGNED: 'border-amber-300 bg-amber-50 text-amber-900',
  IN_PROGRESS: 'border-blue-300 bg-blue-50 text-blue-900',
  WAITING_FOR_CITIZEN: 'border-blue-300 bg-blue-50 text-blue-900',
  HUMAN_REVIEW: 'border-blue-300 bg-blue-50 text-blue-900',
  RESOLVED: 'border-teal-300 bg-teal-50 text-teal-900',
  CLOSED: 'border-teal-300 bg-teal-50 text-teal-900',
};

const STATUS_LABEL: Record<GrievanceStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  TRIAGED: 'Triaged',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  WAITING_FOR_CITIZEN: 'Awaiting Citizen',
  HUMAN_REVIEW: 'Human Review',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export function AdminStatusBadge({ status }: { status: GrievanceStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function AdminPriorityBadge({ urgency }: { urgency: UrgencyLevel }) {
  const styles: Record<UrgencyLevel, string> = {
    high: 'border-rose-300 bg-rose-50 text-rose-800',
    medium: 'border-amber-300 bg-amber-50 text-amber-900',
    low: 'border-[#CBD6DC] bg-[#F1F5F6] text-[#475569]',
  };
  const labels: Record<UrgencyLevel, string> = {
    high: 'High',
    medium: 'Medium',
    low: 'Low',
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${styles[urgency]}`}
    >
      {labels[urgency]}
    </span>
  );
}

export function AdminSlaBadge({
  dueAt,
  status,
  remainingHours,
}: {
  dueAt: string | null;
  status: GrievanceStatus;
  remainingHours: number | null;
}) {
  if (status === 'RESOLVED' || status === 'CLOSED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Closed
      </span>
    );
  }
  if (!dueAt && remainingHours === null) {
    return <span className="text-[11px] text-[#647885]">No SLA set</span>;
  }

  const hrs =
    remainingHours !== null
      ? remainingHours
      : dueAt
        ? (Date.parse(dueAt) - Date.now()) / 3_600_000
        : null;

  if (hrs === null || Number.isNaN(hrs)) {
    return <span className="text-[11px] text-[#647885]">—</span>;
  }

  if (hrs < 0) {
    const abs = Math.abs(hrs);
    const label = abs >= 24 ? `${(abs / 24).toFixed(1)}d overdue` : `${abs.toFixed(0)}h overdue`;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (hrs <= 24) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        {hrs.toFixed(0)}h left
      </span>
    );
  }

  const days = Math.ceil(hrs / 24);
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#DDE3E6] bg-[#F8FAFB] px-2 py-0.5 text-[11px] font-medium text-[#334A59]">
      <Clock className="h-3 w-3 shrink-0 text-[#0E7478]" aria-hidden="true" />
      {days}d left
    </span>
  );
}

export function ProvenanceTag({
  kind,
}: {
  kind: 'ai_suggestion' | 'verified_data' | 'officer_decision' | 'protected';
}) {
  if (kind === 'ai_suggestion') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#B7DDE0] bg-[#EAF4F5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0E7478]">
        <Bot className="h-3 w-3 shrink-0" aria-hidden="true" />
        AI-generated suggestion
      </span>
    );
  }
  if (kind === 'verified_data') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        Verified complaint information
      </span>
    );
  }
  if (kind === 'protected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
        <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
        Sensitive · Protected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#CBD6DC] bg-[#F0F4F6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0F354D]">
      <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      Officer decision
    </span>
  );
}
