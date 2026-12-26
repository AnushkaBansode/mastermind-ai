import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Lock, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { loginStaffAccount } from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { DepartmentRecord, StaffRole } from '../../types/grievance';

interface StaffLoginModalProps {
  isOpen: boolean;
  defaultRole?: StaffRole;
  onClose: () => void;
  onSuccess?: () => void;
}

export function StaffLoginModal({
  isOpen,
  defaultRole = 'OFFICER',
  onClose,
  onSuccess,
}: StaffLoginModalProps) {
  const { t } = useLanguage();
  const [role, setRole] = useState<StaffRole>(defaultRole);
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setRole(defaultRole);
    setErrorMessage(null);
  }, [defaultRole, isOpen]);

  useEffect(() => {
    if (!isOpen || departments.length > 0) return;
    void grievanceService
      .listDepartments()
      .then((rows) => setDepartments(rows))
      .catch(() => undefined);
  }, [isOpen, departments.length]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!username.trim() || !password) {
      setErrorMessage(t.landing.staffCredentialsRequired);
      return;
    }
    setSubmitting(true);
    try {
      await loginStaffAccount({
        role,
        username: username.trim(),
        password,
        departmentId: (role === 'OFFICER' || role === 'SUPERVISOR') && departmentId ? departmentId : null,
      });
      setPassword('');
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.landing.authFailedError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-login-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06091A]/75 px-4 backdrop-blur-xs"
    >
      <div className="midnights-card relative w-full max-w-md rounded-2xl border border-[#A78BFA]/45 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.auth.cancelBtn}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#171B3D]/70 transition-colors hover:bg-[#171B3D]/10 dark:text-[#D8DCEB]/75 dark:hover:bg-[#171B3D]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#A78BFA]/40 bg-[#171B3D] text-[#A78BFA]">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="staff-login-modal-title"
              className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]"
            >
              {t.auth.modalTitle}
            </h2>
            <p className="text-xs text-[#171B3D]/75 dark:text-[#D8DCEB]/80">{t.auth.modalSubtitle}</p>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-400/70 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {errorMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="staff-login-role"
              className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
            >
              {t.auth.roleLabel}
            </label>
            <select
              id="staff-login-role"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs font-medium text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
            >
              <option value="OFFICER">{t.auth.roleLabels.OFFICER}</option>
              <option value="SUPERVISOR">{t.auth.roleLabels.SUPERVISOR}</option>
              <option value="HUMAN_REVIEWER">{t.auth.roleLabels.HUMAN_REVIEWER}</option>
            </select>
          </div>

          {(role === 'OFFICER' || role === 'SUPERVISOR') && (
            <div>
              <label
                htmlFor="staff-login-department"
                className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.auth.departmentLabel}
              </label>
              <select
                id="staff-login-department"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs font-medium text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              >
                <option value="">{t.auth.departmentOptional}</option>
                {departments.map((dept) => (
                  <option key={dept.department_id} value={dept.department_id}>
                    {dept.department_id} — {dept.department_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="staff-login-username"
              className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
            >
              {t.auth.usernameLabel}
            </label>
            <input
              id="staff-login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t.auth.usernamePlaceholder}
              className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs text-[#0B1026] placeholder:text-[#171B3D]/45 focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
            />
          </div>

          <div>
            <label
              htmlFor="staff-login-password"
              className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
            >
              {t.auth.passwordLabel}
            </label>
            <input
              id="staff-login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.passwordPlaceholder}
              className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs text-[#0B1026] placeholder:text-[#171B3D]/45 focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#818CF8]/35 bg-white px-4 py-2 text-xs font-semibold text-[#171B3D] hover:border-[#A78BFA] dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB]"
            >
              {t.auth.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#A78BFA]/50 bg-[#171B3D] px-4 py-2 text-xs font-semibold text-[#F5F3FF] transition-all hover:bg-[#23295C] disabled:opacity-60 dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026]"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? t.auth.submittingBtn : t.auth.submitBtn}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
