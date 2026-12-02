import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { KisanWorkspace } from './components/KisanWorkspace';
import type { AuthUser, Lang } from './types';

interface ToastItem {
  id: number;
  text: string;
}

const FLOATING_EMOJIS = ['🌾', '🍒', '🥭', '🧅', '🍊', '🚜', '🥬', '🌽'];

export default function App() {
  // Auth Bearer token and current user reside strictly in React memory
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [splashStage, setSplashStage] = useState<'visible' | 'fading' | 'gone'>('visible');

  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem('kisansaathi_lang') === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kisansaathi_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Exact original opening splash timing
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hideTimer = setTimeout(() => {
      setSplashStage('fading');
    }, reduced ? 300 : 2700);
    const removeTimer = setTimeout(() => {
      setSplashStage('gone');
    }, reduced ? 1600 : 4000);
    return () => {
      clearTimeout(hideTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  const dismissSplash = () => {
    if (splashStage === 'visible') {
      setSplashStage('fading');
      setTimeout(() => setSplashStage('gone'), 1300);
    }
  };

  // Sync theme with original data-theme attribute
  useEffect(() => {
    const themeVal = dark ? 'dark' : 'light';
    document.documentElement.dataset.theme = themeVal;
    try {
      localStorage.setItem('kisansaathi_theme', themeVal);
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('kisansaathi_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  // Exact original glass spotlight (--mx, --my) and 3D .lift tilt (--rx, --ry)
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const g = target?.closest?.('.glass') as HTMLElement | null;
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty('--mx', `${e.clientX - r.left}px`);
      g.style.setProperty('--my', `${e.clientY - r.top}px`);
      if (g.classList.contains('lift')) {
        g.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 8}deg`);
        g.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 8}deg`);
      }
    };

    const onPointerOut = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const g = target?.closest?.('.lift') as HTMLElement | null;
      if (g) {
        g.style.setProperty('--rx', '0deg');
        g.style.setProperty('--ry', '0deg');
      }
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerout', onPointerOut);
    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerout', onPointerOut);
    };
  }, []);

  const notify = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const handleAuthenticated = (newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    notify(
      newUser.isAdmin
        ? lang === 'hi'
          ? 'निजी एडमिन पोर्टल अनलॉक हो गया'
          : 'Welcome to Admin Portal!'
        : lang === 'hi'
        ? `किसान साथी में स्वागत है, ${newUser.name}!`
        : `Welcome to Kisan Saathi, ${newUser.name}!`,
    );
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network errors on logout
      }
    }
    setToken(null);
    setUser(null);
    notify(lang === 'hi' ? 'लॉगआउट हो गया' : 'Signed out');
  };

  return (
    <>
      {/* Shared SVG gradients & brand mark */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="ksSun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fde68a" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id="ksLeaf" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#d1fae5" />
          </linearGradient>
          <symbol id="ks-mark" viewBox="0 0 64 64">
            <circle cx="19" cy="15" r="5.5" fill="url(#ksSun)" />
            <path d="M32 53V33" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M32 42C19 42 12 35 12 26c11 0 20 5 20 16Z" fill="url(#ksLeaf)" />
            <path d="M32 34c0-11 7-18 19-19 1 12-6 19-19 19Z" fill="url(#ksLeaf)" />
            <path d="M17 53.5c9-3.5 21-3.5 30 0" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
          </symbol>
        </defs>
      </svg>

      {/* Original Opening Splash Animation */}
      {splashStage !== 'gone' && (
        <div
          id="splash"
          className={splashStage === 'fading' ? 'out' : ''}
          onClick={dismissSplash}
          aria-hidden="true"
        >
          <div className="sp-in">
            <div className="sp-tile">
              <svg className="sp-mark" viewBox="0 0 64 64">
                <path className="sp-soil" pathLength={1} d="M17 53.5c9-3.5 21-3.5 30 0" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
                <path className="sp-stem" pathLength={1} d="M32 53V33" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
                <path className="sp-leaf sp-l" d="M32 42C19 42 12 35 12 26c11 0 20 5 20 16Z" fill="url(#ksLeaf)" />
                <path className="sp-leaf sp-r" d="M32 34c0-11 7-18 19-19 1 12-6 19-19 19Z" fill="url(#ksLeaf)" />
                <circle className="sp-sun" cx="19" cy="15" r="5.5" fill="url(#ksSun)" />
              </svg>
            </div>
            <div className="sp-word">Kisan<span>Saathi</span></div>
            <div className="sp-hi">किसान साथी</div>
          </div>
        </div>
      )}

      {/* Original Floating Blurred Orbs */}
      <div className="orb o1" />
      <div className="orb o2" />
      <div className="orb o3" />

      {/* Original Floating Farm Emojis */}
      {FLOATING_EMOJIS.map((emoji, i) => (
        <div
          key={emoji}
          className="fe"
          aria-hidden="true"
          style={{
            fontSize: `${30 + (i % 3) * 14}px`,
            left: `${(i * 13 + 6) % 92}%`,
            top: `${(i * 29 + 8) % 84}%`,
            ['--t' as string]: `${8 + i * 1.3}s`,
            ['--dl' as string]: `-${i * 1.7}s`,
          }}
        >
          {emoji}
        </div>
      ))}

      {!token || !user ? (
        <AuthGate
          lang={lang}
          skipEntryDelay={splashStage === 'gone'}
          onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
          onToggleTheme={() => setDark((d) => !d)}
          onAuthenticated={handleAuthenticated}
        />
      ) : (
        <KisanWorkspace
          token={token}
          user={user}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'hi' ? 'en' : 'hi'))}
          onToggleTheme={() => setDark((d) => !d)}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      {/* Original Toast Stack */}
      <div id="toasts">
        {toasts.map((t) => (
          <div key={t.id} className="toast glass">
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
}
