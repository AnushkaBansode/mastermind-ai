import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { LanguageProvider } from '../context/LanguageContext';
import { ThemeProvider } from '../context/ThemeContext';

function renderAt(initialRoute = '/') {
  return render(
    <ThemeProvider>
      <LanguageProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </LanguageProvider>
    </ThemeProvider>
  );
}

const SAMPLE_CATEGORIES = [
  {
    category_id: 'C001',
    category: 'Roads and Infrastructure',
    subcategory: 'Potholes / damaged roads',
    responsible_department_id: 'D001',
    default_assignee: 'Public Works Department - Duty Officer (Demo)',
    sla_days: 5,
    sensitive: false,
    identity_hiding: false,
    default_priority: 'HIGH',
    auto_resolution_allowed: true,
  },
  {
    category_id: 'C017',
    category: 'Women and Child Welfare',
    subcategory: 'Women safety / harassment concern',
    responsible_department_id: 'D017',
    default_assignee: 'District Women Support Cell - Duty Officer (Demo)',
    sla_days: 1,
    sensitive: true,
    identity_hiding: true,
    default_priority: 'CRITICAL',
    auto_resolution_allowed: false,
  },
];

describe('Layer 3.9 Frontend Intake Workflow Integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('authenticates citizen, submits text, runs clarification turn, and confirms grievance', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);

      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify(SAMPLE_CATEGORIES), { status: 200 });
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'mock-citizen-jwt-token',
            token_type: 'bearer',
            actor_type: 'CITIZEN',
            actor_id: 'cit-test',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/text')) {
        expect(headers.get('Authorization')).toBe('Bearer mock-citizen-jwt-token');
        return new Response(
          JSON.stringify({
            request_id: 'req-live-001',
            status: 'CLARIFICATION_REQUIRED',
            language: 'mr',
            is_code_mixed: true,
            detected_languages: ['mr', 'en'],
            original_text: 'आमच्या road वर potholes आहेत.',
            normalised_text: 'Road has severe potholes.',
            transcript: null,
            draft: {
              category_id: 'C001',
              category_label: 'Roads and Infrastructure — Potholes / damaged roads',
              description: 'Road has severe potholes.',
              broad_location_taluka: '',
              broad_location_locality: '',
              urgency: 'high',
              contact_preference: 'portal',
              missing_fields: ['location', 'incident_date'],
              follow_up_questions: ['Where is this issue located (ward, sector, or road)?'],
            },
            confidence: 0.86,
            requires_confirmation: true,
            clarification_required: true,
            clarification_complete: false,
            clarification_turn_count: 0,
            clarification_questions: ['Where is this issue located (ward, sector, or road)?'],
            policy: {
              decision: 'HUMAN_REVIEW',
              reason_codes: ['CLARIFICATION_REQUIRED'],
              sensitive: false,
              identity_hiding: false,
              auto_close_blocked: false,
              human_review_required: false,
              ai_resolution_allowed: false,
              explanation: 'Clarification needed before submission.',
            },
            classification: {
              category_id: 'C001',
              category_name: 'Roads and Infrastructure',
              classification_confidence: 0.86,
              classification_uncertain: false,
              alternative_categories: [],
              classification_reason: 'Matched potholes on road.',
            },
            workflow_trace: [
              {
                node_name: 'intake',
                status: 'completed',
                summary: 'Analyzed Marathi-English complaint.',
                confidence: 0.86,
                duration_ms: 45,
                timestamp: '2026-12-10T07:00:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/req-live-001/clarify')) {
        expect(headers.get('Authorization')).toBe('Bearer mock-citizen-jwt-token');
        return new Response(
          JSON.stringify({
            request_id: 'req-live-001',
            status: 'POLICY_APPROVED',
            language: 'mr',
            is_code_mixed: true,
            detected_languages: ['mr', 'en'],
            original_text: 'आमच्या road वर potholes आहेत.',
            normalised_text: 'Road has severe potholes.',
            transcript: null,
            draft: {
              category_id: 'C001',
              category_label: 'Roads and Infrastructure — Potholes / damaged roads',
              description: 'Road has severe potholes at Ward 4, Market Road.',
              broad_location_taluka: 'Haveli',
              broad_location_locality: 'Ward 4, Market Road',
              urgency: 'high',
              contact_preference: 'portal',
              missing_fields: [],
              follow_up_questions: [],
            },
            confidence: 0.91,
            requires_confirmation: true,
            clarification_required: false,
            clarification_complete: true,
            clarification_turn_count: 1,
            clarification_questions: [],
            policy: {
              decision: 'AUTO_ELIGIBLE',
              reason_codes: ['POLICY_CHECKS_PASSED'],
              sensitive: false,
              identity_hiding: false,
              auto_close_blocked: false,
              human_review_required: false,
              ai_resolution_allowed: true,
              explanation: 'Category C001 validated.',
            },
            classification: {
              category_id: 'C001',
              category_name: 'Roads and Infrastructure',
              classification_confidence: 0.91,
              classification_uncertain: false,
              alternative_categories: [],
              classification_reason: 'Matched C001.',
            },
            workflow_trace: [
              {
                node_name: 'intake',
                status: 'completed',
                summary: 'Clarification applied.',
                confidence: 0.91,
                duration_ms: 30,
                timestamp: '2026-12-10T07:01:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/req-live-001/confirm')) {
        expect(headers.get('Authorization')).toBe('Bearer mock-citizen-jwt-token');
        expect(headers.get('Idempotency-Key')).toBe('req-live-001');
        const body = JSON.parse(String(init?.body || '{}'));
        expect(body.confirmed).toBe(true);
        return new Response(
          JSON.stringify({
            grievance_id: 'grv-uuid-101',
            public_reference: 'GRV-2026-ABC123',
            request_id: 'req-live-001',
            language: 'mr',
            original_text: 'आमच्या road वर potholes आहेत.',
            normalised_text: 'Road has severe potholes.',
            description: body.draft.description,
            category_id: 'C001',
            category_label: 'Roads and Infrastructure — Potholes / damaged roads',
            subcategory_label: 'Potholes / damaged roads',
            department_id: 'D001',
            department_name: 'Public Works Department',
            assignee_id: 'Public Works Department - Duty Officer (Demo)',
            broad_location_taluka: 'Haveli',
            broad_location_locality: 'Ward 4, Market Road',
            urgency: 'high',
            status: 'ASSIGNED',
            created_at: '2026-12-10T07:02:00Z',
            due_at: '2026-12-15T07:02:00Z',
            sensitive: false,
            identity_hiding: false,
            complainant_display: 'sess-test',
            root_incident_id: null,
            ai_summary: 'Road has severe potholes at Ward 4, Market Road.',
            confidence: 0.91,
            policy: {
              decision: 'AUTO_ELIGIBLE',
              reason_codes: ['POLICY_CHECKS_PASSED'],
              sensitive: false,
              identity_hiding: false,
              auto_close_blocked: false,
              human_review_required: false,
              explanation: 'Category C001 validated.',
            },
            explainability: {
              category_reason: 'Matched C001.',
              department_reason: 'Mapped to Public Works Department.',
              sensitivity_reason: 'No sensitivity flags triggered.',
              duplicate_reason: 'None.',
              priority_sla_reason: 'SLA 5 days.',
              confidence: 0.91,
              supporting_evidence: ['Explicit citizen confirmation recorded'],
            },
            precedents: [],
            duplicate_candidates: [],
            sla_prediction: {
              predicted_risk: 0.65,
              risk_band: 'HIGH',
              predicted_resolution_hours: 120,
              due_at: '2026-12-15T07:02:00Z',
              remaining_hours: 120,
              model_version: 'category-master-sla-rule-v1',
              drivers: ['Urgency=high'],
              escalation_triggered: false,
              recommended_action: 'Assigned to officer.',
            },
            workflow_trace: [
              {
                node_name: 'action',
                status: 'completed',
                summary: 'Persisted GRV-2026-ABC123.',
                confidence: 0.91,
                duration_ms: 25,
                timestamp: '2026-12-10T07:02:00Z',
              },
            ],
            langsmith_trace_url: null,
            status_history: [],
            notifications: [],
            audit_events: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ detail: 'Unexpected endpoint' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: /^continue as citizen$/i }));
    await waitFor(
      () => {
        expect(screen.getByRole('link', { name: /register grievance/i })).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
    fireEvent.click(screen.getByRole('link', { name: /register grievance/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/describe your grievance/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/describe your grievance/i), {
      target: { value: 'आमच्या road वर potholes आहेत.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /analyze & build structured draft/i }));

    await waitFor(() => {
      expect(screen.getByText(/original complaint \(preserved\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/code-mixed/i)).toBeInTheDocument();
    expect(screen.getByText(/clarification required/i)).toBeInTheDocument();

    // Submit clarification reply
    fireEvent.change(screen.getByLabelText(/enter the missing location, date, or details/i), {
      target: { value: 'Ward 4, Market Road since 2026-12-09' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit clarification/i }));

    await waitFor(() => {
      expect(screen.getByText(/clarification complete/i)).toBeInTheDocument();
    });

    // Edit description before confirming
    fireEvent.change(screen.getByLabelText(/structured description/i), {
      target: { value: 'Confirmed: Severe potholes at Ward 4, Market Road.' },
    });

    fireEvent.click(screen.getByRole('checkbox', { name: /i have reviewed the structured complaint details/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm & submit grievance/i }));

    await waitFor(() => {
      expect(screen.getByText('GRV-2026-ABC123')).toBeInTheDocument();
    });
    expect(screen.getByText(/ID: grv-uuid-101/i)).toBeInTheDocument();
    expect(screen.getByText('Public Works Department')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('mastermind_active_intake_request_id')).toBeNull();
  });

  it('recovers active intake session, surfaces 410 session expiry, and displays human review & API errors', async () => {
    window.sessionStorage.setItem('mastermind_active_intake_request_id', 'req-restore-99');

    let restoreMode: 'ok' | 'expired' = 'ok';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify(SAMPLE_CATEGORIES), { status: 200 });
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'mock-citizen-jwt-token',
            token_type: 'bearer',
            actor_type: 'CITIZEN',
            actor_id: 'cit-test',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/sessions/req-restore-99')) {
        if (restoreMode === 'expired') {
          return new Response(JSON.stringify({ detail: 'Intake workflow session has expired.' }), {
            status: 410,
          });
        }
        return new Response(
          JSON.stringify({
            request_id: 'req-restore-99',
            status: 'HUMAN_REVIEW_REQUIRED',
            language: 'hi',
            is_code_mixed: false,
            detected_languages: ['hi'],
            original_text: 'महिला सुरक्षा के लिए तत्काल सहायता चाहिए।',
            normalised_text: 'Urgent women safety concern.',
            transcript: null,
            draft: {
              category_id: 'C017',
              category_label: 'Women and Child Welfare — Women safety / harassment concern',
              description: 'Urgent women safety concern.',
              broad_location_taluka: 'Protected (Identity Masked)',
              broad_location_locality: 'Protected (Identity Masked)',
              urgency: 'high',
              contact_preference: 'Identity Protected',
              missing_fields: [],
              follow_up_questions: [],
            },
            confidence: 0.91,
            requires_confirmation: true,
            clarification_required: false,
            clarification_complete: true,
            clarification_turn_count: 0,
            clarification_questions: [],
            policy: {
              decision: 'HUMAN_REVIEW',
              reason_codes: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
              sensitive: true,
              identity_hiding: true,
              auto_close_blocked: true,
              human_review_required: true,
              ai_resolution_allowed: false,
              explanation: 'Protected sensitive grievance routed to human review.',
            },
            classification: {
              category_id: 'C017',
              category_name: 'Women and Child Welfare',
              classification_confidence: 0.91,
              classification_uncertain: false,
              alternative_categories: [],
              classification_reason: 'Matched C017.',
            },
            workflow_trace: [],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/text')) {
        return new Response(JSON.stringify({ detail: 'Validation error from backend API.' }), {
          status: 400,
        });
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId: 'cit-rest-1', sessionId: 'sess-rest-1', accessToken: 'cit-jwt' })
    );

    const firstView = renderAt('/citizen/register-grievance');
    await waitFor(() => {
      expect(screen.getByText(/restored your active intake draft session/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/human review required by policy/i)).toBeInTheDocument();
    expect(screen.getByText(/identity protected \(masked\)/i)).toBeInTheDocument();

    // Switch to Marathi and Hindi to verify localization of new draft/human-review labels
    const langSelector = screen.getByLabelText(/language/i);
    fireEvent.change(langSelector, { target: { value: 'mr' } });
    expect(screen.getByText('धोरणानुसार मानवी पुनरावलोकन आवश्यक')).toBeInTheDocument();
    fireEvent.change(langSelector, { target: { value: 'hi' } });
    expect(screen.getByText('नीति के अनुसार मानव समीक्षा आवश्यक')).toBeInTheDocument();
    fireEvent.change(langSelector, { target: { value: 'en' } });

    firstView.unmount();

    // Session expired 410 recovery path
    restoreMode = 'expired';
    window.sessionStorage.setItem('mastermind_active_intake_request_id', 'req-restore-99');
    renderAt('/citizen/register-grievance');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/session expired/i);
    });
    expect(window.sessionStorage.getItem('mastermind_active_intake_request_id')).toBeNull();

    // Backend 400 ApiError surfaces cleanly instead of falling back to preview mode
    fireEvent.change(screen.getByLabelText(/describe your grievance/i), {
      target: { value: 'Short complaint text' },
    });
    fireEvent.click(screen.getByRole('button', { name: /analyze & build structured draft/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Validation error from backend API/i);
    });
  });

  it('hides preview banner when backend health passes and loads live history, supervisor, and reviewer data', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);

      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', database_dialect: 'postgresql', postgres_configured: true }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify(SAMPLE_CATEGORIES), { status: 200 });
      }
      if (url.endsWith('/api/departments')) {
        return new Response(
          JSON.stringify([
            {
              department_id: 'D001',
              department_name: 'Public Works Department',
              service_scope: 'Roads',
              jurisdiction_type: 'District-wide',
              jurisdiction_mapping: 'All 16 talukas',
              contact_channel: 'Mock email',
              mock_webhook_id: 'MOCK-WEBHOOK-D001',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/token')) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { actor_type?: string };
        return new Response(
          JSON.stringify({
            access_token: `jwt-${parsed.actor_type ?? 'CITIZEN'}`,
            token_type: 'bearer',
            actor_type: parsed.actor_type ?? 'CITIZEN',
            actor_id: 'test-actor',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances')) {
        expect(headers.get('Authorization')).toBe('Bearer jwt-OFFICER');
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'grv-db-1',
              public_reference: 'GRV-2026-DB001',
              citizen_session_display: 'sess-db-1',
              original_text: 'Damaged culvert near Mudkhed.',
              normalised_text: 'Damaged culvert near Mudkhed.',
              ai_summary: 'Damaged culvert near Mudkhed.',
              language: 'en',
              category_id: 'C001',
              category_label: 'Roads and Infrastructure — Potholes / damaged roads',
              subcategory_label: 'Potholes / damaged roads',
              department_id: 'D001',
              department_name: 'Public Works Department',
              assignee_id: 'Public Works Department - Duty Officer (Demo)',
              broad_location_taluka: 'Mudkhed',
              broad_location_locality: 'Market Road',
              urgency: 'high',
              status: 'ASSIGNED',
              confidence: 0.92,
              sensitive: false,
              identity_hiding: false,
              policy_decision: 'AUTO_ELIGIBLE',
              policy_reason_codes: ['POLICY_PASSED'],
              auto_close_blocked: false,
              root_incident_id: null,
              created_at: '2026-12-10T08:00:00Z',
              due_at: '2026-12-15T08:00:00Z',
              resolved_at: null,
              status_history: [
                {
                  id: 'sh-1',
                  from_status: null,
                  to_status: 'ASSIGNED',
                  actor_type: 'AI_SYSTEM',
                  actor_id: 'action_agent',
                  note: 'Created from live DB',
                  created_at: '2026-12-10T08:00:00Z',
                },
              ],
              notifications: [],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/api/grievances/history')) {
        expect(headers.get('Authorization')).toBe('Bearer jwt-OFFICER');
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'HIST-0001',
              complaint_text: 'Streetlight outage in Bhokar.',
              category_id: 'C001',
              category: 'Roads and Infrastructure',
              subcategory: 'Potholes / damaged roads',
              department_id: 'D001',
              broad_location_taluka: 'Bhokar',
              broad_location_locality: 'Station Road',
              submission_date: '2025-11-01',
              resolution_date: '2025-11-05',
              status: 'RESOLVED',
              resolution_text: 'Repaired',
              citizen_feedback: 'Satisfied',
              priority: 'HIGH',
              sla_days: 5,
              sensitive: false,
              identity_hiding: false,
              resolution_actor: 'OFFICER',
              ai_auto_closed: false,
              data_origin: 'mock_grievance_history.csv',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/audit-logs')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        expect(headers.get('Authorization')).toBe('Bearer jwt-SUPERVISOR');
        return new Response(
          JSON.stringify({
            workloads: [
              {
                department_id: 'D001',
                department_name: 'Public Works Department',
                open_cases: 1,
                at_risk_cases: 1,
                overdue_cases: 0,
                human_review_cases: 0,
              },
            ],
            escalations: [],
            incidents: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    window.sessionStorage.setItem('mastermind_role_auth_OFFICER', 'jwt-OFFICER');
    window.sessionStorage.setItem(
      'mastermind_role_meta_OFFICER',
      JSON.stringify({ role: 'OFFICER', actorId: 'test-actor' })
    );
    const officerView = renderAt('/officer');
    await waitFor(() => {
      expect(screen.getAllByText('GRV-2026-DB001').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByText('HIST-0001')).toBeInTheDocument();
    expect(screen.queryByText(/frontend preview mode active/i)).not.toBeInTheDocument();
    officerView.unmount();

    window.sessionStorage.clear();
    window.sessionStorage.setItem('mastermind_role_auth_SUPERVISOR', 'jwt-SUPERVISOR');
    window.sessionStorage.setItem(
      'mastermind_role_meta_SUPERVISOR',
      JSON.stringify({ role: 'SUPERVISOR', actorId: 'sup-actor' })
    );
    renderAt('/supervisor');
    await waitFor(() => {
      expect(screen.getAllByText('Public Works Department').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText(/frontend preview mode active/i)).not.toBeInTheDocument();
  });

  it('renders Layer 4 precedents, duplicate clusters, SLA risk card, and human review safeguards', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', database_dialect: 'postgresql', postgres_configured: true }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify(SAMPLE_CATEGORIES), { status: 200 });
      }
      if (url.endsWith('/api/departments')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/auth/token')) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { actor_type?: string };
        return new Response(
          JSON.stringify({
            access_token: `jwt-${parsed.actor_type ?? 'CITIZEN'}`,
            token_type: 'bearer',
            actor_type: parsed.actor_type ?? 'CITIZEN',
            actor_id: 'test-actor',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances/GRV-2026-L4TEST')) {
        return new Response(
          JSON.stringify({
            grievance_id: 'grv-l4-1',
            public_reference: 'GRV-2026-L4TEST',
            language: 'en',
            original_text: 'No municipal water supply for four days in Ward 3 Nanded.',
            normalised_text: 'No municipal water supply for four days in Ward 3 Nanded.',
            description: 'No municipal water supply for four days in Ward 3 Nanded.',
            category_id: 'C002',
            category_label: 'Water Supply',
            subcategory_label: 'Irregular water supply',
            department_id: 'D002',
            department_name: 'Water Supply Department',
            assignee_id: 'Water Supply Department - Duty Officer (Demo)',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Ward 3',
            urgency: 'high',
            status: 'ASSIGNED',
            created_at: '2026-12-10T08:00:00Z',
            due_at: '2026-12-12T08:00:00Z',
            sensitive: false,
            identity_hiding: false,
            complainant_display: 'Citizen Session',
            root_incident_id: 'INC-2026-WATER01',
            ai_summary: 'Water supply outage reported in Ward 3 Nanded.',
            confidence: 0.91,
            policy: {
              decision: 'AUTO_ELIGIBLE',
              reason_codes: ['POLICY_PASSED'],
              sensitive: false,
              identity_hiding: false,
              auto_close_blocked: false,
              human_review_required: false,
              explanation: 'Deterministic policy passed.',
            },
            explainability: {
              category_reason: 'Matched Water Supply category in Category Master.',
              department_reason: 'Assigned to Water Supply Department.',
              sensitivity_reason: 'No sensitivity flags triggered.',
              duplicate_reason: 'Clustered into INC-2026-WATER01.',
              priority_sla_reason: 'Trained ML model estimated HIGH SLA breach risk.',
              confidence: 0.91,
              supporting_evidence: ['POLICY_PASSED', 'SEMANTIC_MATCH'],
            },
            precedents: [
              {
                historical_case_id: 'HIST-WATER-42',
                category_id: 'C002',
                category: 'Water Supply',
                subcategory: 'Irregular water supply',
                similarity_score: 0.89,
                resolution_summary: 'Valve repaired and water pressure restored within 36 hours.',
                matched_excerpt: 'Four-day pipeline outage near Ward 3 tank.',
                is_masked_sensitive: false,
              },
            ],
            duplicate_candidates: [
              {
                grievance_id: 'grv-l4-0',
                public_reference: 'GRV-2026-WATER01',
                semantic_score: 0.9,
                geo_score: 1.0,
                temporal_score: 0.85,
                combined_score: 0.91,
                explanation: 'Same Ward 3 locality and overlapping water supply disruption window.',
              },
            ],
            sla_prediction: {
              predicted_risk: 0.84,
              risk_band: 'HIGH',
              predicted_resolution_hours: 48,
              due_at: '2026-12-12T08:00:00Z',
              remaining_hours: 14.5,
              model_version: 'sklearn-sla-predictor-v1-logistic_regression',
              model_source: 'trained_ml_model',
              drivers: ['Category baseline high breach ratio'],
              escalation_triggered: true,
              recommended_action: 'Escalate before SLA deadline.',
            },
            workflow_trace: [
              {
                node_name: 'rag',
                status: 'completed',
                summary: 'Retrieved 1 non-sensitive historical precedent.',
                confidence: 0.89,
                duration_ms: 14,
                timestamp: '2026-12-10T08:00:01Z',
              },
              {
                node_name: 'duplicate_detection',
                status: 'completed',
                summary: 'Grouped with INC-2026-WATER01 while preserving ticket.',
                confidence: 0.91,
                duration_ms: 11,
                timestamp: '2026-12-10T08:00:02Z',
              },
              {
                node_name: 'sla_prediction',
                status: 'completed',
                summary: 'Predicted HIGH breach risk (84%) using trained ML model.',
                confidence: 0.84,
                duration_ms: 9,
                timestamp: '2026-12-10T08:00:03Z',
              },
              {
                node_name: 'action',
                status: 'completed',
                summary: 'Persisted incident link, SLA prediction, and escalation alert.',
                confidence: 0.91,
                duration_ms: 7,
                timestamp: '2026-12-10T08:00:04Z',
              },
            ],
            langsmith_trace_url: null,
            status_history: [
              {
                status: 'ASSIGNED',
                timestamp: '2026-12-10T08:00:00Z',
                actor_type: 'AI_SYSTEM',
                note: 'Assigned via Category Master',
              },
            ],
            notifications: [],
            audit_events: [],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/reviews')) {
        return new Response(
          JSON.stringify([
            {
              review_id: 'rev-l4-1',
              grievance_id: 'grv-sens-1',
              public_reference: 'GRV-2026-SENS01',
              decision: 'PENDING',
              reason_codes: ['SENSITIVE_CATEGORY', 'IDENTITY_HIDING'],
              sensitive: true,
              identity_hiding: true,
              auto_close_blocked: true,
              masked_complainant_label: 'Identity Masked (Policy Protected)',
              ai_summary: 'Harassment complaint routed directly for authorized human review.',
              confidence: 0.88,
              created_at: '2026-12-10T08:05:00Z',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances')) {
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'grv-sens-1',
              public_reference: 'GRV-2026-SENS01',
              category_id: 'C017',
              category_label: 'Women and Child Welfare — Women safety / harassment concern',
              department_id: 'D017',
              department_name: 'District Women Support Cell',
              sensitive: true,
              identity_hiding: true,
              auto_close_blocked: true,
              status: 'HUMAN_REVIEW',
              policy_decision: 'HUMAN_REVIEW',
              policy_reason_codes: ['SENSITIVE_CATEGORY', 'IDENTITY_HIDING'],
              confidence: 0.88,
              urgency: 'high',
              broad_location_taluka: 'Nanded',
              broad_location_locality: 'Redacted',
              created_at: '2026-12-10T08:05:00Z',
              status_history: [],
              notifications: [],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/audit-logs')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1. Citizen tracking view shows safe explanations, precedents, and duplicates while hiding internal AI traces
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId: 'cit-l4', sessionId: 'sess-l4', accessToken: 'jwt-CITIZEN' })
    );
    const trackView = renderAt('/track/GRV-2026-L4TEST');
    await waitFor(() => {
      expect(screen.getByText('HIST-WATER-42')).toBeInTheDocument();
    });
    expect(screen.getByText('Trained ML')).toBeInTheDocument();
    expect(screen.getByText('Proactive Pre-Deadline Escalation Active')).toBeInTheDocument();
    expect(screen.getByText(/SLA Due:/i)).toBeInTheDocument();
    expect(screen.getAllByText('INC-2026-WATER01').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('GRV-2026-WATER01')).toBeInTheDocument();
    expect(screen.getByText('Score: 91%')).toBeInTheDocument();
    expect(screen.queryByText('RAG Case Memory Agent')).not.toBeInTheDocument();
    expect(screen.queryByText(/frontend preview mode active/i)).not.toBeInTheDocument();
    trackView.unmount();

    // 2. Officer detail view renders full internal LangGraph trace
    window.sessionStorage.clear();
    window.sessionStorage.setItem('mastermind_role_auth_OFFICER', 'jwt-OFFICER');
    window.sessionStorage.setItem(
      'mastermind_role_meta_OFFICER',
      JSON.stringify({ role: 'OFFICER', actorId: 'off-l4' })
    );
    const officerDetailView = renderAt('/officer/grievance-details/GRV-2026-L4TEST');
    await waitFor(() => {
      expect(screen.getByText('RAG Case Memory Agent')).toBeInTheDocument();
    });
    expect(screen.getByText('Duplicate Detection Agent')).toBeInTheDocument();
    expect(screen.getByText('SLA Prediction Agent')).toBeInTheDocument();
    expect(screen.getByText('Validated Action Agent')).toBeInTheDocument();
    officerDetailView.unmount();

    // 3. Human Reviewer portal displays safeguard locks
    window.sessionStorage.clear();
    window.sessionStorage.setItem('mastermind_role_auth_HUMAN_REVIEWER', 'jwt-HUMAN_REVIEWER');
    window.sessionStorage.setItem(
      'mastermind_role_meta_HUMAN_REVIEWER',
      JSON.stringify({ role: 'HUMAN_REVIEWER', actorId: 'rev-l4' })
    );
    renderAt('/reviewer');
    await waitFor(() => {
      expect(screen.getByText('GRV-2026-SENS01')).toBeInTheDocument();
    });
    expect(screen.getByText('Identity Masked (Policy Protected)')).toBeInTheDocument();
    expect(screen.getByText('AI Auto-Close Hard-Blocked')).toBeInTheDocument();
    expect(screen.queryByText(/frontend preview mode active/i)).not.toBeInTheDocument();
  });

  it('requires staff login in production auth mode, signs in via /api/auth/login, and reloads queue', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);

      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            database_dialect: 'postgresql',
            postgres_configured: true,
            auth_mode: 'production',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({ detail: 'Development token issuance is disabled in production.' }),
          { status: 403 }
        );
      }
      if (url.endsWith('/api/auth/login')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          username?: string;
          password?: string;
          role?: string;
        };
        if (body.username === 'officer_nanded' && body.password === 'ProdSecret!123' && body.role === 'OFFICER') {
          return new Response(
            JSON.stringify({
              access_token: 'prod-jwt-officer',
              token_type: 'bearer',
              actor_type: 'OFFICER',
              actor_id: 'officer_nanded',
              department_id: 'D001',
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ detail: 'Invalid staff credentials.' }), { status: 401 });
      }
      if (url.endsWith('/api/departments')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/grievances')) {
        expect(headers.get('Authorization')).toBe('Bearer prod-jwt-officer');
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'grv-prod-1',
              public_reference: 'GRV-2026-PROD01',
              citizen_session_display: 'sess-prod-1',
              original_text: 'Road drainage blocked in Ward 4.',
              normalised_text: 'Road drainage blocked in Ward 4.',
              ai_summary: 'Road drainage blocked in Ward 4.',
              language: 'en',
              category_id: 'C001',
              category_label: 'Roads and Infrastructure — Potholes / damaged roads',
              subcategory_label: 'Potholes / damaged roads',
              department_id: 'D001',
              department_name: 'Public Works Department',
              assignee_id: 'officer_nanded',
              broad_location_taluka: 'Nanded',
              broad_location_locality: 'Ward 4',
              urgency: 'medium',
              status: 'ASSIGNED',
              confidence: 0.9,
              sensitive: false,
              identity_hiding: false,
              policy_decision: 'AUTO_ELIGIBLE',
              policy_reason_codes: ['POLICY_PASSED'],
              auto_close_blocked: false,
              root_incident_id: null,
              created_at: '2026-12-10T08:00:00Z',
              due_at: '2026-12-15T08:00:00Z',
              resolved_at: null,
              status_history: [],
              notifications: [],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/api/grievances/history')) {
        expect(headers.get('Authorization')).toBe('Bearer prod-jwt-officer');
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.includes('/api/audit-logs')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // In production mode, unauthenticated visit to /officer redirects to Nanded Landing Login Page
    renderAt('/officer');

    await waitFor(() => {
      expect(screen.getByLabelText(/select portal role/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/select portal role/i), {
      target: { value: 'DEPARTMENT_OFFICER' },
    });
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), {
      target: { value: 'officer_nanded' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'ProdSecret!123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));

    await waitFor(() => {
      expect(screen.getAllByText('GRV-2026-PROD01').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText(/signed in:\s*officer_nanded/i)).toBeInTheDocument();
  });

  it('submits voice audio via /api/intake/voice and runs supervisor SLA sweep with simulated alerts', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            database_dialect: 'postgresql',
            postgres_configured: true,
            auth_mode: 'development',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify(SAMPLE_CATEGORIES), { status: 200 });
      }
      if (url.endsWith('/api/auth/citizen-session')) {
        return new Response(
          JSON.stringify({
            access_token: 'cit-voice-jwt',
            token_type: 'bearer',
            actor_type: 'CITIZEN',
            actor_id: 'cit-v1',
            session_id: 'sess-v1',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/token')) {
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { actor_type?: string };
        return new Response(
          JSON.stringify({
            access_token: `jwt-${parsed.actor_type ?? 'SUPERVISOR'}`,
            token_type: 'bearer',
            actor_type: parsed.actor_type ?? 'SUPERVISOR',
            actor_id: 'test-actor',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/voice')) {
        expect(init?.body instanceof FormData).toBe(true);
        const fd = init?.body as FormData;
        expect(fd.get('audio_file')).not.toBeNull();
        return new Response(
          JSON.stringify({
            request_id: 'req-voice-52',
            status: 'CONFIRMATION_REQUIRED',
            language: 'mr',
            is_code_mixed: false,
            detected_languages: ['mr'],
            original_text: 'स्टेशन रोड येथे पाणी पुरवठा बंद आहे.',
            normalised_text: 'Water supply stopped at Station Road.',
            transcript: 'स्टेशन रोड येथे पाणी पुरवठा बंद आहे.',
            draft: {
              category_id: 'C001',
              category_label: 'Roads and Infrastructure — Potholes / damaged roads',
              description: 'Water supply stopped at Station Road.',
              broad_location_taluka: 'Mudkhed',
              broad_location_locality: 'Station Road',
              urgency: 'high',
              contact_preference: 'portal',
              missing_fields: [],
              follow_up_questions: [],
            },
            confidence: 0.91,
            requires_confirmation: true,
            clarification_required: false,
            clarification_complete: true,
            clarification_turn_count: 0,
            clarification_questions: [],
            policy: {
              decision: 'AUTO_ELIGIBLE',
              reason_codes: ['POLICY_PASSED'],
              sensitive: false,
              identity_hiding: false,
              auto_close_blocked: false,
              human_review_required: false,
              ai_resolution_allowed: true,
              explanation: 'Voice transcript verified safely.',
            },
            classification: {
              category_id: 'C001',
              category_name: 'Roads and Infrastructure',
              classification_confidence: 0.91,
              classification_uncertain: false,
              alternative_categories: [],
              classification_reason: 'Matched category.',
            },
            workflow_trace: [],
            langsmith_trace_url: null,
            simulated_notification: '[SIMULATED | CLARIFICATION_REQUESTED | TO:CITIZEN] Ready for confirmation.',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        return new Response(
          JSON.stringify({ workloads: [], escalations: [], incidents: [] }),
          { status: 200 }
        );
      }
      if (url.includes('/api/notifications')) {
        return new Response(
          JSON.stringify([
            {
              notification_id: 'notif-sup-52',
              grievance_id: 'grv-52',
              channel: 'SIMULATED_SUPERVISOR_ALERT',
              payload_redacted: '[SIMULATED | SLA_ESCALATED | TO:SUPERVISOR | REF:GRV-2026-V52] Proactive alert.',
              simulated_status: 'SIMULATED_DELIVERED',
              created_at: '2026-12-10T10:00:00Z',
              event_type: 'SLA_ESCALATED',
              recipient_role: 'SUPERVISOR',
              public_reference: 'GRV-2026-V52',
              is_simulated: true,
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/dashboard/sla-risk/sweep')) {
        return new Response(
          JSON.stringify({
            scanned_count: 3,
            warning_count: 1,
            escalated_count: 1,
            new_escalations_created: 1,
            overdue_count: 1,
            errors_count: 0,
            completed_at: '2026-12-10T10:01:00Z',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId: 'cit-v1', sessionId: 'sess-v1', accessToken: 'cit-voice-jwt' })
    );
    const intakeView = renderAt('/citizen/register-grievance');
    fireEvent.click(screen.getByRole('tab', { name: /voice input/i }));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const audioFile = new File(['WEBM'], 'marathi-voice.webm', { type: 'audio/webm' });
    fireEvent.change(fileInput, { target: { files: [audioFile] } });
    fireEvent.click(screen.getByRole('button', { name: /analyze & build structured draft/i }));

    await waitFor(() => {
      expect(screen.getByText(/review & edit structured complaint draft/i)).toBeInTheDocument();
    });
    expect(screen.getByText('स्टेशन रोड येथे पाणी पुरवठा बंद आहे.')).toBeInTheDocument();
    expect(screen.getByText(/Ready for confirmation\./i)).toBeInTheDocument();
    intakeView.unmount();

    window.sessionStorage.clear();
    window.sessionStorage.setItem('mastermind_role_auth_SUPERVISOR', 'jwt-SUPERVISOR');
    window.sessionStorage.setItem(
      'mastermind_role_meta_SUPERVISOR',
      JSON.stringify({ role: 'SUPERVISOR', actorId: 'sup-v1' })
    );
    renderAt('/supervisor');
    await waitFor(() => {
      expect(screen.getByText('SLA_ESCALATED')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /run sla sweep/i }));
    await waitFor(() => {
      expect(screen.getByText(/SLA Sweep complete: scanned 3/i)).toBeInTheDocument();
    });
  });
});
