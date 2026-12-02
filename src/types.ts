export type Lang = 'en' | 'hi';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  batchOrLocation?: string;
  isAdmin: boolean;
  source?: 'env' | 'claimed';
}

export interface FarmerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  batchOrLocation: string;
  createdAt: string;
  lastLoginAt: string | null;
  loginCount: number;
  isOnline: boolean;
  activeSessionCount: number;
  vaultStatus: 'unlocked' | 'locked' | 'pending_reauth';
  password: string | null;
}

export interface LoginEvent {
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

export interface AdminOverview {
  stats: {
    totalRegistered: number;
    currentlyLoggedIn: number;
    farmerRoleCount: number;
    totalSignIns: number;
  };
  vaultUnlocked: boolean;
  adminSource: 'env' | 'claimed';
  adminId: string;
  farmers: FarmerRecord[];
  loginLogs: LoginEvent[];
}

export interface HarvestLot {
  id: string;
  crop: string;
  farmer: string;
  origin: string;
  category: 'Fruits' | 'Grains' | 'Vegetables' | 'Cash Crops';
  grade: 'Grade A' | 'Export Grade' | 'Organic';
  stock: number;
  price: number;
  emoji: string;
}

export interface LedgerEntry {
  txnId: string;
  timestamp: string;
  crop: string;
  farmer: string;
  route: string;
  qty: number;
  farmerPayout: number;
  logisticsCost: number;
  platformFee: number;
  totalPaid: number;
  savedVsMandi: number;
  stage: number;
}
