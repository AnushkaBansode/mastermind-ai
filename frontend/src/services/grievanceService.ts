import { apiRequest, isDemoPreviewEnabled } from './apiClient';
import {
  PREVIEW_CASES,
  PREVIEW_CATEGORIES,
  PREVIEW_DEPARTMENTS,
  PREVIEW_REVIEW_TASKS,
  PREVIEW_SUPERVISOR_DATA,
} from './demoPreviewData';
import type {
  CategoryMasterRecord,
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  HumanReviewTask,
  IntakeDraftFields,
  IntakeDraftResponse,
  SupervisorDashboardData,
  SupportedLanguage,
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

  async parseTextIntake(text: string, languageHint: SupportedLanguage): Promise<IntakeDraftResponse> {
    try {
      return await apiRequest<IntakeDraftResponse>('/api/intake/text', {
        method: 'POST',
        body: JSON.stringify({ text, language_hint: languageHint }),
      });
    } catch (error) {
      if (isDemoPreviewEnabled()) {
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
    try {
      const formData = new FormData();
      if (audioBlobOrFile) {
        formData.append('audio', audioBlobOrFile, 'grievance-voice.webm');
      }
      formData.append('language_hint', languageHint);
      if (transcriptOverride.trim()) {
        formData.append('transcript_override', transcriptOverride.trim());
      }
      return await apiRequest<IntakeDraftResponse>('/api/intake/voice', {
        method: 'POST',
        body: formData,
      });
    } catch (error) {
      if (isDemoPreviewEnabled()) {
        const effectiveText =
          transcriptOverride.trim() ||
          (languageHint === 'mr'
            ? 'आमच्या भागात गेल्या दोन दिवसांपासून नियमित सेवा खंडित आहे.'
            : languageHint === 'hi'
              ? 'हमारे इलाके में पिछले दो दिनों से सेवा बाधित है।'
              : 'Service disruption in Sample Block C since yesterday.');
        return buildPreviewDraft(effectiveText, languageHint, effectiveText);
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
      return await apiRequest<GrievanceCase>(`/api/intake/${encodeURIComponent(requestId)}/confirm`, {
        method: 'POST',
        idempotencyKey: requestId,
        body: JSON.stringify({
          confirmed: true,
          language,
          draft: confirmedDraft,
        }),
      });
    } catch (error) {
      if (isDemoPreviewEnabled()) {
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
      return await apiRequest<GrievanceCase>(`/api/grievances/${encodeURIComponent(referenceOrId)}`);
    } catch (error) {
      if (isDemoPreviewEnabled()) {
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

  async listGrievances(): Promise<GrievanceCase[]> {
    try {
      return await apiRequest<GrievanceCase[]>('/api/grievances');
    } catch (error) {
      if (isDemoPreviewEnabled()) return [...previewCasesStore];
      throw error;
    }
  },

  async updateGrievanceStatus(
    grievanceId: string,
    newStatus: GrievanceStatus,
    departmentId?: string
  ): Promise<GrievanceCase> {
    try {
      if (departmentId) {
        await apiRequest(`/api/grievances/${encodeURIComponent(grievanceId)}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({ department_id: departmentId }),
        });
      }
      return await apiRequest<GrievanceCase>(`/api/grievances/${encodeURIComponent(grievanceId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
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
      return await apiRequest<SupervisorDashboardData>('/api/dashboard/sla-risk');
    } catch (error) {
      if (isDemoPreviewEnabled()) return structuredClone(previewSupervisorStore);
      throw error;
    }
  },

  async acknowledgeEscalation(escalationId: string): Promise<void> {
    try {
      await apiRequest(`/api/dashboard/sla-risk/${encodeURIComponent(escalationId)}/acknowledge`, {
        method: 'POST',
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
      return await apiRequest<HumanReviewTask[]>('/api/reviews');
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
      return await apiRequest<HumanReviewTask>(`/api/reviews/${encodeURIComponent(reviewId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      });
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
};
