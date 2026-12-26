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

function seedRole(role: 'CITIZEN' | 'OFFICER' | 'HUMAN_REVIEWER' | 'SUPERVISOR', actorId: string) {
  if (role === 'CITIZEN') {
    window.sessionStorage.setItem(
      'mastermind_citizen_auth',
      JSON.stringify({ actorId, sessionId: 'sess-cit', accessToken: 'tok-cit' })
    );
  } else {
    window.sessionStorage.setItem(`mastermind_role_auth_${role}`, `jwt-${role}`);
    window.sessionStorage.setItem(
      `mastermind_role_meta_${role}`,
      JSON.stringify({ role, actorId })
    );
  }
}

const nowIso = new Date().toISOString();
const pastDue = new Date(Date.now() - 24 * 3_600_000).toISOString();
const soonDue = new Date(Date.now() + 10 * 3_600_000).toISOString();
const laterDue = new Date(Date.now() + 96 * 3_600_000).toISOString();

const MOCK_CASES = [
  {
    grievance_id: 'g-s1',
    public_reference: 'GRV-SENS-001',
    language: 'en',
    original_text: 'Sensitive protected complaint text.',
    normalised_text: 'Sensitive complaint.',
    description: 'Sensitive complaint.',
    category_id: 'C017',
    category_label: 'Women and Child Welfare',
    subcategory_label: 'Women safety',
    department_id: 'D017',
    department_name: 'Women Support Cell',
    assignee_id: 'rev_officer',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Masked Area',
    urgency: 'high',
    status: 'HUMAN_REVIEW',
    created_at: nowIso,
    due_at: soonDue,
    sensitive: true,
    identity_hiding: true,
    complainant_display: 'Identity Masked (Policy Protected)',
    ai_summary: 'AI advisory: sensitive case queued for human reviewer.',
    confidence: 0.89,
    policy_decision: 'HUMAN_REVIEW',
    policy_reason_codes: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
    status_history: [],
    precedents: [
      {
        historical_case_id: 'HIST-99',
        similarity_score: 0.82,
        matched_excerpt: 'Prior protected case.',
        resolution_summary: 'Escalated to authorised support desk.',
        outcome_status: 'RESOLVED',
        advisory_only: true,
      },
    ],
  },
  {
    grievance_id: 'g-w1',
    public_reference: 'GRV-WTR-101',
    language: 'en',
    original_text: 'Pipeline leak in Vazirabad.',
    normalised_text: 'Pipeline leak.',
    description: 'Pipeline leak.',
    category_id: 'C003',
    category_label: 'Water Supply',
    subcategory_label: 'Pipeline leakage',
    department_id: 'D002',
    department_name: 'Water Supply Department',
    assignee_id: 'officer_w1',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Vazirabad',
    urgency: 'high',
    status: 'IN_PROGRESS',
    created_at: nowIso,
    due_at: pastDue,
    sensitive: false,
    identity_hiding: false,
    complainant_display: 'Citizen A',
    root_incident_id: 'INC-NND-01',
    ai_summary: 'Main leak.',
    confidence: 0.91,
    policy_decision: 'AUTO_ELIGIBLE',
    policy_reason_codes: ['VALIDATED'],
    status_history: [],
    sla_prediction: {
      predicted_risk: 0.92,
      risk_band: 'CRITICAL',
      predicted_resolution_hours: 12,
      due_at: pastDue,
      remaining_hours: -24,
      model_version: 'v1',
      drivers: ['Overdue'],
      escalation_triggered: true,
      recommended_action: 'Dispatch crew.',
    },
  },
  {
    grievance_id: 'g-w2',
    public_reference: 'GRV-WTR-102',
    language: 'en',
    original_text: 'Low pressure in Vazirabad.',
    normalised_text: 'Low pressure.',
    description: 'Low pressure.',
    category_id: 'C004',
    category_label: 'Water Supply',
    subcategory_label: 'Irregular water supply',
    department_id: 'D002',
    department_name: 'Water Supply Department',
    assignee_id: 'officer_w2',
    broad_location_taluka: 'Nanded',
    broad_location_locality: 'Vazirabad',
    urgency: 'medium',
    status: 'ASSIGNED',
    created_at: nowIso,
    due_at: laterDue,
    sensitive: false,
    identity_hiding: false,
    complainant_display: 'Citizen B',
    root_incident_id: 'INC-NND-01',
    ai_summary: 'Low pressure.',
    confidence: 0.85,
    policy_decision: 'AUTO_ELIGIBLE',
    policy_reason_codes: ['VALIDATED'],
    status_history: [],
    sla_prediction: {
      predicted_risk: 0.78,
      risk_band: 'HIGH',
      predicted_resolution_hours: 48,
      due_at: laterDue,
      remaining_hours: 96,
      model_version: 'v1',
      drivers: ['Predicted delay'],
      escalation_triggered: false,
      recommended_action: 'Monitor.',
    },
  },
];

const MOCK_REVIEWS = [
  {
    review_id: 'rev-1',
    grievance_id: 'g-s1',
    public_reference: 'GRV-SENS-001',
    reason_codes: ['SENSITIVE_CASE', 'IDENTITY_HIDING_ENABLED'],
    sensitive: true,
    identity_hiding: true,
    auto_close_blocked: true,
    masked_complainant_label: 'Identity Masked (Policy Protected)',
    decision: 'PENDING',
    reviewer_id: null,
    reason: null,
    reviewed_at: null,
    created_at: nowIso,
  },
];

