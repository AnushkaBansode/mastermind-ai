import type { GrievanceCase } from '../types/grievance';
import {
  SEMANTIC_COLORS,
  type BarChartDatum,
  type DonutSlice,
  type OfficerWorkloadDatum,
  type SlaTrendPoint,
} from '../components/admin/AdminCharts';

export type DateRangeKey = '7d' | '30d' | '90d' | 'all';

export function filterByDateRange(cases: GrievanceCase[], range: DateRangeKey): GrievanceCase[] {
  if (range === 'all') return cases;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const cutoff = Date.now() - days * 86_400_000;
  return cases.filter((c) => {
    const t = Date.parse(c.created_at);
    return Number.isNaN(t) || t >= cutoff;
  });
}

export function isOverdue(c: GrievanceCase): boolean {
  if (c.status === 'RESOLVED' || c.status === 'CLOSED') return false;
  if (c.sla_prediction?.remaining_hours !== null && c.sla_prediction?.remaining_hours !== undefined) {
    return c.sla_prediction.remaining_hours < 0;
  }
  if (!c.due_at) return false;
  const dueMs = Date.parse(c.due_at);
  return !Number.isNaN(dueMs) && dueMs < Date.now();
}

export function isApproachingSla(c: GrievanceCase): boolean {
  if (c.status === 'RESOLVED' || c.status === 'CLOSED') return false;
  const rem =
    c.sla_prediction?.remaining_hours !== null && c.sla_prediction?.remaining_hours !== undefined
      ? c.sla_prediction.remaining_hours
      : c.due_at
        ? (Date.parse(c.due_at) - Date.now()) / 3_600_000
        : null;
  return rem !== null && rem >= 0 && rem <= 24;
}

export interface DepartmentMetrics {
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  overdue: number;
  escalated: number;
  slaCompliancePct: number | null;
  onTimeResolved: number;
  lateResolved: number;
}

export function computeDepartmentMetrics(cases: GrievanceCase[]): DepartmentMetrics {
  const total = cases.length;
  const pending = cases.filter((c) => ['DRAFT', 'SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(c.status)).length;
  const inProgress = cases.filter((c) =>
    ['IN_PROGRESS', 'WAITING_FOR_CITIZEN', 'HUMAN_REVIEW'].includes(c.status)
  ).length;
  const resolvedCases = cases.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status));
  const resolved = resolvedCases.length;
  const overdue = cases.filter(isOverdue).length;
  const escalated = cases.filter((c) => Boolean(c.sla_prediction?.escalation_triggered)).length;

  let onTimeResolved = 0;
  let lateResolved = 0;
  for (const c of resolvedCases) {
    if (!c.due_at) continue;
    const dueMs = Date.parse(c.due_at);
    const closedEntry = [...c.status_history]
      .reverse()
      .find((h) => h.status === 'RESOLVED' || h.status === 'CLOSED');
    const resolvedMs = closedEntry ? Date.parse(closedEntry.timestamp) : NaN;
    if (Number.isNaN(dueMs) || Number.isNaN(resolvedMs)) continue;
    if (resolvedMs <= dueMs) onTimeResolved += 1;
    else lateResolved += 1;
  }

  const slaDenominator = onTimeResolved + lateResolved;
  const slaCompliancePct =
    slaDenominator > 0 ? Math.round((onTimeResolved / slaDenominator) * 100) : null;

  return {
    total,
    pending,
    inProgress,
    resolved,
    overdue,
    escalated,
    slaCompliancePct,
    onTimeResolved,
    lateResolved,
  };
}

/**
 * Mutually-exclusive Complaint Status Distribution slices for the Donut Chart.
 * Open cases past their due_at deadline are placed into the Overdue slice so
 * slice percentages sum cleanly to 100% of total complaints.
 */
