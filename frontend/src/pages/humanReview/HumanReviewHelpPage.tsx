import { Info, ShieldCheck } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';

export function HumanReviewHelpPage() {
  const preview = useDevPreview();

  const rules = [
    'Sensitive complaints are never automatically closed by AI.',
    'AI cannot independently approve, reject, resolve, or close flagged cases.',
    'Always document a clear reason before approving, reassigning, or requesting information.',
    'Respect identity-hiding protections: do not copy masked details into public notes.',
    'Reassignments preserve the full original complaint and immutable audit history.',
  ];

  return (
    <HumanReviewLayout
      title="Help & Reviewer Guidelines"
      subtitle="Mandatory human-in-the-loop governance rules and current backend scope."
      breadcrumbs={[
        { label: 'Overview', to: `${preview.basePath}/human-review/dashboard` },
        { label: 'Help / Guidelines' },
      ]}
    >
      <section className="rounded-2xl border border-[#DCE2E6] bg-white p-6">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#0D9488]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0F354D]">Mandatory Review Rules</h2>
        </div>
        <ul className="list-disc space-y-2 pl-5 text-sm text-[#334A59]">
          {rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      <section className="flex items-start gap-3 rounded-2xl border border-[#CBD6DC] bg-white p-5 text-xs text-[#475569]">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <div className="space-y-1.5 leading-relaxed">
          <p className="font-bold text-[#0F354D]">Current Backend Capabilities Note</p>
          <p>
            A separate reviewer-specific &ldquo;My Review Queue&rdquo; tab is intentionally omitted
            because <code>GET /api/reviews</code> does not currently expose reviewer-assignment
            filtering. Similarly, <code>POST /api/reviews/{'{review_id}'}/decision</code> accepts{' '}
            <code>APPROVED</code>, <code>REASSIGNED</code>, and <code>INFO_REQUESTED</code> (no{' '}
            <code>REJECTED</code> enum yet).
          </p>
        </div>
      </section>
    </HumanReviewLayout>
  );
}
