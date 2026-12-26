import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AccessibilityProvider } from '../context/AccessibilityContext';
import { AuthProvider } from '../context/AuthContext';
import { LanguageProvider } from '../context/LanguageContext';
import { ThemeProvider } from '../context/ThemeContext';

function seedRoleToken(role: 'CITIZEN' | 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER') {
  if (role === 'CITIZEN') {
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId: 'cit-test', sessionId: 'sess-test', accessToken: 'tok-cit' })
    );
  } else {
    window.sessionStorage.setItem(`mastermind_role_auth_${role}`, `tok-${role}`);
    window.sessionStorage.setItem(
      `mastermind_role_meta_${role}`,
      JSON.stringify({ role, actorId: `${role.toLowerCase()}_test` })
    );
  }
}

function renderAt(initialRoute = '/') {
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

describe('MASTERmind AI Frontend Foundation', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.classList.remove('dark');
    // Isolate unit tests from any live local backend so preview fixtures remain deterministic
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Offline unit test environment');
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('defaults to light theme and toggles between light and dark themes', () => {
    renderAt('/submit');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const toDarkBtn = screen.getByRole('button', { name: /switch to dark theme/i });
    fireEvent.click(toDarkBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const toLightBtn = screen.getByRole('button', { name: /switch to light theme/i });
    fireEvent.click(toLightBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('localizes UI across English, Marathi, and Hindi', () => {
    renderAt('/submit');
    const selector = screen.getByLabelText(/language/i);

    fireEvent.change(selector, { target: { value: 'mr' } });
    expect(screen.getByText('तुमची तक्रार तुमच्या शब्दांत नोंदवा')).toBeInTheDocument();

    fireEvent.change(selector, { target: { value: 'hi' } });
    expect(screen.getByText('अपनी शिकायत अपने शब्दों में दर्ज करें')).toBeInTheDocument();

    fireEvent.change(selector, { target: { value: 'en' } });
    expect(screen.getByText('Report a Grievance in Your Own Words')).toBeInTheDocument();
  });

  it('requires explicit citizen confirmation before creating a grievance from text intake', async () => {
    renderAt('/submit');

    fireEvent.change(screen.getByLabelText(/describe your grievance/i), {
      target: { value: 'Utility disruption in Sample Block C since yesterday.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /analyze & build structured draft/i }));

    await waitFor(() => {
      expect(screen.getByText(/review & edit structured complaint draft/i)).toBeInTheDocument();
    });

    // Attempt submit without explicit confirmation checkbox
    fireEvent.click(screen.getByRole('button', { name: /confirm & submit grievance/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/check the confirmation box/i);

    // Check confirmation and submit
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /confirm & submit grievance/i }));

    await waitFor(() => {
      expect(screen.getByText(/grievance submitted & processed/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/GRV-PREVIEW-/i).length).toBeGreaterThan(0);
  });

  it('supports multilingual voice mode with an editable transcript', () => {
    renderAt('/submit');
    fireEvent.click(screen.getByRole('tab', { name: /voice input/i }));
    fireEvent.click(screen.getByRole('button', { name: /simulate voice transcription/i }));

    const transcriptBox = screen.getByLabelText(/editable speech transcript/i) as HTMLTextAreaElement;
    expect(transcriptBox.value.length).toBeGreaterThan(10);

    fireEvent.change(transcriptBox, { target: { value: 'Edited voice grievance in Block C.' } });
    expect(transcriptBox.value).toBe('Edited voice grievance in Block C.');
  });

  it('renders Citizen Tracking route and Officer Workbench route', async () => {
    const trackView = renderAt('/track');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /track your grievance/i })).toBeInTheDocument();
    });
    expect(screen.getAllByText('GRV-PREVIEW-001').length).toBeGreaterThan(0);
    trackView.unmount();

    seedRoleToken('OFFICER');
    renderAt('/officer');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /officer workbench/i })).toBeInTheDocument();
      expect(screen.getAllByText('GRV-PREVIEW-001').length).toBeGreaterThan(0);
    });
  });

  it('displays proactive pre-deadline SLA escalations in Supervisor Console', async () => {
    seedRoleToken('SUPERVISOR');
    renderAt('/supervisor');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /proactive pre-deadline sla escalation alerts/i })
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('GRV-PREVIEW-001').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/4\.5 hrs remaining/i)).toBeInTheDocument();
  });

  it('displays identity masking and AI auto-close block in Human Review Queue', async () => {
    seedRoleToken('HUMAN_REVIEWER');
    renderAt('/reviewer');
    await waitFor(() => {
      expect(screen.getByText('GRV-PREVIEW-002')).toBeInTheDocument();
    });
    expect(screen.getByText(/ai auto-close hard-blocked/i)).toBeInTheDocument();
    expect(screen.getByText(/identity masked \(policy protected\)/i)).toBeInTheDocument();
  });
});
