import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AccessibilityProvider } from '../context/AccessibilityContext';
import { AuthProvider } from '../context/AuthContext';
import { LanguageProvider } from '../context/LanguageContext';
import { ThemeProvider } from '../context/ThemeContext';
import { groupCategoryMaster, NANDED_CATEGORY_MASTER } from '../data/nandedCategories';
import { VERIFIED_NANDED_LINKS } from '../data/nandedServices';

function renderAt(initialRoute: string) {
  return render(
    <ThemeProvider>
      <AccessibilityProvider>
        <LanguageProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialRoute]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </LanguageProvider>
      </AccessibilityProvider>
    </ThemeProvider>
  );
}

function seedCitizen(sessionId = 'sess-nanded-1') {
  window.sessionStorage.setItem(
    'mastermind_citizen_auth',
    JSON.stringify({ actorId: 'cit-nanded-1', sessionId, accessToken: 'tok-cit-nanded' })
  );
}

function seedStaff(role: 'OFFICER' | 'HUMAN_REVIEWER' | 'SUPERVISOR') {
  window.sessionStorage.setItem(`mastermind_role_auth_${role}`, `tok-${role}`);
  window.sessionStorage.setItem(
    `mastermind_role_meta_${role}`,
    JSON.stringify({ role, actorId: `${role.toLowerCase()}_1` })
  );
}

