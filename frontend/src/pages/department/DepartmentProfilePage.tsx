import { Info, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';

export function DepartmentProfilePage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const actorId = preview.adapter?.actorId ?? user?.actorId ?? 'Unknown Actor';
  const roleLabel = preview.adapter ? `${preview.adapter.role} (DEMO PREVIEW)` : user?.role ?? '—';
  const deptLabel = preview.adapter
    ? preview.adapter.departmentName
    : user?.departmentId ?? 'Not scoped by token claim';
  const verifyLabel = preview.adapter
    ? 'Synthetic demo preview (no backend session)'
    : user?.verifiedWithBackend
      ? 'Verified via /api/auth/me'
      : 'Session cached (unverified)';

  return (
    <DepartmentLayout
      title="Department Head Profile"
      subtitle="Verified supervisory identity and department authorization scope."
    >
      <section className="rounded-2xl border border-[#DDE3E6] bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F354D] text-[#5EEAD4]">
            <UserCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#0F354D]">{actorId}</h2>
            <p className="text-xs font-semibold text-[#0E7478]">Role: {roleLabel}</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-[#E7ECEE] pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#647885]">
              Department Scope
            </dt>
            <dd className="mt-1 font-semibold text-[#0F354D]">{deptLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#647885]">
              Backend Verification
            </dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>{verifyLabel}</span>
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] p-4 text-xs text-[#475569]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>Access Control Notice:</strong> Department Dashboard route guards isolate this
            console from other interfaces on the client. Full RBAC verification and backend
            department-scoped filtering on <code>GET /api/grievances</code> and{' '}
            <code>GET /api/audit-logs</code> will be completed and tested separately.
          </p>
        </div>
      </section>
    </DepartmentLayout>
  );
}
