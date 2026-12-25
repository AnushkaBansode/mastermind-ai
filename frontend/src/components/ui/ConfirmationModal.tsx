import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: 'primary' | 'danger' | 'amber';
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmationModal({
  isOpen,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  confirmTone = 'primary',
  busy = false,
  onConfirm,
  onClose,
}: ConfirmationModalProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const confirmStyle =
    confirmTone === 'danger'
      ? 'bg-rose-600 text-white hover:bg-rose-700'
      : confirmTone === 'amber'
        ? 'bg-amber-600 text-white hover:bg-amber-700'
        : 'bg-[#0B1026] text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="midnights-hero w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="confirm-modal-title" className="text-lg font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t.ui.closeBtn}
            className="rounded-lg border border-indigo-200 p-1.5 text-slate-500 hover:bg-indigo-50 dark:border-violet-400/25 dark:text-[#D8DCEB] dark:hover:bg-violet-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-indigo-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 dark:border-violet-400/30 dark:text-[#D8DCEB] dark:hover:bg-violet-500/15"
          >
            {cancelLabel ?? t.ui.cancelBtn}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${confirmStyle}`}
          >
            {busy ? t.common.loading : confirmLabel ?? t.ui.confirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
