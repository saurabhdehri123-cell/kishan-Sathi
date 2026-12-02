import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const geminiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'auth-store.json');

// In-memory signing secret fallback (never written to disk)
const SIGNING_SECRET = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface StoredSession {
  id: string;
  subjectId: string;
  role: 'user' | 'admin';
  issuedAt: string;
  expiresAt: number;
  userAgent: string;
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  batchOrLocation: string;
  passwordHash: string;
  salt: string;
  encryptedCredential: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  loginCount: number;
}

interface LoginEvent {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  event: 'SIGN_UP' | 'SIGN_IN' | 'SIGN_OUT' | 'FAILED_LOGIN' | 'ADMIN_SIGN_IN';
  timestamp: string;
  userAgent: string;
  ip: string;
}

interface AdminRecord {
  adminId: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
}

interface VaultRecord {
  publicKeyPem: string;
  encryptedPrivateKey: string;
  iv: string;
  tag: string;
  salt: string;
}

interface StoreData {
  admin: AdminRecord | null;
  vault: VaultRecord | null;
  users: StoredUser[];
  sessions: StoredSession[];
  loginLogs: LoginEvent[];
}

// Unlocked admin private keys reside strictly in server memory per active admin session
const adminMemoryVaults = new Map<string, crypto.KeyObject>();

