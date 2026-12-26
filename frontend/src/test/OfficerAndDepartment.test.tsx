import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AccessibilityProvider } from '../context/AccessibilityContext';
import { AuthProvider } from '../context/AuthContext';
import { LanguageProvider } from '../context/LanguageContext';
import { ThemeProvider } from '../context/ThemeContext';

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

function seedRole(role: 'CITIZEN' | 'OFFICER' | 'SUPERVISOR', actorId: string, departmentId?: string) {
  if (role === 'CITIZEN') {
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId, sessionId: 'sess-cit-1', accessToken: 'tok-cit' })
    );
  } else {
    window.sessionStorage.setItem(`mastermind_role_auth_${role}`, `jwt-${role}`);
    window.sessionStorage.setItem(
      `mastermind_role_meta_${role}`,
      JSON.stringify({ role, actorId, departmentId: departmentId ?? null })
    );
  }
}

const nowIso = new Date().toISOString();
const pastDueIso = new Date(Date.now() - 48 * 3_600_000).toISOString();
const futureDueIso = new Date(Date.now() + 72 * 3_600_000).toISOString();

const MOCK_CASES = [
  {
    grievance_id: 'g-101',
    public_reference: 'GRV-NND-101',
    language: 'en',
    original_text: 'Broken water pipeline flooding Vazirabad main road since morning.',
    normalised_text: 'Water pipeline leak at Vazirabad main road.',
    description: 'Water pipeline leak at Vazirabad main road.',
    category_id: 'C003',
    category_label: 'Water Supply',
    subcategory_label: 'Pipeline leakage',
    department_id: 'D002',
    department_name: 'Water Supply Department',
    assignee_id: 'officer_water_1',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Vazirabad',
    urgency: 'high',
    status: 'IN_PROGRESS',
    created_at: nowIso,
    due_at: pastDueIso,
    sensitive: false,
    identity_hiding: false,
    complainant_display: 'Citizen Session A',
    ai_summary: 'AI summary: urgent pipeline leak reported near Vazirabad.',
    confidence: 0.92,
    policy_decision: 'AUTO_ELIGIBLE',
    policy_reason_codes: ['VALIDATED'],
    status_history: [
      { status: 'SUBMITTED', timestamp: nowIso, actor_type: 'CITIZEN', note: 'Submitted.' },
      { status: 'IN_PROGRESS', timestamp: nowIso, actor_type: 'OFFICER', note: 'Crew dispatched.' },
    ],
  },
  {
    grievance_id: 'g-102',
    public_reference: 'GRV-NND-102',
    language: 'en',
    original_text: 'Irregular drinking water timing in Vazirabad lane 4.',
    normalised_text: 'Irregular water supply in Vazirabad.',
    description: 'Irregular water supply in Vazirabad.',
    category_id: 'C004',
    category_label: 'Water Supply',
    subcategory_label: 'Irregular water supply',
    department_id: 'D002',
    department_name: 'Water Supply Department',
    assignee_id: 'officer_water_2',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Vazirabad',
    urgency: 'medium',
    status: 'ASSIGNED',
    created_at: nowIso,
    due_at: futureDueIso,
    sensitive: false,
    identity_hiding: false,
    complainant_display: 'Citizen Session B',
    ai_summary: 'AI summary: water supply schedule disruption.',
    confidence: 0.85,
    policy_decision: 'AUTO_ELIGIBLE',
    policy_reason_codes: ['VALIDATED'],
    status_history: [
      { status: 'SUBMITTED', timestamp: nowIso, actor_type: 'CITIZEN', note: 'Submitted.' },
    ],
  },
  {
    grievance_id: 'g-103',
    public_reference: 'GRV-NND-103',
    language: 'en',
    original_text: 'Confidential safety concern requiring protected review.',
    normalised_text: 'Confidential safety concern.',
    description: 'Confidential safety concern.',
    category_id: 'C017',
    category_label: 'Women and Child Welfare',
    subcategory_label: 'Women safety / harassment concern',
    department_id: 'D002',
    department_name: 'Water Supply Department',
    assignee_id: 'officer_water_1',
    broad_location_taluka: 'Degloor',
    broad_location_locality: 'Hidden Ward',
    urgency: 'high',
    status: 'HUMAN_REVIEW',
    created_at: nowIso,
    due_at: futureDueIso,
    sensitive: true,
    identity_hiding: true,
    complainant_display: 'Identity Masked (Policy Protected)',
    ai_summary: 'Protected summary.',
    confidence: 0.88,
    policy_decision: 'HUMAN_REVIEW',
    policy_reason_codes: ['SENSITIVE_CASE'],
    status_history: [
      { status: 'HUMAN_REVIEW', timestamp: nowIso, actor_type: 'AI_SYSTEM', note: 'Routed to review.' },
    ],
  },
];

