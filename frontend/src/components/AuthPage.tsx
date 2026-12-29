import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { ApiError } from '../lib/api';
import {
  authWithGoogle,
  fetchGoogleAuthConfig,
  loginUser,
  saveAuthSession,
  signupUser,
  type StudioAuthUser,
  type UserRole,
} from '../lib/studioApi';
import { AegisticLogo } from './AegisticLogo';
import { InteractiveGridBackdrop } from './InteractiveGridBackdrop';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            }
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  onNavigate: (path: string) => void;
  onAuthenticated: (user: StudioAuthUser) => void;
}

const RLS_REGIONS = [
  { value: '', label: 'All Regions (No RLS Restriction)' },
  { value: 'Java', label: 'Java' },
  { value: 'Sumatra', label: 'Sumatra' },
  { value: 'Kalimantan', label: 'Kalimantan' },
  { value: 'Sulawesi', label: 'Sulawesi' },
  { value: 'Bali & Nusa Tenggara', label: 'Bali & Nusa Tenggara' },
];

const GSI_SCRIPT_ID = 'aegistic-google-gsi-client';

function loadGoogleGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existing = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = GSI_SCRIPT_ID;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script.'));
    document.head.appendChild(script);
  });
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'signup',
  onNavigate,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [workspace, setWorkspace] = useState('');
  const [role, setRole] = useState<UserRole>('analyst');
  const [rlsRegion, setRlsRegion] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(() => {
    const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
    return envId || null;
  });
  const [gsiReady, setGsiReady] = useState(false);

  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  // Fallback to backend /api/v1/auth/google/config if VITE_GOOGLE_CLIENT_ID is not set
  useEffect(() => {
    if (googleClientId) return;
    let cancelled = false;
    fetchGoogleAuthConfig()
      .then((cfg) => {
        if (!cancelled && cfg.enabled && cfg.client_id) {
          setGoogleClientId(cfg.client_id);
        }
      })
      .catch(() => {
        // Backend offline or not configured — handled gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [googleClientId]);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setError(null);
      setGoogleNotice(null);
      setGoogleSubmitting(true);
      try {
        const response = await authWithGoogle(
          credential,
          workspaceRef.current.trim() || undefined
        );
        const user: StudioAuthUser = {
          id: response.user.id,
          name: response.user.name,
          email: response.user.email,
          workspace: response.user.workspace || 'Aegistic BI Workspace',
          role: response.user.role || 'analyst',
          rls_region: response.user.rls_region ?? null,
        };
        const token = response.access_token || response.token || null;
        saveAuthSession(user, token);
        onAuthenticated(user);
        onNavigate('/app');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Google Sign-In verification failed. Please try again.'
        );
      } finally {
        setGoogleSubmitting(false);
      }
    },
    [onAuthenticated, onNavigate]
  );

  // Initialize Google Identity Services when googleClientId is available
  useEffect(() => {
    if (!googleClientId) return;
    let cancelled = false;

    loadGoogleGsiScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response.credential) {
              void handleGoogleCredential(response.credential);
            } else {
              setError('Google did not return an ID credential. Please try again.');
            }
          },
        });
        if (googleButtonRef.current) {
          googleButtonRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleButtonRef.current, {
            theme: 'filled_black',
            size: 'large',
            text: mode === 'signup' ? 'signup_with' : 'signin_with',
            shape: 'rectangular',
            width: 364,
          });
          setGsiReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGsiReady(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, mode, handleGoogleCredential]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleNotice(null);

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      const response =
        mode === 'signup'
          ? await signupUser({
              name: name.trim(),
              email: email.trim(),
              password,
              workspace: workspace.trim() || 'Aegistic BI Workspace',
              role,
              rls_region: rlsRegion || null,
            })
          : await loginUser({
              email: email.trim(),
              password,
            });

      const user: StudioAuthUser = {
        id: response.user.id,
        name: response.user.name,
        email: response.user.email,
        workspace: response.user.workspace || 'Aegistic BI Workspace',
        role: response.user.role || 'analyst',
        rls_region: response.user.rls_region ?? null,
      };

      const token = response.access_token || response.token || null;
      saveAuthSession(user, token);
      onAuthenticated(user);
      onNavigate('/app');
    } catch (err) {
      // Surface real auth validation/credential errors from the backend
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 404) {
        setError(err.detail || 'Authentication failed. Please check your credentials.');
        setSubmitting(false);
        return;
      }

      // Graceful Demo Workspace fallback if backend auth endpoint is offline
      const derivedName =
        name.trim() || email.split('@')[0].replace(/[._-]+/g, ' ');
      const fallbackUser: StudioAuthUser = {
        name: derivedName,
        email: email.trim(),
        workspace: workspace.trim() || 'Aegistic BI Workspace',
        role: mode === 'signup' ? role : 'analyst',
        rls_region: mode === 'signup' && rlsRegion ? rlsRegion : null,
      };
      saveAuthSession(fallbackUser, null);
      onAuthenticated(fallbackUser);
      onNavigate('/app');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoAccess = () => {
    const demoUser: StudioAuthUser = {
      name: 'Demo Analyst',
      email: 'analyst@aegistic.bi',
      workspace: 'Nusantara Commerce',
      role: 'admin',
      rls_region: null,
    };
    saveAuthSession(demoUser, null);
    onAuthenticated(demoUser);
    onNavigate('/app');
  };

  const handleGoogleButtonClick = () => {
    setError(null);
    if (googleClientId && window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
      return;
    }
    setGoogleNotice(
      'Google OAuth is ready — add GOOGLE_CLIENT_ID to .env (and Authorized JS Origin http://localhost:5173 in Google Cloud Console) to enable live Google Sign-In.'
    );
  };

  return (
    <div className="relative min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      <InteractiveGridBackdrop />

      {/* Minimal Top Bar */}
      <header className="relative z-20 w-full border-b border-white/[0.08] bg-[#08090A]/95">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 h-[58px] flex items-center justify-between">
          <AegisticLogo onClick={() => onNavigate('/')} />
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </button>
        </div>
      </header>

      {/* Centered Obsidian Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-12">
        <div
          className="w-full max-w-[430px] rounded-xl bg-[#0F1012] border border-white/[0.08] p-7 sm:p-8 space-y-6 animate-stage-fade"
          style={{
            boxShadow:
              '0 24px 64px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
          }}
        >
          {/* Mode Switcher */}
          <div className="flex items-center gap-6 border-b border-white/[0.08] pb-3">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setGoogleNotice(null);
              }}
              className={`relative pb-3 -mb-3 text-[13.5px] font-medium transition-colors ${
                mode === 'signup'
                  ? 'text-[#F7F8F8]'
                  : 'text-[#5F646D] hover:text-[#8A8F98]'
              }`}
            >
              Create Account
              {mode === 'signup' && (
                <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F7F8F8]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setGoogleNotice(null);
              }}
              className={`relative pb-3 -mb-3 text-[13.5px] font-medium transition-colors ${
                mode === 'login'
                  ? 'text-[#F7F8F8]'
                  : 'text-[#5F646D] hover:text-[#8A8F98]'
              }`}
            >
              Sign In
              {mode === 'login' && (
                <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F7F8F8]" />
              )}
            </button>
          </div>

          {/* Heading */}
          <div className="space-y-1.5">
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.03em] text-[#F7F8F8] leading-tight">
              {mode === 'signup' ? 'Start with Aegistic BI.' : 'Welcome back.'}
            </h1>
            <p className="text-[13.5px] text-[#8A8F98] leading-relaxed">
              {mode === 'signup'
                ? 'Create your workspace to query governed metrics and build live dashboards.'
                : 'Sign in to continue to your governed analytics workspace.'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-name"
                  className="block text-[12.5px] font-medium text-[#8A8F98]"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-10 px-3.5 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[14px] text-[#F7F8F8] placeholder:text-[#5F646D] transition-colors"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-[12.5px] font-medium text-[#8A8F98]"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3.5 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[14px] text-[#F7F8F8] placeholder:text-[#5F646D] transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-[12.5px] font-medium text-[#8A8F98]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'signup' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full h-10 pl-3.5 pr-10 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[14px] text-[#F7F8F8] placeholder:text-[#5F646D] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5F646D] hover:text-[#8A8F98] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-workspace"
                    className="block text-[12.5px] font-medium text-[#8A8F98]"
                  >
                    Workspace Name{' '}
                    <span className="text-[#5F646D] font-normal">(optional)</span>
                  </label>
                  <input
                    id="auth-workspace"
                    type="text"
                    value={workspace}
                    onChange={(e) => setWorkspace(e.target.value)}
                    placeholder="Acme Analytics"
                    className="w-full h-10 px-3.5 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[14px] text-[#F7F8F8] placeholder:text-[#5F646D] transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-role"
                      className="block text-[12px] font-medium text-[#8A8F98]"
                    >
                      Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full h-9 px-2.5 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[13px] text-[#F7F8F8]"
                    >
                      <option value="analyst">Analyst</option>
                      <option value="admin">Admin</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-rls"
                      className="block text-[12px] font-medium text-[#8A8F98]"
                    >
                      RLS Region
                    </label>
                    <select
                      id="auth-rls"
                      value={rlsRegion}
                      onChange={(e) => setRlsRegion(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md bg-[#141518] border border-white/[0.08] focus:border-white/30 focus:outline-none text-[13px] text-[#F7F8F8]"
                    >
                      {RLS_REGIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {error && (
              <p className="text-[13px] text-[#E5484D] pt-0.5">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="w-full h-10 mt-2 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] disabled:opacity-60 text-[#08090A] text-[14px] font-semibold transition-colors inline-flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'signup' ? 'Create Account' : 'Sign In'}</span>
            </button>
          </form>

          {/* Divider + Google Sign-In & Demo Access */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 pb-1">
              <div className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[12px] text-[#5F646D]">or</span>
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>

            {googleClientId && (
              <div className="flex flex-col items-center">
                <div
                  ref={googleButtonRef}
                  className={gsiReady ? 'w-full flex justify-center min-h-[40px]' : 'hidden'}
                />
                {googleSubmitting && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-[#8A8F98]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying Google account...</span>
                  </div>
                )}
              </div>
            )}

            {(!googleClientId || !gsiReady) && (
              <button
                type="button"
                onClick={handleGoogleButtonClick}
                disabled={googleSubmitting}
                className="w-full h-10 rounded-md bg-[#141518] hover:bg-[#1A1B1F] disabled:opacity-60 border border-white/[0.08] text-[#F7F8F8] text-[13.5px] font-medium transition-colors inline-flex items-center justify-center gap-2.5"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>
                  {mode === 'signup'
                    ? 'Sign up with Google'
                    : 'Sign in with Google'}
                </span>
              </button>
            )}

            {googleNotice && (
              <div className="p-3 rounded-md bg-[#141518] border border-white/[0.08] text-[12px] text-[#8A8F98] leading-relaxed">
                {googleNotice}
              </div>
            )}

            <button
              type="button"
              onClick={handleDemoAccess}
              className="w-full h-9 rounded-md text-[#8A8F98] hover:text-[#F7F8F8] text-[13px] font-medium transition-colors"
            >
              Continue with Demo Workspace →
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
