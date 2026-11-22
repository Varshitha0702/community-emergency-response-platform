import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  LogIn,
  UserPlus,
  ShieldAlert,
  AlertCircle,
  Building,
  KeyRound,
  Phone,
  Mail,
  User as UserIcon,
  CheckCircle2,
  Lock,
  ArrowRight,
  Shield,
  Radio,
  HeartHandshake,
  Building2,
  Users,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { User, UserRole, Society } from '../types/api';
import { apiService } from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
  initialMode?: 'login' | 'register' | 'forgot' | 'welcome';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  initialMode = 'welcome',
}) => {
  const [mode, setMode] = useState<'welcome' | 'login' | 'register' | 'forgot'>(
    initialMode === ('test_accounts' as unknown) ? 'welcome' : initialMode
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Registration state
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('RESIDENT');
  const [regSocietyId, setRegSocietyId] = useState<number | ''>('');
  const [regFlatNumber, setRegFlatNumber] = useState('');
  const [regInvitationToken, setRegInvitationToken] = useState('');
  const [regAcceptTerms, setRegAcceptTerms] = useState(false);

  // Societies list for signup
  const [societies, setSocieties] = useState<Society[]>([]);
  const [loadingSocieties, setLoadingSocieties] = useState<boolean>(false);
  const [societyError, setSocietyError] = useState<string | null>(null);
  const [societiesStatus, setSocietiesStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');

  // Forgot password state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetUid, setResetUid] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const prevIsOpenRef = useRef<boolean>(false);

  const loadSocietiesData = useCallback(async () => {
    setLoadingSocieties(true);
    setSocietiesStatus('loading');
    setSocietyError(null);
    try {
      const list = await apiService.getSocieties();
      setSocieties(list);
      setSocietiesStatus('success');
      if (list.length > 0) {
        setRegSocietyId((prev) =>
          prev !== '' && list.some((s) => s.id === Number(prev)) ? prev : list[0].id
        );
      } else {
        setRegSocietyId('');
      }
    } catch (err: unknown) {
      console.error('[AuthModal] Failed to load societies:', err);
      setSocieties([]);
      setRegSocietyId('');
      setSocietiesStatus('error');
      const msg = err instanceof Error ? err.message : 'Unable to connect to residential societies. Please ensure backend is running.';
      setSocietyError(msg);
    } finally {
      setLoadingSocieties(false);
    }
  }, []);

  // Fetch societies upon modal opening and sync requested mode on open transition
  useEffect(() => {
    if (isOpen) {
      if (!prevIsOpenRef.current) {
        setMode(initialMode === ('test_accounts' as unknown) ? 'welcome' : initialMode);
        setError(null);
        setSuccessMsg(null);
      }

      if (societiesStatus === 'idle' || (societiesStatus === 'error' && !prevIsOpenRef.current)) {
        loadSocietiesData();
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialMode, societiesStatus, loadSocietiesData]);

  // When switching to register mode, ensure societies are fetched if still idle
  useEffect(() => {
    if (isOpen && mode === 'register' && societiesStatus === 'idle') {
      loadSocietiesData();
    }
  }, [isOpen, mode, societiesStatus, loadSocietiesData]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    const res = await apiService.login(username.trim(), password);
    setLoading(false);

    if (res.success && res.user) {
      onLoginSuccess(res.user);
      onClose();
    } else {
      setError(res.error || 'Login failed. Please check username and password.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (regPassword !== regPasswordConfirm) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!regAcceptTerms) {
      setError('You must accept the Emergency Services Terms and Privacy Policy to register.');
      return;
    }
    if ((regRole === 'RESIDENT' || regRole === 'VOLUNTEER') && !regSocietyId) {
      setError('Please select an active residential society to register.');
      return;
    }
    if (regRole === 'GUARDIAN' && !regInvitationToken.trim()) {
      setError('Guardians must provide an active invitation code or token provided by a resident.');
      return;
    }
    if (regRole === 'RESIDENT' && !regFlatNumber.trim()) {
      setError('Residents must provide their flat/unit number for emergency dispatch.');
      return;
    }

    setLoading(true);
    const registeredUsername = regUsername.trim();
    const res = await apiService.register({
      username: registeredUsername,
      email: regEmail.trim(),
      phone_number: regPhone.trim(),
      first_name: regFirstName.trim(),
      last_name: regLastName.trim(),
      primary_role: regRole,
      password: regPassword,
      society_id: regRole === 'GUARDIAN' ? undefined : Number(regSocietyId),
      flat_number: regRole === 'RESIDENT' ? regFlatNumber.trim() : undefined,
      invitation_token: regRole === 'GUARDIAN' ? regInvitationToken.trim() : undefined,
    });
    setLoading(false);

    if (res.success) {
      // 1. Clear registration form fields
      setRegFirstName('');
      setRegLastName('');
      setRegUsername('');
      setRegEmail('');
      setRegPhone('');
      setRegPassword('');
      setRegPasswordConfirm('');
      setRegFlatNumber('');
      setRegInvitationToken('');
      setRegAcceptTerms(false);

      // 2. Pre-fill login username so user can easily sign in manually
      setUsername(registeredUsername);
      setPassword('');

      // 3. Clear any errors and display success banner
      setError(null);
      setSuccessMsg('Account created successfully. Please sign in.');

      // 4. Switch modal to Sign In tab and keep user completely unauthenticated
      setMode('login');

      // Crucial: Do NOT invoke onLoginSuccess or onClose
    } else {
      // Failed registration: keep form open with entered values, display validation error
      setError(res.error || 'Registration failed.');
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    const res = await apiService.requestPasswordReset(forgotIdentifier.trim());
    setLoading(false);

    if (res.success) {
      setSuccessMsg(res.message);
      if (res.dev_reset_token && res.dev_uid) {
        setResetToken(res.dev_reset_token);
        setResetUid(res.dev_uid);
      }
      setResetStep('confirm');
    } else {
      setError(res.error || 'Failed to generate reset instructions.');
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    const res = await apiService.confirmPasswordReset(resetUid, resetToken, newPassword);
    setLoading(false);

    if (res.success) {
      setSuccessMsg(res.message);
      setTimeout(() => {
        setMode('login');
        setResetStep('request');
      }, 1500);
    } else {
      setError(res.error || 'Failed to update password.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-xs max-h-[92vh] overflow-y-auto text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold shadow-md shadow-red-600/20">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm tracking-tight">Community Emergency Response</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Secure Multi-User Emergency Access</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Global Error & Success Banners */}
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="text-[11px] font-medium leading-relaxed">{error}</div>
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-[11px] font-medium leading-relaxed">{successMsg}</div>
          </div>
        )}

        {/* Mode Navigation Tabs */}
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => { setMode('welcome'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'welcome'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Welcome
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* --- VIEW: WELCOME OVERVIEW --- */}
        {mode === 'welcome' && (
          <div className="space-y-4 py-2">
            <div className="bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/20 border border-red-100 dark:border-red-900/40 rounded-xl p-4 space-y-2">
              <h4 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Shield className="w-4 h-4 text-red-600 dark:text-red-400" />
                Connected Safety During Emergencies
              </h4>
              <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                This platform links <strong>residents</strong>, <strong>family guardians</strong>, <strong>community volunteers</strong>, and <strong>society security staff</strong> to ensure instant help when every second counts.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-red-600" /> Residents
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">One-tap instant SOS alerts with unit location dispatch and vital health info.</p>
              </div>
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" /> Guardians
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Loud priority alarms across devices with automated tiered escalation.</p>
              </div>
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <HeartHandshake className="w-3.5 h-3.5 text-emerald-600" /> Volunteers
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">First-aid and wellness assistance for minor falls and elderly check-ins.</p>
              </div>
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-blue-600" /> Society Security
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Gate dispatch, ambulance coordination, radio channels, and safety logs.</p>
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <LogIn className="w-4 h-4" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-sm shadow-red-600/20 transition-all"
              >
                <UserPlus className="w-4 h-4" /> Create Account
              </button>
            </div>
          </div>
        )}

        {/* --- VIEW: SIGN IN --- */}
        {mode === 'login' && (
          <div className="space-y-3.5 py-1">
            <form onSubmit={handleLogin} className="space-y-3">
            <div className="space-y-1">
              <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Username, Email, or Mobile</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  placeholder="e.g. resident.test or your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(null); }}
                  className="text-red-600 dark:text-red-400 hover:underline text-[11px] font-semibold"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Authenticating with Server...' : 'Sign In'}</span>
            </button>

            <div className="text-center pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Don't have an account yet?{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="text-red-600 dark:text-red-400 font-bold hover:underline"
              >
                Register here
              </button>
            </div>
          </form>
          </div>
        )}

        {/* --- VIEW: CREATE ACCOUNT --- */}
        {mode === 'register' && (
          <div className="space-y-3 py-1">
            <form onSubmit={handleRegister} className="space-y-3">
              {/* Role Selection with Strict Enforcement */}
            <div className="space-y-1">
              <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Account Role</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { role: 'RESIDENT' as const, label: 'Resident', desc: 'Flat resident' },
                  { role: 'GUARDIAN' as const, label: 'Guardian', desc: 'Via invite code' },
                  { role: 'VOLUNTEER' as const, label: 'Volunteer', desc: 'First-aid helper' },
                ].map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => setRegRole(item.role)}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      regRole === item.role
                        ? 'border-red-600 bg-red-50 text-red-900 font-bold shadow-sm dark:border-red-500 dark:bg-red-950/40 dark:text-red-200'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-semibold text-xs">{item.label}</div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">{item.desc}</div>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 italic pt-0.5">
                * Note: Security staff and society administrators must be authorized by management and cannot self-assign via public signup.
              </p>
            </div>

            {/* Names */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">First Name</label>
                <input
                  type="text"
                  required
                  placeholder="First Name"
                  value={regFirstName}
                  onChange={(e) => setRegFirstName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Last Name</label>
                <input
                  type="text"
                  required
                  placeholder="Last Name"
                  value={regLastName}
                  onChange={(e) => setRegLastName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Username & Phone */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Username</label>
                <input
                  type="text"
                  required
                  placeholder="unique username"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Mobile Number</label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1">
              <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Email Address</label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Password (min 8)</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Confirm Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={regPasswordConfirm}
                  onChange={(e) => setRegPasswordConfirm(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Society & Unit (Resident / Volunteer) or Invitation Token (Guardian) */}
            {(regRole === 'RESIDENT' || regRole === 'VOLUNTEER') && (
              <div className={`grid ${regRole === 'RESIDENT' ? 'grid-cols-2' : 'grid-cols-1'} gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl`}>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                      Residential Society <span className="text-red-500">*</span>
                    </label>
                    {loadingSocieties && (
                      <span className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Loader2 className="w-2.5 h-2.5 animate-spin" /> Loading societies...
                      </span>
                    )}
                  </div>
                  <select
                    required
                    value={regSocietyId}
                    onChange={(e) => setRegSocietyId(e.target.value ? Number(e.target.value) : '')}
                    disabled={loadingSocieties || societies.length === 0}
                    className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs disabled:opacity-60"
                  >
                    {loadingSocieties ? (
                      <option value="">Loading active societies...</option>
                    ) : societyError ? (
                      <option value="">Error loading societies</option>
                    ) : societies.length === 0 ? (
                      <option value="">No active societies available</option>
                    ) : (
                      societies.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}{s.city ? ` (${s.city})` : ''}
                        </option>
                      ))
                    )}
                  </select>

                  {/* Explicit Error State with Actionable Retry Button */}
                  {societyError && !loadingSocieties && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10px] text-amber-800 dark:text-amber-300 mt-1">
                      <span className="font-medium leading-tight">{societyError}</span>
                      <button
                        type="button"
                        onClick={loadSocietiesData}
                        className="px-2 py-0.5 rounded bg-amber-200 hover:bg-amber-300 dark:bg-amber-800 dark:hover:bg-amber-700 text-amber-900 dark:text-amber-100 font-bold ml-2 shrink-0 transition-colors cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {/* Truly Zero Societies State (Only when API succeeds with 0 records) */}
                  {!loadingSocieties && !societyError && societiesStatus === 'success' && societies.length === 0 && (
                    <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <span>No active residential societies configured in database.</span>
                      <button
                        type="button"
                        onClick={loadSocietiesData}
                        className="underline hover:text-red-600 dark:hover:text-red-400 font-semibold ml-1 shrink-0"
                      >
                        Refresh
                      </button>
                    </div>
                  )}
                </div>
                {regRole === 'RESIDENT' && (
                  <div className="space-y-1">
                    <label className="text-slate-700 dark:text-slate-300 font-semibold text-[10px]">Block / Tower &amp; Flat</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Tower 1 - Flat 402"
                      value={regFlatNumber}
                      onChange={(e) => setRegFlatNumber(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg text-xs font-medium"
                    />
                  </div>
                )}
              </div>
            )}

            {regRole === 'GUARDIAN' && (
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl space-y-1">
                <label className="text-amber-900 dark:text-amber-200 font-semibold text-[11px] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Resident Invitation Code / Token
                </label>
                <input
                  type="text"
                  required
                  placeholder="Paste secure invitation code from resident"
                  value={regInvitationToken}
                  onChange={(e) => setRegInvitationToken(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700/60 rounded-lg text-xs font-mono font-medium focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-slate-100"
                />
                <p className="text-[10px] text-amber-700 dark:text-amber-300">
                  Guardians must link to a resident via an authorized invitation code to receive their emergency alerts.
                </p>
              </div>
            )}

            {/* Terms of Service Checkbox */}
            <div className="flex items-start gap-2 pt-1">
              <input
                type="checkbox"
                id="terms"
                checked={regAcceptTerms}
                onChange={(e) => setRegAcceptTerms(e.target.checked)}
                className="mt-0.5 rounded text-red-600 focus:ring-red-500"
              />
              <label htmlFor="terms" className="text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                I accept the Emergency Response Terms of Service and acknowledge that my emergency contacts, security staff, and eligible responders will receive alerts with my flat location during active SOS incidents.
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-red-600/20 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{loading ? 'Creating Account & Securing Profile...' : 'Complete Registration'}</span>
            </button>
          </form>
          </div>
        )}

        {/* --- VIEW: FORGOT PASSWORD --- */}
        {mode === 'forgot' && (
          <div className="space-y-3.5 py-1">
            {resetStep === 'request' ? (
              <form onSubmit={handleRequestPasswordReset} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Registered Email, Username, or Mobile</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter email or username"
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Generating Reset Code...' : 'Request Password Reset'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmPasswordReset} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Reset Token / Code</label>
                  <input
                    type="text"
                    required
                    placeholder="Token"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">New Password (min 8 characters)</label>
                  <input
                    type="password"
                    required
                    placeholder="New password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
                </button>
              </form>
            )}

            <div className="text-center">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] font-semibold"
              >
                &larr; Back to Sign In
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
