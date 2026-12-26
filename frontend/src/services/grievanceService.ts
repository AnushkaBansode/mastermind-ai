import {
  ApiError,
  apiRequest,
  isDemoPreviewEnabled,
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
  AuditEvent,
  CategoryMasterRecord,
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  HistoricalGrievanceRecord,
  HumanReviewTask,
  IncidentDetail,
  IntakeDraftFields,
  IntakeDraftResponse,
  NotificationRecord,
  PolicyDecisionCode,
  RiskBand,
  SlaSweepSummary,
  StatusTimelineEntry,
  SupervisorDashboardData,
  SupportedLanguage,
  UrgencyLevel,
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

  if (hasFullNested) {
    return {
      ...(raw as GrievanceCase),
      status_history: statusHistory,
      notifications,
      audit_events: resolvedAudits,
      precedents: Array.isArray(raw.precedents) ? raw.precedents : [],
      duplicate_candidates: Array.isArray(raw.duplicate_candidates) ? raw.duplicate_candidates : [],
      workflow_trace: Array.isArray(raw.workflow_trace) ? raw.workflow_trace : [],
      langsmith_trace_url: raw.langsmith_trace_url ?? null,
    };
  }

  const remainingHours = computeRemainingHours(raw.due_at);
  const urgency = (raw.urgency ?? 'medium') as UrgencyLevel;
  const riskBand: RiskBand =
    remainingHours !== null && remainingHours <= 6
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
      category_reason: raw.category_id
        ? `Category ${catLabel} validated against Category Master.`
        : 'Category left unresolved for authorized human review.',
      department_reason: raw.department_id
        ? `Mapped via Category Master to ${deptName}.`
        : 'Department assignment pending human review.',
      sensitivity_reason: sensitive || identityHiding
        ? 'Sensitive / identity-hiding policy safeguards active; AI auto-close blocked.'
        : 'No sensitivity flags triggered.',
      duplicate_reason: raw.root_incident_id
        ? `Linked to recurring incident ${raw.root_incident_id}; ticket preserved individually.`
        : 'No linked duplicate incident.',
      priority_sla_reason: raw.due_at
        ? `Urgency=${urgency}; SLA deadline set deterministically from Category Master.`
        : `Urgency=${urgency}; SLA pending human category assignment.`,
      confidence: Number(raw.confidence ?? 0),
      supporting_evidence: reasonCodes.length > 0 ? reasonCodes : ['PostgreSQL verified grievance record'],
    },
    precedents: Array.isArray(raw.precedents) ? raw.precedents : [],
    duplicate_candidates: Array.isArray(raw.duplicate_candidates) ? raw.duplicate_candidates : [],
    sla_prediction:
      raw.sla_prediction && typeof raw.sla_prediction === 'object'
        ? (raw.sla_prediction as GrievanceCase['sla_prediction'])
        : {
            predicted_risk: riskBand === 'CRITICAL' ? 0.9 : riskBand === 'HIGH' ? 0.65 : 0.25,
            risk_band: riskBand,
            predicted_resolution_hours: null,
            due_at: raw.due_at ?? null,
            remaining_hours: remainingHours,
            model_version: 'deterministic-sla-fallback-v1',
            model_source: 'deterministic_fallback',
            drivers: [`Urgency=${urgency}`, `Policy=${policyDecision}`],
            escalation_triggered: remainingHours !== null && remainingHours <= 24,
            recommended_action:
              status === 'HUMAN_REVIEW'
                ? 'Queued for authorized human reviewer decision.'
                : `Assigned to ${deptName}.`,
          },
    workflow_trace: [],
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
    reviewer_id: typeof raw.reviewer_id === 'string' ? raw.reviewer_id : null,
    reviewed_at: typeof raw.reviewed_at === 'string' ? raw.reviewed_at : null,
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

