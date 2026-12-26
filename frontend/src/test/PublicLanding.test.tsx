import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AccessibilityProvider } from '../context/AccessibilityContext';
import { AuthProvider } from '../context/AuthContext';
import { LanguageProvider } from '../context/LanguageContext';
import { ThemeProvider } from '../context/ThemeContext';

function renderApp(initialRoute = '/') {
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

describe('MASTERmind AI Public Landing Page (Day 1)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.classList.remove('dark', 'high-contrast');
    document.documentElement.removeAttribute('data-font-scale');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders landing page sections and shows honest error state when /api/categories fails (no fabrication)', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;

    renderApp('/');

    expect(screen.getByRole('heading', { name: /your voice\./i })).toBeInTheDocument();
    expect(screen.getAllByText(/from grievance to verified resolution\./i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/hackathon prototype/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/not an official government/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/hackfusion 4\.0/i)).not.toBeInTheDocument();

    // Wait for categories error state
    await waitFor(() => {
      expect(screen.getByText(/unable to load live grievance categories/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/preview category a/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry loading/i })).toBeInTheDocument();

    // Honest contact message (no fake support email)
    expect(screen.getByText(/no public contact email/i)).toBeInTheDocument();
  });

  it('loads and groups live categories from GET /api/categories', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/categories')) {
        return new Response(
          JSON.stringify([
            {
              category_id: 'C001',
              category: 'Public Works',
              subcategory: 'Road Surface Repair',
              responsible_department_id: 'D001',
              default_assignee: 'Officer',
              sla_days: 5,
              sensitive: false,
              identity_hiding: false,
              default_priority: 'medium',
              auto_resolution_allowed: true,
            },
            {
              category_id: 'C002',
              category: 'Public Works',
              subcategory: 'Bridge Maintenance',
              responsible_department_id: 'D001',
              default_assignee: 'Officer',
              sla_days: 7,
              sensitive: false,
              identity_hiding: false,
              default_priority: 'high',
              auto_resolution_allowed: false,
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText('Public Works')).toBeInTheDocument();
    });
    expect(screen.getByText(/2 subcategories/i)).toBeInTheDocument();
    expect(screen.getByText(/SLA: 5–7 days/i)).toBeInTheDocument();
  });

  it('switches displayed language between English, Hindi, and Marathi', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 })) as unknown as typeof fetch;
    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText(/no categories returned/i)).toBeInTheDocument();
    });

    const select = screen.getByRole('combobox', { name: /select display language/i });
    fireEvent.change(select, { target: { value: 'hi' } });
    expect(screen.getByText(/आपकी आवाज़।/)).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'mr' } });
    expect(screen.getByText(/तुमचा आवाज\./)).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'en' } });
    expect(screen.getByText(/Your Voice\./)).toBeInTheDocument();
  });

  it('updates font scale and high contrast mode via accessibility controls', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 })) as unknown as typeof fetch;
    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText(/no categories returned/i)).toBeInTheDocument();
    });

    const increaseBtns = screen.getAllByRole('button', { name: /increase text size/i });
    fireEvent.click(increaseBtns[0]);
    expect(document.documentElement.getAttribute('data-font-scale')).toBe('lg');

    const contrastBtns = screen.getAllByRole('button', { name: /enable high contrast mode/i });
    fireEvent.click(contrastBtns[0]);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
  });

  it('expands and collapses FAQ accordion items', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 })) as unknown as typeof fetch;
    renderApp('/');

    await waitFor(() => {
      expect(screen.getByText(/no categories returned/i)).toBeInTheDocument();
    });

    const accountFaq = screen.getByRole('button', { name: /do i need to create a permanent citizen account/i });
    expect(accountFaq).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(accountFaq);
    expect(accountFaq).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById('faq-panel-faq-account');
    expect(panel).not.toBeNull();
    expect(within(panel!).getByText(/POST \/api\/auth\/citizen-session/i)).toBeInTheDocument();
  });

  it('opens Login page with anonymous citizen session that redirects to Citizen Dashboard', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/health')) {
        return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
      }
      if (url.endsWith('/api/auth/citizen-session')) {
        return new Response(
          JSON.stringify({
            access_token: 'anon-cit-token',
            actor_type: 'CITIZEN',
            actor_id: 'cit-anon-1',
            session_id: 'sess-anon-1',
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            actor_type: 'CITIZEN',
            actor_id: 'cit-anon-1',
            session_id: 'sess-anon-1',
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/notifications')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    renderApp('/login');

    expect(screen.getByText(/this is not persistent citizen account registration/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /start anonymous citizen session/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /namaskar! welcome to your nanded citizen portal/i })).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: /submit a complaint/i }).length).toBeGreaterThanOrEqual(1);
  });
});
