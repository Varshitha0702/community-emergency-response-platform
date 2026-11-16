import React, { useState, useEffect } from 'react';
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
import { signInWithGoogle } from '../services/firebase';

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      fill="#EA4335"
    />
  </svg>
);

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
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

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

  // Forgot password state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetUid, setResetUid] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  useEffect(() => {
    if (isOpen) {
      setLoadingSocieties(true);
      apiService
        .getSocieties()
        .then((list) => {
          setSocieties(list);
          if (list.length > 0) {
            setRegSocietyId((prev) =>
              prev !== '' && list.some((s) => s.id === Number(prev)) ? prev : list[0].id
            );
          } else {
            setRegSocietyId('');
          }
        })
        .catch(() => {
          setSocieties([]);
          setRegSocietyId('');
        })
        .finally(() => {
          setLoadingSocieties(false);
        });
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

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

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setIsGoogleLoading(true);
    try {
      const { success, user: fbUser, idToken, error: fbError } = await signInWithGoogle();
      if (!success || !fbUser || !idToken) {
        if (fbError) setError(fbError);
        setIsGoogleLoading(false);
        return;
      }

      const res = await apiService.loginWithFirebase({
        id_token: idToken,
        firebase_uid: fbUser.uid,
        email: fbUser.email || `${fbUser.uid}@firebase.auth`,
        display_name: fbUser.displayName || 'Google User',
        photo_url: fbUser.photoURL || undefined,
        role: regRole || 'RESIDENT',
        phone_number: fbUser.phoneNumber || undefined,
      });

      setIsGoogleLoading(false);
      if (res.success && res.user) {
        setSuccessMsg(`Welcome, ${res.user.first_name || res.user.username}! Authenticated via Firebase.`);
        setTimeout(() => {
          onLoginSuccess(res.user!);
          onClose();
        }, 350);
      } else {
        setError(res.error || 'Failed to sync Google account with emergency platform.');
      }
    } catch (err: unknown) {
      setIsGoogleLoading(false);
      setError(err instanceof Error ? err.message : 'Google authentication failed.');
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
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-4 text-xs animate-fadeIn max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold shadow-md shadow-red-600/20">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm tracking-tight">Community Emergency Response</h3>
              <p className="text-[11px] text-slate-500">Secure Multi-User Emergency Access</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Global Error & Success Banners */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="text-[11px] font-medium leading-relaxed">{error}</div>
          </div>
        )}
        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
            <div className="text-[11px] font-medium leading-relaxed">{successMsg}</div>
          </div>
        )}

        {/* Mode Navigation Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => { setMode('welcome'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'welcome' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Welcome
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* --- VIEW: WELCOME OVERVIEW --- */}
        {mode === 'welcome' && (
          <div className="space-y-4 py-2">
            <div className="bg-gradient-to-br from-red-50 to-orange-50 border border-red-100 rounded-xl p-4 space-y-2">
              <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Shield className="w-4 h-4 text-red-600" />
                Connected Safety During Emergencies
              </h4>
              <p className="text-slate-600 text-xs leading-relaxed">
                This platform links <strong>residents</strong>, <strong>family guardians</strong>, <strong>community volunteers</strong>, and <strong>society security staff</strong> to ensure instant help when every second counts.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-1">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-red-600" /> Residents
                </div>
                <p className="text-[11px] text-slate-500">One-tap instant SOS alerts with unit location dispatch and vital health info.</p>
              </div>
              <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-1">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" /> Guardians
                </div>
                <p className="text-[11px] text-slate-500">Loud priority alarms across devices with automated tiered escalation.</p>
              </div>
              <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-1">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <HeartHandshake className="w-3.5 h-3.5 text-emerald-600" /> Volunteers
                </div>
                <p className="text-[11px] text-slate-500">First-aid and wellness assistance for minor falls and elderly check-ins.</p>
              </div>
              <div className="p-3 border border-slate-200 rounded-xl bg-slate-50 space-y-1">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-blue-600" /> Society Security
                </div>
                <p className="text-[11px] text-slate-500">Gate dispatch, ambulance coordination, radio channels, and safety logs.</p>
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50"
              >
                {isGoogleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                ) : (
                  <GoogleIcon className="w-4 h-4" />
                )}
                <span>{isGoogleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2 shadow-sm"
                >
                  <LogIn className="w-4 h-4" /> Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-sm shadow-red-600/20"
                >
                  <UserPlus className="w-4 h-4" /> Create Account
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- VIEW: SIGN IN --- */}
        {mode === 'login' && (
          <div className="space-y-3.5 py-1">
            <button
              type="button"
              disabled={isGoogleLoading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50"
            >
              {isGoogleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-red-600" />
              ) : (
                <GoogleIcon className="w-4 h-4" />
              )}
              <span>{isGoogleLoading ? 'Connecting to Google...' : 'Sign In with Google'}</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200"></div>
              <span className="text-[10px] uppercase font-bold text-slate-400">or sign in with password</span>
              <div className="flex-1 h-px bg-slate-200"></div>
            </div>

            <form onSubmit={handleLogin} className="space-y-3">
            <div className="space-y-1">
              <label className="text-slate-700 font-semibold text-[11px]">Username, Email, or Mobile</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  placeholder="e.g. resident.test or your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-slate-700 font-semibold text-[11px]">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(null); }}
                  className="text-red-600 hover:underline text-[11px] font-semibold"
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
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Authenticating with Server...' : 'Sign In'}</span>
            </button>

            <div className="text-center pt-1 text-[11px] text-slate-500">
              Don't have an account yet?{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="text-red-600 font-bold hover:underline"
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
            {/* Quick Google Sign In / Registration */}
            <div className="p-3 bg-red-50/60 border border-red-100 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-red-600" /> Fast Registration via Google
                </span>
                <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-semibold">
                  Instant Setup
                </span>
              </div>
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50"
              >
                {isGoogleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                ) : (
                  <GoogleIcon className="w-4 h-4" />
                )}
                <span>{isGoogleLoading ? 'Connecting to Google...' : 'Sign Up with Google'}</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200"></div>
              <span className="text-[10px] uppercase font-bold text-slate-400">or manual account registration</span>
              <div className="flex-1 h-px bg-slate-200"></div>
            </div>

            <form onSubmit={handleRegister} className="space-y-3">
              {/* Role Selection with Strict Enforcement */}
            <div className="space-y-1">
              <label className="text-slate-700 font-semibold text-[11px]">Account Role</label>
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
                        ? 'border-red-600 bg-red-50 text-red-900 font-bold shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-semibold text-xs">{item.label}</div>
                    <div className="text-[10px] text-slate-400 font-normal">{item.desc}</div>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 italic pt-0.5">
                * Note: Security staff and society administrators must be authorized by management and cannot self-assign via public signup.
              </p>
            </div>

            {/* Names */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">First Name</label>
                <input
                  type="text"
                  required
                  placeholder="First Name"
                  value={regFirstName}
                  onChange={(e) => setRegFirstName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">Last Name</label>
                <input
                  type="text"
                  required
                  placeholder="Last Name"
                  value={regLastName}
                  onChange={(e) => setRegLastName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
            </div>

            {/* Username & Phone */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">Username</label>
                <input
                  type="text"
                  required
                  placeholder="unique username"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">Mobile Number</label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1">
              <label className="text-slate-700 font-semibold text-[11px]">Email Address</label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
              />
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">Password (min 8)</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-700 font-semibold text-[11px]">Confirm Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={regPasswordConfirm}
                  onChange={(e) => setRegPasswordConfirm(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium"
                />
              </div>
            </div>

            {/* Society & Unit (Resident / Volunteer) or Invitation Token (Guardian) */}
            {(regRole === 'RESIDENT' || regRole === 'VOLUNTEER') && (
              <div className={`grid ${regRole === 'RESIDENT' ? 'grid-cols-2' : 'grid-cols-1'} gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl`}>
                <div className="space-y-1">
                  <label className="text-slate-700 font-semibold text-[10px]">Residential Society</label>
                  <select
                    required
                    value={regSocietyId}
                    onChange={(e) => setRegSocietyId(e.target.value ? Number(e.target.value) : '')}
                    disabled={loadingSocieties || societies.length === 0}
                    className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs disabled:opacity-60"
                  >
                    {loadingSocieties ? (
                      <option value="">Loading active societies...</option>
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
                </div>
                {regRole === 'RESIDENT' && (
                  <div className="space-y-1">
                    <label className="text-slate-700 font-semibold text-[10px]">Block / Tower &amp; Flat</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Tower 1 - Flat 402"
                      value={regFlatNumber}
                      onChange={(e) => setRegFlatNumber(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                    />
                  </div>
                )}
              </div>
            )}

            {regRole === 'GUARDIAN' && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                <label className="text-amber-900 font-semibold text-[11px] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600" />
                  Resident Invitation Code / Token
                </label>
                <input
                  type="text"
                  required
                  placeholder="Paste secure invitation code from resident"
                  value={regInvitationToken}
                  onChange={(e) => setRegInvitationToken(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-mono font-medium focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-amber-700">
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
              <label htmlFor="terms" className="text-[11px] text-slate-600 cursor-pointer">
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
                  <label className="text-slate-700 font-semibold text-[11px]">Registered Email, Username, or Mobile</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter email or username"
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Generating Reset Code...' : 'Request Password Reset'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmPasswordReset} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-slate-700 font-semibold text-[11px]">Reset Token / Code</label>
                  <input
                    type="text"
                    required
                    placeholder="Token"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-700 font-semibold text-[11px]">New Password (min 8 characters)</label>
                  <input
                    type="password"
                    required
                    placeholder="New password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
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
                className="text-slate-500 hover:text-slate-800 text-[11px] font-semibold"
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
