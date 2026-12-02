import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, SunMoon, UserPlus } from 'lucide-react';
import type { AuthUser, Lang } from '../types';

type AuthMode = 'login' | 'signup' | 'admin';
type IdAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'format';

interface AdminStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
}

interface AuthGateProps {
  lang: Lang;
  skipEntryDelay: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  skipEntryDelay,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}) => {
  const hi = lang === 'hi';
  const [mode, setMode] = useState<AuthMode>('login');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Signup form + live ID availability state
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [idStatus, setIdStatus] = useState<IdAvailability>('idle');
  const [signupRole, setSignupRole] = useState('Farmer');
  const [signupBatch, setSignupBatch] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  // Admin portal form
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/admin-status')
      .then((r) => r.json())
      .then((d: AdminStatus) => {
        if (active) setAdminStatus(d);
      })
      .catch(() => {
        if (active) setAdminStatus({ configured: false, source: 'unclaimed' });
      });
    return () => {
      active = false;
    };
  }, [mode]);

  // Debounced live availability check for Sign Up Login ID / Email
  useEffect(() => {
    if (mode !== 'signup') return;
    const trimmed = signupEmail.trim();
    if (!trimmed) {
      setIdStatus('idle');
      return;
    }
    setIdStatus('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/auth/check-id?id=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (cancelled) return;
        if (!data.valid) {
          setIdStatus(data.reason === 'empty' ? 'idle' : 'format');
        } else if (data.available) {
          setIdStatus('available');
        } else {
          setIdStatus('taken');
        }
      } catch {
        if (!cancelled) setIdStatus('idle');
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [signupEmail, mode]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login ID or password is incorrect.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError(hi ? 'सर्वर से कनेक्ट नहीं हो सका।' : 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (idStatus === 'taken') {
      setError(
        hi
          ? 'यह लॉगिन आईडी / ईमेल पहले से रजिस्टर्ड है। कृपया दूसरी उपलब्ध आईडी चुनें या साइन इन करें।'
          : 'This Login ID / Email is already registered. Please choose another available ID or Sign In.',
      );
      return;
    }
    if (idStatus === 'format') {
      setError(
        hi
          ? 'सही लॉगिन आईडी (कम से कम 3 अक्षर बिना स्पेस के, जैसे kisan101) या ईमेल (name@gmail.com) डालें।'
          : 'Enter a valid Login ID (3+ chars without spaces, e.g. kisan101) or Email (name@gmail.com).',
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: signupName.trim(),
          phone: signupPhone.trim(),
          email: signupEmail.trim(),
          role: signupRole,
          batchOrLocation: signupBatch.trim(),
          password: signupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create account.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError(hi ? 'सर्वर से कनेक्ट नहीं हो सका।' : 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (adminPassword !== adminConfirmPassword) {
      setError(hi ? 'दोनों पासवर्ड एक जैसे होने चाहिए।' : 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/admin-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: adminId.trim(), password: adminPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save personal Admin credentials.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError(hi ? 'सर्वर से कनेक्ट नहीं हो सका।' : 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: adminId.trim(), password: adminPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid personal Admin ID or password.');
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError(hi ? 'सर्वर से कनेक्ट नहीं हो सका।' : 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const needsAdminClaim = adminStatus && !adminStatus.configured;

  return (
    <div className="auth-screen" id="authScreen">
      <div className={`auth-card glass ${skipEntryDelay ? 'no-delay' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '6px' }}>
          <button
            type="button"
            className="ic"
            onClick={onToggleLang}
            title="हिंदी / English"
            style={{ width: '36px', height: '36px', fontSize: '12px', fontWeight: 800 }}
          >
            अ/A
          </button>
          <button
            type="button"
            className="ic"
            onClick={onToggleTheme}
            title="Light / Dark"
            style={{ width: '36px', height: '36px' }}
          >
            <SunMoon size={16} />
          </button>
        </div>

        <div className="auth-brand">
          <div className="logo">
            <svg className="mk" viewBox="0 0 64 64" aria-hidden="true">
              <use href="#ks-mark" />
            </svg>
          </div>
          <h2>
            Kisan<span className="grad">Saathi</span>
          </h2>
          <p className="mut">किसान साथी · Your smart farming companion</p>
        </div>

        {/* Original Switcher + Admin Portal Button right next to Login & Sign up */}
        <div className="auth-switch">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            {hi ? 'साइन इन' : 'Login'}
          </button>
          <button
            type="button"
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => switchMode('signup')}
          >
            {hi ? 'साइन अप' : 'Sign up'}
          </button>
          <button
            type="button"
            className={`admin-btn ${mode === 'admin' ? 'active' : ''}`}
            onClick={() => switchMode('admin')}
          >
            <ShieldCheck size={14} />
            <span>{hi ? 'एडमिन पोर्टल' : 'Admin Portal'}</span>
          </button>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form className="auth-form" onSubmit={handleLogin}>
            <div>
              <label className="lbl" htmlFor="loginEmail">
                {hi ? 'लॉगिन आईडी / ईमेल / मोबाइल' : 'Login ID, Email, or Mobile'}
              </label>
              <input
                className="inp"
                id="loginEmail"
                type="text"
                autoComplete="username"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder={hi ? 'kisan101 / you@gmail.com / 9876543210' : 'kisan101 / you@gmail.com / 9876543210'}
              />
            </div>
            <div>
              <label className="lbl" htmlFor="loginPassword">
                {hi ? 'पासवर्ड' : 'Password'}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="inp"
                  id="loginPassword"
                  type={showLoginPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={hi ? 'अपना पासवर्ड डालें' : 'Enter your password'}
                  style={{ paddingRight: '42px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label="Toggle password visibility"
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    opacity: 0.7,
                  }}
                >
                  {showLoginPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button className="btn" type="submit" disabled={loading} style={{ width: '100%', padding: '14px' }}>
              <span>{loading ? (hi ? 'लॉगिन हो रहा है...' : 'Signing in...') : (hi ? 'किसान साथी में लॉगिन करें' : 'Login to Kisan Saathi')}</span>
              <ArrowRight size={17} />
            </button>
          </form>
        )}

        {/* SIGNUP FORM */}
        {mode === 'signup' && (
          <form className="auth-form" onSubmit={handleSignup}>
            <div>
              <label className="lbl" htmlFor="signupName">
                {hi ? 'पूरा नाम' : 'Full name'}
              </label>
              <input
                className="inp"
                id="signupName"
                autoComplete="name"
                required
                maxLength={60}
                value={signupName}
                onChange={(e) => setSignupName(e.target.value)}
                placeholder={hi ? 'आपका पूरा नाम' : 'Your full name'}
              />
            </div>
            <div className="two">
              <div>
                <label className="lbl" htmlFor="signupPhone">
                  {hi ? 'मोबाइल नंबर' : 'Mobile number'}
                </label>
                <input
                  className="inp"
                  id="signupPhone"
                  type="tel"
                  autoComplete="tel"
                  required
                  pattern="[0-9+\(\)\- ]{8,18}"
                  value={signupPhone}
                  onChange={(e) => setSignupPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div>
                <label className="lbl" htmlFor="signupRole">
                  {hi ? 'मैं हूँ' : 'I am a'}
                </label>
                <select
                  className="inp"
                  id="signupRole"
                  value={signupRole}
                  onChange={(e) => setSignupRole(e.target.value)}
                >
                  <option value="Farmer">{hi ? 'किसान (Farmer)' : 'Farmer'}</option>
                  <option value="Buyer">{hi ? 'खरीदार (Buyer)' : 'Buyer'}</option>
                  <option value="Logistics Partner">{hi ? 'लॉजिस्टिक्स पार्टनर' : 'Logistics Partner'}</option>
                </select>
              </div>
            </div>
            <div className="two">
              <div>
                <label className="lbl" htmlFor="signupEmail">
                  {hi ? 'लॉगिन आईडी या ईमेल' : 'Login ID or Email'}
                </label>
                <input
                  className="inp"
                  id="signupEmail"
                  type="text"
                  autoComplete="username"
                  required
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder={hi ? 'kisan101 या name@gmail.com' : 'kisan101 or name@gmail.com'}
                />
                <div
                  style={{
                    fontSize: '11px',
                    marginTop: '4px',
                    lineHeight: 1.35,
                    fontWeight: idStatus === 'available' || idStatus === 'taken' ? 700 : 500,
                    color:
                      idStatus === 'available'
                        ? 'var(--em)'
                        : idStatus === 'taken'
                        ? 'var(--red, #ef4444)'
                        : idStatus === 'format'
                        ? 'var(--amb)'
                        : 'var(--mut)',
                  }}
                >
                  {idStatus === 'checking' && (hi ? 'उपलब्धता जाँची जा रही है...' : 'Checking availability...')}
                  {idStatus === 'available' &&
                    (hi ? '✓ उपलब्ध है — आप यह आईडी इस्तेमाल कर सकते हैं' : '✓ Available — you can use this Login ID')}
                  {idStatus === 'taken' &&
                    (hi
                      ? '✕ यह आईडी पहले से रजिस्टर्ड है — दूसरी चुनें'
                      : '✕ Already registered — choose another ID')}
                  {idStatus === 'format' &&
                    (hi
                      ? 'कम से कम 3 अक्षर बिना स्पेस के (जैसे kisan101 या a@b.com)'
                      : 'Use 3+ chars without spaces (e.g. kisan101 or a@b.com)')}
                  {idStatus === 'idle' &&
                    (hi ? 'सरल आईडी (kisan101) या ईमेल लिखें' : 'Enter a simple ID (kisan101) or Email')}
                </div>
              </div>
              <div>
                <label className="lbl" htmlFor="signupBatch">
                  {hi ? 'गाँव / शहर' : 'Village / City'}
                </label>
                <input
                  className="inp"
                  id="signupBatch"
                  maxLength={80}
                  value={signupBatch}
                  onChange={(e) => setSignupBatch(e.target.value)}
                  placeholder={hi ? 'जैसे: मुज़फ़्फ़रपुर' : 'Optional'}
                />
              </div>
            </div>
            <div>
              <label className="lbl" htmlFor="signupPassword">
                {hi ? 'पासवर्ड बनाएँ' : 'Create password'}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="inp"
                  id="signupPassword"
                  type={showSignupPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder={hi ? 'कम से कम 6 अक्षर' : 'At least 6 characters'}
                  style={{ paddingRight: '42px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPass((v) => !v)}
                  aria-label="Toggle password visibility"
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    opacity: 0.7,
                  }}
                >
                  {showSignupPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button className="btn" type="submit" disabled={loading} style={{ width: '100%', padding: '14px' }}>
              <span>{loading ? (hi ? 'खाता बन रहा है...' : 'Creating account...') : (hi ? 'खाता बनाएँ' : 'Create account')}</span>
              <UserPlus size={17} />
            </button>
          </form>
        )}

        {/* ADMIN PORTAL (PERSONAL ID & PASSWORD ONLY) */}
        {mode === 'admin' && (
          needsAdminClaim ? (
            <form className="auth-form" onSubmit={handleAdminClaim}>
              <div className="box" style={{ display: 'block', borderColor: 'var(--amb)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '12px', color: 'var(--amb)' }}>
                  <Lock size={14} />
                  <span>{hi ? 'प्रथम-बार निजी एडमिन सेटअप' : 'First-Run Personal Admin Setup'}</span>
                </div>
                <div className="mut" style={{ marginTop: '4px', lineHeight: 1.5 }}>
                  {hi
                    ? 'अपना निजी एडमिन आईडी और पासवर्ड सेट करें। इसके बाद केवल आप ही इस पोर्टल में लॉगिन कर सकेंगे।'
                    : 'Set your personal Admin ID and password once. Only you will be able to log in and view farmer details & credentials.'}
                </div>
              </div>
              <div>
                <label className="lbl" htmlFor="claimAdminId">
                  {hi ? 'आपका निजी एडमिन आईडी' : 'Personal Admin ID'}
                </label>
                <input
                  className="inp"
                  id="claimAdminId"
                  required
                  minLength={3}
                  maxLength={80}
                  autoComplete="username"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="admin@kisansaathi.in"
                />
              </div>
              <div className="two">
                <div>
                  <label className="lbl" htmlFor="claimAdminPass">
                    {hi ? 'निजी पासवर्ड' : 'Personal password'}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      className="inp"
                      id="claimAdminPass"
                      type={showAdminPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      style={{ paddingRight: '38px' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass((v) => !v)}
                      aria-label="Toggle password visibility"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', opacity: 0.7 }}
                    >
                      {showAdminPass ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="lbl" htmlFor="claimAdminConfirm">
                    {hi ? 'पासवर्ड पुष्टि' : 'Confirm password'}
                  </label>
                  <input
                    className="inp"
                    id="claimAdminConfirm"
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                  />
                </div>
              </div>
              <button className="btn amber" type="submit" disabled={loading} style={{ width: '100%', padding: '14px' }}>
                <ShieldCheck size={17} />
                <span>{loading ? (hi ? 'सेव हो रहा है...' : 'Saving...') : (hi ? 'निजी एडमिन पोर्टल लॉक करें व खोलें' : 'Save Personal ID & Enter Admin Portal')}</span>
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleAdminLogin}>
              <div className="box" style={{ display: 'block', borderColor: 'var(--amb)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '12px', color: 'var(--amb)' }}>
                  <Lock size={14} />
                  <span>{hi ? 'निजी एडमिन पोर्टल' : 'Private Admin Access'}</span>
                </div>
                <div className="mut" style={{ marginTop: '4px', lineHeight: 1.5 }}>
                  {hi
                    ? 'केवल एडमिन ही अपने निजी आईडी और पासवर्ड से यहाँ प्रवेश कर सकते हैं।'
                    : 'Only the Admin can log in with their personal ID and password.'}
                </div>
              </div>
              <div>
                <label className="lbl" htmlFor="adminId">
                  {hi ? 'निजी एडमिन आईडी' : 'Personal Admin ID'}
                </label>
                <input
                  className="inp"
                  id="adminId"
                  required
                  autoComplete="username"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder={hi ? 'अपना निजी एडमिन आईडी डालें' : 'Enter your personal Admin ID'}
                />
              </div>
              <div>
                <label className="lbl" htmlFor="adminPassword">
                  {hi ? 'निजी पासवर्ड' : 'Personal password'}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="inp"
                    id="adminPassword"
                    type={showAdminPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder={hi ? 'अपना निजी पासवर्ड डालें' : 'Enter your personal password'}
                    style={{ paddingRight: '42px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass((v) => !v)}
                    aria-label="Toggle password visibility"
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', opacity: 0.7 }}
                  >
                    {showAdminPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button className="btn amber" type="submit" disabled={loading} style={{ width: '100%', padding: '14px' }}>
                <ShieldCheck size={17} />
                <span>{loading ? (hi ? 'जाँच हो रही है...' : 'Verifying...') : (hi ? 'एडमिन पोर्टल खोलें' : 'Login to Admin Portal')}</span>
              </button>
            </form>
          )
        )}

        <p className="auth-note">
          {hi
            ? 'किसान लॉगिन और एडमिन पोर्टल सर्वर द्वारा सुरक्षित और सत्यापित हैं।'
            : 'Farmer accounts and the personal Admin Portal are verified and stored securely on the server.'}
        </p>
      </div>
    </div>
  );
};