const MOCK_SUPERVISOR_DASH = {
  workloads: [
    {
      department_id: 'D002',
      department_name: 'Water Supply Department',
      open_cases: 3,
      at_risk_cases: 1,
      overdue_cases: 1,
      human_review_cases: 1,
    },
  ],
  escalations: [
    {
      escalation_id: 'esc-1',
      grievance_id: 'g-101',
      public_reference: 'GRV-NND-101',
      department_name: 'Water Supply Department',
      risk_band: 'CRITICAL',
      predicted_risk: 0.94,
      remaining_hours: -48,
      due_at: pastDueIso,
      drivers: ['SLA past due date'],
      recommended_action: 'Immediate field crew verification required.',
      created_at: nowIso,
      acknowledged: false,
    },
  ],
  incidents: [
    {
      root_incident_id: 'INC-NND-01',
      title: 'Repeated Vazirabad water disruption',
      locality: 'Vazirabad',
      linked_references: ['GRV-NND-101', 'GRV-NND-102'],
      first_seen_at: nowIso,
      last_seen_at: nowIso,
      status: 'OPEN',
    },
  ],
};

const MOCK_AUDITS = [
  {
    event_id: 'aud-1',
    actor_type: 'OFFICER',
    actor_id: 'officer_water_1',
    agent_name: null,
    model_version: null,
    action: 'UPDATE_STATUS',
    entity_type: 'grievance',
    entity_id: 'g-101',
    confidence: null,
    reasoning_summary: 'Valve team sent to site.',
    policy_rule: 'VALIDATED_OFFICER_ACTION',
    timestamp: nowIso,
    result: 'SUCCESS',
  },
];