export function buildStatusDonutSlices(cases: GrievanceCase[], basePath = ''): DonutSlice[] {
  let pending = 0;
  let inProgress = 0;
  let resolved = 0;
  let overdue = 0;

  for (const c of cases) {
    if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
      resolved += 1;
    } else if (isOverdue(c)) {
      overdue += 1;
    } else if (['IN_PROGRESS', 'WAITING_FOR_CITIZEN', 'HUMAN_REVIEW'].includes(c.status)) {
      inProgress += 1;
    } else {
      pending += 1;
    }
  }

  return [
    {
      key: 'pending',
      label: 'Pending',
      count: pending,
      color: SEMANTIC_COLORS.pending,
      patternHint: 'On track · awaiting action',
      href: `${basePath}/department/grievances?status=pending`,
    },
    {
      key: 'inProgress',
      label: 'In Progress',
      count: inProgress,
      color: SEMANTIC_COLORS.inProgress,
      patternHint: 'Active · within SLA',
      href: `${basePath}/department/grievances?status=in_progress`,
    },
    {
      key: 'resolved',
      label: 'Resolved',
      count: resolved,
      color: SEMANTIC_COLORS.resolved,
      patternHint: 'Resolved or closed',
      href: `${basePath}/department/grievances?status=RESOLVED`,
    },
    {
      key: 'overdue',
      label: 'Overdue',
      count: overdue,
      color: SEMANTIC_COLORS.overdue,
      patternHint: 'Open · past SLA due date',
      href: `${basePath}/department/grievances?status=overdue`,
    },
  ];
}

/**
 * Actual historical SLA Performance Trend derived strictly from recorded
 * timestamps (`due_at` vs `RESOLVED`/`CLOSED` status_history entries, plus
 * open cases past `due_at`). Never displays predicted scores as actual history.
 */
export function buildSlaPerformanceTrend(cases: GrievanceCase[]): SlaTrendPoint[] {
  const buckets = new Map<string, { compliant: number; breaches: number; sortKey: number }>();

  const addPoint = (iso: string, field: 'compliant' | 'breaches') => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return;
    const key = dt.toISOString().slice(0, 10);
    const curr = buckets.get(key) ?? { compliant: 0, breaches: 0, sortKey: dt.getTime() };
    curr[field] += 1;
    buckets.set(key, curr);
  };

  for (const c of cases) {
    if (!c.due_at) continue;
    const dueMs = Date.parse(c.due_at);
    if (Number.isNaN(dueMs)) continue;

    if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
      const closedEntry = [...c.status_history]
        .reverse()
        .find((h) => h.status === 'RESOLVED' || h.status === 'CLOSED');
      if (!closedEntry) continue;
      const resolvedMs = Date.parse(closedEntry.timestamp);
      if (Number.isNaN(resolvedMs)) continue;
      addPoint(closedEntry.timestamp, resolvedMs <= dueMs ? 'compliant' : 'breaches');
    } else if (dueMs < Date.now()) {
      addPoint(c.due_at, 'breaches');
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[1].sortKey - b[1].sortKey)
    .slice(-10)
    .map(([key, val]) => ({
      label: new Date(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      compliant: val.compliant,
      breaches: val.breaches,
    }));
}

export function buildCategoryDistribution(cases: GrievanceCase[], basePath = ''): BarChartDatum[] {
  const counts = new Map<string, number>();
  for (const c of cases) {
    const name = (c.category_label || 'Uncategorized').split('—')[0].trim();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, value]) => ({
      label,
      value,
      color: SEMANTIC_COLORS.inProgress,
      href: `${basePath}/department/grievances?category=${encodeURIComponent(label)}`,
    }));
}

export function buildLocalityBarData(cases: GrievanceCase[], basePath = ''): BarChartDatum[] {
  return buildLocalityIntelligence(cases)
    .filter((l) => l.locality !== 'Unspecified')
    .slice(0, 6)
    .map((l) => ({
      label: `${l.locality} (${l.taluka})`,
      value: l.count,
      color: SEMANTIC_COLORS.resolved,
      sublabel: `(${l.unresolved} open)`,
      href: `${basePath}/department/grievances?q=${encodeURIComponent(l.locality)}`,
    }));
}

export function buildOfficerWorkloadBars(
  cases: GrievanceCase[],
  basePath = ''
): OfficerWorkloadDatum[] {
  return buildOfficerWorkload(cases).map((r) => ({
    officerId: r.officerId,
    assigned: r.assigned,
    pending: r.pending,
    overdue: r.overdue,
    href:
      r.officerId === 'Unassigned'
        ? undefined
        : `${basePath}/department/grievances?assignee=${encodeURIComponent(r.officerId)}`,
  }));
}

export interface OfficerWorkloadRow {
  officerId: string;
  assigned: number;
  pending: number;
  inProgress: number;
  resolved: number;
  overdue: number;
}

