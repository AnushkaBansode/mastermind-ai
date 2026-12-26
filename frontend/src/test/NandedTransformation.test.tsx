import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { BackendStatusIndicator } from '../components/common/BackendStatusIndicator';
import { LanguageProvider } from '../context/LanguageContext';
import { ensureCitizenAuthToken, getCitizenAuthKind } from '../services/apiClient';
import { fetchBackendHealthStatus } from '../services/healthService';

function renderAt(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AppRoutes />
    </MemoryRouter>
  );
}

const originalFetch = globalThis.fetch;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Phase 8 Nanded Civic Transformation Verification', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.lang = 'en';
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

    expect(screen.getByRole('link', { name: /^Privacy Policy$/i })).toHaveAttribute('href', '/privacy-policy');
    expect(screen.getByRole('link', { name: /^Terms of Use$/i })).toHaveAttribute('href', '/terms-of-use');
    expect(screen.getByRole('link', { name: /^Accessibility Statement$/i })).toHaveAttribute('href', '/accessibility');

    fireEvent.click(screen.getByRole('button', { name: /^Website Information$/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/React \+ TypeScript frontend/i);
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

  it('Milestone 1/10: persists EN/MR/HI across reload, falls back safely on invalid storage, translates footer modals & validation, and forwards language_hint to citizen-session', async () => {
    const citizenSessionBodies: Array<Record<string, unknown>> = [];
    let forceLegacyFallback = false;
    const legacyTokenBodies: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/citizen-session')) {
        if (forceLegacyFallback) {
          return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
        }
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        citizenSessionBodies.push(parsed);
        return new Response(
          JSON.stringify({
            access_token: 'jwt-lang-cit',
            actor_type: 'CITIZEN',
            actor_id: 'cit-lang-1',
            session_id: 'sess-lang-1',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/token')) {
        const parsed = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        legacyTokenBodies.push(parsed);
        return new Response(
          JSON.stringify({
            access_token: 'jwt-legacy-cit',
            actor_type: 'CITIZEN',
            actor_id: 'cit-legacy-1',
            session_id: 'sess-legacy-1',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    // 1. Invalid localStorage language safely falls back to English
    window.localStorage.setItem('mastermind_lang', 'invalid-locale');
    const firstRender = renderAt('/');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('heading', { name: /portal sign-in/i })).toBeInTheDocument();

    // 2. Switch to Marathi -> immediate UI + localized validation + localized footer modal body + localStorage persistence
    fireEvent.change(screen.getByLabelText(/language/i), { target: { value: 'mr' } });
    expect(document.documentElement.lang).toBe('mr');
    expect(window.localStorage.getItem('mastermind_lang')).toBe('mr');
    expect(screen.getByRole('heading', { name: /पोर्टल प्रवेश/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/ईमेल पत्ता \/ कर्मचारी आयडी/i), {
      target: { value: 'citizen@example.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /पोर्टलवर प्रवेश करा/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/नागरिक म्हणून पुढे जा/);

    fireEvent.click(screen.getByRole('button', { name: /^अस्वीकरण \(Disclaimer\)$/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/नांदेड जिल्हा नागरी तक्रार कार्यप्रवाहांसाठी विकसित केलेली प्रोटोटाइप प्रणाली/i);
    fireEvent.click(screen.getAllByRole('button', { name: /माहिती बंद करा/i })[0]);
    firstRender.unmount();

    // 3. Reload simulation preserves Marathi from localStorage
    const reloadMarathi = renderAt('/');
    expect(document.documentElement.lang).toBe('mr');
    expect(screen.getByRole('heading', { name: /नांदेडचे बुद्धिमान तक्रार निवारण पोर्टल/i })).toBeInTheDocument();

    // 4. Citizen session forwards { language_hint: 'mr' } and preserves localStorage/sessionStorage security separation
    fireEvent.click(screen.getByRole('button', { name: /^नागरिक म्हणून पुढे जा$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /तुमचा आवाज/i })).toBeInTheDocument();
    });
    expect(citizenSessionBodies[0]).toEqual({ language_hint: 'mr' });
    expect(window.localStorage.getItem('mastermind_lang')).toBe('mr');
    expect(window.localStorage.getItem('mastermind_citizen_auth')).toBeNull();
    expect(window.sessionStorage.getItem('mastermind_citizen_auth')).toContain('jwt-lang-cit');
    reloadMarathi.unmount();

    // 5. Switch to Hindi (language dropdown label is currently in Marathi 'भाषा') + reload persistence + citizen-session { language_hint: 'hi' }
    window.sessionStorage.clear();
    const hindiRender = renderAt('/');
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    expect(document.documentElement.lang).toBe('hi');
    expect(window.localStorage.getItem('mastermind_lang')).toBe('hi');
    fireEvent.click(screen.getByRole('button', { name: /^अक्सर पूछे जाने वाले प्रश्न \(FAQ\)$/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/अंग्रेजी, मराठी, हिन्दी और मिश्रित भाषा/i);
    fireEvent.click(screen.getAllByRole('button', { name: /जानकारी बंद करें/i })[0]);

    fireEvent.click(screen.getByRole('button', { name: /^नागरिक के रूप में जारी रखें$/i }));
    await waitFor(() => {
      expect(citizenSessionBodies[1]).toEqual({ language_hint: 'hi' });
    });
    hindiRender.unmount();

    // 6. Direct invalid language_hint safely falls back to 'en', and 404 legacy fallback still invokes /api/auth/token
    await ensureCitizenAuthToken(true, 'de' as never);
    expect(citizenSessionBodies[2]).toEqual({ language_hint: 'en' });

    forceLegacyFallback = true;
    const legacyToken = await ensureCitizenAuthToken(true, 'en');
    expect(legacyToken).toBe('jwt-legacy-cit');
    expect(legacyTokenBodies).toHaveLength(1);
    expect(legacyTokenBodies[0].actor_type).toBe('CITIZEN');
  });

  it('Milestone 2/10: registered citizen login validates inputs across EN/MR/HI, connects to /api/auth/citizen-login, blocks admin access, distinguishes anonymous sessions, and supports logout', async () => {
    const citizenLoginPayloads: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/citizen-login')) {
        const payload = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        citizenLoginPayloads.push(payload);
        if (payload.email === 'meera@nanded.example.in' && payload.password === 'CitizenPass#2026') {
          return new Response(
            JSON.stringify({
              access_token: 'jwt-registered-meera',
              actor_type: 'CITIZEN',
              actor_id: 'cit-reg-meera01',
              session_id: 'sess-reg-meera01',
              auth_kind: 'registered',
              preferred_language: payload.language_hint ?? 'en',
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({ detail: 'Invalid citizen credentials or inactive account.' }),
          { status: 401 }
        );
      }
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            actor_type: 'CITIZEN',
            actor_id: 'cit-reg-meera01',
            session_id: 'sess-reg-meera01',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/citizen-session')) {
        return new Response(
          JSON.stringify({
            access_token: 'jwt-anon-cit',
            actor_type: 'CITIZEN',
            actor_id: 'cit-anon-1',
            session_id: 'sess-anon-1',
            auth_kind: 'anonymous',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const view = renderAt('/');

    // 1. Validation: missing email/password and malformed email (EN)
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Email address and password are required/i);

    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), {
      target: { value: 'invalid-email' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'CitizenPass#2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Please enter a valid email address/i);

    // 2. Switch to Hindi and verify localized validation message on malformed email
    fireEvent.change(screen.getByLabelText(/language/i), { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('button', { name: /पोर्टल में लॉगिन करें/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/कृपया वैध ईमेल पता दर्ज करें/i);

    // 3. Switch back to Marathi -> test generic 401 on wrong password
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'mr' } });
    fireEvent.change(screen.getByLabelText(/ईमेल पत्ता \/ कर्मचारी आयडी/i), {
      target: { value: 'MEERA@nanded.example.in' },
    });
    fireEvent.change(screen.getByLabelText(/^पासवर्ड$/i), {
      target: { value: 'WrongPassword!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /पोर्टलवर प्रवेश करा/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Invalid citizen credentials or inactive account/i
      );
    });

    // 4. Check remember-me + successful registered citizen login -> forwards normalized email + language_hint:'mr', navigates to Citizen Dashboard
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.change(screen.getByLabelText(/^पासवर्ड$/i), {
      target: { value: 'CitizenPass#2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /पोर्टलवर प्रवेश करा/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /तुमचा आवाज/i })).toBeInTheDocument();
    });
    expect(citizenLoginPayloads[1]).toEqual({
      email: 'meera@nanded.example.in',
      password: 'CitizenPass#2026',
      language_hint: 'mr',
    });
    expect(getCitizenAuthKind()).toBe('registered');
    // Security: password and JWT never written to localStorage
    const hintRaw = window.localStorage.getItem('mastermind_login_hint') ?? '';
    expect(hintRaw).toContain('meera@nanded.example.in');
    expect(hintRaw).not.toContain('CitizenPass');
    expect(window.localStorage.getItem('mastermind_citizen_auth')).toBeNull();
    expect(window.sessionStorage.getItem('mastermind_citizen_auth')).toContain('jwt-registered-meera');
    view.unmount();

    // 5. Navigating back to '/' recognizes active registered citizen session distinctly
    const resumeView = renderAt('/');
    expect(screen.getByText(/नोंदणीकृत नागरिक म्हणून प्रवेश/i)).toBeInTheDocument();
    resumeView.unmount();

    // 6. Registered citizen cannot enter staff/admin portals
    const adminAttempt = renderAt('/admin/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/403|अस्वीकृत|Unauthorized/i)).toBeInTheDocument();
    });
    adminAttempt.unmount();

    // 7. Sign out clears registered citizen session and anonymous Continue as Citizen still works independently
    const dashView = renderAt('/citizen/dashboard');
    const signOutBtn = screen.getAllByRole('button', { name: /लॉगआउट|sign out/i })[0];
    fireEvent.click(signOutBtn);
    await waitFor(() => {
      expect(window.sessionStorage.getItem('mastermind_citizen_auth')).toBeNull();
    });
    dashView.unmount();

    const anonView = renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: /^नागरिक म्हणून पुढे जा$/i }));
    await waitFor(() => {
      expect(getCitizenAuthKind()).toBe('anonymous');
    });
    anonView.unmount();
  });

  it('Milestone 3/10: authenticates all 4 staff identities via /api/auth/login + /api/auth/me, enforces role redirection, restores sessions, and handles expired tokens across EN/MR/HI', async () => {
    const loginCalls: Array<Record<string, unknown>> = [];
    let expireNextMe = false;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const hdrs = new Headers(init?.headers);
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/token')) {
        return new Response(
          JSON.stringify({ detail: 'Development /api/auth/token is disabled in production mode.' }),
          { status: 403 }
        );
      }
      if (url.endsWith('/api/departments')) {
        return new Response(
          JSON.stringify([
            { department_id: 'D001', department_name: 'Public Works Department (Roads & Bridges)' },
            { department_id: 'D002', department_name: 'Water Supply Department' },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/login')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        loginCalls.push(body);
        if (body.password === 'BadPass!') {
          return new Response(JSON.stringify({ detail: 'Invalid staff credentials.' }), { status: 401 });
        }
        if (body.username === 'officer_water' && body.role === 'OFFICER') {
          return new Response(
            JSON.stringify({
              access_token: 'jwt-m3-officer',
              actor_type: 'OFFICER',
              actor_id: 'officer_water',
              department_id: 'D002',
              session_id: 'staff-off-2',
            }),
            { status: 200 }
          );
        }
        if (body.username === 'sup_water' && body.role === 'SUPERVISOR') {
          return new Response(
            JSON.stringify({
              access_token: 'jwt-m3-deptsup',
              actor_type: 'SUPERVISOR',
              actor_id: 'sup_water',
              department_id: 'D002',
              session_id: 'staff-dsup-2',
            }),
            { status: 200 }
          );
        }
        if (body.username === 'rev_nanded' && body.role === 'HUMAN_REVIEWER') {
          return new Response(
            JSON.stringify({
              access_token: 'jwt-m3-reviewer',
              actor_type: 'HUMAN_REVIEWER',
              actor_id: 'rev_nanded',
              department_id: null,
              session_id: 'staff-rev-1',
            }),
            { status: 200 }
          );
        }
        if (body.username === 'collector_nanded' && body.role === 'SUPERVISOR') {
          return new Response(
            JSON.stringify({
              access_token: 'jwt-m3-admin',
              actor_type: 'SUPERVISOR',
              actor_id: 'collector_nanded',
              department_id: null,
              session_id: 'staff-adm-1',
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ detail: 'Invalid staff credentials.' }), { status: 401 });
      }
      if (url.endsWith('/api/auth/me')) {
        if (expireNextMe) {
          return new Response(JSON.stringify({ detail: 'Authentication token has expired.' }), { status: 401 });
        }
        const auth = hdrs.get('Authorization') ?? '';
        if (auth.includes('jwt-m3-officer')) {
          return new Response(
            JSON.stringify({ actor_type: 'OFFICER', actor_id: 'officer_water', department_id: 'D002', session_id: 'staff-off-2' }),
            { status: 200 }
          );
        }
        if (auth.includes('jwt-m3-deptsup')) {
          return new Response(
            JSON.stringify({ actor_type: 'SUPERVISOR', actor_id: 'sup_water', department_id: 'D002', session_id: 'staff-dsup-2' }),
            { status: 200 }
          );
        }
        if (auth.includes('jwt-m3-reviewer')) {
          return new Response(
            JSON.stringify({ actor_type: 'HUMAN_REVIEWER', actor_id: 'rev_nanded', department_id: null, session_id: 'staff-rev-1' }),
            { status: 200 }
          );
        }
        if (auth.includes('jwt-m3-admin')) {
          return new Response(
            JSON.stringify({ actor_type: 'SUPERVISOR', actor_id: 'collector_nanded', department_id: null, session_id: 'staff-adm-1' }),
            { status: 200 }
          );
        }
      }
      if (url.includes('/api/health/ready')) {
        return new Response(
          JSON.stringify({
            status: 'ready',
            auth_mode: 'production',
            timestamp: '2026-12-25T10:00:00Z',
            checks: {
              database: { status: 'ready', dialect: 'postgresql', postgres_configured: true },
              master_data: { status: 'ready', categories_count: 30, departments_count: 20 },
              checkpointer: { status: 'ready', persistent_postgres: true },
              sla_model: { status: 'ready', model_version: 'v1', path_configured: true },
              rag_vector_store: { status: 'ready', indexed_vectors: 800 },
              sla_scheduler: { enabled: true, runs: 1, errors: 0 },
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/dashboard/sla-risk')) {
        return new Response(
          JSON.stringify({
            workloads: [],
            escalations: [],
            incidents: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    // 1. DEPARTMENT_OFFICER: missing fields validation (Hindi), wrong password 401, then success -> /officer/dashboard
    const offView = renderAt('/');
    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'DEPARTMENT_OFFICER' } });
    await waitFor(() => {
      expect(screen.getByLabelText(/assigned department/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/language/i), { target: { value: 'hi' } });
    fireEvent.click(screen.getByRole('button', { name: /पोर्टल में लॉगिन करें/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/स्टाफ आईडी \/ ईमेल और पासवर्ड आवश्यक हैं/i);
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'en' } });

    fireEvent.change(screen.getByLabelText(/assigned department/i), { target: { value: 'D002' } });
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), { target: { value: 'officer_water' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'BadPass!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Invalid staff credentials/i);
    });

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'OfficerPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Officer Workbench/i })).toBeInTheDocument();
    });
    expect(loginCalls[1]).toEqual({
      role: 'OFFICER',
      username: 'officer_water',
      password: 'OfficerPass#1',
      department_id: 'D002',
    });
    const loginHint = window.localStorage.getItem('mastermind_login_hint') ?? '';
    expect(loginHint).toContain('officer_water');
    expect(loginHint).not.toContain('OfficerPass');
    expect(window.localStorage.getItem('mastermind_role_auth_OFFICER')).toBeNull();
    offView.unmount();

    // 2. Expired token triggers /api/auth/me 401 -> clears staff session and redirects protected portal to '/'
    expireNextMe = true;
    const expiredView = renderAt('/officer/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /portal sign-in/i })).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem('mastermind_role_auth_OFFICER')).toBeNull();
    expiredView.unmount();
    expireNextMe = false;

    // 3. DEPARTMENT_SUPERVISOR shows department selector and redirects to /department/dashboard (locked to pinned D002)
    window.localStorage.clear();
    window.sessionStorage.clear();
    const dsupView = renderAt('/');
    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'DEPARTMENT_SUPERVISOR' } });
    await waitFor(() => {
      expect(screen.getByLabelText(/assigned department/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/assigned department/i), { target: { value: 'D002' } });
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), { target: { value: 'sup_water' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'DeptSupPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Department Operations Console/i })).toBeInTheDocument();
    });
    await waitFor(() => {
      const deptScopeSelect = document.getElementById('dept-scope-select') as HTMLSelectElement | null;
      expect(deptScopeSelect).toBeTruthy();
      expect(deptScopeSelect?.value).toBe('D002');
      expect(deptScopeSelect?.disabled).toBe(true);
    });
    dsupView.unmount();

    // 4. HUMAN_REVIEWER does not show department selector and redirects to /human-review/dashboard
    window.sessionStorage.clear();
    const revView = renderAt('/');
    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'HUMAN_REVIEWER' } });
    expect(screen.queryByLabelText(/assigned department/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), { target: { value: 'rev_nanded' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'ReviewerPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Human-in-the-Loop Governance Queue/i })).toBeInTheDocument();
    });
    revView.unmount();

    // 5. DISTRICT_ADMIN does not show department selector and redirects to /admin/dashboard
    window.sessionStorage.clear();
    const admView = renderAt('/');
    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'DISTRICT_ADMIN' } });
    expect(screen.queryByLabelText(/assigned department/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), { target: { value: 'collector_nanded' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'CollectorPass#1' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to portal/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Nanded District Command Centre/i })).toBeInTheDocument();
    });
    admView.unmount();
  });

  it('Milestone 4/10: connects citizen registration across EN/MR/HI, validates inputs, prevents duplicate submit, handles 409 & network errors, and surfaces truthful verification state', async () => {
    const registerBodies: Array<Record<string, unknown>> = [];
    let mode: 'network-fail' | 'conflict' | 'success' = 'conflict';
    const deferredRef: { resolve: (() => void) | null } = { resolve: null };

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/auth/register')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        registerBodies.push(body);
        if (mode === 'network-fail') {
          throw new TypeError('Failed to fetch');
        }
        if (mode === 'conflict') {
          return new Response(JSON.stringify({ detail: 'An account with this email address is already registered.' }), {
            status: 409,
          });
        }
        await new Promise<void>((resolve) => {
          deferredRef.resolve = resolve;
        });
        return new Response(
          JSON.stringify({
            account_id: 'acct-m4-1',
            actor_id: 'cit-reg-m40001',
            actor_type: 'CITIZEN',
            citizen_session_id: 'sess-reg-m40001',
            preferred_language: body.preferred_language ?? 'mr',
            is_active: true,
            is_verified: false,
            verification_status: 'PENDING_VERIFICATION',
            verification_required: true,
            verification_provider: 'none',
            consent_accepted_at: '2026-12-25T15:30:00Z',
            message: 'Citizen account registered in MASTERmind AI.',
          }),
          { status: 201 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    // 1. English validation: invalid email, weak password, mismatch, consent missing, show/hide toggle
    const enView = renderAt('/register');
    const pwInput = screen.getByLabelText(/^password \(min 8 chars\)$/i) as HTMLInputElement;
    expect(pwInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwInput.type).toBe('text');

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Meera Kulkarni' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'bad-email' } });
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email address/i);

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'meera@nanded.example.in' } });
    fireEvent.change(screen.getByLabelText(/mobile number/i), { target: { value: '9876543210' } });
    fireEvent.change(pwInput, { target: { value: 'weakpass' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'weakpass' } });
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/uppercase, lowercase, and numeric/i);

    fireEvent.change(pwInput, { target: { value: 'StrongPass123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'Mismatch123' } });
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);

    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/consent to privacy safeguards is required/i);

    // 409 duplicate email error displayed clearly
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/already registered/i);
    });

    // Network error handled cleanly without fake success
    mode = 'network-fail';
    fireEvent.click(screen.getByRole('button', { name: /submit registration request/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Unable to reach the registration service/i);
    });
    enView.unmount();

    // 2. Hindi validation check
    window.localStorage.setItem('mastermind_lang', 'hi');
    const hiView = renderAt('/register');
    fireEvent.click(screen.getByRole('button', { name: /पंजीकरण अनुरोध भेजें/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/पूरा नाम \(न्यूनतम 2 अक्षर\) और ईमेल पता आवश्यक हैं/i);
    hiView.unmount();

    // 3. Marathi UI + duplicate submission guard + successful 201 creation with truthful verification status
    window.localStorage.setItem('mastermind_lang', 'mr');
    mode = 'success';
    const mrView = renderAt('/register');
    fireEvent.change(screen.getByLabelText(/पूर्ण नाव/i), { target: { value: 'Meera Kulkarni' } });
    fireEvent.change(screen.getByLabelText(/ईमेल पत्ता/i), { target: { value: 'Meera.Reg@nanded.example.in' } });
    fireEvent.change(screen.getByLabelText(/मोबाईल क्रमांक/i), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByLabelText(/^पासवर्ड \(किमान ८ अक्षरे\)$/i), { target: { value: 'StrongPass123' } });
    fireEvent.change(screen.getByLabelText(/पासवर्डची पुष्टी करा/i), { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('checkbox'));

    const beforeCount = registerBodies.length;
    const submitBtn = screen.getByRole('button', { name: /नोंदणी विनंती पाठवा/i });
    fireEvent.click(submitBtn);
    // Double-click while in-flight must not trigger a second POST /api/auth/register
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(registerBodies.length).toBe(beforeCount + 1);
    });
    expect(submitBtn).toBeDisabled();

    deferredRef.resolve?.();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/cit-reg-m40001/);
    });
    expect(screen.getByRole('status')).toHaveTextContent(/PENDING_VERIFICATION/);
    expect(screen.getByRole('link', { name: /नागरिक लॉगिनकडे जा/i })).toHaveAttribute('href', '/');

    const latestPayload = registerBodies[registerBodies.length - 1];
    expect(latestPayload.email).toBe('meera.reg@nanded.example.in');
    expect(latestPayload.preferred_language).toBe('mr');
    expect(latestPayload.privacy_consent).toBe(true);
    expect((screen.getByLabelText(/^पासवर्ड \(किमान ८ अक्षरे\)$/i) as HTMLInputElement).value).toBe('');
    expect(JSON.stringify(window.localStorage)).not.toContain('StrongPass123');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('StrongPass123');
    mrView.unmount();
  });

  it('Milestone 5/10: connects forgot-password and reset-password across EN/MR/HI, blocks staff reset, honors URL reset tokens, and validates password rules without leaking tokens', async () => {
    const resetRequests: Array<Record<string, unknown>> = [];
    const confirmRequests: Array<Record<string, unknown>> = [];
    let forceExpiredError = true;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/auth/forgot-password')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        resetRequests.push(body);
        return new Response(
          JSON.stringify({
            accepted: true,
            delivery_configured: false,
            delivery_status: 'pending_external_provider',
            provider: 'none',
            expires_in_seconds: 1800,
            message: 'Password reset request recorded, pending SMTP delivery configuration.',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/reset-password')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        confirmRequests.push(body);
        if (forceExpiredError) {
          return new Response(
            JSON.stringify({ detail: 'Password reset token has expired. Please request a new reset.' }),
            { status: 400 }
          );
        }
        return new Response(
          JSON.stringify({
            reset_completed: true,
            actor_type: 'CITIZEN',
            verification_required: false,
            message: 'Your citizen password has been updated. You can now sign in with your new password.',
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    // 1. English: validation + staff role rejection + citizen request pending external SMTP honesty
    const enView = renderAt('/forgot-password');
    fireEvent.click(screen.getByRole('button', { name: /request password reset/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/please enter your registered citizen email address/i);

    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: /request password reset/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email address/i);

    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'DEPARTMENT_OFFICER' } });
    expect(screen.getByRole('note')).toHaveTextContent(/staff passwords .* cannot be reset here/i);
    expect(screen.getByRole('button', { name: /request password reset/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/select portal role/i), { target: { value: 'CITIZEN' } });
    fireEvent.change(screen.getByLabelText(/email address \/ staff actor id/i), {
      target: { value: 'Meera@Nanded.Example.IN' },
    });
    fireEvent.click(screen.getByRole('button', { name: /request password reset/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/pending SMTP delivery configuration/i);
    });
    expect(screen.getByRole('status')).toHaveTextContent(/no reset email was dispatched externally/i);
    expect(resetRequests[0]).toEqual({
      email: 'meera@nanded.example.in',
      role_hint: 'CITIZEN',
      language_hint: 'en',
    });
    enView.unmount();

    // 2. Hindi & Marathi localization checks
    window.localStorage.setItem('mastermind_lang', 'hi');
    const hiView = renderAt('/forgot-password');
    fireEvent.click(screen.getByRole('button', { name: /पासवर्ड रीसेट अनुरोध भेजें/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/कृपया अपना पंजीकृत नागरिक ईमेल पता दर्ज करें/i);
    hiView.unmount();

    window.localStorage.setItem('mastermind_lang', 'mr');
    const mrView = renderAt('/forgot-password');
    fireEvent.click(screen.getByRole('button', { name: /पासवर्ड रीसेट विनंती पाठवा/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/कृपया नोंदणीकृत नागरिक ईमेल पत्ता प्रविष्ट करा/i);
    mrView.unmount();

    // 3. Reset-link URL (?token=...) pre-populates reset step, enforces strength & match, surfaces 400 expired, then succeeds and clears token
    window.localStorage.setItem('mastermind_lang', 'en');
    const resetView = renderAt('/forgot-password?token=secureResetTokenValue123456');
    const tokenInput = screen.getByLabelText(/password reset token/i) as HTMLInputElement;
    expect(tokenInput.value).toBe('secureResetTokenValue123456');

    const newPwInput = screen.getByLabelText(/new password \(min 8 chars\)/i) as HTMLInputElement;
    expect(newPwInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(newPwInput.type).toBe('text');

    fireEvent.change(newPwInput, { target: { value: 'weak' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'weak' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm password reset/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/uppercase, lowercase, and numeric/i);

    fireEvent.change(newPwInput, { target: { value: 'ResetPass#2026' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'Mismatch#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm password reset/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);

    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'ResetPass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm password reset/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/token has expired/i);
    });

    forceExpiredError = false;
    fireEvent.click(screen.getByRole('button', { name: /confirm password reset/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Password Updated/i);
    });
    expect(screen.getByRole('link', { name: /Go to Citizen Sign-In/i })).toHaveAttribute('href', '/');
    expect(tokenInput.value).toBe('');
    expect(confirmRequests[1].new_password).toBe('ResetPass#2026');
    expect(JSON.stringify(window.localStorage)).not.toContain('secureResetTokenValue123456');
    expect(JSON.stringify(window.localStorage)).not.toContain('ResetPass#2026');
    resetView.unmount();
  });

  it('Milestone 6/10: Portal Overview cards and footer modals present accurate capabilities, focus & Escape accessibility, live EN/MR/HI switching, and valid navigation links', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const view = renderAt('/');

    // 1. All 6 overview cards open corresponding accurate modals and restore focus cleanly on Escape / Close
    const cardAssertions: Array<{ triggerPattern: RegExp; bodyPattern: RegExp }> = [
      { triggerPattern: /Multilingual Citizen Access — Explore details/i, bodyPattern: /awaits external SMTP configuration/i },
      { triggerPattern: /Intelligent Grievance Classification — Explore details/i, bodyPattern: /30 official categories and 20 departments/i },
      { triggerPattern: /Transparent Grievance Tracking — Explore details/i, bodyPattern: /\[SIMULATED\] sink with no live SMS\/WhatsApp\/email/i },
      { triggerPattern: /Multi-Agent AI Coordination — Explore details/i, bodyPattern: /LangGraph agents handle language understanding/i },
      { triggerPattern: /Human Review & Oversight — Explore details/i, bodyPattern: /HUMAN_REVIEWER and SUPERVISOR roles/i },
      { triggerPattern: /Proactive SLA Monitoring — Explore details/i, bodyPattern: /800 synthetic historical records/i },
    ];

    for (const item of cardAssertions) {
      const triggerBtn = screen.getByRole('button', { name: item.triggerPattern });
      triggerBtn.focus();
      fireEvent.click(triggerBtn);
      const dlg = screen.getByRole('dialog');
      expect(dlg).toHaveAttribute('aria-modal', 'true');
      expect(dlg).toHaveTextContent(item.bodyPattern);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(triggerBtn);
    }

    // 2. Footer Portal Overview modal displays structured multi-section summary & honest capabilities
    const overviewBtn = screen.getByRole('button', { name: /^Portal Overview$/i });
    fireEvent.click(overviewBtn);
    let dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/Purpose & Citizen Journey/i);
    expect(dialog).toHaveTextContent(/Multi-Agent AI, Policy & SLA Oversight/i);
    expect(dialog).toHaveTextContent(/Government Staff Workflows & Implementation Honesty/i);
    expect(dialog).toHaveTextContent(/\[SIMULATED\] sink; no live SMS\/email\/WhatsApp/i);
    expect(dialog).toHaveTextContent(/Not yet enabled: file attachment storage/i);

    // 3. Language switching updates even currently open dialog text live across MR and HI
    fireEvent.change(screen.getByLabelText(/language/i), { target: { value: 'mr' } });
    dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/उद्देश आणि नागरिक प्रवास/i);
    expect(dialog).toHaveTextContent(/\[SIMULATED\] सूचना प्रणाली/i);

    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/उद्देश्य और नागरिक प्रक्रिया/i);
    expect(dialog).toHaveTextContent(/\[SIMULATED\] सूचना चैनल/i);

    fireEvent.click(screen.getAllByRole('button', { name: /जानकारी बंद करें/i })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // 4. Verify all footer informational modals open and close cleanly
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'en' } });
    const footerTopicChecks: Array<{ button: RegExp; expectedText: RegExp }> = [
      { button: /^About the Portal$/i, expectedText: /five role-based portals/i },
      { button: /^Our Mission$/i, expectedText: /Every Complaint Has a Strategy/i },
      { button: /^How the Grievance Redressal System Works$/i, expectedText: /multi-agent backend assigns an eligible department/i },
      { button: /^AI-Powered Grievance Management$/i, expectedText: /shared PostgreSQL workflow state/i },
      { button: /^Human Oversight and Transparency$/i, expectedText: /HUMAN_REVIEWER \/ SUPERVISOR approval/i },
      { button: /^Intelligent Grievance Classification$/i, expectedText: /30-category official Category Master/i },
      { button: /^Disclaimer$/i, expectedText: /Prototype intelligent grievance redressal software/i },
      { button: /^Website Information$/i, expectedText: /React \+ TypeScript frontend/i },
      { button: /^Help and Support$/i, expectedText: /Continue as Citizen/i },
      { button: /^Frequently Asked Questions$/i, expectedText: /external SMTP configuration/i },
    ];
    for (const check of footerTopicChecks) {
      fireEvent.click(screen.getByRole('button', { name: check.button }));
      expect(screen.getByRole('dialog')).toHaveTextContent(check.expectedText);
      fireEvent.click(screen.getAllByRole('button', { name: /close information/i })[0]);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }

    // 5. Footer navigation links point to real routes without broken paths
    expect(screen.getByRole('link', { name: /^Citizen Portal$/i })).toHaveAttribute('href', '/citizen/dashboard');
    expect(screen.getByRole('link', { name: /^Grievance Registration$/i })).toHaveAttribute('href', '/citizen/register-grievance');
    expect(screen.getByRole('link', { name: /^Track Grievance$/i })).toHaveAttribute('href', '/citizen/track-grievance');
    expect(screen.getByRole('link', { name: /^Officer Portal$/i })).toHaveAttribute('href', '/officer/dashboard');
    expect(screen.getByRole('link', { name: /^Account Assistance$/i })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: /^Citizen Assistance$/i })).toHaveAttribute('href', '/help');
    expect(screen.getByRole('link', { name: /^Grievance Submission Help$/i })).toHaveAttribute('href', '/grievance-help');
    expect(screen.getByRole('link', { name: /^Privacy Policy$/i })).toHaveAttribute('href', '/privacy-policy');
    expect(screen.getByRole('link', { name: /^Terms of Use$/i })).toHaveAttribute('href', '/terms-of-use');
    expect(screen.getByRole('link', { name: /^Accessibility Statement$/i })).toHaveAttribute('href', '/accessibility');

    view.unmount();
  });

  it('Milestone 7/10: Citizen Assistance & FAQs (/help) renders 10 categories, supports search, filtering, accessible accordions, empty states, and live EN/MR/HI switching', async () => {
    const view = renderAt('/help');

    // 1. Heading, honest prototype/simulation notice, 6 guide steps, and navigation shortcuts
    expect(
      screen.getByRole('heading', { name: /Citizen Assistance & Frequently Asked Questions/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/Notifications are simulated inside the portal/i);
    expect(screen.getByRole('heading', { name: /How Citizens Use This Portal/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Sign-In/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Register New Grievance/i })).toHaveAttribute(
      'href',
      '/citizen/register-grievance'
    );
    expect(screen.getByRole('link', { name: /Track Existing Grievance/i })).toHaveAttribute(
      'href',
      '/citizen/track-grievance'
    );

    // 2. All 10 FAQ category buttons exist
    const expectedCategoryButtons = [
      /^All Topics$/i,
      /^Getting Started$/i,
      /^Citizen Accounts & Login$/i,
      /^Grievance Submission$/i,
      /^Grievance Tracking$/i,
      /^AI & Classification$/i,
      /^Department Assignment$/i,
      /^Human Review$/i,
      /^Resolution & SLA$/i,
      /^Privacy & Security$/i,
      /^Technical Problems$/i,
    ];
    for (const pattern of expectedCategoryButtons) {
      expect(screen.getByRole('button', { name: pattern })).toBeInTheDocument();
    }

    // 3. Initial accordion semantics + expand/collapse
    const whatIsBtn = screen.getByRole('button', { name: /What is MASTERmind AI\?/i });
    expect(whatIsBtn).toHaveAttribute('aria-expanded', 'true');
    const smsBtn = screen.getByRole('button', { name: /Will I receive real SMS, email, or WhatsApp notifications\?/i });
    expect(smsBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(smsBtn);
    expect(smsBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/internal \[SIMULATED\] notification sink/i)).toBeInTheDocument();

    // 4. Category filter narrows visible FAQs cleanly
    fireEvent.click(screen.getByRole('button', { name: /^Human Review$/i }));
    expect(screen.getByRole('button', { name: /^Human Review$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/1 question\(s\) shown/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^All Topics$/i }));

    // 5. Search filters questions, empty state renders cleanly, Reset Filters restores
    const searchInput = screen.getByLabelText(/Search citizen FAQs/i);
    fireEvent.change(searchInput, { target: { value: 'Marathi' } });
    expect(screen.getByRole('button', { name: /Can I submit a grievance in Marathi or Hindi\?/i })).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'zzzz-unmatched-term' } });
    expect(screen.getByText(/No matching questions found/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));
    expect(screen.getByText(/20 question\(s\) shown/i)).toBeInTheDocument();

    // 6. Expand All & live EN -> MR -> HI language switching updates expanded answers immediately
    fireEvent.click(screen.getByRole('button', { name: /Expand All/i }));
    expect(screen.getByText(/internal \[SIMULATED\] notification sink/i)).toBeInTheDocument();

    const langSelect = screen.getByLabelText(/Language/i);
    fireEvent.change(langSelect, { target: { value: 'mr' } });
    expect(
      screen.getByRole('heading', { name: /नागरिक सहाय्य आणि वारंवार विचारले जाणारे प्रश्न/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/सध्या पोर्टलवरील सर्व सूचना \[SIMULATED\] सिंकमध्ये जतन होतात/i)).toBeInTheDocument();

    fireEvent.change(langSelect, { target: { value: 'hi' } });
    expect(
      screen.getByRole('heading', { name: /नागरिक सहायता और अक्सर पूछे जाने वाले प्रश्न/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/वर्तमान में पोर्टल सूचनाएं आंतरिक \[SIMULATED\] सिंक में सहेजी जाती हैं/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /सभी बंद करें/i }));
    expect(screen.queryByText(/वर्तमान में पोर्टल सूचनाएं आंतरिक \[SIMULATED\] सिंक में सहेजी जाती हैं/i)).not.toBeInTheDocument();

    view.unmount();
  });

  it('Milestone 8/10: Grievance Submission Help (/grievance-help) is publicly accessible, renders all 5 guidance sections accurately, links CTA & /help, and translates live across EN/MR/HI', async () => {
    const view = renderAt('/grievance-help');

    // 1. Heading, honest scope banner, CTA, and navigation links
    expect(
      screen.getByRole('heading', { name: /Grievance Submission Help & Guide/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      /Evidence file uploads, citizen appeal forms, and external SMS\/WhatsApp alerts are not active/i
    );

    const startLinks = screen.getAllByRole('link', { name: /Start Grievance Submission/i });
    expect(startLinks[0]).toHaveAttribute('href', '/citizen/register-grievance');
    expect(screen.getAllByRole('link', { name: /Citizen Assistance & FAQs/i })[0]).toHaveAttribute('href', '/help');
    expect(screen.getAllByRole('link', { name: /Track Existing Grievance/i })[0]).toHaveAttribute(
      'href',
      '/citizen/track-grievance'
    );
    expect(screen.getAllByRole('link', { name: /Back to Sign-In/i })[0]).toHaveAttribute('href', '/');

    // 2. All 5 guidance sections A–E render accurately
    expect(screen.getByRole('heading', { name: /A\. Before Submitting a Grievance/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /B\. Step-by-Step Submission Process/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /C\. How MASTERmind AI Processes Your Grievance/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /D\. After Submission/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /E\. Common Submission Mistakes to Avoid/i })).toBeInTheDocument();

    expect(screen.getByText(/1\. Start a Citizen Session/i)).toBeInTheDocument();
    expect(screen.getByText(/9\. Track Your Grievance/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic ML · \[SIMULATED\] Alerts/i)).toBeInTheDocument();
    expect(screen.getByText(/30 official Category Master records/i)).toBeInTheDocument();
    expect(screen.getByText(/Closing the Tab Before Getting Your GRV ID/i)).toBeInTheDocument();

    // 3. Language switching updates headings & sections cleanly across MR and HI
    const langSelect = screen.getByLabelText(/Language/i);
    fireEvent.change(langSelect, { target: { value: 'mr' } });
    expect(
      screen.getByRole('heading', { name: /तक्रार नोंदणी मदत आणि मार्गदर्शक/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /अ\. तक्रार नोंदवण्यापूर्वी तयारी/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /इ\. तक्रार नोंदवताना टाळावयाच्या सामान्य चुका/i })).toBeInTheDocument();
    expect(screen.getByText(/सिंथेटिक ML · \[SIMULATED\] सूचना/i)).toBeInTheDocument();

    fireEvent.change(langSelect, { target: { value: 'hi' } });
    expect(
      screen.getByRole('heading', { name: /शिकायत दर्ज करने में सहायता एवं मार्गदर्शिका/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /क\. शिकायत दर्ज करने से पहले तैयारी/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /ङ\. सामान्य गलतियाँ जिनसे बचना चाहिए/i })).toBeInTheDocument();
    expect(screen.getByText(/सिंथेटिक ML · \[SIMULATED\] अलर्ट/i)).toBeInTheDocument();

    // 4. Theme toggle accessible cleanly on /grievance-help
    expect(screen.getByRole('button', { name: /लाइट मोड चालू करें/i })).toBeInTheDocument();

    view.unmount();
  });

  it('Milestone 9/10: Privacy Policy (/privacy-policy), Terms of Use (/terms-of-use), and Accessibility Statement (/accessibility) render accurate prototype disclosures across EN/MR/HI', async () => {
    // 1. Privacy Policy: A–I sections, truthful encryption/retention/storage/simulated notification details, EN -> MR -> HI
    const privView = renderAt('/privacy-policy');
    expect(screen.getByRole('heading', { name: /^Privacy Policy$/i })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/not an officially deployed or government-authorised/i);
    expect(screen.getByRole('heading', { name: /A\. Introduction/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /B\. Information We Collect/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /E\. Data Security/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /H\. Browser Storage/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /I\. Privacy Contact and Updates/i })).toBeInTheDocument();
    expect(screen.getByText(/PBKDF2-HMAC-SHA256/i)).toBeInTheDocument();
    expect(screen.getByText(/mastermind_login_hint/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Related Policy & Help Pages/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Language/i), { target: { value: 'mr' } });
    expect(screen.getByRole('heading', { name: /^गोपनीयता धोरण$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /इ\. डेटा सुरक्षा उपाय/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    expect(screen.getByRole('heading', { name: /^गोपनीयता नीति$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /ङ\. डेटा सुरक्षा उपाय/i })).toBeInTheDocument();
    privView.unmount();

    // 2. Terms of Use: all 13 sections + non-binding prototype disclaimer + MR/HI check
    window.localStorage.setItem('mastermind_lang', 'en');
    const termsView = renderAt('/terms-of-use');
    expect(screen.getByRole('heading', { name: /^Terms of Use$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /1\. Purpose and Scope/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /9\. SLA Targets vs\. Guaranteed Resolution/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /13\. Changes to the Platform and Terms/i })).toBeInTheDocument();
    expect(screen.getByText(/\[SIMULATED\] notification sink/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Language/i), { target: { value: 'mr' } });
    expect(screen.getByRole('heading', { name: /^वापराच्या अटी/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    expect(screen.getByRole('heading', { name: /^उपयोग की शर्तें/i })).toBeInTheDocument();
    termsView.unmount();

    // 3. Accessibility Statement: A–D sections, honest no-WCAG-certification disclosure, MR/HI check
    window.localStorage.setItem('mastermind_lang', 'en');
    const a11yView = renderAt('/accessibility');
    expect(screen.getByRole('heading', { name: /^Accessibility Statement$/i })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/has not yet undergone an independent third-party WCAG/i);
    expect(screen.getByRole('heading', { name: /A\. Accessibility Commitment/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /B\. Current Accessibility Features/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /C\. Known Accessibility Limitations/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /D\. Accessibility Feedback and Assistance/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Sign-In/i })).toHaveAttribute('href', '/');

    fireEvent.change(screen.getByLabelText(/Language/i), { target: { value: 'mr' } });
    expect(screen.getByRole('heading', { name: /^सुगम्यता निवेदन$/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    expect(screen.getByRole('heading', { name: /^सुगम्यता वक्तव्य$/i })).toBeInTheDocument();
    a11yView.unmount();
  });

  it('Milestone 10: displays checking state initially then transitions to All Systems Operational from /api/health/ready without exposing internal details', async () => {
    let resolveReady!: (value: Response) => void;
    const readyPromise = new Promise<Response>((resolve) => {
      resolveReady = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health/ready')) {
        return readyPromise;
      }
      return Promise.resolve(jsonResponse([]));
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const indicator = screen.getByTestId('backend-health-indicator');
    const liveStatus = indicator.querySelector('[role="status"]');
    expect(liveStatus).toHaveAttribute('aria-live', 'polite');
    expect(liveStatus).toHaveTextContent('Checking System Status');

    await act(async () => {
      resolveReady(
        jsonResponse({
          status: 'ready',
          auth_mode: 'development',
          checks: {
            database: { status: 'ready' },
            master_data: { status: 'ready' },
            checkpointer: { status: 'ready' },
            sla_model: { status: 'ready' },
            rag_vector_store: { status: 'ready' },
            sla_scheduler: { status: 'idle', errors: 0 },
          },
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All Systems Operational');
    });

    const detailsToggle = screen.getByRole('button', { name: /Service details/i });
    expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(detailsToggle);
    expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText(/Backend API, database, and required portal services are reachable and healthy\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Last checked:/i)).toBeInTheDocument();
    expect(indicator.textContent).not.toMatch(/postgresql|sqlite|supabase|password|token|secret/i);
  });

  it('Milestone 10: displays Service Degraded when readiness succeeds with degraded non-critical subsystem', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health/ready')) {
        return Promise.resolve(
          jsonResponse({
            status: 'ready',
            auth_mode: 'production',
            checks: {
              database: { status: 'ready' },
              master_data: { status: 'ready' },
              checkpointer: { status: 'ready' },
              sla_model: { status: 'degraded' },
              rag_vector_store: { status: 'ready' },
              sla_scheduler: { status: 'running', errors: 0 },
            },
          })
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    render(
      <LanguageProvider>
        <BackendStatusIndicator pollIntervalMs={0} />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Service Degraded');
    });

    fireEvent.click(screen.getByRole('button', { name: /Service details/i }));
    expect(
      screen.getByText(/Core portal services are reachable, while some advisory or background services are temporarily limited\./i)
    ).toBeInTheDocument();
  });

  it('Milestone 10: marks Service Unavailable on HTTP 503, network failure, malformed JSON, and request timeout', async () => {
    // 1. HTTP 503 not_ready (must NOT treat as degraded or healthy)
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health/ready')) {
        return Promise.resolve(
          jsonResponse(
            {
              status: 'not_ready',
              auth_mode: 'production',
              checks: { database: { status: 'unavailable' } },
            },
            503
          )
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    const view503 = render(
      <LanguageProvider>
        <BackendStatusIndicator pollIntervalMs={0} />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Service Unavailable');
    });
    view503.unmount();

    // 2. Network error (TypeError)
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const netResult = await fetchBackendHealthStatus(1000);
    expect(netResult.level).toBe('unavailable');
    expect(netResult.scope).toBe('none');

    // 3. Malformed JSON response
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{broken-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const jsonErrorResult = await fetchBackendHealthStatus(1000);
    expect(jsonErrorResult.level).toBe('unavailable');
    expect(jsonErrorResult.scope).toBe('none');

    // 4. Request timeout abort
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    const timeoutResult = await fetchBackendHealthStatus(20);
    expect(timeoutResult.level).toBe('unavailable');
    expect(timeoutResult.scope).toBe('none');
  });

  it('Milestone 10: supports offline/online transitions, visibilitychange recovery, manual Retry, and periodic polling', async () => {
    let callCount = 0;
    let shouldSucceed = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health/ready')) {
        callCount += 1;
        if (!shouldSucceed) {
          return Promise.reject(new TypeError('Network unreachable'));
        }
        return Promise.resolve(
          jsonResponse({
            status: 'ready',
            auth_mode: 'production',
            checks: {
              database: { status: 'ready' },
              master_data: { status: 'ready' },
              checkpointer: { status: 'ready' },
              sla_model: { status: 'ready' },
              rag_vector_store: { status: 'ready' },
              sla_scheduler: { status: 'idle', errors: 0 },
            },
          })
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    const view = render(
      <LanguageProvider>
        <BackendStatusIndicator pollIntervalMs={0} />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Service Unavailable');
    });

    // Manual Retry recovers once backend returns ready
    shouldSucceed = true;
    fireEvent.click(screen.getByRole('button', { name: 'Check Again' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All Systems Operational');
    });

    // Offline event forces unavailable immediately and preserves Last healthy check timestamp; online event recovers
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Service Unavailable');
    fireEvent.click(screen.getByRole('button', { name: /Service details/i }));
    expect(screen.getByText(/Last healthy check:/i)).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All Systems Operational');
    });

    // visibilitychange triggers fresh health re-check
    const countBeforeVisible = callCount;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => {
      expect(callCount).toBeGreaterThan(countBeforeVisible);
    });
    view.unmount();

    // Periodic polling fires automatically on schedule
    const baselineCalls = callCount;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const pollView = render(
        <LanguageProvider>
          <BackendStatusIndicator pollIntervalMs={400} />
        </LanguageProvider>
      );
      await waitFor(() => {
        expect(callCount).toBeGreaterThan(baselineCalls);
      });
      const afterMountCalls = callCount;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(900);
      });
      expect(callCount).toBeGreaterThanOrEqual(afterMountCalls + 2);
      pollView.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Milestone 10: renders localized status labels in English, Marathi, and Hindi without losing state', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health/ready')) {
        return Promise.resolve(
          jsonResponse({
            status: 'ready',
            auth_mode: 'production',
            checks: {
              database: { status: 'ready' },
              master_data: { status: 'ready' },
              checkpointer: { status: 'ready' },
              sla_model: { status: 'ready' },
              rag_vector_store: { status: 'ready' },
              sla_scheduler: { status: 'idle', errors: 0 },
            },
          })
        );
      }
      if (url.endsWith('/api/health')) {
        return Promise.resolve(jsonResponse({ status: 'ok', auth_mode: 'production' }));
      }
      return Promise.resolve(jsonResponse([]));
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All Systems Operational');
    });

    fireEvent.change(screen.getByLabelText(/Language/i), { target: { value: 'mr' } });
    expect(screen.getByRole('status')).toHaveTextContent('सर्व सेवा सुरळीत कार्यरत');

    fireEvent.change(screen.getByLabelText(/भाषा/i), { target: { value: 'hi' } });
    expect(screen.getByRole('status')).toHaveTextContent('सभी सेवाएं सुचारू रूप से कार्यरत');
  });
});