export const grievanceService = {
  /**
   * Fetches categories strictly from the live backend API (GET /api/categories).
   * Never falls back to fabricated placeholder fixtures.
   */
  async listCategoriesLive(): Promise<CategoryMasterRecord[]> {
    return apiRequest<CategoryMasterRecord[]>('/api/categories');
  },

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

  async listHistoricalGrievances(limit = 20, offset = 0): Promise<HistoricalGrievanceRecord[]> {
    try {
      return await apiRequest<HistoricalGrievanceRecord[]>(
        `/api/grievances/history?limit=${limit}&offset=${offset}`,
        { requiresAuth: true, authRole: 'OFFICER' }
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

  async getGrievanceByReference(referenceOrId: string): Promise<GrievanceCase | null> {
    try {
      const raw = await apiRequest<RawBackendRecord>(`/api/grievances/${encodeURIComponent(referenceOrId)}`, {
        requiresAuth: true,
        authRole: 'CITIZEN',
      });
      return normalizeGrievanceCase(raw);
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

  async listGrievances(
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'OFFICER'
  ): Promise<GrievanceCase[]> {
    try {
      const [rows, audits] = await Promise.all([
        apiRequest<RawBackendRecord[]>('/api/grievances', {
          requiresAuth: true,
          authRole,
        }),
        apiRequest<AuditEvent[]>('/api/audit-logs', {
          requiresAuth: true,
          authRole,
        }).catch(() => [] as AuditEvent[]),
      ]);
      return rows.map((row) => {
        const caseAudits = audits.filter((evt) => evt.entity_id === row.grievance_id);
        return normalizeGrievanceCase(row, caseAudits);
      });
    } catch (error) {
      if (isDemoPreviewEnabled()) return [...previewCasesStore];
      throw error;
    }
  },

  async getIncident(
    incidentId: string,
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'SUPERVISOR'
  ): Promise<IncidentDetail | null> {
    try {
      return await apiRequest<IncidentDetail>(
        `/api/incidents/${encodeURIComponent(incidentId)}`,
        { requiresAuth: true, authRole }
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },

  async linkIncident(
    payload: {
      primary_id_or_ref: string;
      duplicate_id_or_ref: string;
      similarity_score: number;
      explanation: string;
    },
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'SUPERVISOR'
  ): Promise<IncidentDetail> {
    return apiRequest<IncidentDetail>('/api/incidents/link', {
      method: 'POST',
      requiresAuth: true,
      authRole,
      body: JSON.stringify(payload),
    });
  },

  async assignGrievance(
    idOrRef: string,
    departmentId: string,
    reason: string,
    assigneeId?: string,
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'HUMAN_REVIEWER'
  ): Promise<GrievanceCase> {
    const body: Record<string, string> = { department_id: departmentId, reason: reason.trim() };
    if (assigneeId?.trim()) body.assignee_id = assigneeId.trim();
    const raw = await apiRequest<RawBackendRecord>(
      `/api/grievances/${encodeURIComponent(idOrRef)}/assign`,
      {
        method: 'PATCH',
        requiresAuth: true,
        authRole,
        body: JSON.stringify(body),
      }
    );
    return normalizeGrievanceCase(raw);
  },

  async getGrievanceForStaff(
    referenceOrId: string,
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'OFFICER'
  ): Promise<GrievanceCase | null> {
    try {
      const raw = await apiRequest<RawBackendRecord>(
        `/api/grievances/${encodeURIComponent(referenceOrId)}`,
        {
          requiresAuth: true,
          authRole,
        }
      );
      const audits = await apiRequest<AuditEvent[]>(
        `/api/audit-logs?entity_id=${encodeURIComponent(String(raw.grievance_id))}`,
        { requiresAuth: true, authRole }
      ).catch(() => [] as AuditEvent[]);
      return normalizeGrievanceCase(raw, audits);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      if (isDemoPreviewEnabled()) {
        const needle = referenceOrId.trim().toUpperCase();
        return (
          previewCasesStore.find(
            (item) =>
              item.public_reference.toUpperCase() === needle ||
              item.grievance_id.toUpperCase() === needle
          ) ?? null
        );
      }
      throw error;
    }
  },

  async listAuditLogs(
    entityId?: string,
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' = 'SUPERVISOR',
    limit = 100
  ): Promise<AuditEvent[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (entityId?.trim()) params.set('entity_id', entityId.trim());
    try {
      return await apiRequest<AuditEvent[]>(`/api/audit-logs?${params.toString()}`, {
        requiresAuth: true,
        authRole,
      });
    } catch (error) {
      if (isDemoPreviewEnabled()) {
        const all = previewCasesStore.flatMap((c) => c.audit_events);
        return entityId
          ? all.filter((evt) => evt.entity_id === entityId).slice(0, limit)
          : all.slice(0, limit);
      }
      throw error;
    }
  },

  async listRoleNotifications(
    authRole: 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER',
    limit = 30
  ): Promise<NotificationRecord[]> {
    try {
      const rows = await apiRequest<RawBackendRecord[]>(`/api/notifications?limit=${limit}`, {
        requiresAuth: true,
        authRole,
      });
      return rows.map((n) => ({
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
    } catch (error) {
      if (isDemoPreviewEnabled()) {
        return previewCasesStore.flatMap((c) => c.notifications).slice(0, limit);
      }
      throw error;
    }
  },

  async updateGrievanceStatus(
    grievanceId: string,
    newStatus: GrievanceStatus,
    departmentId?: string,
    reason?: string,
    assigneeId?: string
  ): Promise<GrievanceCase> {
    const cleanedReason = reason?.trim();
    const effectiveStatusReason =
      cleanedReason && cleanedReason.length >= 3
        ? cleanedReason
        : `Status transitioned to ${newStatus} via Officer Workbench.`;
    const effectiveAssignReason =
      cleanedReason && cleanedReason.length >= 3
        ? cleanedReason
        : `Department assigned to ${departmentId} via Officer Workbench.`;
    try {
      if (departmentId) {
        const assignPayload: Record<string, string> = {
          department_id: departmentId,
          reason: effectiveAssignReason,
        };
        if (assigneeId?.trim()) assignPayload.assignee_id = assigneeId.trim();
        await apiRequest(`/api/grievances/${encodeURIComponent(grievanceId)}/assign`, {
          method: 'PATCH',
          requiresAuth: true,
          authRole: 'OFFICER',
          body: JSON.stringify(assignPayload),
        });
      }
      const raw = await apiRequest<RawBackendRecord>(`/api/grievances/${encodeURIComponent(grievanceId)}/status`, {
        method: 'PATCH',
        requiresAuth: true,
        authRole: 'OFFICER',
        body: JSON.stringify({
          status: newStatus,
          reason: effectiveStatusReason,
        }),
      });
      const audits = await apiRequest<AuditEvent[]>(
        `/api/audit-logs?entity_id=${encodeURIComponent(raw.grievance_id)}`,
        { requiresAuth: true, authRole: 'OFFICER' }
      ).catch(() => [] as AuditEvent[]);
      return normalizeGrievanceCase(raw, audits);
    } catch (error) {
      if (isDemoPreviewEnabled()) {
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
        if (assigneeId?.trim()) target.assignee_id = assigneeId.trim();
        target.status_history.push({
          status: newStatus,
          timestamp: now,
          actor_type: 'OFFICER',
          note: effectiveStatusReason,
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
          reasoning_summary: effectiveStatusReason,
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
      if (isDemoPreviewEnabled()) return structuredClone(previewSupervisorStore);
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
      if (isDemoPreviewEnabled()) {
        const found = previewSupervisorStore.escalations.find((e) => e.escalation_id === escalationId);
        if (found) found.acknowledged = true;
        return;
      }
      throw error;
    }
  },

  async listHumanReviews(): Promise<HumanReviewTask[]> {
    try {
      const [reviewRows, grievanceRows] = await Promise.all([
        apiRequest<RawBackendRecord[]>('/api/reviews', {
          requiresAuth: true,
          authRole: 'HUMAN_REVIEWER',
        }),
        apiRequest<RawBackendRecord[]>('/api/grievances', {
          requiresAuth: true,
          authRole: 'HUMAN_REVIEWER',
        }).catch(() => [] as RawBackendRecord[]),
      ]);
      const byId = new Map<string, GrievanceCase>(
        grievanceRows.map((row) => {
          const normalized = normalizeGrievanceCase(row);
          return [normalized.grievance_id, normalized];
        })
      );
      return reviewRows.map((row) => normalizeHumanReviewTask(row, byId.get(String(row.grievance_id))));
    } catch (error) {
      if (isDemoPreviewEnabled()) return [...previewReviewsStore];
      throw error;
    }
  },

  async submitReviewDecision(
    reviewId: string,
    decision: 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED',
    notes: string
  ): Promise<HumanReviewTask> {
    try {
      const reasonText =
        notes.trim().length >= 3
          ? notes.trim()
          : `Human reviewer recorded ${decision} decision via Review Queue.`;
      const raw = await apiRequest<RawBackendRecord>(`/api/reviews/${encodeURIComponent(reviewId)}/decision`, {
        method: 'POST',
        requiresAuth: true,
        authRole: 'HUMAN_REVIEWER',
        body: JSON.stringify({ decision, reason: reasonText }),
      });
      return normalizeHumanReviewTask(raw);
    } catch (error) {
      if (isDemoPreviewEnabled()) {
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

  async listCitizenNotifications(limit = 50): Promise<NotificationRecord[]> {
    const rows = await apiRequest<RawBackendRecord[]>(
      `/api/notifications?limit=${limit}`,
      { requiresAuth: true, authRole: 'CITIZEN' }
    );
    return rows.map((n) => ({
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
  },

  async listNotifications(limit = 20): Promise<NotificationRecord[]> {
    if (isDemoPreviewEnabled()) {
      const connected = await apiRequest<RawBackendRecord[]>(
        `/api/notifications?limit=${limit}`,
        { requiresAuth: true, authRole: 'SUPERVISOR' }
      ).catch(() => null);
      if (connected) {
        return connected.map((n) => ({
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
      }
      return previewCasesStore.flatMap((c) => c.notifications).slice(0, limit);
    }
    const rows = await apiRequest<RawBackendRecord[]>(`/api/notifications?limit=${limit}`, {
      requiresAuth: true,
      authRole: 'SUPERVISOR',
    });
    return rows.map((n) => ({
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
  },

  async triggerSlaSweep(): Promise<SlaSweepSummary> {
    return apiRequest<SlaSweepSummary>('/api/dashboard/sla-risk/sweep', {
      method: 'POST',
      requiresAuth: true,
      authRole: 'SUPERVISOR',
    });
  },
};