const MOCK_DASH = {
  workloads: [],
  escalations: [
    {
      escalation_id: 'esc-1',
      grievance_id: 'g-w1',
      public_reference: 'GRV-WTR-101',
      department_name: 'Water Supply Department',
      risk_band: 'CRITICAL',
      predicted_risk: 0.92,
      remaining_hours: -24,
      due_at: pastDue,
      drivers: ['Overdue'],
      recommended_action: 'Dispatch crew immediately.',
      created_at: nowIso,
      acknowledged: false,
    },
  ],
  incidents: [
    {
      root_incident_id: 'INC-NND-01',
      title: 'Vazirabad water disruption',
      locality: 'Vazirabad',
      linked_references: ['GRV-WTR-101', 'GRV-WTR-102'],
      first_seen_at: nowIso,
      last_seen_at: nowIso,
      status: 'OPEN',
    },
  ],
};

describe('Interface 4 (Human Review) & Interface 5 (Admin / Collector)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function installFetch(role: 'HUMAN_REVIEWER' | 'SUPERVISOR' | 'OFFICER' | 'CITIZEN') {
    let lastReviewPayload: Record<string, unknown> | null = null;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(JSON.stringify({ actor_type: role, actor_id: `${role.toLowerCase()}_1` }), { status: 200 });
      }
      if (url.includes('/api/reviews/rev-1/decision') && init?.method === 'POST') {
        lastReviewPayload = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            ...MOCK_REVIEWS[0],
            decision: lastReviewPayload.decision,
            reason: lastReviewPayload.reason,
            reviewer_id: 'human_reviewer_1',
            reviewed_at: nowIso,
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/reviews')) {
        return new Response(JSON.stringify(MOCK_REVIEWS), { status: 200 });
      }
      if (url.endsWith('/api/grievances')) {
        return new Response(JSON.stringify(MOCK_CASES), { status: 200 });
      }
      if (url.includes('/api/grievances/g-s1')) {
        return new Response(JSON.stringify(MOCK_CASES[0]), { status: 200 });
      }
      if (url.endsWith('/api/dashboard/sla-risk')) {
        return new Response(JSON.stringify(MOCK_DASH), { status: 200 });
      }
      if (url.endsWith('/api/incidents/INC-NND-01')) {
        return new Response(
          JSON.stringify({
            incident_id: 'INC-NND-01',
            incident_title: 'Vazirabad water disruption',
            broad_location_taluka: 'Nanded',
            broad_location_locality: 'Vazirabad',
            status: 'OPEN',
            first_seen_at: nowIso,
            last_seen_at: nowIso,
            linked_references: ['GRV-WTR-101', 'GRV-WTR-102'],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/api/departments')) {
        return new Response(JSON.stringify([{ department_id: 'D017', department_name: 'Women Support Cell' }]), { status: 200 });
      }
      if (url.includes('/api/audit-logs')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({ status: 'ok', auth_mode: 'production' }), { status: 200 });
    }) as unknown as typeof fetch;

    return { getLastReviewPayload: () => lastReviewPayload };
  }

  it('renders Human Review Case Workspace with 6 structured sections and submits confirmed decision', async () => {
    seedRole('HUMAN_REVIEWER', 'human_reviewer_1');
    const { getLastReviewPayload } = installFetch('HUMAN_REVIEWER');

    renderAt('/human-review/cases/rev-1');
    await waitFor(() => {
      expect(screen.getByText('1. Complaint Overview')).toBeInTheDocument();
    });
    expect(screen.getByText('2. Identity & Privacy Protection')).toBeInTheDocument();
    expect(screen.getByText('3. Why Did AI Flag This Case?')).toBeInTheDocument();
    expect(screen.getByText('4. AI Recommendation')).toBeInTheDocument();
    expect(screen.getByText('5. Historical Evidence / Similar Cases')).toBeInTheDocument();
    expect(screen.getByText('6. Human Decision Panel')).toBeInTheDocument();
    expect(screen.getByText('HIST-99')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Documented Reason / Remarks (Required)'), {
      target: { value: 'Verified policy trigger and approved escalation.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve AI Recommendation' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    const dialogButtons = screen.getAllByRole('button', { name: 'Approve AI Recommendation' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => {
      expect(getLastReviewPayload()).toMatchObject({
        decision: 'APPROVED',
        reason: 'Verified policy trigger and approved escalation.',
      });
    });
  });

  it('renders Admin Incident Detail preserving separate IDs and separates SLA breach vs predicted risk', async () => {
    seedRole('SUPERVISOR', 'sup_1');
    installFetch('SUPERVISOR');

    const v1 = renderAt('/admin/incidents/INC-NND-01');
    await waitFor(() => {
      expect(screen.getByText('GRV-WTR-101')).toBeInTheDocument();
    });
    expect(screen.getByText('GRV-WTR-102')).toBeInTheDocument();
    v1.unmount();

    renderAt('/admin/escalations');
    await waitFor(() => {
      expect(screen.getByText('Actual Deadline Breach')).toBeInTheDocument();
    });
    expect(screen.getByText('Approaching Deadline')).toBeInTheDocument();
    expect(screen.getByText('Predicted Risk (Advisory)')).toBeInTheDocument();
  });

  it('blocks unauthorised roles from Human Review and Admin dashboards', async () => {
    seedRole('OFFICER', 'off_1');
    installFetch('OFFICER');
    const v1 = renderAt('/human-review/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
    v1.unmount();

    window.sessionStorage.clear();
    seedRole('HUMAN_REVIEWER', 'rev_1');
    installFetch('HUMAN_REVIEWER');
    renderAt('/admin/dashboard');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ACCESS DENIED' })).toBeInTheDocument();
    });
  });
});