export function buildOfficerWorkload(cases: GrievanceCase[]): OfficerWorkloadRow[] {
  const map = new Map<string, OfficerWorkloadRow>();
  for (const c of cases) {
    const id = c.assignee_id?.trim() || 'Unassigned';
    const row = map.get(id) ?? {
      officerId: id,
      assigned: 0,
      pending: 0,
      inProgress: 0,
      resolved: 0,
      overdue: 0,
    };
    row.assigned += 1;
    if (['DRAFT', 'SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(c.status)) row.pending += 1;
    else if (['IN_PROGRESS', 'WAITING_FOR_CITIZEN', 'HUMAN_REVIEW'].includes(c.status)) row.inProgress += 1;
    else row.resolved += 1;
    if (isOverdue(c)) row.overdue += 1;
    map.set(id, row);
  }
  return Array.from(map.values()).sort((a, b) => b.assigned - a.assigned);
}

export interface LocalitySummaryRow {
  locality: string;
  taluka: string;
  count: number;
  topCategory: string;
  unresolved: number;
}

export function buildLocalityIntelligence(cases: GrievanceCase[]): LocalitySummaryRow[] {
  const nonMasked = cases.filter((c) => !c.identity_hiding);
  const map = new Map<string, { locality: string; taluka: string; cats: Map<string, number>; count: number; unresolved: number }>();

  for (const c of nonMasked) {
    const locality = c.broad_location_locality?.trim() || 'Unspecified';
    const taluka = c.broad_location_taluka?.trim() || 'Unspecified';
    const key = `${taluka}::${locality}`.toLowerCase();
    const entry = map.get(key) ?? {
      locality,
      taluka,
      cats: new Map<string, number>(),
      count: 0,
      unresolved: 0,
    };
    entry.count += 1;
    if (c.status !== 'RESOLVED' && c.status !== 'CLOSED') entry.unresolved += 1;
    const cat = (c.category_label || 'Other').split('—')[0].trim();
    entry.cats.set(cat, (entry.cats.get(cat) ?? 0) + 1);
    map.set(key, entry);
  }

  return Array.from(map.values())
    .map((e) => {
      const top = Array.from(e.cats.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';
      return {
        locality: e.locality,
        taluka: e.taluka,
        count: e.count,
        topCategory: top,
        unresolved: e.unresolved,
      };
    })
    .sort((a, b) => b.count - a.count);
}

export interface AttentionInsight {
  id: string;
  severity: 'high' | 'medium';
  title: string;
  evidence: string;
  suggestedReview: string;
  href: string;
}

export function buildAttentionInsights(cases: GrievanceCase[]): AttentionInsight[] {
  const insights: AttentionInsight[] = [];
  const overdue = cases.filter(isOverdue);
  if (overdue.length > 0) {
    insights.push({
      id: 'overdue',
      severity: 'high',
      title: `${overdue.length} overdue grievance${overdue.length > 1 ? 's require' : ' requires'} review`,
      evidence: `Active open records past their configured SLA due date.`,
      suggestedReview: 'Inspect SLA queue and verify officer action progress.',
      href: '/department/escalations',
    });
  }

  const recurringLocalities = buildLocalityIntelligence(cases).filter((l) => l.count >= 2 && l.locality !== 'Unspecified');
  if (recurringLocalities[0]) {
    const top = recurringLocalities[0];
    insights.push({
      id: `loc-${top.locality}`,
      severity: 'medium',
      title: `Repeated reports in ${top.locality} (${top.taluka})`,
      evidence: `${top.count} grievances recorded (${top.unresolved} unresolved), led by ${top.topCategory}.`,
      suggestedReview: 'Review whether a shared root-cause inspection is needed.',
      href: '/department/locality',
    });
  }

  const escalated = cases.filter((c) => Boolean(c.sla_prediction?.escalation_triggered));
  if (escalated.length > 0) {
    insights.push({
      id: 'escalated',
      severity: 'high',
      title: `${escalated.length} case${escalated.length > 1 ? 's' : ''} flagged for escalation`,
      evidence: `Proactive pre-deadline SLA alerts triggered on live records.`,
      suggestedReview: 'Acknowledge escalations and coordinate department response.',
      href: '/department/escalations',
    });
  }

  return insights;
}
