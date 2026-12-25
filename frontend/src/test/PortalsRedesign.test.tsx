import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

function renderAt(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AppRoutes />
    </MemoryRouter>
  );
}

const originalFetch = globalThis.fetch;

describe('MASTERmind AI Five Role-Based Government Portals', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('enforces RBAC redirect to /unauthorized when signed-in OFFICER visits /admin/dashboard and renders 404 on unknown routes', async () => {
    window.sessionStorage.setItem('mastermind_role_auth_OFFICER', 'jwt-officer');
    window.sessionStorage.setItem(
      'mastermind_role_meta_OFFICER',
      JSON.stringify({ role: 'OFFICER', actorId: 'officer_nanded', departmentId: 'D001' })
    );

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', auth_mode: 'production', database_dialect: 'postgresql' }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    }) as unknown as typeof fetch;

    const unauthView = renderAt('/admin/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/access restricted for current role/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/officer_nanded/i)).toBeInTheDocument();
    unauthView.unmount();

    renderAt('/some-nonexistent-portal-route');
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText(/portal route not found/i)).toBeInTheDocument();
  });

  it('renders Citizen Dashboard and History scoped to citizen session with honest attachment/feedback notices', async () => {
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId: 'cit-1', sessionId: 'sess-cit-1', accessToken: 'cit-jwt' })
    );
    window.sessionStorage.setItem(
      'mastermind_citizen_refs_sess-cit-1',
      JSON.stringify(['GRV-2026-CIT1'])
    );

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'development' }), { status: 200 });
      }
      if (url.includes('/api/notifications')) {
        return new Response(
          JSON.stringify([
            {
              notification_id: 'n-1',
              grievance_id: 'grv-cit-1',
              public_reference: 'GRV-2026-CIT1',
              channel: 'SIMULATED_PORTAL_SINK',
              payload_redacted: '[SIMULATED] Grievance registered for Nanded South.',
              simulated_status: 'SIMULATED_DELIVERED',
              created_at: '2026-12-12T09:00:00Z',
              is_simulated: true,
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances/GRV-2026-CIT1')) {
        return new Response(
          JSON.stringify({
            grievance_id: 'grv-cit-1',
            public_reference: 'GRV-2026-CIT1',
            citizen_session_display: 'sess-cit-1',
            original_text: 'Streetlights out near Degloor Naka.',
            normalised_text: 'Streetlights out near Degloor Naka.',
            ai_summary: 'Streetlight outage in Degloor Naka.',
            language: 'en',
            category_id: 'C003',
            category_label: 'Street Lighting',
            department_id: 'D003',
            department_name: 'Electrical & Streetlight Division',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Degloor Naka',
            urgency: 'medium',
            status: 'ASSIGNED',
            confidence: 0.92,
            sensitive: false,
            identity_hiding: false,
            policy_decision: 'AUTO_ELIGIBLE',
            policy_reason_codes: ['POLICY_PASSED'],
            auto_close_blocked: false,
            root_incident_id: null,
            created_at: '2026-12-12T09:00:00Z',
            due_at: '2026-12-15T09:00:00Z',
            resolved_at: null,
            status_history: [],
            notifications: [],
            precedents: [],
            duplicate_candidates: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const dashView = renderAt('/citizen/dashboard');
    await waitFor(() => {
      expect(screen.getAllByText('GRV-2026-CIT1').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText(/satisfaction ratings and formal appeal submission endpoints are not configured/i)).toBeInTheDocument();
    dashView.unmount();

    const intakeView = renderAt('/citizen/register-grievance');
    expect(screen.getByText(/document & image attachment storage is not yet enabled/i)).toBeInTheDocument();
    intakeView.unmount();

    renderAt('/citizen/grievance-history');
    await waitFor(() => {
      expect(screen.getByText('Street Lighting')).toBeInTheDocument();
    });
  });

  it('hydrates Officer 12-section detail (precedents + duplicate_candidates) and avoids redundant PATCH /assign when department is unchanged', async () => {
    const calledUrls: string[] = [];
    window.sessionStorage.setItem('mastermind_role_auth_OFFICER', 'jwt-officer');
    window.sessionStorage.setItem(
      'mastermind_role_meta_OFFICER',
      JSON.stringify({ role: 'OFFICER', actorId: 'off-1', departmentId: 'D002' })
    );

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'development' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({ access_token: 'jwt-officer', actor_type: 'OFFICER', actor_id: 'off-1' }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/departments')) {
        return new Response(
          JSON.stringify([{ department_id: 'D002', department_name: 'Water Supply Department' }]),
          { status: 200 }
        );
      }
      if (url.includes('/api/audit-logs')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/grievances/GRV-2026-DET1')) {
        return new Response(
          JSON.stringify({
            grievance_id: 'grv-det-1',
            public_reference: 'GRV-2026-DET1',
            citizen_session_display: 'sess-9',
            original_text: 'Pipeline leak at Taroda Naka.',
            normalised_text: 'Pipeline leak at Taroda Naka.',
            ai_summary: 'Pipeline leakage reported at Taroda Naka.',
            language: 'en',
            category_id: 'C002',
            category_label: 'Water Supply',
            department_id: 'D002',
            department_name: 'Water Supply Department',
            assignee_id: 'officer_water_01',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Taroda Naka',
            urgency: 'high',
            status: 'ASSIGNED',
            confidence: 0.94,
            sensitive: false,
            identity_hiding: false,
            policy_decision: 'AUTO_ELIGIBLE',
            policy_reason_codes: ['POLICY_PASSED'],
            auto_close_blocked: false,
            root_incident_id: 'INC-2026-99',
            created_at: '2026-12-12T08:00:00Z',
            due_at: '2026-12-14T08:00:00Z',
            resolved_at: null,
            status_history: [
              {
                to_status: 'ASSIGNED',
                actor_type: 'AI_SYSTEM',
                actor_id: 'action_agent',
                note: 'Routed to Water Supply Department',
                created_at: '2026-12-12T08:01:00Z',
              },
            ],
            notifications: [],
            precedents: [
              {
                historical_case_id: 'HIST-901',
                similarity_score: 0.87,
                matched_excerpt: 'Main line joint leak near Taroda.',
                resolution_summary: 'Valve gasket replaced in 18 hours.',
                outcome_status: 'RESOLVED',
                advisory_only: true,
              },
            ],
            duplicate_candidates: [
              {
                grievance_id: 'grv-det-0',
                public_reference: 'GRV-2026-DUP0',
                similarity_score: 0.88,
                locality_match: true,
                time_window_match: true,
                combined_score: 0.9,
                root_incident_id: 'INC-2026-99',
                explanation: 'Matching Taroda Naka water disruption.',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/incidents/INC-2026-99')) {
        return new Response(
          JSON.stringify({
            incident_id: 'INC-2026-99',
            incident_title: 'Taroda Naka Pipeline Burst',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Taroda Naka',
            status: 'ACTIVE',
            first_seen_at: '2026-12-12T08:00:00Z',
            last_seen_at: '2026-12-12T09:00:00Z',
            linked_references: ['GRV-2026-DET1', 'GRV-2026-DUP0'],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances/grv-det-1/status')) {
        return new Response(
          JSON.stringify({
            grievance_id: 'grv-det-1',
            public_reference: 'GRV-2026-DET1',
            citizen_session_display: 'sess-9',
            original_text: 'Pipeline leak at Taroda Naka.',
            normalised_text: 'Pipeline leak at Taroda Naka.',
            ai_summary: 'Pipeline leakage reported at Taroda Naka.',
            language: 'en',
            category_id: 'C002',
            category_label: 'Water Supply',
            department_id: 'D002',
            department_name: 'Water Supply Department',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Taroda Naka',
            urgency: 'high',
            status: 'IN_PROGRESS',
            confidence: 0.94,
            sensitive: false,
            identity_hiding: false,
            policy_decision: 'AUTO_ELIGIBLE',
            policy_reason_codes: ['POLICY_PASSED'],
            auto_close_blocked: false,
            root_incident_id: null,
            created_at: '2026-12-12T08:00:00Z',
            due_at: '2026-12-14T08:00:00Z',
            resolved_at: null,
            status_history: [],
            notifications: [],
            precedents: [],
            duplicate_candidates: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    renderAt('/officer/grievance-details/GRV-2026-DET1');
    await waitFor(() => {
      expect(screen.getByText('HIST-901')).toBeInTheDocument();
    });
    expect(screen.getByText('GRV-2026-DUP0')).toBeInTheDocument();
    expect(screen.getByText('Taroda Naka Pipeline Burst')).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText(/document inspection findings/i),
      { target: { value: 'Crew dispatched to inspect Taroda valve.' } }
    );
    fireEvent.click(screen.getByRole('button', { name: /record official update/i }));

    await waitFor(() => {
      expect(screen.getByText(/GRV-2026-DET1 → IN_PROGRESS/i)).toBeInTheDocument();
    });
    expect(calledUrls.some((u) => u.endsWith('/assign'))).toBe(false);
  });

  it('renders Department, Human Review post-approval, and Admin Collector sub-routes cleanly with Marathi localization', async () => {
    window.sessionStorage.setItem('mastermind_role_auth_SUPERVISOR', 'jwt-staff');
    window.sessionStorage.setItem(
      'mastermind_role_meta_SUPERVISOR',
      JSON.stringify({ role: 'SUPERVISOR', actorId: 'sup-1' })
    );
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'development' }), { status: 200 });
      }
      if (url.includes('/api/health/ready')) {
        return new Response(
          JSON.stringify({
            status: 'ready',
            auth_mode: 'development',
            timestamp: '2026-12-12T10:00:00Z',
            checks: {
              database: { status: 'ready', dialect: 'postgresql', postgres_configured: true },
              master_data: { status: 'ready', categories_count: 30, departments_count: 20 },
              checkpointer: { status: 'ready', persistent_postgres: true },
              sla_model: { status: 'ready', model_version: 'v1' },
              rag_vector_store: { status: 'ready', indexed_vectors: 800 },
              sla_scheduler: { enabled: true, runs: 2, errors: 0 },
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({ access_token: 'jwt-staff', actor_type: 'SUPERVISOR', actor_id: 'sup-1' }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/departments')) {
        return new Response(
          JSON.stringify([
            {
              department_id: 'D001',
              department_name: 'Public Works Department',
              service_scope: 'Roads & Drains',
              jurisdiction_type: 'District',
              jurisdiction_mapping: 'All Talukas',
              contact_channel: 'SIMULATED_PORTAL',
              mock_webhook_id: 'wh-1',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        return new Response(
          JSON.stringify({
            workloads: [
              {
                department_id: 'D001',
                department_name: 'Public Works Department',
                open_cases: 4,
                at_risk_cases: 1,
                overdue_cases: 0,
                human_review_cases: 1,
              },
            ],
            escalations: [],
            incidents: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/grievances')) {
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'grv-dept-1',
              public_reference: 'GRV-2026-DEPT1',
              category_label: 'Roads',
              department_id: 'D001',
              department_name: 'Public Works Department',
              assignee_id: 'officer_kinwat_01',
              broad_location_taluka: 'Kinwat',
              broad_location_locality: 'Main Bazar',
              urgency: 'medium',
              status: 'ASSIGNED',
              confidence: 0.9,
              sensitive: false,
              identity_hiding: false,
              policy_decision: 'AUTO_ELIGIBLE',
              policy_reason_codes: [],
              auto_close_blocked: false,
              created_at: '2026-12-12T08:00:00Z',
              status_history: [],
              notifications: [],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/api/reviews')) {
        return new Response(
          JSON.stringify([
            {
              review_id: 'rev-approved-1',
              grievance_id: 'grv-dept-1',
              public_reference: 'GRV-2026-DEPT1',
              reason_codes: ['SENSITIVE_CATEGORY'],
              sensitive: true,
              identity_hiding: true,
              auto_close_blocked: true,
              masked_complainant_label: 'Identity Masked (Policy Protected)',
              decision: 'APPROVED',
              reviewed_at: '2026-12-12T09:00:00Z',
              created_at: '2026-12-12T08:00:00Z',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/api/audit-logs')) {
        return new Response(
          JSON.stringify([
            {
              event_id: 'aud-99',
              actor_type: 'SUPERVISOR',
              actor_id: 'sup-1',
              agent_name: null,
              model_version: null,
              action: 'POLICY_VALIDATED',
              entity_type: 'grievance',
              entity_id: 'grv-dept-1',
              confidence: 0.9,
              reasoning_summary: 'Validated policy trace.',
              policy_rule: 'BR-01',
              timestamp: '2026-12-12T08:01:00Z',
              result: 'SUCCESS',
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const deptView = renderAt('/department/officer-performance');
    await waitFor(() => {
      expect(screen.getByText('officer_kinwat_01')).toBeInTheDocument();
    });
    expect(screen.getByText(/individual officer hr rosters and efficiency scores are not invented/i)).toBeInTheDocument();
    deptView.unmount();

    const hrView = renderAt('/human-review/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /resolve approved case/i })).toBeInTheDocument();
    });
    hrView.unmount();

    const adminView = renderAt('/admin/audit-logs');
    await waitFor(() => {
      expect(screen.getByText('POLICY_VALIDATED')).toBeInTheDocument();
    });

    // Verify Marathi switching works inside new portal shell
    fireEvent.change(screen.getByLabelText(/language/i), { target: { value: 'mr' } });
    expect(screen.getByRole('heading', { name: /प्रणाली ऑडिट तपासणी/i })).toBeInTheDocument();
    adminView.unmount();

    renderAt('/admin/departments');
    await waitFor(() => {
      expect(screen.getByText('Roads & Drains')).toBeInTheDocument();
    });
  });
});
