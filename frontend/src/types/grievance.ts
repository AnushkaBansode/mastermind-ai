export type SupportedLanguage = 'en' | 'mr' | 'hi';

export type GrievanceStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'TRIAGED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'WAITING_FOR_CITIZEN'
  | 'HUMAN_REVIEW'
  | 'RESOLVED'
  | 'CLOSED';

export type PolicyDecisionCode = 'AUTO_ELIGIBLE' | 'HUMAN_REVIEW' | 'BLOCKED';
export type RiskBand = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type UrgencyLevel = 'low' | 'medium' | 'high';
export type ActorType = 'AI_SYSTEM' | 'CITIZEN' | 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER';
export type StaffRole = 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER';
export type BackendAuthMode = 'development' | 'production' | 'unknown';

export interface ActorIdentity {
  actor_type: ActorType;
  actor_id: string;
  department_id?: string | null;
  session_id?: string | null;
}

/**
 * Mirrors the columns specified in the HackFusion Participant Dataset Usage Guide
 * for grievance_category_master.csv without hardcoding values.
 */
export interface CategoryMasterRecord {
  category_id: string;
  category: string;
  subcategory: string;
  responsible_department_id: string;
  responsible_department?: string;
  default_assignee: string;
  sla_days: number | null;
  sensitive: boolean;
  identity_hiding: boolean;
  default_priority: string;
  auto_resolution_allowed: boolean;
  policy_note?: string;
  is_demo_placeholder?: boolean;
}

/**
 * Mirrors department_directory.csv columns from the Participant Dataset Usage Guide.
 */
export interface DepartmentRecord {
  department_id: string;
  department_name: string;
  service_scope: string;
  jurisdiction_type: string;
  jurisdiction_mapping: string;
  contact_channel: string;
  mock_webhook_id: string;
  is_demo_placeholder?: boolean;
}

export interface IntakeDraftFields {
  category_id: string | null;
  category_label: string;
  description: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  urgency: UrgencyLevel;
  contact_preference: string;
  missing_fields: string[];
  follow_up_questions: string[];
}

export interface IntakeClassificationSummary {
  category_id: string | null;
  category_name: string | null;
  classification_confidence: number;
  classification_uncertain: boolean;
  alternative_categories: Array<{
    category_id: string;
    category_name: string;
    subcategory: string;
    confidence: number;
  }>;
  classification_reason: string;
}

export interface IntakePolicySummary {
  decision: PolicyDecisionCode | null;
  reason_codes: string[];
  sensitive: boolean;
  identity_hiding: boolean;
  auto_close_blocked: boolean;
  human_review_required: boolean;
  ai_resolution_allowed: boolean;
  explanation: string;
}

export interface IntakeDraftResponse {
  request_id: string;
  status?: string;
  language: SupportedLanguage;
  is_code_mixed?: boolean;
  detected_languages?: SupportedLanguage[];
  original_text: string;
  normalised_text: string;
  transcript: string | null;
  draft: IntakeDraftFields;
  confidence: number;
  requires_confirmation: boolean;
  clarification_required?: boolean;
  clarification_complete?: boolean;
  clarification_turn_count?: number;
  clarification_questions?: string[];
  policy?: IntakePolicySummary;
  classification?: IntakeClassificationSummary;
  workflow_trace?: WorkflowStepTrace[];
  langsmith_trace_url?: string | null;
  simulated_notification?: string | null;
  is_demo_preview?: boolean;
}

export interface PolicyDecision {
  decision: PolicyDecisionCode;
  reason_codes: string[];
  sensitive: boolean;
  identity_hiding: boolean;
  auto_close_blocked: boolean;
  human_review_required: boolean;
  explanation: string;
}

export interface RagPrecedent {
  historical_case_id: string;
  similarity_score: number;
  matched_excerpt: string;
  resolution_summary: string;
  outcome_status: string;
  advisory_only: true;
  trust_level?: 'UNTRUSTED_HISTORICAL_REFERENCE';
  policy_override_permitted?: boolean;
  reference_notice?: string;
}

export interface DuplicateCandidate {
  grievance_id: string;
  public_reference: string;
  similarity_score: number;
  locality_match: boolean;
  time_window_match: boolean;
  combined_score: number;
  root_incident_id: string | null;
  explanation: string;
}

export interface SlaPrediction {
  predicted_risk: number;
  risk_band: RiskBand;
  predicted_resolution_hours: number | null;
  due_at: string | null;
  remaining_hours: number | null;
  model_version: string;
  model_source?: string;
  prediction_timestamp?: string;
  drivers: string[];
  escalation_triggered: boolean;
  recommended_action: string;
  is_demo_sla_rule?: boolean;
}

