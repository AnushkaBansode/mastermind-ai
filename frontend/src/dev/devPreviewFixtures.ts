import type {
  AuditEvent,
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  HistoricalGrievanceRecord,
  HumanReviewTask,
  IncidentDetail,
  NotificationRecord,
  SlaSweepSummary,
  SupervisorDashboardData,
} from '../types/grievance';
import type { DevPreviewAdapter, PreviewRoleKey } from './DevPreviewContext';

/**
 * STRICTLY DEVELOPMENT-ONLY SYNTHETIC FIXTURES.
 * Uses obvious `DEMO-NND-*` identifiers so it can never be mistaken for real
 * citizen grievance data. Never imported by production routes.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * HOUR_MS).toISOString();
}

const DEMO_DEPARTMENTS: DepartmentRecord[] = [
  {
    department_id: 'DEMO-DEPT-WTR',
    department_name: 'Water Supply Demo Unit',
    service_scope: 'Synthetic preview unit',
    jurisdiction_type: 'District',
    jurisdiction_mapping: 'Nanded (Demo)',
    contact_channel: 'SIMULATED_PORTAL_SINK',
    mock_webhook_id: 'demo-webhook-wtr',
    is_demo_placeholder: true,
  },
  {
    department_id: 'DEMO-DEPT-RDS',
    department_name: 'Roads & Infrastructure Demo Unit',
    service_scope: 'Synthetic preview unit',
    jurisdiction_type: 'District',
    jurisdiction_mapping: 'Nanded (Demo)',
    contact_channel: 'SIMULATED_PORTAL_SINK',
    mock_webhook_id: 'demo-webhook-rds',
    is_demo_placeholder: true,
  },
  {
    department_id: 'DEMO-DEPT-SAN',
    department_name: 'Sanitation Demo Unit',
    service_scope: 'Synthetic preview unit',
    jurisdiction_type: 'District',
    jurisdiction_mapping: 'Nanded (Demo)',
    contact_channel: 'SIMULATED_PORTAL_SINK',
    mock_webhook_id: 'demo-webhook-san',
    is_demo_placeholder: true,
  },
];

function buildInitialDemoCases(): GrievanceCase[] {
  return [
    {
      grievance_id: 'demo-g-001',
      public_reference: 'DEMO-NND-001',
      language: 'en',
      original_text:
        '[DEMO] Large water pipeline leakage near Vazirabad Chowk causing water wastage on the main road since yesterday morning.',
      normalised_text: '[DEMO] Pipeline leakage near Vazirabad Chowk.',
      description: '[DEMO] Pipeline leakage near Vazirabad Chowk.',
      category_id: 'C003',
      category_label: 'Water Supply',
      subcategory_label: 'Pipeline leakage',
      department_id: 'DEMO-DEPT-WTR',
      department_name: 'Water Supply Demo Unit',
      assignee_id: 'demo_officer_01',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Vazirabad',
      urgency: 'high',
      status: 'IN_PROGRESS',
      created_at: daysAgoIso(4),
      due_at: hoursFromNowIso(-18),
      sensitive: false,
      identity_hiding: false,
      complainant_display: 'Demo Citizen Session #A',
      root_incident_id: 'DEMO-INC-01',
      ai_summary: '[DEMO AI Summary] Reported main pipeline leakage at Vazirabad Chowk requiring urgent inspection.',
      confidence: 0.93,
      policy: {
        decision: 'AUTO_ELIGIBLE',
        reason_codes: ['DEMO_VALIDATED'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: false,
        explanation: 'Synthetic demo policy check passed.',
      },
      explainability: {
        category_reason: 'Demo keyword match: pipeline leakage -> Water Supply (C003).',
        department_reason: 'Mapped to Water Supply Demo Unit.',
        sensitivity_reason: 'No sensitivity safeguards triggered.',
        duplicate_reason: 'Grouped with DEMO-NND-002 under DEMO-INC-01.',
        priority_sla_reason: 'High urgency; demo SLA deadline exceeded by 18 hours.',
        confidence: 0.93,
        supporting_evidence: ['Synthetic demo record'],
      },
      precedents: [
        {
          historical_case_id: 'DEMO-HIST-014',
          similarity_score: 0.87,
          matched_excerpt: '[DEMO] Pipeline joint crack repaired near market junction.',
          resolution_summary: '[DEMO] Shut valve, replaced collar joint, verified pressure.',
          outcome_status: 'RESOLVED',
          advisory_only: true,
        },
      ],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.91,
        risk_band: 'CRITICAL',
        predicted_resolution_hours: 12,
        due_at: hoursFromNowIso(-18),
        remaining_hours: -18,
        model_version: 'demo-preview-baseline',
        drivers: ['Overdue by 18h', 'High urgency'],
        escalation_triggered: true,
        recommended_action: 'Dispatch repair crew and record verified inspection findings.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'SUBMITTED', timestamp: daysAgoIso(4), actor_type: 'CITIZEN', note: '[DEMO] Submitted via citizen portal.' },
        { status: 'ASSIGNED', timestamp: daysAgoIso(4), actor_type: 'AI_SYSTEM', note: '[DEMO] Assigned to Water Supply Demo Unit.' },
        { status: 'IN_PROGRESS', timestamp: daysAgoIso(2), actor_type: 'OFFICER', note: '[DEMO] Field crew dispatched for valve inspection.' },
      ],
      notifications: [],
      audit_events: [
        {
          event_id: 'demo-aud-001',
          actor_type: 'OFFICER',
          actor_id: 'demo_officer_01',
          agent_name: null,
          model_version: null,
          action: 'UPDATE_STATUS',
          entity_type: 'demo-g-001',
          entity_id: 'demo-g-001',
          confidence: null,
          reasoning_summary: '[DEMO] Transitioned to IN_PROGRESS after crew dispatch.',
          policy_rule: 'DEMO_RULE',
          timestamp: daysAgoIso(2),
          result: 'SUCCESS',
        },
      ],
      is_demo_preview: true,
    },
    {
      grievance_id: 'demo-g-002',
      public_reference: 'DEMO-NND-002',
      language: 'mr',
      original_text: '[DEMO] वजीराबाद परिसरात गेल्या ३ दिवसांपासून अनियमित पाणीपुरवठा होत आहे.',
      normalised_text: '[DEMO] Irregular water supply reported in Vazirabad locality for 3 days.',
      description: '[DEMO] Irregular water supply reported in Vazirabad locality for 3 days.',
      category_id: 'C004',
      category_label: 'Water Supply',
      subcategory_label: 'Irregular water supply',
      department_id: 'DEMO-DEPT-WTR',
      department_name: 'Water Supply Demo Unit',
      assignee_id: 'demo_officer_01',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Vazirabad',
      urgency: 'medium',
      status: 'ASSIGNED',
      created_at: daysAgoIso(3),
      due_at: hoursFromNowIso(14),
      sensitive: false,
      identity_hiding: false,
      complainant_display: 'Demo Citizen Session #B',
      root_incident_id: 'DEMO-INC-01',
      ai_summary: '[DEMO AI Summary] Low-pressure / irregular water timing complaint in Vazirabad.',
      confidence: 0.88,
      policy: {
        decision: 'AUTO_ELIGIBLE',
        reason_codes: ['DEMO_VALIDATED'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: false,
        explanation: 'Synthetic demo policy check passed.',
      },
      explainability: {
        category_reason: 'Demo match: irregular supply -> Water Supply (C004).',
        department_reason: 'Mapped to Water Supply Demo Unit.',
        sensitivity_reason: 'Standard civic record.',
        duplicate_reason: 'Related to DEMO-NND-001 (same locality cluster).',
        priority_sla_reason: 'Approaching SLA deadline (14 hours remaining).',
        confidence: 0.88,
        supporting_evidence: ['Synthetic demo record'],
      },
      precedents: [],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.68,
        risk_band: 'HIGH',
        predicted_resolution_hours: 18,
        due_at: hoursFromNowIso(14),
        remaining_hours: 14,
        model_version: 'demo-preview-baseline',
        drivers: ['SLA due within 24h'],
        escalation_triggered: true,
        recommended_action: 'Confirm pumping schedule and update citizen.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'SUBMITTED', timestamp: daysAgoIso(3), actor_type: 'CITIZEN', note: '[DEMO] Submitted in Marathi.' },
        { status: 'ASSIGNED', timestamp: daysAgoIso(3), actor_type: 'AI_SYSTEM', note: '[DEMO] Assigned to demo_officer_01.' },
      ],
      notifications: [],
      audit_events: [],
      is_demo_preview: true,
    },
    {
      grievance_id: 'demo-g-003',
      public_reference: 'DEMO-NND-003',
      language: 'en',
      original_text: '[DEMO] Deep potholes causing slow traffic near Taroda Naka approach road.',
      normalised_text: '[DEMO] Potholes near Taroda Naka approach road.',
      description: '[DEMO] Potholes near Taroda Naka approach road.',
      category_id: 'C001',
      category_label: 'Roads and Infrastructure',
      subcategory_label: 'Potholes / damaged roads',
      department_id: 'DEMO-DEPT-RDS',
      department_name: 'Roads & Infrastructure Demo Unit',
      assignee_id: 'demo_officer_02',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Taroda Naka',
      urgency: 'medium',
      status: 'WAITING_FOR_CITIZEN',
      created_at: daysAgoIso(6),
      due_at: hoursFromNowIso(42),
      sensitive: false,
      identity_hiding: false,
      complainant_display: 'Demo Citizen Session #C',
      root_incident_id: null,
      ai_summary: '[DEMO AI Summary] Road surface damage reported at Taroda Naka.',
      confidence: 0.9,
      policy: {
        decision: 'AUTO_ELIGIBLE',
        reason_codes: ['DEMO_VALIDATED'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: false,
        explanation: 'Synthetic demo record.',
      },
      explainability: {
        category_reason: 'Demo match: potholes -> Roads and Infrastructure.',
        department_reason: 'Mapped to Roads & Infrastructure Demo Unit.',
        sensitivity_reason: 'Standard civic record.',
        duplicate_reason: 'No duplicate cluster linked.',
        priority_sla_reason: 'Within SLA target window.',
        confidence: 0.9,
        supporting_evidence: ['Synthetic demo record'],
      },
      precedents: [],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.34,
        risk_band: 'MEDIUM',
        predicted_resolution_hours: 30,
        due_at: hoursFromNowIso(42),
        remaining_hours: 42,
        model_version: 'demo-preview-baseline',
        drivers: ['Awaiting citizen landmark clarification'],
        escalation_triggered: false,
        recommended_action: 'Follow up once citizen shares exact stretch landmark.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'SUBMITTED', timestamp: daysAgoIso(6), actor_type: 'CITIZEN', note: '[DEMO] Submitted.' },
        { status: 'WAITING_FOR_CITIZEN', timestamp: daysAgoIso(3), actor_type: 'OFFICER', note: '[DEMO] Requested exact road stretch landmark.' },
      ],
      notifications: [],
      audit_events: [],
      is_demo_preview: true,
    },
    {
      grievance_id: 'demo-g-004',
      public_reference: 'DEMO-NND-004',
      language: 'hi',
      original_text: '[DEMO] नाली जाम होने से पानी सड़क पर जमा हो रहा है (शिवाजी नगर)।',
      normalised_text: '[DEMO] Blocked drainage causing waterlogging in Shivaji Nagar.',
      description: '[DEMO] Blocked drainage causing waterlogging in Shivaji Nagar.',
      category_id: 'C008',
      category_label: 'Drainage and Flooding',
      subcategory_label: 'Blocked drainage',
      department_id: 'DEMO-DEPT-SAN',
      department_name: 'Sanitation Demo Unit',
      assignee_id: 'demo_officer_03',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Shivaji Nagar',
      urgency: 'high',
      status: 'RESOLVED',
      created_at: daysAgoIso(9),
      due_at: daysAgoIso(4),
      sensitive: false,
      identity_hiding: false,
      complainant_display: 'Demo Citizen Session #D',
      root_incident_id: null,
      ai_summary: '[DEMO AI Summary] Blocked stormwater drain cleared in Shivaji Nagar.',
      confidence: 0.91,
      policy: {
        decision: 'AUTO_ELIGIBLE',
        reason_codes: ['DEMO_VALIDATED'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: false,
        explanation: 'Synthetic demo record.',
      },
      explainability: {
        category_reason: 'Demo match: blocked drain -> Drainage and Flooding.',
        department_reason: 'Mapped to Sanitation Demo Unit.',
        sensitivity_reason: 'Standard civic record.',
        duplicate_reason: 'No duplicate cluster linked.',
        priority_sla_reason: 'Resolved within SLA target window.',
        confidence: 0.91,
        supporting_evidence: ['Synthetic demo record'],
      },
      precedents: [],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.1,
        risk_band: 'LOW',
        predicted_resolution_hours: 24,
        due_at: daysAgoIso(4),
        remaining_hours: 0,
        model_version: 'demo-preview-baseline',
        drivers: ['Resolved on time'],
        escalation_triggered: false,
        recommended_action: 'Await citizen confirmation.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'SUBMITTED', timestamp: daysAgoIso(9), actor_type: 'CITIZEN', note: '[DEMO] Submitted in Hindi.' },
        { status: 'IN_PROGRESS', timestamp: daysAgoIso(7), actor_type: 'OFFICER', note: '[DEMO] Desilting scheduled.' },
        { status: 'RESOLVED', timestamp: daysAgoIso(5), actor_type: 'OFFICER', note: '[DEMO] Drain cleared and flow restored.' },
      ],
      notifications: [],
      audit_events: [],
      is_demo_preview: true,
    },
    {
      grievance_id: 'demo-g-005',
      public_reference: 'DEMO-NND-005',
      language: 'en',
      original_text: '[DEMO] Streetlight poles not working on internal lane in CIDCO Sector 2.',
      normalised_text: '[DEMO] Non-functional streetlights in CIDCO Sector 2.',
      description: '[DEMO] Non-functional streetlights in CIDCO Sector 2.',
      category_id: 'C009',
      category_label: 'Street Lighting and Electricity',
      subcategory_label: 'Streetlight not working',
      department_id: 'DEMO-DEPT-RDS',
      department_name: 'Roads & Infrastructure Demo Unit',
      assignee_id: 'demo_officer_02',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'CIDCO',
      urgency: 'low',
      status: 'RESOLVED',
      created_at: daysAgoIso(12),
      due_at: daysAgoIso(8),
      sensitive: false,
      identity_hiding: false,
      complainant_display: 'Demo Citizen Session #E',
      root_incident_id: null,
      ai_summary: '[DEMO AI Summary] Streetlight outage resolved after late inspection.',
      confidence: 0.89,
      policy: {
        decision: 'AUTO_ELIGIBLE',
        reason_codes: ['DEMO_VALIDATED'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: false,
        explanation: 'Synthetic demo record.',
      },
      explainability: {
        category_reason: 'Demo match: streetlight -> Street Lighting and Electricity.',
        department_reason: 'Mapped to Roads & Infrastructure Demo Unit.',
        sensitivity_reason: 'Standard civic record.',
        duplicate_reason: 'None.',
        priority_sla_reason: 'Resolved 1 day past SLA target.',
        confidence: 0.89,
        supporting_evidence: ['Synthetic demo record'],
      },
      precedents: [],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.2,
        risk_band: 'LOW',
        predicted_resolution_hours: 48,
        due_at: daysAgoIso(8),
        remaining_hours: 0,
        model_version: 'demo-preview-baseline',
        drivers: ['Resolved late'],
        escalation_triggered: false,
        recommended_action: 'Completed.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'SUBMITTED', timestamp: daysAgoIso(12), actor_type: 'CITIZEN', note: '[DEMO] Submitted.' },
        { status: 'RESOLVED', timestamp: daysAgoIso(7), actor_type: 'OFFICER', note: '[DEMO] Replaced LED fixture and timer.' },
      ],
      notifications: [],
      audit_events: [],
      is_demo_preview: true,
    },
    {
      grievance_id: 'demo-g-006',
      public_reference: 'DEMO-NND-006',
      language: 'en',
      original_text: '[DEMO] Confidential safety concern — masked placeholder record for sensitive workflow preview.',
      normalised_text: '[DEMO] Sensitive protected record.',
      description: '[DEMO] Sensitive protected record.',
      category_id: 'C017',
      category_label: 'Women and Child Welfare',
      subcategory_label: 'Women safety / harassment concern',
      department_id: 'DEMO-DEPT-WTR',
      department_name: 'Protected Human Review Demo Queue',
      assignee_id: 'demo_officer_01',
      broad_location_taluka: 'Degloor',
      broad_location_locality: 'MASKED_DEMO_AREA',
      urgency: 'high',
      status: 'HUMAN_REVIEW',
      created_at: daysAgoIso(1),
      due_at: hoursFromNowIso(22),
      sensitive: true,
      identity_hiding: true,
      complainant_display: 'Identity Masked (Policy Protected)',
      root_incident_id: null,
      ai_summary: '[DEMO AI Summary] Protected case routed to authorized human review; auto-close blocked.',
      confidence: 0.84,
      policy: {
        decision: 'HUMAN_REVIEW',
        reason_codes: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
        sensitive: true,
        identity_hiding: true,
        auto_close_blocked: true,
        human_review_required: true,
        explanation: 'Synthetic demo safeguard: identity masked and auto-close hard-blocked.',
      },
      explainability: {
        category_reason: 'Sensitive demo category routed for human review.',
        department_reason: 'Held in Protected Human Review Demo Queue.',
        sensitivity_reason: 'Identity-hiding and human-review policy active.',
        duplicate_reason: 'Excluded from public duplicate clustering.',
        priority_sla_reason: '22 hours remaining on demo SLA.',
        confidence: 0.84,
        supporting_evidence: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
      },
      precedents: [],
      duplicate_candidates: [],
      sla_prediction: {
        predicted_risk: 0.72,
        risk_band: 'HIGH',
        predicted_resolution_hours: 16,
        due_at: hoursFromNowIso(22),
        remaining_hours: 22,
        model_version: 'demo-preview-baseline',
        drivers: ['Sensitive policy hold'],
        escalation_triggered: false,
        recommended_action: 'Route to authorized human reviewer.',
        is_demo_sla_rule: true,
      },
      workflow_trace: [],
      langsmith_trace_url: null,
      status_history: [
        { status: 'HUMAN_REVIEW', timestamp: daysAgoIso(1), actor_type: 'AI_SYSTEM', note: '[DEMO] Policy gate activated.' },
      ],
      notifications: [],
      audit_events: [],
      is_demo_preview: true,
    },
  ];
}

const DEMO_HISTORICAL: HistoricalGrievanceRecord[] = [
  {
    grievance_id: 'DEMO-HIST-014',
    complaint_text: '[DEMO] Pipeline joint leakage near market road junction.',
    category_id: 'C003',
    category: 'Water Supply',
    subcategory: 'Pipeline leakage',
    department_id: 'DEMO-DEPT-WTR',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Vazirabad',
    submission_date: daysAgoIso(45).slice(0, 10),
    resolution_date: daysAgoIso(42).slice(0, 10),
    status: 'RESOLVED',
    resolution_text: '[DEMO] Collar joint replaced and flow tested.',
    citizen_feedback: '[DEMO] Confirmed resolved.',
    priority: 'HIGH',
    sla_days: 3,
    sensitive: false,
    identity_hiding: false,
    resolution_actor: 'demo_officer_01',
    ai_auto_closed: false,
    data_origin: 'SYNTHETIC_DEV_PREVIEW',
  },
  {
    grievance_id: 'DEMO-HIST-021',
    complaint_text: '[DEMO] Missed waste collection on residential cross street.',
    category_id: 'C006',
    category: 'Sanitation and Waste',
    subcategory: 'Missed waste collection',
    department_id: 'DEMO-DEPT-SAN',
    broad_location_taluka: 'Loha',
    broad_location_locality: 'Station Road',
    submission_date: daysAgoIso(30).slice(0, 10),
    resolution_date: daysAgoIso(29).slice(0, 10),
    status: 'CLOSED',
    resolution_text: '[DEMO] Collection vehicle reassigned to morning beat.',
    citizen_feedback: '[DEMO] Satisfied.',
    priority: 'MEDIUM',
    sla_days: 2,
    sensitive: false,
    identity_hiding: false,
    resolution_actor: 'demo_officer_03',
    ai_auto_closed: false,
    data_origin: 'SYNTHETIC_DEV_PREVIEW',
  },
];

const DEMO_NOTIFICATIONS: NotificationRecord[] = [
  {
    notification_id: 'demo-notif-1',
    grievance_id: 'demo-g-001',
    channel: 'SIMULATED_PORTAL_SINK',
    payload_redacted: '[DEMO] DEMO-NND-001 has exceeded its configured SLA deadline by 18 hours.',
    simulated_status: 'SIMULATED_DELIVERED',
    is_simulated: true,
    created_at: hoursFromNowIso(-2),
    event_type: 'SLA_OVERDUE_ALERT',
    recipient_role: 'OFFICER',
    public_reference: 'DEMO-NND-001',
  },
  {
    notification_id: 'demo-notif-2',
    grievance_id: 'demo-g-002',
    channel: 'SIMULATED_PORTAL_SINK',
    payload_redacted: '[DEMO] DEMO-NND-002 assigned to your queue (14 hours remaining).',
    simulated_status: 'SIMULATED_DELIVERED',
    is_simulated: true,
    created_at: hoursFromNowIso(-10),
    event_type: 'CASE_ASSIGNED',
    recipient_role: 'OFFICER',
    public_reference: 'DEMO-NND-002',
  },
];

export function createDevPreviewAdapter(role: PreviewRoleKey): DevPreviewAdapter {
  const cases = buildInitialDemoCases();
  const reviewTasks: HumanReviewTask[] = [
    {
      review_id: 'DEMO-REV-001',
      grievance_id: 'demo-g-006',
      public_reference: 'DEMO-NND-006',
      category_label: 'Women and Child Welfare — Women safety / harassment concern',
      department_name: 'Protected Human Review Demo Queue',
      masked_complainant_label: 'Identity Masked (Policy Protected)',
      policy: {
        decision: 'HUMAN_REVIEW',
        reason_codes: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
        sensitive: true,
        identity_hiding: true,
        auto_close_blocked: true,
        human_review_required: true,
        explanation:
          '[DEMO] Sensitive policy gate activated. Automated closure is permanently blocked; human review is mandatory.',
      },
      confidence: 0.84,
      ai_summary:
        '[DEMO AI Summary] Protected safety concern routed for authorised human evaluation. No identity details exposed.',
      supporting_evidence: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
      status: 'PENDING',
      decision_notes: null,
      reviewer_id: null,
      reviewed_at: null,
      created_at: daysAgoIso(1),
      is_demo_preview: true,
    },
    {
      review_id: 'DEMO-REV-002',
      grievance_id: 'demo-g-001',
      public_reference: 'DEMO-NND-001',
      category_label: 'Water Supply — Pipeline leakage',
      department_name: 'Water Supply Demo Unit',
      masked_complainant_label: 'Demo Citizen Session #A',
      policy: {
        decision: 'HUMAN_REVIEW',
        reason_codes: ['HIGH_URGENCY_OVERDUE', 'INCIDENT_CLUSTER_LINK'],
        sensitive: false,
        identity_hiding: false,
        auto_close_blocked: false,
        human_review_required: true,
        explanation:
          '[DEMO] Escalated for human verification because the case exceeded its demo SLA and belongs to incident cluster DEMO-INC-01.',
      },
      confidence: 0.93,
      ai_summary:
        '[DEMO AI Summary] Main pipeline leakage near Vazirabad Chowk affecting nearby supply.',
      supporting_evidence: ['HIGH_URGENCY_OVERDUE', 'DEMO-INC-01'],
      status: 'APPROVED',
      decision_notes: '[DEMO] Approved urgent dispatch to Water Supply Demo Unit.',
      reviewer_id: 'demo_reviewer_01',
      reviewed_at: hoursFromNowIso(-12),
      created_at: daysAgoIso(3),
      is_demo_preview: true,
    },
  ];
  const incidentsDetail: IncidentDetail[] = [
    {
      incident_id: 'DEMO-INC-01',
      incident_title: '[DEMO] Repeated water supply disruption in Vazirabad',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Vazirabad',
      status: 'OPEN',
      first_seen_at: daysAgoIso(4),
      last_seen_at: daysAgoIso(3),
      linked_references: ['DEMO-NND-001', 'DEMO-NND-002'],
    },
  ];
  const auditLogs: AuditEvent[] = [
    {
      event_id: 'demo-aud-001',
      actor_type: 'OFFICER',
      actor_id: 'demo_officer_01',
      agent_name: null,
      model_version: null,
      action: 'UPDATE_STATUS',
      entity_type: 'grievance',
      entity_id: 'DEMO-NND-001',
      confidence: null,
      reasoning_summary: '[DEMO] Crew dispatched for pipeline inspection.',
      policy_rule: 'DEMO_PREVIEW_ONLY',
      timestamp: daysAgoIso(2),
      result: 'SUCCESS',
    },
    {
      event_id: 'demo-aud-002',
      actor_type: 'AI_SYSTEM',
      actor_id: 'policy_agent',
      agent_name: 'policy_agent',
      model_version: 'demo-preview',
      action: 'SENSITIVE_POLICY_HOLD',
      entity_type: 'grievance',
      entity_id: 'DEMO-NND-006',
      confidence: 0.84,
      reasoning_summary: '[DEMO] Identity masked and queued for human review.',
      policy_rule: 'SENSITIVE_AUTO_CLOSE_BLOCKED',
      timestamp: daysAgoIso(1),
      result: 'PENDING_REVIEW',
    },
    {
      event_id: 'demo-aud-003',
      actor_type: 'OFFICER',
      actor_id: 'demo_officer_03',
      agent_name: null,
      model_version: null,
      action: 'UPDATE_STATUS',
      entity_type: 'grievance',
      entity_id: 'DEMO-NND-004',
      confidence: null,
      reasoning_summary: '[DEMO] Drain cleared and marked RESOLVED.',
      policy_rule: 'DEMO_PREVIEW_ONLY',
      timestamp: daysAgoIso(5),
      result: 'SUCCESS',
    },
  ];

  const supervisorData: SupervisorDashboardData = {
    workloads: [
      {
        department_id: 'DEMO-DEPT-WTR',
        department_name: 'Water Supply Demo Unit',
        open_cases: 3,
        at_risk_cases: 2,
        overdue_cases: 1,
        human_review_cases: 1,
      },
      {
        department_id: 'DEMO-DEPT-RDS',
        department_name: 'Roads & Infrastructure Demo Unit',
        open_cases: 1,
        at_risk_cases: 0,
        overdue_cases: 0,
        human_review_cases: 0,
      },
    ],
    escalations: [
      {
        escalation_id: 'demo-esc-001',
        grievance_id: 'demo-g-001',
        public_reference: 'DEMO-NND-001',
        department_name: 'Water Supply Demo Unit',
        risk_band: 'CRITICAL',
        predicted_risk: 0.91,
        remaining_hours: -18,
        due_at: hoursFromNowIso(-18),
        drivers: ['Overdue by 18h', 'High urgency'],
        recommended_action: '[DEMO] Dispatch repair crew and record verified inspection findings.',
        created_at: daysAgoIso(1),
        acknowledged: false,
      },
      {
        escalation_id: 'demo-esc-002',
        grievance_id: 'demo-g-002',
        public_reference: 'DEMO-NND-002',
        department_name: 'Water Supply Demo Unit',
        risk_band: 'HIGH',
        predicted_risk: 0.68,
        remaining_hours: 14,
        due_at: hoursFromNowIso(14),
        drivers: ['SLA due within 24h'],
        recommended_action: '[DEMO] Confirm pumping schedule and update citizen.',
        created_at: hoursFromNowIso(-6),
        acknowledged: false,
      },
    ],
    incidents: [
      {
        root_incident_id: 'DEMO-INC-01',
        title: '[DEMO] Repeated water supply disruption in Vazirabad',
        locality: 'Vazirabad',
        linked_references: ['DEMO-NND-001', 'DEMO-NND-002'],
        first_seen_at: daysAgoIso(4),
        last_seen_at: daysAgoIso(3),
        status: 'OPEN',
      },
    ],
    is_demo_preview: true,
  };

  return {
    enabled: true,
    role,
    actorId:
      role === 'OFFICER'
        ? 'demo_officer_01'
        : role === 'HUMAN_REVIEWER'
          ? 'demo_reviewer_01'
          : role === 'ADMIN'
            ? 'demo_collector_01'
            : 'demo_dept_head_01',
    departmentId: role === 'ADMIN' || role === 'HUMAN_REVIEWER' ? 'NANDED-DISTRICT' : 'DEMO-DEPT-ALL',
    departmentName: 'Nanded Demo Preview (Synthetic Data)',
    basePath: '/preview',
    async listGrievances() {
      return cases.map((c) => ({ ...c }));
    },
    async getGrievance(refOrId: string) {
      const needle = refOrId.trim().toUpperCase();
      const found = cases.find(
        (c) =>
          c.public_reference.toUpperCase() === needle ||
          c.grievance_id.toUpperCase() === needle
      );
      return found ? { ...found } : null;
    },
    async listDepartments() {
      return [...DEMO_DEPARTMENTS];
    },
    async assignGrievance(
      idOrRef: string,
      departmentId: string,
      reason: string,
      assigneeId?: string
    ) {
      const needle = idOrRef.trim().toUpperCase();
      const target = cases.find(
        (c) =>
          c.grievance_id.toUpperCase() === needle ||
          c.public_reference.toUpperCase() === needle
      );
      if (!target) throw new Error('Demo record not found.');
      const dept = DEMO_DEPARTMENTS.find((d) => d.department_id === departmentId);
      if (dept) {
        target.department_id = dept.department_id;
        target.department_name = dept.department_name;
      } else {
        target.department_id = departmentId;
      }
      if (assigneeId?.trim()) target.assignee_id = assigneeId.trim();
      const now = new Date().toISOString();
      target.status_history = [
        ...target.status_history,
        {
          status: target.status,
          timestamp: now,
          actor_type: role === 'HUMAN_REVIEWER' ? 'HUMAN_REVIEWER' : 'SUPERVISOR',
          note: `[DEMO] Reassigned to ${target.department_name}: ${reason}`,
        },
      ];
      auditLogs.unshift({
        event_id: `demo-aud-${Date.now()}`,
        actor_type: role === 'HUMAN_REVIEWER' ? 'HUMAN_REVIEWER' : 'SUPERVISOR',
        actor_id: role === 'HUMAN_REVIEWER' ? 'demo_reviewer_01' : 'demo_collector_01',
        agent_name: null,
        model_version: null,
        action: 'DEMO_REASSIGN_DEPARTMENT',
        entity_type: 'grievance',
        entity_id: target.public_reference,
        confidence: null,
        reasoning_summary: `[DEMO] Reassigned to ${target.department_name}: ${reason}`,
        policy_rule: 'SYNTHETIC_PREVIEW_ONLY',
        timestamp: now,
        result: 'SUCCESS',
      });
      return { ...target };
    },
    async listHumanReviews() {
      return reviewTasks.map((r) => ({ ...r }));
    },
    async submitReviewDecision(reviewId, decision, notes) {
      const task = reviewTasks.find((r) => r.review_id === reviewId);
      if (!task) throw new Error('Demo review task not found.');
      const now = new Date().toISOString();
      const cleanNotes = notes.trim() || `[DEMO] Recorded ${decision} decision.`;
      task.status = decision;
      task.decision_notes = cleanNotes;
      task.reviewer_id = 'demo_reviewer_01';
      task.reviewed_at = now;
      const linked = cases.find((c) => c.grievance_id === task.grievance_id);
      if (linked) {
        linked.status = decision === 'INFO_REQUESTED' ? 'WAITING_FOR_CITIZEN' : 'IN_PROGRESS';
        linked.status_history = [
          ...linked.status_history,
          {
            status: linked.status,
            timestamp: now,
            actor_type: 'HUMAN_REVIEWER',
            note: `[DEMO] Human Review decision (${decision}): ${cleanNotes}`,
          },
        ];
      }
      auditLogs.unshift({
        event_id: `demo-aud-${Date.now()}`,
        actor_type: 'HUMAN_REVIEWER',
        actor_id: 'demo_reviewer_01',
        agent_name: null,
        model_version: null,
        action: `DEMO_REVIEW_${decision}`,
        entity_type: 'grievance',
        entity_id: task.public_reference,
        confidence: null,
        reasoning_summary: cleanNotes,
        policy_rule: 'HUMAN_IN_THE_LOOP_REQUIRED',
        timestamp: now,
        result: 'SUCCESS',
      });
      return { ...task };
    },
    async getIncident(incidentId: string) {
      const found = incidentsDetail.find((i) => i.incident_id === incidentId);
      return found ? { ...found } : null;
    },
    async linkIncident(payload) {
      const now = new Date().toISOString();
      const existing = incidentsDetail[0];
      const refs = new Set([
        ...existing.linked_references,
        payload.primary_id_or_ref.toUpperCase(),
        payload.duplicate_id_or_ref.toUpperCase(),
      ]);
      existing.linked_references = Array.from(refs);
      existing.last_seen_at = now;
      supervisorData.incidents = [
        {
          root_incident_id: existing.incident_id,
          title: existing.incident_title,
          locality: existing.broad_location_locality,
          linked_references: [...existing.linked_references],
          first_seen_at: existing.first_seen_at,
          last_seen_at: existing.last_seen_at,
          status: existing.status,
        },
      ];
      auditLogs.unshift({
        event_id: `demo-aud-${Date.now()}`,
        actor_type: 'SUPERVISOR',
        actor_id: 'demo_collector_01',
        agent_name: null,
        model_version: null,
        action: 'DEMO_LINK_INCIDENT',
        entity_type: 'incident',
        entity_id: existing.incident_id,
        confidence: payload.similarity_score,
        reasoning_summary: `[DEMO] ${payload.explanation}`,
        policy_rule: 'INDIVIDUAL_GRIEVANCE_PRESERVED',
        timestamp: now,
        result: 'SUCCESS',
      });
      return { ...existing };
    },
    async updateGrievanceStatus(
      grievanceId: string,
      newStatus: GrievanceStatus,
      departmentId?: string,
      reason?: string
    ) {
      const target = cases.find((c) => c.grievance_id === grievanceId);
      if (!target) throw new Error('Demo record not found.');
      const now = new Date().toISOString();
      const note = reason?.trim() || `[DEMO] Updated to ${newStatus}`;
      target.status = newStatus;
      if (departmentId) {
        const dept = DEMO_DEPARTMENTS.find((d) => d.department_id === departmentId);
        if (dept) {
          target.department_id = dept.department_id;
          target.department_name = dept.department_name;
        }
      }
      target.status_history = [
        ...target.status_history,
        { status: newStatus, timestamp: now, actor_type: 'OFFICER', note: `[DEMO] ${note}` },
      ];
      auditLogs.unshift({
        event_id: `demo-aud-${Date.now()}`,
        actor_type: 'OFFICER',
        actor_id: 'demo_officer_01',
        agent_name: null,
        model_version: null,
        action: 'DEMO_UPDATE_STATUS',
        entity_type: 'grievance',
        entity_id: target.public_reference,
        confidence: null,
        reasoning_summary: `[DEMO] ${note}`,
        policy_rule: 'SYNTHETIC_PREVIEW_ONLY',
        timestamp: now,
        result: 'SUCCESS',
      });
      return { ...target };
    },
    async listHistoricalGrievances() {
      return [...DEMO_HISTORICAL];
    },
    async listNotifications() {
      return [...DEMO_NOTIFICATIONS];
    },
    async getSupervisorDashboard() {
      return {
        ...supervisorData,
        escalations: supervisorData.escalations.map((e) => ({ ...e })),
      };
    },
    async acknowledgeEscalation(escalationId: string) {
      const found = supervisorData.escalations.find((e) => e.escalation_id === escalationId);
      if (found) found.acknowledged = true;
    },
    async triggerSlaSweep(): Promise<SlaSweepSummary> {
      return {
        scanned_count: cases.length,
        warning_count: 2,
        escalated_count: 2,
        new_escalations_created: 0,
        overdue_count: 1,
        errors_count: 0,
        completed_at: new Date().toISOString(),
      };
    },
    async listAuditLogs(entityId?: string) {
      if (!entityId?.trim()) return [...auditLogs];
      const needle = entityId.trim().toUpperCase();
      return auditLogs.filter((a) => a.entity_id.toUpperCase().includes(needle));
    },
  };
}