describe('Independent Officer & Department Dashboards', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function installMockFetch(actorRole: 'OFFICER' | 'SUPERVISOR' | 'CITIZEN', deptId = 'D002') {
    let lastPatchBody: Record<string, unknown> | null = null;
    const mockFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(
          JSON.stringify({
            actor_type: actorRole,
            actor_id: actorRole === 'OFFICER' ? 'officer_water_1' : actorRole === 'SUPERVISOR' ? 'sup_water_1' : 'cit_1',
            department_id: actorRole === 'CITIZEN' ? null : deptId,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/grievances')) {
        return new Response(JSON.stringify(MOCK_CASES), { status: 200 });
      }
      if (url.includes('/api/grievances/GRV-NND-101') && !init?.method) {
        return new Response(JSON.stringify(MOCK_CASES[0]), { status: 200 });
      }
      if (url.includes('/api/grievances/g-101/status') && init?.method === 'PATCH') {
        lastPatchBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ ...MOCK_CASES[0], status: lastPatchBody.status }),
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
        return new Response(JSON.stringify(MOCK_AUDITS), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        return new Response(JSON.stringify(MOCK_SUPERVISOR_DASH), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk/esc-1/acknowledge') && init?.method === 'POST') {
        return new Response(JSON.stringify({ acknowledged: true }), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk/sweep') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            scanned_count: 3,
            warning_count: 1,
            escalated_count: 1,
            new_escalations_created: 0,
            overdue_count: 1,
            errors_count: 0,
            completed_at: nowIso,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
    });
    globalThis.fetch = mockFn as unknown as typeof fetch;
    return { mockFn, getLastPatch: () => lastPatchBody };
  }

  it('renders independent Officer Overview with live KPIs and urgent queue', async () => {
    seedRole('OFFICER', 'officer_water_1', 'D002');
    installMockFetch('OFFICER');

    renderAt('/officer/dashboard');
    await waitFor(() => {
      expect(screen.getAllByText('GRV-NND-101').length).toBeGreaterThan(0);
    });
    expect(screen.getByRole('heading', { name: 'Officer Overview' })).toBeInTheDocument();
    expect(screen.getByText('Officer Portal')).toBeInTheDocument();
    expect(screen.queryByText('Department Console')).not.toBeInTheDocument();
  });

  it('separates verified original complaint from AI summary and submits officer remark via confirm dialog', async () => {
    seedRole('OFFICER', 'officer_water_1', 'D002');
    const { getLastPatch } = installMockFetch('OFFICER');

    renderAt('/officer/grievances/GRV-NND-101');
    await waitFor(() => {
      expect(screen.getByText('Broken water pipeline flooding Vazirabad main road since morning.')).toBeInTheDocument();
    });
    expect(screen.getByText('Verified complaint information')).toBeInTheDocument();
    expect(screen.getByText('AI-generated suggestion')).toBeInTheDocument();
    expect(screen.getByText('AI summary: urgent pipeline leak reported near Vazirabad.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Officer Remarks / Action Reason'), {
      target: { value: 'Main valve isolated and repair crew confirmed.' },
    });
    fireEvent.change(screen.getByLabelText('Target Status'), {
      target: { value: 'RESOLVED' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply Status Update' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update Status' }));

    await waitFor(() => {
      expect(getLastPatch()).toMatchObject({
        status: 'RESOLVED',
        reason: 'Main valve isolated and repair crew confirmed.',
      });
    });
    expect(screen.getByText(/Action confirmed by backend/i)).toBeInTheDocument();
  });

  it('renders independent Department Overview, Locality Intelligence (privacy-aware), and Escalations actions', async () => {
    seedRole('SUPERVISOR', 'sup_water_1', 'D002');
    installMockFetch('SUPERVISOR');

    const v1 = renderAt('/department/dashboard');
    await waitFor(() => {
      expect(screen.getByText(/1 overdue grievance requires review/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Department Overview' })).toBeInTheDocument();
    expect(screen.getByText('Department Console')).toBeInTheDocument();
    v1.unmount();

    const v2 = renderAt('/department/locality');
    await waitFor(() => {
      expect(screen.getByText('Vazirabad')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Nanded Locality Intelligence' })).toBeInTheDocument();
    expect(screen.queryByText('Hidden Ward')).not.toBeInTheDocument();
    expect(screen.getByText('Repeated Vazirabad water disruption')).toBeInTheDocument();
    expect(screen.getByText('AI-identified pattern')).toBeInTheDocument();
    v2.unmount();

    renderAt('/department/escalations');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
    await waitFor(() => {
      expect(screen.getByText('Acknowledged')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Run SLA Sweep' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Run Sweep' }));
    await waitFor(() => {
      expect(screen.getByText(/SLA sweep completed/i)).toBeInTheDocument();
    });
  });

  it('blocks cross-role access between Officer, Department, and Citizen portals', async () => {
    seedRole('OFFICER', 'officer_water_1', 'D002');
    installMockFetch('OFFICER');
    const v1 = renderAt('/department/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
    v1.unmount();

    window.sessionStorage.clear();
    seedRole('SUPERVISOR', 'sup_water_1', 'D002');
    installMockFetch('SUPERVISOR');
    renderAt('/officer/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
  });
});