export interface ExplainabilityBreakdown {
  category_reason: string;
  department_reason: string;
  sensitivity_reason: string;
  duplicate_reason: string;
  priority_sla_reason: string;
  confidence: number;
  supporting_evidence: string[];
}

export interface WorkflowStepTrace {
  node_name:
    | 'intake'
    | 'language_understanding'
    | 'information_extraction'
    | 'clarification'
    | 'category_classification'
    | 'policy_validation'
    | 'policy_sensitivity'
    | 'confirmation_gate'
    | 'rag'
    | 'duplicate_detection'
    | 'department_assignment'
    | 'sla_prediction'
    | 'action';
  status: 'completed' | 'waiting_confirmation' | 'human_gate' | 'pending';
  summary: string;
  confidence: number | null;
  duration_ms: number | null;
  timestamp: string;
}

export interface AuditEvent {
  event_id: string;
  actor_type: ActorType;
  actor_id: string;
  agent_name: string | null;
  model_version: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  confidence: number | null;
  reasoning_summary: string;
  policy_rule: string | null;
  timestamp: string;
  result: 'SUCCESS' | 'BLOCKED' | 'PENDING_REVIEW';
}

export interface NotificationRecord {
  notification_id: string;
  grievance_id: string;
  channel: string;
  payload_redacted: string;
  simulated_status: string;
  is_simulated: true;
  created_at: string;
  event_type?: string;
  recipient_role?: string;
  public_reference?: string | null;
}

export interface SlaSweepSummary {
  scanned_count: number;
  warning_count: number;
  escalated_count: number;
  new_escalations_created: number;
  overdue_count: number;
  errors_count: number;
  completed_at: string;
}

export interface StatusTimelineEntry {
  status: GrievanceStatus;
  timestamp: string;
  actor_type: ActorType;
  note: string;
}

export interface GrievanceCase {
  grievance_id: string;
  public_reference: string;
  language: SupportedLanguage;
  original_text: string;
  normalised_text: string;
  description: string;
  category_id: string | null;
  category_label: string;
  subcategory_label: string;
  department_id: string | null;
  department_name: string;
  assignee_id: string | null;
  broad_location_taluka: string;
  broad_location_locality: string;
  urgency: UrgencyLevel;
  status: GrievanceStatus;
  created_at: string;
  due_at: string | null;
  sensitive: boolean;
  identity_hiding: boolean;
  complainant_display: string;
  root_incident_id: string | null;
  ai_summary: string;
  confidence: number;
  policy: PolicyDecision;
  explainability: ExplainabilityBreakdown;
  precedents: RagPrecedent[];
  duplicate_candidates: DuplicateCandidate[];
  sla_prediction: SlaPrediction;
  workflow_trace: WorkflowStepTrace[];
  langsmith_trace_url: string | null;
  status_history: StatusTimelineEntry[];
  notifications: NotificationRecord[];
  audit_events: AuditEvent[];
  is_demo_preview?: boolean;
}

export interface HumanReviewTask {
  review_id: string;
  grievance_id: string;
  public_reference: string;
  category_label: string;
  department_name: string;
  masked_complainant_label: string;
  policy: PolicyDecision;
  confidence: number;
  ai_summary: string;
  supporting_evidence: string[];
  status: 'PENDING' | 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED';
  decision_notes: string | null;
  reviewer_id?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  is_demo_preview?: boolean;
}

export interface IncidentDetail {
  incident_id: string;
  incident_title: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  status: string;
  first_seen_at: string;
  last_seen_at: string;
  linked_references: string[];
}

export interface HistoricalGrievanceRecord {
  grievance_id: string;
  complaint_text: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  submission_date: string;
  resolution_date: string | null;
  status: string;
  resolution_text: string | null;
  citizen_feedback: string;
  priority: string;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  resolution_actor: string;
  ai_auto_closed: boolean;
  data_origin: string;
}

export interface DepartmentWorkloadStat {
  department_id: string;
  department_name: string;
  open_cases: number;
  at_risk_cases: number;
  overdue_cases: number;
  human_review_cases: number;
}

export interface IncidentClusterSummary {
  root_incident_id: string;
  title: string;
  locality: string;
  linked_references: string[];
  first_seen_at: string;
  last_seen_at: string;
  status: string;
}

export interface EscalationAlert {
  escalation_id: string;
  grievance_id: string;
  public_reference: string;
  department_name: string;
  risk_band: RiskBand;
  predicted_risk: number;
  remaining_hours: number;
  due_at: string;
  drivers: string[];
  recommended_action: string;
  created_at: string;
  acknowledged: boolean;
}

export interface SupervisorDashboardData {
  workloads: DepartmentWorkloadStat[];
  escalations: EscalationAlert[];
  incidents: IncidentClusterSummary[];
  is_demo_preview?: boolean;
}
