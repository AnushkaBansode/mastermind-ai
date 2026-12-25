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

describe('Phase 8 Nanded Civic Transformation Verification', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('Scenario 1 & 10: unauthenticated / shows Nanded landing page with local heritage image, password toggle, remember-me safety, and Marathi translation', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', auth_mode: 'production', database_dialect: 'postgresql' }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    renderAt('/');

    expect(
      screen.getByRole('heading', { name: /NANDED'S INTELLIGENT GRIEVANCE REDRESSAL PORTAL/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /One District\. Many Voices\. One Responsive Administration\./i })
    ).toBeInTheDocument();

    // Verify exact user-uploaded sunset Hazur Sahib photo is used as the hero CSS background
    const heroBg = screen.getByTestId('nanded-hero-background');
    expect(heroBg.style.backgroundImage).toContain('/assets/nanded/landing/hazur-sahib-sunset.jpg');
    expect(heroBg.style.backgroundSize).toBe('cover');

    // Verify exact uploaded night Hazur Sahib photo replaces the white lower section background
    const lowerBg = screen.getByTestId('nanded-lower-background');
    expect(lowerBg.style.backgroundImage).toContain('/assets/nanded/landing/hazur-sahib-night.jpg');
    expect(lowerBg.style.backgroundSize).toBe('cover');

    // Verify all six informational MASTERmind AI capability cards remain present and readable
    expect(
      screen.getByText(
        'From grievance submission to intelligent classification, departmental action and final resolution, MASTERmind AI brings every stage of the redressal process together through one coordinated and transparent platform.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Multilingual Citizen Access' })).toBeInTheDocument();
    expect(
      screen.getByText('Submit grievances comfortably in Marathi, Hindi and English.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Intelligent Grievance Classification' })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'AI analyses complaints and identifies the appropriate grievance category and department.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Transparent Grievance Tracking' })).toBeInTheDocument();
    expect(
      screen.getByText('Follow grievance progress, status updates and resolution history.')
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Multi-Agent AI Coordination' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Specialised AI agents collaborate to understand, analyse and process grievances.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Human Review & Oversight' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Sensitive grievances receive appropriate human review and accountable decision-making.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Proactive SLA Monitoring' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Monitor resolution deadlines and identify grievances requiring timely escalation.'
      )
    ).toBeInTheDocument();

    // Verify the previous three gallery image cards and hero decorative strip were completely removed
    expect(screen.queryByText('Godavari River at Trikut, Nanded')).not.toBeInTheDocument();
    expect(screen.queryByText('Takht Sri Hazoor Sahib Architectural Complex')).not.toBeInTheDocument();
    expect(screen.queryByText('Hazur Sahib Nanded Civic Transit Panorama')).not.toBeInTheDocument();
    expect(screen.queryByText(/Godavari River · Hazur Sahib/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /portal sign-in/i })).toBeInTheDocument();
    expect(
      screen.queryByText(/Verify your authorized session to enter your Nanded governance workspace/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Development Auth Mode Active/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in with an authorized role to continue/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Citizen email\/password accounts await backend/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^continue as citizen$/i })).toBeInTheDocument();

    // Verify classic 5-section government-style footer, bottom copyright, and interactive policy dialog
    expect(screen.getByRole('heading', { name: /about mastermind ai/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /important links/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^services$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /policies and information/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /contact and support/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /portal overview/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /frequently asked questions/i })).toBeInTheDocument();
    expect(screen.getByText(/© 2026 MASTERmind AI\./i)).toBeInTheDocument();
    expect(screen.queryByText(/not an officially deployed government portal/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^privacy policy$/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/PII redaction protects complainant details/i);
    fireEvent.click(screen.getAllByRole('button', { name: /close information/i })[0]);

    // Password visibility toggle works without mutating or persisting password
    const pwdInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(pwdInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwdInput.type).toBe('text');

    // Marathi language switch sets document lang & translates hero, login card, and footer cleanly
    const langSelect = screen.getByLabelText(/language/i);
    expect(document.documentElement.lang).toBe('en');
    fireEvent.change(langSelect, { target: { value: 'mr' } });
    expect(document.documentElement.lang).toBe('mr');
    expect(
      screen.getByRole('heading', { name: /नांदेडचे बुद्धिमान तक्रार निवारण पोर्टल/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /पोर्टल प्रवेश/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /नागरिक म्हणून पुढे जा/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /MASTERmind AI विषयी/i })).toBeInTheDocument();

    // Hindi language switch sets document lang & translates hero, login card, and footer cleanly
    fireEvent.change(langSelect, { target: { value: 'hi' } });
    expect(document.documentElement.lang).toBe('hi');
    expect(
      screen.getByRole('heading', { name: /नांदेड़ का बुद्धिमान जन शिकायत निवारण पोर्टल/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /पोर्टल लॉगिन/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /नागरिक के रूप में जारी रखें/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /MASTERmind AI के बारे में/i })).toBeInTheDocument();

    // Restore English cleanly
    fireEvent.change(langSelect, { target: { value: 'en' } });
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('mastermind_login_hint')).toBeNull();
  });

  it('Scenario 2, 3 & 4: unauthenticated /admin/dashboard redirects to /, verified citizen reaches /citizen/dashboard and gets 403 Unauthorized on /admin/dashboard', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/citizen-session')) {
        return new Response(
          JSON.stringify({
            access_token: 'verified-cit-jwt',
            actor_type: 'CITIZEN',
            actor_id: 'cit-nanded-1',
            session_id: 'sess-nanded-1',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    // Scenario 2: unauthenticated visit to /admin/dashboard redirects to /
    const unauthAdmin = renderAt('/admin/dashboard');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /NANDED'S INTELLIGENT GRIEVANCE REDRESSAL PORTAL/i })
      ).toBeInTheDocument();
    });

    // Scenario 3: citizen authenticates via server-signed citizen-session -> lands on Citizen Dashboard
    fireEvent.click(screen.getByRole('button', { name: /^continue as citizen$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Your Voice\. Your Nanded\. Your Right to Be Heard\./i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Privacy Guarantee:/i)).toBeInTheDocument();
    unauthAdmin.unmount();

    // Scenario 4: authenticated citizen trying /admin/dashboard sees 403 Access Denied
    renderAt('/admin/dashboard');
    await waitFor(() => {
      expect(screen.getByText('403 Forbidden')).toBeInTheDocument();
    });
    expect(screen.getByText(/access restricted for current role/i)).toBeInTheDocument();
  });

  it('Scenario 5 & Negative-Hours SLA: enforces backend 403 on unauthorized officer scope and displays negative remaining_hours as OVERDUE (Red)', async () => {
    window.sessionStorage.setItem('mastermind_role_auth_OFFICER', 'jwt-off');
    window.sessionStorage.setItem(
      'mastermind_role_meta_OFFICER',
      JSON.stringify({ role: 'OFFICER', actorId: 'off_nanded', departmentId: 'D002' })
    );

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/grievances')) {
        return new Response(
          JSON.stringify([
            {
              grievance_id: 'grv-overdue-1',
              public_reference: 'GRV-2026-OVR1',
              category_label: 'Water Supply',
              department_id: 'D002',
              department_name: 'Water Supply Department',
              broad_location_taluka: 'Nanded',
              broad_location_locality: 'Waghala',
              urgency: 'high',
              status: 'ASSIGNED',
              confidence: 0.9,
              sensitive: false,
              identity_hiding: false,
              policy_decision: 'AUTO_ELIGIBLE',
              policy_reason_codes: [],
              auto_close_blocked: false,
              created_at: '2026-12-01T08:00:00Z',
              due_at: '2026-12-02T08:00:00Z',
              sla_prediction: {
                predicted_risk: 0.95,
                risk_band: 'HIGH',
                remaining_hours: -5.2,
                model_version: 'test-model',
                drivers: ['Deadline exceeded'],
                escalation_triggered: true,
                recommended_action: 'Immediate escalation required.',
              },
              status_history: [],
              notifications: [],
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances/GRV-2026-OTHERDEPT')) {
        return new Response(
          JSON.stringify({ detail: 'Officer not authorized for another department.' }),
          { status: 403 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const ov = renderAt('/officer/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/OVERDUE \(5\.2h\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/exceeded their SLA deadline/i)).toBeInTheDocument();
    ov.unmount();

    // Scenario 5: Officer attempting cross-department case URL surfaces backend 403
    renderAt('/officer/grievance-details/GRV-2026-OTHERDEPT');
    await waitFor(() => {
      expect(screen.getByText(/Officer not authorized for another department\./i)).toBeInTheDocument();
    });
  });

  it('Scenario 7 & 8: Collector dashboard renders Geographical Intelligence, District Briefing, and truthful DEGRADED RAG/SLA readiness states', async () => {
    window.sessionStorage.setItem('mastermind_role_auth_SUPERVISOR', 'jwt-collector');
    window.sessionStorage.setItem(
      'mastermind_role_meta_SUPERVISOR',
      JSON.stringify({ role: 'SUPERVISOR', actorId: 'collector_nanded' })
    );

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.includes('/api/health/ready')) {
        return new Response(
          JSON.stringify({
            status: 'ready',
            auth_mode: 'production',
            timestamp: '2026-12-12T10:00:00Z',
            checks: {
              database: { status: 'ready', dialect: 'postgresql', postgres_configured: true },
              master_data: { status: 'ready', categories_count: 30, departments_count: 20 },
              checkpointer: { status: 'ready', persistent_postgres: true },
              sla_model: { status: 'degraded', model_version: 'unavailable', path_configured: false },
              rag_vector_store: { status: 'degraded', indexed_vectors: 0 },
              sla_scheduler: { enabled: true, runs: 1, errors: 0 },
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        return new Response(
          JSON.stringify({
            workloads: [
              {
                department_id: 'D002',
                department_name: 'Water Supply Department',
                open_cases: 3,
                at_risk_cases: 2,
                overdue_cases: 1,
                human_review_cases: 0,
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
              grievance_id: 'g-geo-1',
              public_reference: 'GRV-2026-KIN1',
              category_label: 'Water Supply',
              department_id: 'D002',
              department_name: 'Water Supply Department',
              broad_location_taluka: 'Kinwat',
              broad_location_locality: 'Gokunda',
              urgency: 'high',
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
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    renderAt('/admin/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Nanded District Command Centre/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/District Intelligence Briefing/i)).toBeInTheDocument();
    expect(screen.getByText(/Water Supply Department currently carries the highest open caseload/i)).toBeInTheDocument();
    expect(screen.getByText(/Nanded District Geographical Intelligence/i)).toBeInTheDocument();
    expect(screen.getByText('Kinwat (1)')).toBeInTheDocument();

    // Scenario 8: DEGRADED checks rendered accurately (2 degraded items: RAG & SLA Model)
    expect(screen.getAllByText('degraded').length).toBe(2);
  });

  it('Registration and Forgot Password interfaces validate inputs and show honest backend-pending status without fake success', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    }) as unknown as typeof fetch;

    const regView = renderAt('/register');
    expect(screen.getByText(/official staff provisioning policy/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Aarav Deshmukh' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'aarav@example.in' } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByLabelText(/^password \(min 8 chars\)$/i), { target: { value: 'StrongPass123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));

    await waitFor(() => {
      expect(screen.getByText(/backend citizen registration endpoint \(\/api\/auth\/register\) is not configured yet/i)).toBeInTheDocument();
    });
    regView.unmount();

    renderAt('/forgot-password');
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), {
      target: { value: 'aarav@example.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /request password reset/i }));
    await waitFor(() => {
      expect(screen.getByText(/backend password reset \(\/api\/auth\/forgot-password\) is not yet available/i)).toBeInTheDocument();
    });
  });
});
