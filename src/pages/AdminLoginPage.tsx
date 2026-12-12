import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, setAuthToken } from '../lib/api';
import type { AppRoute, AuthUser } from '../types';

interface AdminLoginPageProps {
  onSuccess: (user: AuthUser) => void;
  onNavigate: (route: AppRoute) => void;
}

export function AdminLoginPage({ onSuccess, onNavigate }: AdminLoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [requiresSetup, setRequiresSetup] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAdminStatus()
      .then((status) => {
        if (active) setRequiresSetup(status.requiresSetup);
      })
      .catch(() => {
        if (active) setRequiresSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('Administrator username and password are required.');
      return;
    }

    if (requiresSetup) {
      if (trimmedUser.length < 2) {
        setError('Administrator username must be at least 2 characters.');
        return;
      }
      if (password.length < 6) {
        setError('Administrator password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = requiresSetup
        ? await api.setupAdmin({ username: trimmedUser, password })
        : await api.adminLogin({ username: trimmedUser, password });

      setAuthToken(result.token);
      onSuccess(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in as administrator.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </button>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center mb-5">
          <ShieldCheck className="w-5 h-5 text-blue-700" />
        </div>

        {requiresSetup === null ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            Checking administrator portal...
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {requiresSetup ? 'Claim Administrator Access' : 'Administrator Login'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {requiresSetup
                ? 'First-run setup: establish the administrator username and password. Once claimed, setup locks permanently.'
                : 'Restricted to authorized library administrators. Sessions are verified server-side.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="admin-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Administrator Username
                </label>
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Administrator Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete={requiresSetup ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              {requiresSetup && (
                <div>
                  <label htmlFor="admin-confirm" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Confirm Administrator Password
                  </label>
                  <input
                    id="admin-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter admin password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {requiresSetup ? 'Save & Open Admin Dashboard' : 'Sign In as Administrator'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
