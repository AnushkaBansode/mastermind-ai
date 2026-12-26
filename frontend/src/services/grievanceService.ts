import {
  ApiError,
  apiRequest,
  getEffectiveStaffRole,
  getSavedCitizenReferences,
  isDemoPreviewEnabled,
  saveCitizenReference,
  setActiveIntakeRequestId,
  setLastPublicReference,
  shouldFallbackToPreview,
} from './apiClient';
import {
  PREVIEW_CASES,
  PREVIEW_CATEGORIES,
  PREVIEW_DEPARTMENTS,
  PREVIEW_REVIEW_TASKS,
  PREVIEW_SUPERVISOR_DATA,
} from './demoPreviewData';
import type {
  ActorType,
  AuditEvent,
  CategoryMasterRecord,
  DepartmentRecord,
  DuplicateCandidate,
  GrievanceCase,
  GrievanceStatus,
  HistoricalGrievanceRecord,
  HumanReviewTask,
  IncidentDetail,
  IntakeDraftFields,
  IntakeDraftResponse,
  NotificationRecord,
  PolicyDecisionCode,
  RagPrecedent,
  RiskBand,
  SlaPrediction,
  SlaSweepSummary,
  StatusTimelineEntry,
  SupervisorDashboardData,
  SupportedLanguage,
  SystemReadinessResponse,
  UrgencyLevel,
  WorkflowStepTrace,
} from '../types/grievance';

// In-memory preview store for interactive frontend verification when backend is offline
const previewCasesStore: GrievanceCase[] = [...PREVIEW_CASES];
const previewReviewsStore: HumanReviewTask[] = [...PREVIEW_REVIEW_TASKS];
const previewSupervisorStore: SupervisorDashboardData = structuredClone(PREVIEW_SUPERVISOR_DATA);

function buildPreviewDraft(
  text: string,
  language: SupportedLanguage,
  transcript: string | null = null
): IntakeDraftResponse {
  const lower = text.toLowerCase();
  const hasSensitiveHint =
    lower.includes('harass') ||
    lower.includes('bribe') ||
    lower.includes('anonymous') ||
    lower.includes('सुरक्षा') ||
    lower.includes('गोपनीय');

  const hasLocationHint =
    lower.includes('block') ||
    lower.includes('ward') ||
    lower.includes('taluka') ||
    lower.includes('नगर') ||
    lower.includes('तालुका') ||
    lower.includes('इलाका');

  const missingFields: string[] = [];
  const followUps: string[] = [];

  if (!hasLocationHint) {
    missingFields.push('broad_location_locality');
    followUps.push(
      language === 'mr'
        ? 'कृपया संबंधित परिसर, वॉर्ड किंवा तालुका नमूद करा.'
        : language === 'hi'
          ? 'कृपया संबंधित इलाका, वार्ड या तालुका दर्ज करें।'
          : 'Please specify the broad locality, ward, or taluka where this occurred.'
    );
  }

  return {
    request_id: `req-preview-${Date.now()}`,
    language,
    original_text: text,
    normalised_text: text.trim(),
    transcript,
    draft: {
      category_id: hasSensitiveHint ? 'PREVIEW-CAT-B' : 'PREVIEW-CAT-A',
      category_label: hasSensitiveHint
        ? 'Preview Category B (Awaiting CSV)'
        : 'Preview Category A (Awaiting CSV)',
      description: text.trim(),
      broad_location_taluka: hasLocationHint ? 'Sample Taluka (Preview)' : '',
      broad_location_locality: hasLocationHint ? 'Sample Locality (Preview)' : '',
      urgency: lower.includes('urgent') || lower.includes('तातडी') || lower.includes('तत्काल') ? 'high' : 'medium',
      contact_preference: 'SIMULATED_PORTAL_SINK',
      missing_fields: missingFields,
      follow_up_questions: followUps,
    },
    confidence: hasLocationHint ? 0.89 : 0.69,
    requires_confirmation: true,
    is_demo_preview: true,
  };
}

type RawBackendRecord = Record<string, any>;

function computeRemainingHours(dueAt: string | null | undefined): number | null {
  if (!dueAt) return null;
  const dueMs = Date.parse(dueAt);
  if (Number.isNaN(dueMs)) return null;
  return Number(((dueMs - Date.now()) / 3600000).toFixed(1));
}