describe('Nanded Citizen Portal & RBAC', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('contains exact 19 categories and 30 subcategories matching grievance_category_master.csv', () => {
    const groups = groupCategoryMaster(NANDED_CATEGORY_MASTER);
    expect(groups).toHaveLength(19);
    expect(NANDED_CATEGORY_MASTER).toHaveLength(30);
    const ids = new Set(NANDED_CATEGORY_MASTER.map((c) => c.category_id));
    expect(ids.size).toBe(30);
  });

  it('exposes only verified Nanded official institution links', () => {
    const urls = VERIFIED_NANDED_LINKS.map((l) => l.url);
    expect(urls).toContain('https://nanded.gov.in/');
    expect(urls).toContain('https://nwcmc.gov.in/');
    expect(urls).toContain('https://zpnanded.maharashtra.gov.in/');
    expect(urls).toContain('https://www.nandedrange.mahapolice.gov.in/');
  });

  it('redirects unauthenticated users from /citizen and /officer to /login', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 })) as unknown as typeof fetch;

    const v1 = renderAt('/citizen');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in & session access/i })).toBeInTheDocument();
    });
    v1.unmount();

    renderAt('/officer');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in & session access/i })).toBeInTheDocument();
    });
  });

  it('blocks Citizen from accessing staff portals with exact ACCESS DENIED screen', async () => {
    seedCitizen();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({ actor_type: 'CITIZEN', actor_id: 'cit-nanded-1', session_id: 'sess-nanded-1' }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderAt('/officer');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
    expect(screen.getByText('You do not have permission to access this page.')).toBeInTheDocument();
  });

  it('blocks Officer from accessing Citizen Portal with ACCESS DENIED screen', async () => {
    seedStaff('OFFICER');
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(JSON.stringify({ actor_type: 'OFFICER', actor_id: 'officer_1' }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderAt('/citizen');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
  });

  it('renders Nanded Citizen Home with welcome banner, Useful Nanded Services, and language switching', async () => {
    seedCitizen();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({ actor_type: 'CITIZEN', actor_id: 'cit-nanded-1', session_id: 'sess-nanded-1' }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    renderAt('/citizen');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /namaskar! welcome to your nanded citizen portal/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Designed for citizens of Nanded district')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /useful nanded services/i })).toBeInTheDocument();

    // Switch to Marathi
    const langSelect = screen.getByRole('combobox', { name: /select display language/i });
    fireEvent.change(langSelect, { target: { value: 'mr' } });
    expect(screen.getByText(/नमस्कार! आपल्या नांदेड नागरिक पोर्टलमध्ये आपले स्वागत आहे/i)).toBeInTheDocument();

    // Switch to Hindi
    fireEvent.change(langSelect, { target: { value: 'hi' } });
    expect(screen.getByText(/नमस्कार! आपके नांदेड़ नागरिक पोर्टल में आपका स्वागत है/i)).toBeInTheDocument();
  });

  it('completes the 6-step complaint submission wizard with real backend reference ID', async () => {
    seedCitizen();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({ actor_type: 'CITIZEN', actor_id: 'cit-nanded-1', session_id: 'sess-nanded-1' }),
          { status: 200 }
        );
      }
      if (url.includes('nominatim.openstreetmap.org/search')) {
        return new Response(
          JSON.stringify([
            {
              place_id: 101,
              display_name: 'Vazirabad, Nanded, Maharashtra, India',
              lat: '19.1605',
              lon: '77.3095',
            },
          ]),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/categories')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith('/api/intake/text')) {
        return new Response(
          JSON.stringify({
            request_id: 'req-nan-1',
            status: 'CONFIRMATION_REQUIRED',
            language: 'en',
            original_text: 'Pipeline leak in Vazirabad near bus stop.',
            normalised_text: 'Pipeline leak in Vazirabad near bus stop.',
            transcript: null,
            draft: {
              category_id: 'C003',
              category_label: 'Water Supply — Pipeline leakage',
              description: 'Pipeline leak in Vazirabad near bus stop.',
              broad_location_taluka: 'Nanded',
              broad_location_locality: 'Vazirabad',
              urgency: 'high',
              contact_preference: 'portal',
              missing_fields: [],
              follow_up_questions: [],
            },
            confidence: 0.9,
            requires_confirmation: true,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/intake/req-nan-1/confirm')) {
        return new Response(
          JSON.stringify({
            grievance_id: 'g-nan-1',
            public_reference: 'GRV-NANDED-2026-001',
            language: 'en',
            original_text: 'Pipeline leak in Vazirabad near bus stop.',
            normalised_text: 'Pipeline leak in Vazirabad near bus stop.',
            description: 'Pipeline leak in Vazirabad near bus stop.',
            category_id: 'C003',
            category_label: 'Water Supply — Pipeline leakage',
            subcategory_label: 'Pipeline leakage',
            department_id: 'D002',
            department_name: 'Water Supply Department',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Vazirabad',
            urgency: 'high',
            status: 'ASSIGNED',
            created_at: '2026-12-25T10:00:00Z',
            sensitive: false,
            identity_hiding: false,
            ai_summary: 'Pipeline leak in Vazirabad',
            confidence: 0.9,
            status_history: [],
            notifications: [],
            audit_events: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderAt('/citizen/submit');
    await screen.findByRole('heading', { name: /what kind of problem are you facing/i });

    // Step 1: pick Water Supply -> Pipeline leakage
    fireEvent.click(screen.getByRole('button', { name: /water supply/i }));
    fireEvent.click(screen.getByRole('button', { name: /pipeline leakage/i }));
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 2: describe
    fireEvent.change(screen.getByLabelText(/tell us what happened/i), {
      target: { value: 'Water pipeline has been leaking near the corner since yesterday.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 3: location (verify manual Nanded locality via polygon boundary check)
    fireEvent.change(screen.getByLabelText(/area \/ locality/i), {
      target: { value: 'Vazirabad' },
    });
    fireEvent.change(screen.getByLabelText(/taluka/i), {
      target: { value: 'Nanded' },
    });
    // Cannot advance without verifying location is within Nanded district
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/verify a location inside nanded district/i);

    fireEvent.click(screen.getByRole('button', { name: /verify entered location/i }));
    await waitFor(() => {
      expect(screen.getByText(/location verified — within nanded district/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 4: skip optional evidence
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    // Step 5: review (no confidence score exposed) & confirm
    expect(screen.getByRole('heading', { name: /review your complaint/i })).toBeInTheDocument();
    expect(screen.queryByText(/confidence score/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /^submit complaint$/i }));

    // Step 6: real backend confirmation ID
    await waitFor(() => {
      expect(screen.getByText('GRV-NANDED-2026-001')).toBeInTheDocument();
    });
  });

  it('validates Feedback & Appeals honestly without simulating fake reopening', async () => {
    seedCitizen();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({ actor_type: 'CITIZEN', actor_id: 'cit-nanded-1', session_id: 'sess-nanded-1' }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderAt('/citizen/feedback');
    await screen.findByText(/has your problem been solved/i);

    fireEvent.change(screen.getByLabelText(/select a complaint/i), {
      target: { value: 'GRV-NANDED-2026-001' },
    });
    fireEvent.click(screen.getByRole('button', { name: /no, my problem is still there/i }));
    fireEvent.change(screen.getByLabelText(/additional comments or reason/i), {
      target: { value: 'The leakage started again this morning near the valve.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /submit response/i }));

    await waitFor(() => {
      expect(screen.getByText(/backend integration pending/i)).toBeInTheDocument();
    });
  });
});
