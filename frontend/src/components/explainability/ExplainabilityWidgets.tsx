import { BookOpenCheck, ExternalLink, GitBranch, Layers, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type {
  DuplicateCandidate,
  ExplainabilityBreakdown,
  RagPrecedent,
  WorkflowStepTrace,
} from '../../types/grievance';
import { AiRecommendationTag, ConfidenceBadge } from '../common/StatusBadges';

const NODE_LABELS: Record<string, string> = {
  intake: 'Intake Agent',
  language_understanding: 'Language Understanding Agent',
  information_extraction: 'Information Extraction Agent',
  clarification: 'Clarification Agent',
  category_classification: 'Category Classification Agent',
  policy_validation: 'Policy & Sensitivity Agent',
  policy_sensitivity: 'Policy & Sensitivity Agent',
  confirmation_gate: 'Citizen Confirmation Gate',
  rag: 'RAG Case Memory Agent',
  duplicate_detection: 'Duplicate Detection Agent',
  department_assignment: 'Department Assignment Agent',
  sla_prediction: 'SLA Prediction Agent',
  action: 'Validated Action Agent',
};

export function AgentPipelineView({
  steps,
  langsmithUrl,
}: {
  steps: WorkflowStepTrace[];
  langsmithUrl: string | null;
}) {
  const { t } = useLanguage();

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.tracking.pipelineTitle}
          </h3>
        </div>
        {langsmithUrl ? (
          <a
            href={langsmithUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] hover:underline dark:text-[#A78BFA]"
          >
            <span>{t.tracking.langsmithLinkLabel}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className="rounded-md border border-[#818CF8]/30 bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-medium text-[#171B3D]/80 dark:border-[#A78BFA]/25 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]">
            Internal Trace Only (Privacy / Config Protected)
          </span>
        )}
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step, idx) => (
          <li
            key={`${step.node_name}-${step.timestamp}`}
            className="midnights-subcard rounded-xl p-3.5 transition-colors hover:border-[#A78BFA]/45"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                <span className="mr-1.5 font-mono text-[11px] text-[#818CF8] dark:text-[#A78BFA]">
                  0{idx + 1}
                </span>
                {NODE_LABELS[step.node_name] ?? step.node_name}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  step.status === 'human_gate'
                    ? 'border-rose-400/60 bg-rose-50 text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/70 dark:text-rose-200'
                    : 'border-emerald-400/50 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200'
                }`}
              >
                {step.status}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#171B3D]/80 dark:text-[#D8DCEB]">
              {step.summary}
            </p>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#818CF8]/15 pt-2 text-[11px] text-[#171B3D]/65 dark:border-[#A78BFA]/15 dark:text-[#D8DCEB]/70">
              <span>{step.confidence !== null ? `${Math.round(step.confidence * 100)}%` : '—'}</span>
              <span className="font-mono">{step.duration_ms !== null ? `${step.duration_ms} ms` : '—'}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ExplainabilityPanel({ data }: { data: ExplainabilityBreakdown }) {
  const { t } = useLanguage();

  const rows = [
    { label: t.explainability.categoryReason, value: data.category_reason },
    { label: t.explainability.departmentReason, value: data.department_reason },
    { label: t.explainability.sensitivityReason, value: data.sensitivity_reason },
    { label: t.explainability.duplicateReason, value: data.duplicate_reason },
    { label: t.explainability.slaReason, value: data.priority_sla_reason },
  ];

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.tracking.explainabilityTitle}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ConfidenceBadge confidence={data.confidence} />
          <AiRecommendationTag />
        </div>
      </div>

      <dl className="divide-y divide-[#818CF8]/15 dark:divide-[#A78BFA]/15">
        {rows.map((row) => (
          <div key={row.label} className="py-2.5 sm:grid sm:grid-cols-3 sm:gap-4">
            <dt className="text-xs font-semibold text-[#171B3D]/80 dark:text-[#A78BFA]">
              {row.label}
            </dt>
            <dd className="mt-1 text-xs leading-relaxed text-[#0B1026] sm:col-span-2 sm:mt-0 dark:text-[#F5F3FF]">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {data.supporting_evidence.length > 0 ? (
        <div className="mt-3 border-t border-[#818CF8]/15 pt-3 dark:border-[#A78BFA]/15">
          <p className="mb-2 text-xs font-semibold text-[#171B3D]/80 dark:text-[#D8DCEB]">
            {t.explainability.supportingEvidence}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {data.supporting_evidence.map((item) => (
              <span
                key={item}
                className="rounded-md border border-[#818CF8]/30 bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-medium text-[#171B3D] dark:border-[#A78BFA]/25 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB]"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function PrecedentEvidenceList({ precedents }: { precedents: RagPrecedent[] }) {
  const { t } = useLanguage();

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-2 flex items-center gap-2">
        <BookOpenCheck className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.explainability.ragTitle}
        </h3>
      </div>
      <p className="mb-3 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
        {t.explainability.ragAdvisoryNote}
      </p>

      {precedents.length === 0 ? (
        <p className="text-xs text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
      ) : (
        <div className="space-y-2.5">
          {precedents.map((item) => (
            <div key={item.historical_case_id} className="midnights-subcard rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#171B3D] dark:text-[#F5F3FF]">
                  {item.historical_case_id}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-[#818CF8]/35 bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-medium text-[#171B3D] dark:border-[#A78BFA]/25 dark:bg-[#0B1026] dark:text-[#D8DCEB]">
                    Untrusted Reference · Policy Override Disabled
                  </span>
                  <span className="rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#4C1D95] dark:text-[#E9D5FF]">
                    {t.explainability.similarityScore}: {Math.round(item.similarity_score * 100)}%
                  </span>
                </div>
              </div>
              <p className="mt-1.5 text-xs text-[#0B1026] dark:text-[#F5F3FF]">{item.matched_excerpt}</p>
              <p className="mt-1 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/80">
                {item.resolution_summary}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function DuplicateClusterCard({
  rootIncidentId,
  candidates,
}: {
  rootIncidentId: string | null;
  candidates: DuplicateCandidate[];
}) {
  const { t } = useLanguage();

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.explainability.duplicateTitle}
          </h3>
        </div>
        {rootIncidentId ? (
          <span className="rounded-md border border-[#A78BFA]/45 bg-[#A78BFA]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#4C1D95] dark:text-[#E9D5FF]">
            {rootIncidentId}
          </span>
        ) : null}
      </div>

      <p className="mb-3 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
        {t.explainability.duplicatePreserveNote}
      </p>

      {candidates.length === 0 ? (
        <p className="text-xs text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
      ) : (
        <div className="space-y-2.5">
          {candidates.map((cand) => (
            <div key={cand.public_reference} className="midnights-subcard rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {cand.public_reference}
                </span>
                <span className="text-xs font-semibold text-[#4C1D95] dark:text-[#A78BFA]">
                  Score: {Math.round(cand.combined_score * 100)}%
                </span>
              </div>
              <p className="mt-1 text-xs text-[#171B3D]/80 dark:text-[#D8DCEB]">{cand.explanation}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