function normalizeGrievanceCase(
  raw: RawBackendRecord,
  auditEvents: AuditEvent[] = []
): GrievanceCase {
  // Already normalized full shape (IntakeConfirmResponse or PREVIEW_CASES)
  const hasFullNested =
    raw.policy &&
    typeof raw.policy === 'object' &&
    raw.explainability &&
    typeof raw.explainability === 'object' &&
    raw.sla_prediction &&
    typeof raw.sla_prediction === 'object';

  const statusHistoryRaw = Array.isArray(raw.status_history) ? raw.status_history : [];
  const statusHistory: StatusTimelineEntry[] = statusHistoryRaw.map((entry: RawBackendRecord) => ({
    status: (entry.status ?? entry.to_status ?? raw.status ?? 'SUBMITTED') as GrievanceStatus,
    timestamp: String(entry.timestamp ?? entry.created_at ?? raw.created_at ?? new Date().toISOString()),
    actor_type: (entry.actor_type ?? 'SYSTEM') as StatusTimelineEntry['actor_type'],
    note: String(entry.note ?? ''),
  }));

  const notificationsRaw = Array.isArray(raw.notifications) ? raw.notifications : [];
  const notifications: NotificationRecord[] = notificationsRaw.map((n: RawBackendRecord) => ({
    notification_id: String(n.notification_id ?? ''),
    grievance_id: String(n.grievance_id ?? raw.grievance_id ?? ''),
    channel: String(n.channel ?? 'SIMULATED_PORTAL_SINK'),
    payload_redacted: String(n.payload_redacted ?? ''),
    simulated_status: String(n.simulated_status ?? 'SIMULATED_DELIVERED'),
    is_simulated: true,
    created_at: String(n.created_at ?? raw.created_at ?? new Date().toISOString()),
    event_type: typeof n.event_type === 'string' ? n.event_type : undefined,
    recipient_role: typeof n.recipient_role === 'string' ? n.recipient_role : undefined,
    public_reference: typeof n.public_reference === 'string' ? n.public_reference : undefined,
  }));

  const resolvedAudits: AuditEvent[] = Array.isArray(raw.audit_events)
    ? (raw.audit_events as AuditEvent[])
    : auditEvents;

  const resolvedPrecedents: RagPrecedent[] = Array.isArray(raw.precedents)
    ? (raw.precedents as RagPrecedent[])
    : [];
  const resolvedDuplicates: DuplicateCandidate[] = Array.isArray(raw.duplicate_candidates)
    ? (raw.duplicate_candidates as DuplicateCandidate[])
    : [];
  const resolvedWorkflowTrace: WorkflowStepTrace[] = Array.isArray(raw.workflow_trace)
    ? (raw.workflow_trace as WorkflowStepTrace[])
    : [];

  if (hasFullNested) {
    return {
      ...(raw as GrievanceCase),
      resolved_at: raw.resolved_at ?? null,
      status_history: statusHistory,
      notifications,
      audit_events: resolvedAudits,
      precedents: resolvedPrecedents,
      duplicate_candidates: resolvedDuplicates,
      workflow_trace: resolvedWorkflowTrace,
      langsmith_trace_url: raw.langsmith_trace_url ?? null,
    };
  }

  const remainingHours = computeRemainingHours(raw.due_at);
  const urgency = (raw.urgency ?? 'medium') as UrgencyLevel;
  const isOverdueFromClock = remainingHours !== null && remainingHours < 0;
  const riskBand: RiskBand = isOverdueFromClock
    ? 'CRITICAL'
    : remainingHours !== null && remainingHours <= 6
      ? 'CRITICAL'
      : remainingHours !== null && remainingHours <= 24
        ? 'HIGH'
        : urgency === 'high'
          ? 'HIGH'
          : 'LOW';

  const reasonCodes = Array.isArray(raw.policy_reason_codes)
    ? (raw.policy_reason_codes as string[])
    : [];
  const sensitive = Boolean(raw.sensitive);
  const identityHiding = Boolean(raw.identity_hiding);
  const policyDecision = (raw.policy_decision ?? (sensitive ? 'HUMAN_REVIEW' : 'AUTO_ELIGIBLE')) as PolicyDecisionCode;
  const status = (raw.status ?? 'SUBMITTED') as GrievanceStatus;
  const deptName = String(raw.department_name || raw.department_id || 'Pending Human Review');
  const catLabel = String(raw.category_label || raw.category_id || 'Unresolved (Pending Human Review)');

  const rawSla = raw.sla_prediction && typeof raw.sla_prediction === 'object' ? (raw.sla_prediction as RawBackendRecord) : null;
  const effectiveRemaining =
    rawSla && rawSla.remaining_hours !== undefined && rawSla.remaining_hours !== null
      ? Number(rawSla.remaining_hours)
      : remainingHours;
  const effectiveOverdue = effectiveRemaining !== null && effectiveRemaining < 0;
  const effectiveRiskBand: RiskBand = effectiveOverdue
    ? 'CRITICAL'
    : ((rawSla?.risk_band ?? rawSla?.risk_level ?? riskBand) as RiskBand);
  const slaState: 'WITHIN_SLA' | 'APPROACHING' | 'OVERDUE' = effectiveOverdue
    ? 'OVERDUE'
    : (effectiveRemaining !== null && effectiveRemaining <= 24) ||
        effectiveRiskBand === 'HIGH' ||
        effectiveRiskBand === 'CRITICAL'
      ? 'APPROACHING'
      : 'WITHIN_SLA';

  const normalizedSla: SlaPrediction = rawSla
    ? {
        predicted_risk: Number(rawSla.predicted_risk ?? rawSla.breach_probability ?? (effectiveOverdue ? 0.98 : 0.25)),
        risk_band: effectiveRiskBand,
        predicted_resolution_hours:
          rawSla.predicted_resolution_hours !== undefined && rawSla.predicted_resolution_hours !== null
            ? Number(rawSla.predicted_resolution_hours)
            : null,
        due_at: rawSla.due_at ?? raw.due_at ?? null,
        remaining_hours: effectiveRemaining,
        is_overdue: effectiveOverdue,
        sla_state: slaState,
        model_version: String(rawSla.model_version ?? rawSla.predicted_model ?? 'sla-predictor'),
        model_source: rawSla.model_source ?? undefined,
        drivers: Array.isArray(rawSla.drivers)
          ? (rawSla.drivers as string[])
          : Array.isArray(rawSla.risk_factors)
            ? (rawSla.risk_factors as string[])
            : [`Urgency=${urgency}`, `Policy=${policyDecision}`],
        escalation_triggered: Boolean(
          rawSla.escalation_triggered ?? (effectiveOverdue || (effectiveRemaining !== null && effectiveRemaining <= 24))
        ),
        recommended_action: String(
          rawSla.recommended_action ??
            (effectiveOverdue
              ? 'OVERDUE: Immediate departmental escalation and resolution action required.'
              : status === 'HUMAN_REVIEW'
                ? 'Queued for authorized human reviewer decision.'
                : `Assigned to ${deptName}.`)
        ),
        is_demo_sla_rule: Boolean(rawSla.is_demo_sla_rule),
        prediction_timestamp: rawSla.prediction_timestamp ?? undefined,
      }
    : {
        predicted_risk: effectiveOverdue ? 0.98 : riskBand === 'CRITICAL' ? 0.9 : riskBand === 'HIGH' ? 0.65 : 0.25,
        risk_band: effectiveRiskBand,
        predicted_resolution_hours: null,
        due_at: raw.due_at ?? null,
        remaining_hours: effectiveRemaining,
        is_overdue: effectiveOverdue,
        sla_state: slaState,
        model_version: 'deterministic-sla-fallback-v1',
        model_source: 'deterministic_fallback',
        drivers: [`Urgency=${urgency}`, `Policy=${policyDecision}`],
        escalation_triggered: effectiveOverdue || (effectiveRemaining !== null && effectiveRemaining <= 24),
        recommended_action: effectiveOverdue
          ? 'OVERDUE: Immediate departmental escalation and resolution action required.'
          : status === 'HUMAN_REVIEW'
            ? 'Queued for authorized human reviewer decision.'
            : `Assigned to ${deptName}.`,
      };

  const rawExp = raw.explainability && typeof raw.explainability === 'object' ? (raw.explainability as RawBackendRecord) : null;

  return {
    grievance_id: String(raw.grievance_id),
    public_reference: String(raw.public_reference),
    language: (raw.language ?? 'en') as SupportedLanguage,
    original_text: String(raw.original_text ?? ''),
    normalised_text: String(raw.normalised_text ?? ''),
    description: String(raw.description ?? raw.normalised_text ?? raw.original_text ?? ''),
    category_id: raw.category_id ?? null,
    category_label: catLabel,
    subcategory_label: String(raw.subcategory_label ?? ''),
    department_id: raw.department_id ?? null,
    department_name: deptName,
    assignee_id: raw.assignee_id ?? null,
    broad_location_taluka: String(raw.broad_location_taluka ?? ''),
    broad_location_locality: String(raw.broad_location_locality ?? ''),
    urgency,
    status,
    created_at: String(raw.created_at ?? new Date().toISOString()),
    due_at: raw.due_at ?? null,
    resolved_at: raw.resolved_at ?? null,
    sensitive,
    identity_hiding: identityHiding,
    complainant_display: String(
      raw.complainant_display ?? raw.citizen_session_display ?? 'Citizen Session'
    ),
    root_incident_id: raw.root_incident_id ?? null,
    ai_summary: String(raw.ai_summary || raw.normalised_text || raw.original_text || ''),
    confidence: Number(raw.confidence ?? 0),
    policy: {
      decision: policyDecision,
      reason_codes: reasonCodes,
      sensitive,
      identity_hiding: identityHiding,
      auto_close_blocked: Boolean(raw.auto_close_blocked ?? sensitive),
      human_review_required: status === 'HUMAN_REVIEW' || policyDecision === 'HUMAN_REVIEW',
      explanation: `Deterministic policy decision: ${policyDecision} (${reasonCodes.join(', ') || 'VALIDATED'}).`,
    },
    explainability: {
      category_reason:
        rawExp?.category_reason ??
        (raw.category_id
          ? `Category ${catLabel} validated against Category Master.`
          : 'Category left unresolved for authorized human review.'),
      department_reason:
        rawExp?.department_reason ??
        (raw.department_id
          ? `Mapped via Category Master to ${deptName}.`
          : 'Department assignment pending human review.'),
      sensitivity_reason:
        rawExp?.sensitivity_reason ??
        (sensitive || identityHiding
          ? 'Sensitive / identity-hiding policy safeguards active; AI auto-close blocked.'
          : 'No sensitivity flags triggered.'),
      duplicate_reason:
        rawExp?.duplicate_reason ??
        (resolvedDuplicates.length > 0
          ? `${resolvedDuplicates.length} related grievance match(es) detected; ticket preserved individually.`
          : raw.root_incident_id
            ? `Linked to recurring incident ${raw.root_incident_id}; ticket preserved individually.`
            : 'No linked duplicate incident.'),
      priority_sla_reason:
        rawExp?.priority_sla_reason ??
        (raw.due_at
          ? `Urgency=${urgency}; SLA deadline set deterministically from Category Master.`
          : `Urgency=${urgency}; SLA pending human category assignment.`),
      confidence: Number(rawExp?.confidence ?? raw.confidence ?? 0),
      supporting_evidence:
        Array.isArray(rawExp?.supporting_evidence) && rawExp.supporting_evidence.length > 0
          ? (rawExp.supporting_evidence as string[])
          : reasonCodes.length > 0
            ? reasonCodes
            : ['PostgreSQL verified grievance record'],
    },
    precedents: resolvedPrecedents,
    duplicate_candidates: resolvedDuplicates,
    sla_prediction: normalizedSla,
    workflow_trace: resolvedWorkflowTrace,
    langsmith_trace_url: raw.langsmith_trace_url ?? null,
    status_history: statusHistory,
    notifications,
    audit_events: resolvedAudits,
  };
}

