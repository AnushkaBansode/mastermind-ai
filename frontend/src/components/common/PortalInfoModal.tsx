import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Info, X } from 'lucide-react';

export interface PortalInfoSection {
  heading: string;
  body: string;
}

export interface PortalInfoModalContent {
  title: string;
  statusBadge?: string;
  summary: string;
  sections?: PortalInfoSection[];
  ctaLabel?: string;
  ctaTo?: string;
}

interface PortalInfoModalProps {
  content: PortalInfoModalContent | null;
  closeLabel: string;
  onClose: () => void;
  icon?: ReactNode;
}

export function PortalInfoModal({
  content,
  closeLabel,
  onClose,
  icon,
}: PortalInfoModalProps) {
  const titleId = useId();
  const descId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!content) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [content, onClose]);

  if (!content) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E7C68E]/35 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              {icon ?? <Info className="h-4 w-4 shrink-0 text-[#F3D299]" />}
              <h2 id={titleId} className="text-base font-bold text-white sm:text-lg">
                {content.title}
              </h2>
            </div>
            {content.statusBadge && (
              <span className="inline-flex items-center rounded-full border border-indigo-300/35 bg-[#171B3D] px-2.5 py-0.5 text-[11px] font-semibold text-[#F3D299]">
                {content.statusBadge}
              </span>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="rounded-lg p-1.5 text-[#CBD5E1] transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#F3D299]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div id={descId} className="mt-4 space-y-4">
          <p className="text-sm leading-relaxed text-[#E2E8F0]">{content.summary}</p>

          {content.sections && content.sections.length > 0 && (
            <div className="space-y-3">
              {content.sections.map((section) => (
                <section
                  key={section.heading}
                  className="rounded-xl border border-indigo-400/20 bg-[#121735]/85 p-3.5"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3D299]">
                    {section.heading}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#E2E8F0]/95">
                    {section.body}
                  </p>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          {content.ctaLabel && content.ctaTo && (
            <Link
              to={content.ctaTo}
              onClick={onClose}
              className="rounded-xl bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#A78BFA] px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[#F3D299]"
            >
              {content.ctaLabel}
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E7C68E]/40 bg-[#171B3D] px-4 py-2 text-xs font-semibold text-[#F3D299] transition hover:bg-[#1E2554] focus-visible:outline-2 focus-visible:outline-[#F3D299]"
          >
            {closeLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