function isValidLoginId(value: string): boolean {
  const v = value.trim();
  if (v.length < 3 || v.length > 80 || /\s/.test(v)) return false;
  if (v.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }
  return /^[a-z0-9][a-z0-9._+-]{1,78}[a-z0-9]$/i.test(v);
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): StoreData {
  ensureDataDir();
  const safePath = path.resolve(DATA_DIR, 'auth-store.json');
  if (!safePath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  if (!fs.existsSync(safePath)) {
    return {
      admin: null,
      vault: null,
      users: [],
      sessions: [],
      loginLogs: [],
    };
  }
  try {
    const raw = fs.readFileSync(safePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      admin: parsed.admin ?? null,
      vault: parsed.vault ?? null,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      loginLogs: Array.isArray(parsed.loginLogs) ? parsed.loginLogs : [],
    };
  } catch {
    return {
      admin: null,
      vault: null,
      users: [],
      sessions: [],
      loginLogs: [],
    };
  }
}

function writeStore(data: StoreData): void {
  ensureDataDir();
  const safePath = path.resolve(DATA_DIR, 'auth-store.json');
  if (!safePath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  const now = Date.now();
  data.sessions = data.sessions.filter((s) => s.expiresAt > now);
  data.loginLogs = data.loginLogs.slice(0, 400);
  const tmpPath = path.resolve(DATA_DIR, `auth-store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, safePath);
}

function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createVaultForPassword(adminPassword: string): {
  vault: VaultRecord;
  privateKey: crypto.KeyObject;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const salt = crypto.randomBytes(16).toString('hex');
  const wrappingKey = crypto.scryptSync(adminPassword, salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', wrappingKey, iv);
  const encrypted = Buffer.concat([cipher.update(privateKey, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    vault: {
      publicKeyPem: publicKey,
      encryptedPrivateKey: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      salt,
    },
    privateKey: crypto.createPrivateKey(privateKey),
  };
}

function unlockVault(vault: VaultRecord, adminPassword: string): crypto.KeyObject | null {
  try {
    const wrappingKey = crypto.scryptSync(adminPassword, vault.salt, 32);
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      wrappingKey,
      Buffer.from(vault.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(vault.tag, 'base64'));
    const decryptedPem = Buffer.concat([
      decipher.update(Buffer.from(vault.encryptedPrivateKey, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    return crypto.createPrivateKey(decryptedPem);
  } catch {
    return null;
  }
}

function rewrapVaultPrivateKey(privateKey: crypto.KeyObject, newPassword: string, publicKeyPem: string): VaultRecord {
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const salt = crypto.randomBytes(16).toString('hex');
  const wrappingKey = crypto.scryptSync(newPassword, salt, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', wrappingKey, iv);
  const encrypted = Buffer.concat([cipher.update(pem, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    publicKeyPem,
    encryptedPrivateKey: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    salt,
  };
}

function encryptCredentialForAdmin(publicKeyPem: string, loginId: string, password: string): string {
  const payload = JSON.stringify({ loginId, password });
  const encrypted = crypto.publicEncrypt(
    {
      key: publicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(payload, 'utf8'),
  );
  return encrypted.toString('base64');
}

function decryptCredentialForAdmin(
  privateKey: crypto.KeyObject,
  encryptedBase64: string | null,
): { loginId: string; password: string } | null {
  if (!encryptedBase64) return null;
  try {
    const decrypted = crypto.privateDecrypt(
      {
        key: privateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(encryptedBase64, 'base64'),
    );
    return JSON.parse(decrypted.toString('utf8')) as { loginId: string; password: string };
  } catch {
    return null;
  }
}

function signToken(sessionId: string, subjectId: string, role: 'user' | 'admin', expiresAt: number): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: sessionId, sub: subjectId, role, exp: expiresAt }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { sid: string; sub: string; role: 'user' | 'admin'; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  if (!safeEqualText(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sid: string;
      sub: string;
      role: 'user' | 'admin';
      exp: number;
    };
    if (!parsed.sid || !parsed.exp || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getEnvAdmin(): { adminId: string; adminPassword: string } | null {
  const adminId = (process.env.ADMIN_ID || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (adminId && adminPassword) {
    return { adminId, adminPassword };
  }
  return null;
}

function ensureEnvVault(): void {
  const envAdmin = getEnvAdmin();
  if (!envAdmin) return;
  const store = readStore();
  if (!store.vault) {
    const { vault } = createVaultForPassword(envAdmin.adminPassword);
    store.vault = vault;
    writeStore(store);
  }
}

function extractBearer(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function clientSummary(req: express.Request): { userAgent: string; ip: string } {
  const ua = String(req.headers['user-agent'] || 'Unknown device').slice(0, 140);
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim()
    .slice(0, 64);
  return { userAgent: ua, ip };
}

function nextFarmerId(users: StoredUser[]): string {
  const maxNum = users.reduce((max, u) => {
    const n = parseInt(u.id.replace(/\D/g, ''), 10);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 1000);
  return `FRM-${maxNum + 1}`;
}

async function startServer(): Promise<void> {
  ensureEnvVault();

  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Health & admin-status check
  app.get('/api/auth/admin-status', (_req, res) => {
    const envAdmin = getEnvAdmin();
    const store = readStore();
    if (envAdmin) {
      return res.json({ configured: true, source: 'env' });
    }
    if (store.admin) {
      return res.json({ configured: true, source: 'claimed' });
    }
    return res.json({ configured: false, source: 'unclaimed' });
  });

  // One-time personal Admin setup (only works when ADMIN_ID/ADMIN_PASSWORD env vars are unset and no admin is claimed)
  app.post('/api/auth/admin-claim', (req, res) => {
    const envAdmin = getEnvAdmin();
    if (envAdmin) {
      return res.status(409).json({
        error: 'Admin credentials are already configured via environment secrets.',
      });
    }

    const adminId = String(req.body?.adminId || '').trim();
    const password = String(req.body?.password || '');

    if (adminId.length < 3 || adminId.length > 80) {
      return res.status(400).json({ error: 'Admin ID must be between 3 and 80 characters.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
    }

    const store = readStore();
    if (store.admin) {
      return res.status(409).json({
        error: 'Personal Admin credentials are already claimed. Please sign in with your Admin ID and password.',
      });
    }

    const { hash, salt } = hashPassword(password);
    const { vault, privateKey } = createVaultForPassword(password);

    store.admin = {
      adminId: adminId.toLowerCase(),
      passwordHash: hash,
      salt,
      claimedAt: new Date().toISOString(),
    };
    store.vault = vault;

    const sessionId = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;
    const { userAgent, ip } = clientSummary(req);

    store.sessions.push({
      id: sessionId,
      subjectId: 'ADMIN',
      role: 'admin',
      issuedAt: new Date().toISOString(),
      expiresAt,
      userAgent,
    });

    store.loginLogs.unshift({
      id: crypto.randomUUID(),
      userId: 'ADMIN',
      name: 'Administrator',
      email: adminId.toLowerCase(),
      role: 'Admin',
      event: 'ADMIN_SIGN_IN',
      timestamp: new Date().toISOString(),
      userAgent,
      ip,
    });

    writeStore(store);
    adminMemoryVaults.set(sessionId, privateKey);

    const token = signToken(sessionId, 'ADMIN', 'admin', expiresAt);
    return res.status(201).json({
      token,
      user: {
        id: 'ADMIN',
        name: 'Administrator',
        email: adminId.toLowerCase(),
        role: 'Admin',
        isAdmin: true,
        source: 'claimed',
      },
    });
  });

  // Personal Admin Login
  app.post('/api/auth/admin-login', (req, res) => {
    const adminIdInput = String(req.body?.adminId || '').trim().toLowerCase();
    const passwordInput = String(req.body?.password || '');

    if (!adminIdInput || !passwordInput) {
      return res.status(400).json({ error: 'Admin ID and password are required.' });
    }

    const envAdmin = getEnvAdmin();
    const store = readStore();
    const { userAgent, ip } = clientSummary(req);

    let authenticated = false;
    let source: 'env' | 'claimed' = 'claimed';

    if (envAdmin) {
      source = 'env';
      const idMatch = safeEqualText(adminIdInput, envAdmin.adminId.toLowerCase());
      const passMatch = safeEqualText(passwordInput, envAdmin.adminPassword);
      authenticated = idMatch && passMatch;
    } else if (store.admin) {
      source = 'claimed';
      const idMatch = safeEqualText(adminIdInput, store.admin.adminId.toLowerCase());
      const passMatch = verifyPassword(passwordInput, store.admin.passwordHash, store.admin.salt);
      authenticated = idMatch && passMatch;
    } else {
      return res.status(400).json({
        error: 'Admin Portal is not configured yet. Please create your personal Admin ID and password first.',
      });
    }

    if (!authenticated) {
      store.loginLogs.unshift({
        id: crypto.randomUUID(),
        userId: 'ADMIN_ATTEMPT',
        name: 'Failed Admin Attempt',
        email: adminIdInput,
        role: 'Admin',
        event: 'FAILED_LOGIN',
        timestamp: new Date().toISOString(),
        userAgent,
        ip,
      });
      writeStore(store);
      return res.status(401).json({ error: 'Invalid personal Admin ID or password.' });
    }

    let privateKey: crypto.KeyObject | null = null;
    if (!store.vault) {
      const created = createVaultForPassword(passwordInput);
      store.vault = created.vault;
      privateKey = created.privateKey;
    } else {
      privateKey = unlockVault(store.vault, passwordInput);
      if (!privateKey && envAdmin) {
        // Re-key vault if environment ADMIN_PASSWORD changed
        const created = createVaultForPassword(passwordInput);
        store.vault = created.vault;
        privateKey = created.privateKey;
      }
    }

    const sessionId = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;

    store.sessions.push({
      id: sessionId,
      subjectId: 'ADMIN',
      role: 'admin',
      issuedAt: new Date().toISOString(),
      expiresAt,
      userAgent,
    });

    store.loginLogs.unshift({
      id: crypto.randomUUID(),
      userId: 'ADMIN',
      name: 'Administrator',
      email: adminIdInput,
      role: 'Admin',
      event: 'ADMIN_SIGN_IN',
      timestamp: new Date().toISOString(),
      userAgent,
      ip,
    });

    writeStore(store);
    if (privateKey) {
      adminMemoryVaults.set(sessionId, privateKey);
    }

    const token = signToken(sessionId, 'ADMIN', 'admin', expiresAt);
    return res.json({
      token,
      user: {
        id: 'ADMIN',
        name: 'Administrator',
        email: adminIdInput,
        role: 'Admin',
        isAdmin: true,
        source,
      },
    });
  });

  // Live Login ID / Email availability check for Sign Up
  app.get('/api/auth/check-id', (req, res) => {
    const raw = String(req.query?.id || '').trim().toLowerCase();
    if (!raw) {
      return res.json({ valid: false, available: false, reason: 'empty' });
    }
    if (!isValidLoginId(raw)) {
      return res.json({ valid: false, available: false, reason: 'format' });
    }
    const store = readStore();
    const envAdmin = getEnvAdmin();
    const takenByAdmin =
      (envAdmin && envAdmin.adminId.toLowerCase() === raw) ||
      (store.admin && store.admin.adminId.toLowerCase() === raw);
    const takenByUser = store.users.some((u) => u.email === raw);
    if (takenByAdmin || takenByUser) {
      return res.json({ valid: true, available: false, reason: 'taken' });
    }
    return res.json({ valid: true, available: true });
  });

  // Farmer / User Sign Up
  app.post('/api/auth/signup', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const roleRaw = String(req.body?.role || 'Farmer').trim();
    const batchOrLocation = String(req.body?.batchOrLocation || '').trim().slice(0, 80);

    const allowedRoles = new Set(['Farmer', 'Buyer', 'Logistics Partner']);
    const role = allowedRoles.has(roleRaw) ? roleRaw : 'Farmer';

    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Full name must be between 2 and 60 characters.' });
    }
    if (!/^[0-9+\-() ]{8,18}$/.test(phone)) {
      return res.status(400).json({ error: 'Enter a valid mobile number (8–18 characters).' });
    }
    if (!isValidLoginId(email)) {
      return res.status(400).json({
        error: 'Enter a valid Login ID (3+ chars without spaces, e.g. kisan101) or Email (name@gmail.com).',
      });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const store = readStore();
    const envAdmin = getEnvAdmin();
    const takenByAdmin =
      (envAdmin && envAdmin.adminId.toLowerCase() === email) ||
      (store.admin && store.admin.adminId.toLowerCase() === email);
    if (takenByAdmin || store.users.some((u) => u.email === email)) {
      return res.status(409).json({
        error: 'This Login ID / Email is already registered. Please sign in or choose another available ID.',
      });
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const userId = nextFarmerId(store.users);

    const encryptedCredential = store.vault?.publicKeyPem
      ? encryptCredentialForAdmin(store.vault.publicKeyPem, email, password)
      : null;

    const newUser: StoredUser = {
      id: userId,
      name,
      email,
      phone,
      role,
      batchOrLocation,
      passwordHash: hash,
      salt,
      encryptedCredential,
      createdAt: now,
      lastLoginAt: now,
      loginCount: 1,
    };

    const sessionId = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;
    const { userAgent, ip } = clientSummary(req);

    store.users.push(newUser);
    store.sessions.push({
      id: sessionId,
      subjectId: userId,
      role: 'user',
      issuedAt: now,
      expiresAt,
      userAgent,
    });
    store.loginLogs.unshift({
      id: crypto.randomUUID(),
      userId,
      name,
      email,
      role,
      event: 'SIGN_UP',
      timestamp: now,
      userAgent,
      ip,
    });

    writeStore(store);

    const token = signToken(sessionId, userId, 'user', expiresAt);
    return res.status(201).json({
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        role: newUser.role,
        batchOrLocation: newUser.batchOrLocation,
        isAdmin: false,
      },
    });
  });

  // Farmer / User Sign In (Direct ID/Email/Phone + Password)
  app.post('/api/auth/login', (req, res) => {
    const loginInput = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!loginInput || !password) {
      return res.status(400).json({ error: 'Login ID / Email and password are required.' });
    }

    const store = readStore();
    const normalizedInputDigits = loginInput.replace(/\D/g, '');
    const user = store.users.find(
      (u) =>
        u.email === loginInput ||
        (normalizedInputDigits.length >= 8 && u.phone.replace(/\D/g, '') === normalizedInputDigits),
    );
    const { userAgent, ip } = clientSummary(req);

    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      store.loginLogs.unshift({
        id: crypto.randomUUID(),
        userId: user ? user.id : 'UNKNOWN',
        name: user ? user.name : 'Unknown User',
        email: loginInput,
        role: user ? user.role : 'Farmer',
        event: 'FAILED_LOGIN',
        timestamp: new Date().toISOString(),
        userAgent,
        ip,
      });
      writeStore(store);
      return res.status(401).json({ error: 'Login ID or password is incorrect. If you are new, please sign up first.' });
    }

    const now = new Date().toISOString();
    user.lastLoginAt = now;
    user.loginCount += 1;

    if (store.vault?.publicKeyPem) {
      user.encryptedCredential = encryptCredentialForAdmin(
        store.vault.publicKeyPem,
        user.email,
        password,
      );
    }

    const sessionId = crypto.randomUUID();
    const expiresAt = Date.now() + SESSION_TTL_MS;

    store.sessions.push({
      id: sessionId,
      subjectId: user.id,
      role: 'user',
      issuedAt: now,
      expiresAt,
      userAgent,
    });
    store.loginLogs.unshift({
      id: crypto.randomUUID(),
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      event: 'SIGN_IN',
      timestamp: now,
      userAgent,
      ip,
    });

    writeStore(store);

    const token = signToken(sessionId, user.id, 'user', expiresAt);
    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        batchOrLocation: user.batchOrLocation,
        isAdmin: false,
      },
    });
  });

  // Session inspection
  app.get('/api/auth/me', (req, res) => {
    const token = extractBearer(req);
    if (!token) return res.status(401).json({ error: 'Not authenticated' });
    const claims = verifyToken(token);
    if (!claims) return res.status(401).json({ error: 'Invalid or expired session' });

    const store = readStore();
    const session = store.sessions.find((s) => s.id === claims.sid && s.expiresAt > Date.now());
    if (!session) return res.status(401).json({ error: 'Session revoked or expired' });

    if (session.role === 'admin') {
      const envAdmin = getEnvAdmin();
      const adminId = envAdmin ? envAdmin.adminId.toLowerCase() : store.admin?.adminId || 'admin';
      return res.json({
        user: {
          id: 'ADMIN',
          name: 'Administrator',
          email: adminId,
          role: 'Admin',
          isAdmin: true,
          source: envAdmin ? 'env' : 'claimed',
        },
      });
    }

    const user = store.users.find((u) => u.id === session.subjectId);
    if (!user) return res.status(401).json({ error: 'Account not found' });

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        batchOrLocation: user.batchOrLocation,
        isAdmin: false,
      },
    });
  });

  // Logout
  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req);
    if (!token) return res.json({ ok: true });
    const claims = verifyToken(token);
    if (!claims) return res.json({ ok: true });

    const store = readStore();
    const session = store.sessions.find((s) => s.id === claims.sid);
    store.sessions = store.sessions.filter((s) => s.id !== claims.sid);
    adminMemoryVaults.delete(claims.sid);

    if (session) {
      const { userAgent, ip } = clientSummary(req);
      const user = store.users.find((u) => u.id === session.subjectId);
      store.loginLogs.unshift({
        id: crypto.randomUUID(),
        userId: session.subjectId,
        name: session.role === 'admin' ? 'Administrator' : user?.name || 'User',
        email: session.role === 'admin' ? (getEnvAdmin()?.adminId || store.admin?.adminId || 'admin') : user?.email || '',
        role: session.role === 'admin' ? 'Admin' : user?.role || 'Farmer',
        event: 'SIGN_OUT',
        timestamp: new Date().toISOString(),
        userAgent,
        ip,
      });
    }

    writeStore(store);
    return res.json({ ok: true });
  });

  // Middleware: Require authenticated Admin
  function requireAdmin(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): void {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    const claims = verifyToken(token);
    if (!claims || claims.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Admin access only.' });
      return;
    }
    const store = readStore();
    const session = store.sessions.find(
      (s) => s.id === claims.sid && s.role === 'admin' && s.expiresAt > Date.now(),
    );
    if (!session) {
      res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
      return;
    }
    res.locals.adminSessionId = session.id;
    next();
  }

  // Admin Overview: all registered/logged-in farmers, decrypted credentials, active sessions, and logs
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = readStore();
    const sessionId = String(res.locals.adminSessionId || '');
    const privateKey = adminMemoryVaults.get(sessionId) || null;
    const now = Date.now();
    const activeSessions = store.sessions.filter((s) => s.expiresAt > now);

    const farmers = store.users
      .map((u) => {
        const userActiveSessions = activeSessions.filter((s) => s.subjectId === u.id);
        const decrypted = privateKey ? decryptCredentialForAdmin(privateKey, u.encryptedCredential) : null;
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role === 'Student' ? 'Farmer' : u.role,
          batchOrLocation: u.batchOrLocation,
          createdAt: u.createdAt,
          lastLoginAt: u.lastLoginAt,
          loginCount: u.loginCount,
          isOnline: userActiveSessions.length > 0,
          activeSessionCount: userActiveSessions.length,
          vaultStatus: decrypted ? 'unlocked' : u.encryptedCredential ? 'locked' : 'pending_reauth',
          password: decrypted ? decrypted.password : null,
        };
      })
      .sort((a, b) => {
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return tb - ta;
      });

    const totalSignIns = store.users.reduce((sum, u) => sum + u.loginCount, 0);
    const activeFarmers = farmers.filter((s) => s.isOnline).length;
    const envAdmin = getEnvAdmin();

    return res.json({
      stats: {
        totalRegistered: farmers.length,
        currentlyLoggedIn: activeFarmers,
        farmerRoleCount: farmers.filter((s) => s.role === 'Farmer').length,
        totalSignIns,
      },
      vaultUnlocked: Boolean(privateKey),
      adminSource: envAdmin ? 'env' : 'claimed',
      adminId: envAdmin ? envAdmin.adminId : store.admin?.adminId || '',
      farmers,
      loginLogs: store.loginLogs.slice(0, 100),
    });
  });

  // Admin: Unlock vault if server restarted while Admin still had a valid token
  app.post('/api/admin/unlock-vault', requireAdmin, (req, res) => {
    const password = String(req.body?.password || '');
    const store = readStore();
    if (!store.vault) {
      return res.status(400).json({ error: 'Vault not initialized.' });
    }
    const key = unlockVault(store.vault, password);
    if (!key) {
      return res.status(401).json({ error: 'Incorrect personal Admin password.' });
    }
    const sessionId = String(res.locals.adminSessionId || '');
    adminMemoryVaults.set(sessionId, key);
    return res.json({ ok: true });
  });

  // Admin: Create a farmer/user directly
  app.post('/api/admin/farmers', requireAdmin, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const roleRaw = String(req.body?.role || 'Farmer').trim();
    const batchOrLocation = String(req.body?.batchOrLocation || '').trim().slice(0, 80);

    const allowedRoles = new Set(['Farmer', 'Buyer', 'Logistics Partner']);
    const role = allowedRoles.has(roleRaw) ? roleRaw : 'Farmer';

    if (name.length < 2 || name.length > 60) {
      return res.status(400).json({ error: 'Full name must be between 2 and 60 characters.' });
    }
    if (!/^[0-9+\-() ]{8,18}$/.test(phone)) {
      return res.status(400).json({ error: 'Enter a valid mobile number (8–18 characters).' });
    }
    if (!isValidLoginId(email)) {
      return res.status(400).json({
        error: 'Enter a valid Login ID (3+ chars without spaces, e.g. kisan101) or Email (name@gmail.com).',
      });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const store = readStore();
    if (store.users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'An account with this ID/email already exists.' });
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const userId = nextFarmerId(store.users);

    const encryptedCredential = store.vault?.publicKeyPem
      ? encryptCredentialForAdmin(store.vault.publicKeyPem, email, password)
      : null;

    store.users.push({
      id: userId,
      name,
      email,
      phone,
      role,
      batchOrLocation,
      passwordHash: hash,
      salt,
      encryptedCredential,
      createdAt: now,
      lastLoginAt: null,
      loginCount: 0,
    });

    writeStore(store);
    return res.status(201).json({ ok: true, id: userId });
  });

  // Admin: Reset/set a farmer's password (updates scrypt hash + encrypted vault record)
  app.patch('/api/admin/farmers/:id/password', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const newPassword = String(req.body?.password || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const store = readStore();
    const user = store.users.find((u) => u.id === targetId);
    if (!user) {
      return res.status(404).json({ error: 'Farmer account not found.' });
    }

    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.salt = salt;
    user.encryptedCredential = store.vault?.publicKeyPem
      ? encryptCredentialForAdmin(store.vault.publicKeyPem, user.email, newPassword)
      : null;

    writeStore(store);
    return res.json({ ok: true });
  });

  // Admin: Revoke active sessions for a farmer
  app.post('/api/admin/farmers/:id/revoke', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const store = readStore();
    const user = store.users.find((u) => u.id === targetId);
    if (!user) {
      return res.status(404).json({ error: 'Farmer account not found.' });
    }
    store.sessions = store.sessions.filter((s) => s.subjectId !== targetId);
    writeStore(store);
    return res.json({ ok: true });
  });

  // Admin: Delete a farmer account
  app.delete('/api/admin/farmers/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '');
    const store = readStore();
    const exists = store.users.some((u) => u.id === targetId);
    if (!exists) {
      return res.status(404).json({ error: 'Farmer account not found.' });
    }
    store.users = store.users.filter((u) => u.id !== targetId);
    store.sessions = store.sessions.filter((s) => s.subjectId !== targetId);
    writeStore(store);
    return res.json({ ok: true });
  });

  // Admin: Update personal Admin ID & Password (when claimed in app)
  app.post('/api/admin/update-credentials', requireAdmin, (req, res) => {
    if (getEnvAdmin()) {
      return res.status(400).json({
        error: 'Admin ID and password are managed via environment secrets (ADMIN_ID / ADMIN_PASSWORD).',
      });
    }

    const currentPassword = String(req.body?.currentPassword || '');
    const newAdminId = String(req.body?.newAdminId || '').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword || '');

    const store = readStore();
    if (!store.admin) {
      return res.status(400).json({ error: 'Admin record not found.' });
    }
    if (!verifyPassword(currentPassword, store.admin.passwordHash, store.admin.salt)) {
      return res.status(401).json({ error: 'Current Admin password is incorrect.' });
    }
    if (newAdminId.length < 3 || newAdminId.length > 80) {
      return res.status(400).json({ error: 'New Admin ID must be between 3 and 80 characters.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const sessionId = String(res.locals.adminSessionId || '');
    const privateKey =
      adminMemoryVaults.get(sessionId) ||
      (store.vault ? unlockVault(store.vault, currentPassword) : null);

    const { hash, salt } = hashPassword(newPassword);
    store.admin = {
      adminId: newAdminId,
      passwordHash: hash,
      salt,
      claimedAt: store.admin.claimedAt,
    };

    if (privateKey && store.vault) {
      store.vault = rewrapVaultPrivateKey(privateKey, newPassword, store.vault.publicKeyPem);
      adminMemoryVaults.set(sessionId, privateKey);
    }

    writeStore(store);
    return res.json({ ok: true, adminId: newAdminId });
  });

  // Middleware: Require any authenticated session (Farmer, Buyer, Logistics Partner, or Admin)
  function requireAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): void {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Please sign in first to use AI Crop Disease Detection.' });
      return;
    }
    const claims = verifyToken(token);
    if (!claims) {
      res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
      return;
    }
    const store = readStore();
    const session = store.sessions.find((s) => s.id === claims.sid && s.expiresAt > Date.now());
    if (!session) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    res.locals.session = session;
    next();
  }

  // AI Smart Crop & Farming Issue Detection (also detects & explains non-farming images)
  app.post('/api/ai/crop-detect', requireAuth, async (req, res) => {
    if (!geminiClient) {
      return res.status(503).json({
        error: 'Gemini AI key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const imageBase64Raw = String(req.body?.imageBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'image/jpeg').trim().toLowerCase();
    const lang = req.body?.lang === 'hi' ? 'hi' : 'en';
    const notes = String(req.body?.notes || '').trim().slice(0, 300);

    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
    if (!allowedMimes.has(mimeType)) {
      return res.status(400).json({ error: 'Unsupported image format. Please upload JPG, PNG, or WebP.' });
    }

    const base64Clean = imageBase64Raw.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (!base64Clean || base64Clean.length < 100 || base64Clean.length > 7_500_000) {
      return res.status(400).json({ error: 'Please upload a valid image under 5 MB.' });
    }

    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    const responseLanguage = lang === 'hi' ? 'Hindi (Devanagari script, simple clear language for Indian farmers)' : 'English';

    const systemInstruction = `You are Kisan Saathi AI, an expert agricultural pathologist, agronomist, and smart visual inspector.
Your task has TWO strict modes depending on what is actually inside the uploaded image:

1. NON-FARMING / OFF-TOPIC IMAGE (e.g., UI screenshot, app/website design, car, person/selfie, building, electronics, furniture, document, text graphic, animal unrelated to crop damage, random object):
- Set isFarmingRelated = false.
- Set severity = "Not Applicable" and category = "Non-Farming Image".
- Clearly identify what is in the image in detectedSubject.
- In issueTitle and issueSummary: clearly explain the issue that this is NOT a farming/crop/plant/soil image (and if there is an obvious visual/design/quality issue in that image—such as blurry text, layout clutter, damaged object, etc.—briefly point out what is visible as well), and explain why crop disease diagnosis cannot be applied to it.
- In whatToDo: provide 3 clear steps telling the user what to upload instead (close-up daylight photo of crop leaf, stem, fruit, pest, or soil) and any quick tip relevant to what they uploaded.
- In organicTreatment and chemicalTreatment: concisely write "Not applicable for non-farming images." (localized to ${responseLanguage}).

2. FARMING / CROP / PLANT / SOIL / PEST IMAGE (leaves, crops, fruits, vegetables, seedlings, roots, soil, insects on plants, irrigation/field issues):
- Set isFarmingRelated = true.
- Identify the crop/plant in detectedSubject (e.g., "Tomato Leaf", "Wheat Crop", "Paddy Leaf", "Mango Fruit").
- Diagnose the exact farming issue (e.g., fungal/bacterial/viral disease, pest damage, nutrient deficiency like Nitrogen/Potassium/Iron, water stress, or "Healthy Crop" if healthy).
- Set severity to one of: "Healthy", "Low", "Moderate", "High".
- In issueSummary: clearly describe visible symptoms, cause, and risk to yield.
- In whatToDo: give 3 to 5 clear, actionable step-by-step instructions on what the farmer should do immediately and over the next few days.
- In organicTreatment: give specific organic/natural remedy and dosage per litre/acre (or maintenance care if healthy).
- In chemicalTreatment: give targeted recommended active ingredient/dosage with safety advice (or "No chemical spray needed" if healthy).
- In preventionTips: give practical tips to prevent recurrence in the field.

Respond strictly in ${responseLanguage} for all text values (except keep severity exactly one of: "Healthy", "Low", "Moderate", "High", "Not Applicable").`;

    const userPrompt = notes
      ? `Analyze this uploaded image carefully. Additional context from user: "${notes}". Determine whether it is farming/crop-related or not, identify the exact issue, and explain clearly what to do.`
      : `Analyze this uploaded image carefully. Determine whether it is farming/crop-related or non-farming, identify the exact issue visible, and explain clearly what to do next.`;

    try {
      const response = await geminiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: base64Clean,
              },
            },
            { text: userPrompt },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isFarmingRelated: { type: Type.BOOLEAN, description: 'True only if image depicts crops, plants, leaves, fruits, soil, pests, or farming.' },
              detectedSubject: { type: Type.STRING, description: 'What object, crop, or scene is visible in the photo.' },
              category: { type: Type.STRING, description: 'Category such as Crop Disease, Pest Attack, Nutrient Deficiency, Healthy Crop, or Non-Farming Image.' },
              issueTitle: { type: Type.STRING, description: 'Short title of the diagnosed issue or non-farming notice.' },
              severity: { type: Type.STRING, description: 'One of: Healthy, Low, Moderate, High, Not Applicable.' },
              confidence: { type: Type.INTEGER, description: 'Confidence score between 0 and 100.' },
              issueSummary: { type: Type.STRING, description: 'Detailed explanation of the issue found in the image.' },
              whatToDo: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 practical next steps explaining what to do.',
              },
              organicTreatment: { type: Type.STRING, description: 'Organic/natural treatment and dosage, or N/A if non-farming.' },
              chemicalTreatment: { type: Type.STRING, description: 'Targeted chemical care with dosage and safety note, or N/A if non-farming.' },
              preventionTips: { type: Type.STRING, description: 'Prevention advice for future crops or photo guidance if non-farming.' },
            },
            required: [
              'isFarmingRelated',
              'detectedSubject',
              'category',
              'issueTitle',
              'severity',
              'confidence',
              'issueSummary',
              'whatToDo',
              'organicTreatment',
              'chemicalTreatment',
              'preventionTips',
            ],
          },
        },
      });

      const rawText = (response.text || '').trim();
      const parsed = JSON.parse(rawText);
      const confidence = Math.max(0, Math.min(100, Number(parsed.confidence) || 85));

      return res.json({
        isFarmingRelated: Boolean(parsed.isFarmingRelated),
        detectedSubject: String(parsed.detectedSubject || ''),
        category: String(parsed.category || ''),
        issueTitle: String(parsed.issueTitle || ''),
        severity: String(parsed.severity || (parsed.isFarmingRelated ? 'Moderate' : 'Not Applicable')),
        confidence,
        issueSummary: String(parsed.issueSummary || ''),
        whatToDo: Array.isArray(parsed.whatToDo) ? parsed.whatToDo.map((x: unknown) => String(x)).slice(0, 6) : [],
        organicTreatment: String(parsed.organicTreatment || ''),
        chemicalTreatment: String(parsed.chemicalTreatment || ''),
        preventionTips: String(parsed.preventionTips || ''),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Gemini crop-detect error:', msg);
      if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
        return res.status(403).json({
          error: 'Gemini API key error. Please verify your GEMINI_API_KEY in Settings > Secrets.',
        });
      }
      if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
        return res.status(429).json({
          error: 'AI quota limit reached temporarily. Please try again in a few moments.',
        });
      }
      return res.status(500).json({
        error: 'Could not analyze image with AI right now. Please try again.',
      });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kisan Saathi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