function normalizeHumanReviewTask(
  raw: RawBackendRecord,
  linkedCase?: GrievanceCase
): HumanReviewTask {
  if (raw.policy && typeof raw.policy === 'object' && raw.category_label) {
    return raw as HumanReviewTask;
  }
  const reasonCodes = Array.isArray(raw.reason_codes) ? (raw.reason_codes as string[]) : [];
  const sensitive = Boolean(raw.sensitive);
  const identityHiding = Boolean(raw.identity_hiding);
  const decision = (raw.decision ?? 'PENDING') as HumanReviewTask['status'];
  return {
    review_id: String(raw.review_id),
    grievance_id: String(raw.grievance_id),
    public_reference: String(raw.public_reference),
    category_label: linkedCase?.category_label ?? 'Pending Category Verification',
    department_name: linkedCase?.department_name ?? 'Human Review Queue',
    masked_complainant_label: String(raw.masked_complainant_label ?? 'Identity Masked (Policy Protected)'),
    policy: {
      decision: 'HUMAN_REVIEW',
      reason_codes: reasonCodes,
      sensitive,
      identity_hiding: identityHiding,
      auto_close_blocked: Boolean(raw.auto_close_blocked ?? sensitive),
      human_review_required: true,
      explanation: sensitive
        ? 'Sensitive complaint routed to authorized human review; AI auto-close hard-blocked.'
        : `Routed to human review (${reasonCodes.join(', ') || 'POLICY_GATE'}).`,
    },
    confidence: linkedCase?.confidence ?? 0,
    ai_summary: linkedCase?.ai_summary ?? `Protected intake ${raw.public_reference}`,
    supporting_evidence: reasonCodes,
    status: decision,
    decision_notes: raw.reason ?? raw.decision_notes ?? null,
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

export const grievanceService = {
  async listCategories(): Promise<CategoryMasterRecord[]> {
    try {
      return await apiRequest<CategoryMasterRecord[]>('/api/categories');
    } catch (error) {
      if (isDemoPreviewEnabled()) return PREVIEW_CATEGORIES;
      throw error;
    }
  },

  async listDepartments(): Promise<DepartmentRecord[]> {
    try {
      return await apiRequest<DepartmentRecord[]>('/api/departments');
    } catch (error) {
      if (isDemoPreviewEnabled()) return PREVIEW_DEPARTMENTS;
      throw error;
    }
  },

  async listHistoricalGrievances(
    limitOrParams:
      | number
      | { category_id?: string; department_id?: string; limit?: number; offset?: number } = 20,
    offsetOrRole: number | ActorType = 0,
    optionalAuthRole?: ActorType
  ): Promise<HistoricalGrievanceRecord[]> {
    const params =
      typeof limitOrParams === 'number'
        ? {
            limit: limitOrParams,
            offset: typeof offsetOrRole === 'number' ? offsetOrRole : 0,
          }
        : limitOrParams;
    const explicitRole =
      typeof offsetOrRole !== 'number' ? offsetOrRole : optionalAuthRole;
    const effectiveRole =
      explicitRole ?? getEffectiveStaffRole(['SUPERVISOR', 'OFFICER', 'HUMAN_REVIEWER']);
    const query = new URLSearchParams();
    if (params.category_id) query.set('category_id', params.category_id);
    if (params.department_id) query.set('department_id', params.department_id);
    query.set('limit', String(params.limit ?? 100));
    query.set('offset', String(params.offset ?? 0));
    try {
      return await apiRequest<HistoricalGrievanceRecord[]>(
        `/api/grievances/history?${query.toString()}`,
        { requiresAuth: true, authRole: effectiveRole }
      );
    } catch (error) {
      if (shouldFallbackToPreview(error)) return [];
      throw error;
    }
  },

  async createIntakeSession(text: string, languageHint: SupportedLanguage): Promise<IntakeDraftResponse> {
    try {
      const response = await apiRequest<IntakeDraftResponse>('/api/intake/sessions', {
        method: 'POST',
        requiresAuth: true,
        authRole: 'CITIZEN',
        body: JSON.stringify({ text, language_hint: languageHint }),
      });
      setActiveIntakeRequestId(response.request_id);
      return response;
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        return buildPreviewDraft(text, languageHint, null);
      }
      throw error;
    }
  },

  async parseTextIntake(text: string, languageHint: SupportedLanguage): Promise<IntakeDraftResponse> {
    try {
      const response = await apiRequest<IntakeDraftResponse>('/api/intake/text', {
        method: 'POST',
        requiresAuth: true,
        authRole: 'CITIZEN',
        body: JSON.stringify({ text, language_hint: languageHint }),
      });
      setActiveIntakeRequestId(response.request_id);
      return response;
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        return buildPreviewDraft(text, languageHint, null);
      }
      throw error;
    }
  },

  async parseVoiceIntake(
    audioBlobOrFile: Blob | null,
    transcriptOverride: string,
    languageHint: SupportedLanguage
  ): Promise<IntakeDraftResponse> {
    const cleanedTranscript = transcriptOverride.trim();
    if (!cleanedTranscript && !audioBlobOrFile) {
      if (isDemoPreviewEnabled()) {
        const previewText =
          languageHint === 'mr'
            ? 'आमच्या भागात गेल्या दोन दिवसांपासून नियमित सेवा खंडित आहे.'
            : languageHint === 'hi'
              ? 'हमारे इलाके में पिछले दो दिनों से सेवा बाधित है।'
              : 'Service disruption in Sample Block C since yesterday.';
        return buildPreviewDraft(previewText, languageHint, previewText);
      }
      throw new Error('Please record audio, upload an audio file, or enter the transcript text.');
    }

    try {
      const formData = new FormData();
      formData.append('language_hint', languageHint);
      if (cleanedTranscript) {
        formData.append('transcript_override', cleanedTranscript);
      }
      if (audioBlobOrFile) {
        const filename =
          audioBlobOrFile instanceof File ? audioBlobOrFile.name : 'recorded-voice.webm';
        formData.append('audio_file', audioBlobOrFile, filename);
      }

      const response = await apiRequest<IntakeDraftResponse>('/api/intake/voice', {
        method: 'POST',
        requiresAuth: true,
        authRole: 'CITIZEN',
        body: formData,
      });
      setActiveIntakeRequestId(response.request_id);
      return {
        ...response,
        transcript: response.transcript ?? (cleanedTranscript || response.original_text),
      };
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        const fallbackText =
          cleanedTranscript ||
          (languageHint === 'mr'
            ? 'आमच्या भागात गेल्या दोन दिवसांपासून नियमित सेवा खंडित आहे.'
            : languageHint === 'hi'
              ? 'हमारे इलाके में पिछले दो दिनों से सेवा बाधित है।'
              : 'Service disruption in Sample Block C since yesterday.');
        return buildPreviewDraft(fallbackText, languageHint, fallbackText);
      }
      throw error;
    }
  },

  async getIntakeSession(requestId: string): Promise<IntakeDraftResponse> {
    return apiRequest<IntakeDraftResponse>(`/api/intake/sessions/${encodeURIComponent(requestId)}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  async submitClarification(requestId: string, responseText: string): Promise<IntakeDraftResponse> {
    try {
      const response = await apiRequest<IntakeDraftResponse>(
        `/api/intake/${encodeURIComponent(requestId)}/clarify`,
        {
          method: 'POST',
          requiresAuth: true,
          body: JSON.stringify({ response_text: responseText }),
        }
      );
      setActiveIntakeRequestId(response.request_id);
      return response;
    } catch (error) {
      if (shouldFallbackToPreview(error) && requestId.startsWith('req-preview-')) {
        return buildPreviewDraft(responseText, 'en', null);
      }
      throw error;
    }
  },

  async confirmAndSubmitDraft(
    requestId: string,
    confirmedDraft: IntakeDraftFields,
    language: SupportedLanguage,
    explicitlyConfirmed: boolean
  ): Promise<GrievanceCase> {
    if (!explicitlyConfirmed) {
      throw new Error('Explicit citizen confirmation is required before submitting a grievance.');
    }

    try {
      const raw = await apiRequest<RawBackendRecord>(`/api/intake/${encodeURIComponent(requestId)}/confirm`, {
        method: 'POST',
        requiresAuth: true,
        authRole: 'CITIZEN',
        idempotencyKey: requestId,
        body: JSON.stringify({
          confirmed: true,
          language,
          draft: confirmedDraft,
        }),
      });
      setActiveIntakeRequestId(null);
      const normalized = normalizeGrievanceCase(raw);
      setLastPublicReference(normalized.public_reference);
      saveCitizenReference(normalized.public_reference);
      return normalized;
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        const isSensitive = confirmedDraft.category_id === 'PREVIEW-CAT-B';
        const refNum = `GRV-PREVIEW-${String(previewCasesStore.length + 1).padStart(3, '0')}`;
        const now = new Date().toISOString();
        const due = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
        const created: GrievanceCase = {
          grievance_id: crypto.randomUUID ? crypto.randomUUID() : `preview-${Date.now()}`,
          public_reference: refNum,
          language,
          original_text: confirmedDraft.description,
          normalised_text: confirmedDraft.description,
          description: confirmedDraft.description,
          category_id: confirmedDraft.category_id,
          category_label: confirmedDraft.category_label,
          subcategory_label: 'UI Preview Submission',
          department_id: isSensitive ? 'PREVIEW-DEPT-02' : 'PREVIEW-DEPT-01',
          department_name: isSensitive
            ? 'Preview Department 02 — Protected Review (Awaiting CSV)'
            : 'Preview Department 01 (Awaiting department_directory.csv)',
          assignee_id: isSensitive ? 'preview_reviewer_01' : 'preview_officer_01',
          broad_location_taluka: confirmedDraft.broad_location_taluka || 'Preview Taluka',
          broad_location_locality: isSensitive
            ? 'Redacted for Privacy'
            : confirmedDraft.broad_location_locality || 'Preview Locality',
          urgency: confirmedDraft.urgency,
          status: isSensitive ? 'HUMAN_REVIEW' : 'ASSIGNED',
          created_at: now,
          due_at: due,
          sensitive: isSensitive,
          identity_hiding: isSensitive,
          complainant_display: isSensitive ? 'Identity Masked (Policy Protected)' : 'Citizen Session (Preview)',
          root_incident_id: null,
          ai_summary: `AI Summary (Preview): ${confirmedDraft.description}`,
          confidence: 0.88,
          policy: {
            decision: isSensitive ? 'HUMAN_REVIEW' : 'AUTO_ELIGIBLE',
            reason_codes: isSensitive ? ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'] : ['PREVIEW_POLICY_CHECKS_PASSED'],
            sensitive: isSensitive,
            identity_hiding: isSensitive,
            auto_close_blocked: isSensitive,
            human_review_required: isSensitive,
            explanation: isSensitive
              ? 'Preview safety gate: routed to Human Review; AI auto-close blocked.'
              : 'Preview safety gate passed after explicit citizen confirmation.',
          },
          explainability: {
            category_reason: `Preview category selected (${confirmedDraft.category_label}).`,
            department_reason: 'Resolved from preview department mapping placeholder.',
            sensitivity_reason: isSensitive ? 'Sensitive/identity-hiding preview flag active.' : 'No sensitivity flags triggered.',
            duplicate_reason: 'No duplicate link assigned in offline UI preview.',
            priority_sla_reason: `Urgency set to ${confirmedDraft.urgency}; awaiting official CSV SLA configuration.`,
            confidence: 0.88,
            supporting_evidence: ['Explicit citizen confirmation recorded'],
          },
          precedents: [],
          duplicate_candidates: [],
          sla_prediction: {
            predicted_risk: confirmedDraft.urgency === 'high' ? 0.64 : 0.25,
            risk_band: confirmedDraft.urgency === 'high' ? 'HIGH' : 'LOW',
            predicted_resolution_hours: 20,
            due_at: due,
            remaining_hours: 24,
            model_version: 'preview-rules-baseline-v0',
            drivers: ['Preview submission baseline'],
            escalation_triggered: false,
            recommended_action: 'Track case in Citizen Tracker or Officer Workbench.',
            is_demo_sla_rule: true,
          },
          workflow_trace: [
            { node_name: 'intake', status: 'completed', summary: 'Citizen confirmed structured draft', confidence: 0.88, duration_ms: 210, timestamp: now },
            { node_name: 'policy_sensitivity', status: isSensitive ? 'human_gate' : 'completed', summary: isSensitive ? 'Routed to human review' : 'Policy passed', confidence: 0.88, duration_ms: 15, timestamp: now },
            { node_name: 'action', status: isSensitive ? 'human_gate' : 'completed', summary: `Created ${refNum}`, confidence: 0.88, duration_ms: 19, timestamp: now },
          ],
          langsmith_trace_url: null,
          status_history: [
            { status: 'SUBMITTED', timestamp: now, actor_type: 'CITIZEN', note: 'Citizen confirmed structured draft.' },
            {
              status: isSensitive ? 'HUMAN_REVIEW' : 'ASSIGNED',
              timestamp: now,
              actor_type: 'AI_SYSTEM',
              note: isSensitive ? 'Queued for authorized human review.' : 'Assigned in UI preview store.',
            },
          ],
          notifications: [
            {
              notification_id: `NOTIF-${Date.now()}`,
              grievance_id: refNum,
              channel: 'SIMULATED_PORTAL_SINK',
              payload_redacted: `Simulated receipt: Reference ${refNum} recorded.`,
              simulated_status: 'SIMULATED_DELIVERED',
              is_simulated: true,
              created_at: now,
            },
          ],
          audit_events: [
            {
              event_id: `AUD-${Date.now()}`,
              actor_type: 'AI_SYSTEM',
              actor_id: 'action_agent',
              agent_name: 'action_agent',
              model_version: 'preview-adapter',
              action: 'CREATE_GRIEVANCE',
              entity_type: 'grievance',
              entity_id: refNum,
              confidence: 0.88,
              reasoning_summary: 'Created grievance after explicit citizen confirmation.',
              policy_rule: 'BR-02_CITIZEN_CONFIRMATION_REQUIRED',
              timestamp: now,
              result: 'SUCCESS',
            },
          ],
          is_demo_preview: true,
        };
        previewCasesStore.unshift(created);
        setLastPublicReference(created.public_reference);
        saveCitizenReference(created.public_reference);
        if (isSensitive) {
          previewReviewsStore.unshift({
            review_id: `REV-${Date.now()}`,
            grievance_id: created.grievance_id,
            public_reference: created.public_reference,
            category_label: created.category_label,
            department_name: created.department_name,
            masked_complainant_label: created.complainant_display,
            policy: created.policy,
            confidence: created.confidence,
            ai_summary: created.ai_summary,
            supporting_evidence: created.explainability.supporting_evidence,
            status: 'PENDING',
            decision_notes: null,
            created_at: now,
            is_demo_preview: true,
          });
        }
        return created;
      }
      throw error;
    }
  },

  async getGrievanceByReference(
    referenceOrId: string,
    authRole: ActorType = 'CITIZEN'
  ): Promise<GrievanceCase | null> {
    try {
      const raw = await apiRequest<RawBackendRecord>(`/api/grievances/${encodeURIComponent(referenceOrId)}`, {
        requiresAuth: true,
        authRole,
      });
      const audits =
        authRole === 'CITIZEN'
          ? []
          : await apiRequest<AuditEvent[]>(
              `/api/audit-logs?entity_id=${encodeURIComponent(raw.grievance_id)}`,
              { requiresAuth: true, authRole }
            ).catch(() => [] as AuditEvent[]);
      return normalizeGrievanceCase(raw, audits);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      if (shouldFallbackToPreview(error)) {
        const needle = referenceOrId.trim().toUpperCase();
        return (
          previewCasesStore.find(
            (item) => item.public_reference.toUpperCase() === needle || item.grievance_id.toUpperCase() === needle
          ) ?? null
        );
      }
      throw error;
    }
  },

  async listCitizenScopedGrievances(): Promise<GrievanceCase[]> {
    const refs = new Set<string>(getSavedCitizenReferences());
    try {
      const notifRows = await apiRequest<RawBackendRecord[]>('/api/notifications?limit=50', {
        requiresAuth: true,
        authRole: 'CITIZEN',
      }).catch(() => [] as RawBackendRecord[]);
      for (const n of notifRows) {
        if (typeof n.public_reference === 'string' && n.public_reference.trim()) {
          refs.add(n.public_reference.trim());
        }
      }
      if (refs.size === 0) return [];
      const fetched = await Promise.all(
        Array.from(refs).map(async (ref) => {
          try {
            return await this.getGrievanceByReference(ref, 'CITIZEN');
          } catch {
            return null;
          }
        })
      );
      return fetched
        .filter((item): item is GrievanceCase => item !== null)
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        if (refs.size > 0) {
          return previewCasesStore.filter((item) => refs.has(item.public_reference));
        }
        return previewCasesStore.slice(0, 2);
      }
      throw error;
    }
  },

  async listGrievances(
    params: { status?: string; department_id?: string; limit?: number; offset?: number } = {},
    authRole?: ActorType
  ): Promise<GrievanceCase[]> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER']);
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.department_id) query.set('department_id', params.department_id);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : '';
    try {
      const [rows, audits] = await Promise.all([
        apiRequest<RawBackendRecord[]>(`/api/grievances${qs}`, {
          requiresAuth: true,
          authRole: effectiveRole,
        }),
        apiRequest<AuditEvent[]>('/api/audit-logs', {
          requiresAuth: true,
          authRole: effectiveRole,
        }).catch(() => [] as AuditEvent[]),
      ]);
      return rows.map((row) => {
        const caseAudits = audits.filter((evt) => evt.entity_id === row.grievance_id);
        return normalizeGrievanceCase(row, caseAudits);
      });
    } catch (error) {
      if (shouldFallbackToPreview(error)) return [...previewCasesStore];
      throw error;
    }
  },

  async assignGrievance(
    grievanceId: string,
    departmentId: string,
    assigneeId?: string | null,
    reason?: string,
    authRole?: ActorType
  ): Promise<GrievanceCase> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['OFFICER', 'SUPERVISOR']);
    const raw = await apiRequest<RawBackendRecord>(`/api/grievances/${encodeURIComponent(grievanceId)}/assign`, {
      method: 'PATCH',
      requiresAuth: true,
      authRole: effectiveRole,
      body: JSON.stringify({
        department_id: departmentId,
        assignee_id: assigneeId ?? undefined,
        reason:
          reason && reason.trim().length >= 3
            ? reason.trim()
            : `Department assigned to ${departmentId} via Staff Portal.`,
      }),
    });
    return normalizeGrievanceCase(raw);
  },

  async updateGrievanceStatus(
    grievanceId: string,
    newStatus: GrievanceStatus,
    departmentId?: string,
    currentDepartmentId?: string | null,
    reason?: string,
    authRole?: ActorType
  ): Promise<GrievanceCase> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER']);
    const cleanReason =
      reason && reason.trim().length >= 3
        ? reason.trim()
        : `Status transitioned to ${newStatus} via Staff Portal.`;
    try {
      if (departmentId && departmentId !== currentDepartmentId) {
        await apiRequest(`/api/grievances/${encodeURIComponent(grievanceId)}/assign`, {
          method: 'PATCH',
          requiresAuth: true,
          authRole: effectiveRole,
          body: JSON.stringify({
            department_id: departmentId,
            reason: `Department assigned to ${departmentId}: ${cleanReason}`,
          }),
        });
      }
      const raw = await apiRequest<RawBackendRecord>(`/api/grievances/${encodeURIComponent(grievanceId)}/status`, {
        method: 'PATCH',
        requiresAuth: true,
        authRole: effectiveRole,
        body: JSON.stringify({
          status: newStatus,
          reason: cleanReason,
        }),
      });
      const audits = await apiRequest<AuditEvent[]>(
        `/api/audit-logs?entity_id=${encodeURIComponent(raw.grievance_id)}`,
        { requiresAuth: true, authRole: effectiveRole }
      ).catch(() => [] as AuditEvent[]);
      return normalizeGrievanceCase(raw, audits);
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        const target = previewCasesStore.find((c) => c.grievance_id === grievanceId);
        if (!target) throw new Error('Grievance not found in preview store.');
        const now = new Date().toISOString();
        target.status = newStatus;
        if (departmentId) {
          const dept = PREVIEW_DEPARTMENTS.find((d) => d.department_id === departmentId);
          if (dept) {
            target.department_id = dept.department_id;
            target.department_name = dept.department_name;
          }
        }
        target.status_history.push({
          status: newStatus,
          timestamp: now,
          actor_type: 'OFFICER',
          note: 'Authorized officer update recorded in preview mode.',
        });
        target.audit_events.unshift({
          event_id: `AUD-${Date.now()}`,
          actor_type: 'OFFICER',
          actor_id: 'preview_officer_01',
          agent_name: null,
          model_version: null,
          action: 'UPDATE_STATUS',
          entity_type: 'grievance',
          entity_id: target.grievance_id,
          confidence: null,
          reasoning_summary: `Officer transitioned status to ${newStatus}.`,
          policy_rule: 'VALIDATED_OFFICER_ACTION',
          timestamp: now,
          result: 'SUCCESS',
        });
        return { ...target };
      }
      throw error;
    }
  },

  async getSupervisorDashboard(): Promise<SupervisorDashboardData> {
    try {
      return await apiRequest<SupervisorDashboardData>('/api/dashboard/sla-risk', {
        requiresAuth: true,
        authRole: 'SUPERVISOR',
      });
    } catch (error) {
      if (shouldFallbackToPreview(error)) return structuredClone(previewSupervisorStore);
      throw error;
    }
  },

  async acknowledgeEscalation(escalationId: string): Promise<void> {
    try {
      await apiRequest(`/api/dashboard/sla-risk/${encodeURIComponent(escalationId)}/acknowledge`, {
        method: 'POST',
        requiresAuth: true,
        authRole: 'SUPERVISOR',
      });
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        const found = previewSupervisorStore.escalations.find((e) => e.escalation_id === escalationId);
        if (found) found.acknowledged = true;
        return;
      }
      throw error;
    }
  },

  async listHumanReviews(authRole?: ActorType): Promise<HumanReviewTask[]> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
    try {
      const [reviewRows, grievanceRows] = await Promise.all([
        apiRequest<RawBackendRecord[]>('/api/reviews', {
          requiresAuth: true,
          authRole: effectiveRole,
        }),
        apiRequest<RawBackendRecord[]>('/api/grievances', {
          requiresAuth: true,
          authRole: effectiveRole,
        }).catch(() => [] as RawBackendRecord[]),
      ]);
      const byId = new Map<string, GrievanceCase>(
        grievanceRows.map((row) => {
          const normalized = normalizeGrievanceCase(row);
          return [normalized.grievance_id, normalized];
        })
      );
      return reviewRows.map((row) => {
        const linked = byId.get(String(row.grievance_id));
        const task = normalizeHumanReviewTask(row, linked);
        return linked ? { ...task, linked_case: linked } : task;
      });
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        return previewReviewsStore.map((r) => ({
          ...r,
          linked_case: previewCasesStore.find((c) => c.grievance_id === r.grievance_id),
        }));
      }
      throw error;
    }
  },

  async submitReviewDecision(
    reviewId: string,
    decision: 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED',
    notes: string,
    authRole?: ActorType
  ): Promise<HumanReviewTask> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
    try {
      const reasonText =
        notes.trim().length >= 3
          ? notes.trim()
          : `Human reviewer recorded ${decision} decision via Review Queue.`;
      const raw = await apiRequest<RawBackendRecord>(`/api/reviews/${encodeURIComponent(reviewId)}/decision`, {
        method: 'POST',
        requiresAuth: true,
        authRole: effectiveRole,
        body: JSON.stringify({ decision, reason: reasonText }),
      });
      return normalizeHumanReviewTask(raw);
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        const task = previewReviewsStore.find((r) => r.review_id === reviewId);
        if (!task) throw new Error('Review task not found in preview store.');
        task.status = decision;
        task.decision_notes = notes || `Reviewer selected ${decision}`;
        const linkedCase = previewCasesStore.find((c) => c.grievance_id === task.grievance_id);
        if (linkedCase) {
          const now = new Date().toISOString();
          linkedCase.status =
            decision === 'INFO_REQUESTED' ? 'WAITING_FOR_CITIZEN' : 'IN_PROGRESS';
          linkedCase.status_history.push({
            status: linkedCase.status,
            timestamp: now,
            actor_type: 'HUMAN_REVIEWER',
            note: `Human reviewer recorded ${decision}: ${task.decision_notes}`,
          });
          linkedCase.audit_events.unshift({
            event_id: `AUD-${Date.now()}`,
            actor_type: 'HUMAN_REVIEWER',
            actor_id: 'preview_reviewer_01',
            agent_name: null,
            model_version: null,
            action: `REVIEW_${decision}`,
            entity_type: 'grievance',
            entity_id: linkedCase.grievance_id,
            confidence: null,
            reasoning_summary: task.decision_notes,
            policy_rule: 'HUMAN_IN_THE_LOOP_DECISION',
            timestamp: now,
            result: 'SUCCESS',
          });
        }
        return { ...task };
      }
      throw error;
    }
  },

  async listNotifications(
    limit = 20,
    authRole?: ActorType,
    filters: { grievance_ref?: string; event_type?: string } = {}
  ): Promise<NotificationRecord[]> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['SUPERVISOR', 'OFFICER', 'HUMAN_REVIEWER']);
    const query = new URLSearchParams({ limit: String(limit) });
    if (filters.grievance_ref) query.set('grievance_ref', filters.grievance_ref);
    if (filters.event_type) query.set('event_type', filters.event_type);
    const path = `/api/notifications?${query.toString()}`;
    const mapRows = (rows: RawBackendRecord[]): NotificationRecord[] =>
      rows.map((n) => ({
        notification_id: String(n.notification_id ?? ''),
        grievance_id: String(n.grievance_id ?? ''),
        channel: String(n.channel ?? 'SIMULATED_PORTAL_SINK'),
        payload_redacted: String(n.payload_redacted ?? ''),
        simulated_status: String(n.simulated_status ?? 'SIMULATED_DELIVERED'),
        is_simulated: true,
        created_at: String(n.created_at ?? new Date().toISOString()),
        event_type: typeof n.event_type === 'string' ? n.event_type : undefined,
        recipient_role: typeof n.recipient_role === 'string' ? n.recipient_role : undefined,
        public_reference: typeof n.public_reference === 'string' ? n.public_reference : undefined,
      }));
    if (isDemoPreviewEnabled()) {
      const connected = await apiRequest<RawBackendRecord[]>(path, {
        requiresAuth: true,
        authRole: effectiveRole,
      }).catch(() => null);
      if (connected) return mapRows(connected);
      return previewCasesStore.flatMap((c) => c.notifications).slice(0, limit);
    }
    const rows = await apiRequest<RawBackendRecord[]>(path, {
      requiresAuth: true,
      authRole: effectiveRole,
    });
    return mapRows(rows);
  },

  async getIncidentById(incidentId: string, authRole?: ActorType): Promise<IncidentDetail> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER']);
    return apiRequest<IncidentDetail>(`/api/incidents/${encodeURIComponent(incidentId)}`, {
      requiresAuth: true,
      authRole: effectiveRole,
    });
  },

  async listAuditLogs(
    params: { entity_id?: string; actor_type?: string; limit?: number; offset?: number } = {},
    authRole?: ActorType
  ): Promise<AuditEvent[]> {
    const effectiveRole = authRole ?? getEffectiveStaffRole(['SUPERVISOR', 'HUMAN_REVIEWER', 'OFFICER']);
    const query = new URLSearchParams();
    if (params.entity_id) query.set('entity_id', params.entity_id);
    if (params.actor_type) query.set('actor_type', params.actor_type);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : '';
    try {
      return await apiRequest<AuditEvent[]>(`/api/audit-logs${qs}`, {
        requiresAuth: true,
        authRole: effectiveRole,
      });
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        return previewCasesStore.flatMap((c) => c.audit_events).slice(0, params.limit ?? 50);
      }
      throw error;
    }
  },

  async getReadinessStatus(strict = false): Promise<SystemReadinessResponse> {
    try {
      return await apiRequest<SystemReadinessResponse>(`/api/health/ready?strict=${strict ? 'true' : 'false'}`);
    } catch (error) {
      if (shouldFallbackToPreview(error)) {
        return {
          status: 'not_ready',
          auth_mode: 'unknown',
          timestamp: new Date().toISOString(),
          checks: {
            database: { status: 'unavailable', dialect: 'offline-preview', postgres_configured: false },
            master_data: { status: 'unavailable', categories_count: 0, departments_count: 0 },
            checkpointer: { status: 'unavailable', persistent_postgres: false },
            sla_model: { status: 'unavailable', path_configured: false },
            rag_vector_store: { status: 'unavailable', indexed_vectors: 0 },
            sla_scheduler: { enabled: false, runs: 0, errors: 0 },
          },
        };
      }
      throw error;
    }
  },

  async triggerSlaSweep(): Promise<SlaSweepSummary> {
    return apiRequest<SlaSweepSummary>('/api/dashboard/sla-risk/sweep', {
      method: 'POST',
      requiresAuth: true,
      authRole: 'SUPERVISOR',
    });
  },

  async registerCitizenAccount(payload: {
    full_name: string;
    email: string;
    mobile_number: string;
    password: string;
    confirm_password?: string;
    preferred_language: SupportedLanguage;
    privacy_consent: boolean;
  }): Promise<{
    account_id?: string;
    actor_id?: string;
    actor_type?: 'CITIZEN';
    citizen_session_id?: string;
    preferred_language?: SupportedLanguage;
    is_active?: boolean;
    is_verified?: boolean;
    verification_status?: string;
    verification_required?: boolean;
    verification_provider?: string;
    consent_accepted_at?: string;
    message: string;
  }> {
    return apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async requestPasswordReset(payload: {
    email: string;
    role_hint: string;
    language_hint?: SupportedLanguage;
  }): Promise<{
    accepted?: boolean;
    delivery_configured?: boolean;
    delivery_status?: 'sent' | 'pending_external_provider';
    provider?: string;
    expires_in_seconds?: number;
    message: string;
  }> {
    return apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async confirmPasswordReset(payload: {
    token: string;
    new_password: string;
    confirm_password?: string;
  }): Promise<{
    reset_completed: boolean;
    actor_type: 'CITIZEN';
    verification_required: boolean;
    message: string;
  }> {
    return apiRequest('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
