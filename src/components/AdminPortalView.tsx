import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AdminOverview, FarmerRecord, Lang } from '../types';

interface AdminPortalViewProps {
  token: string;
  lang: Lang;
  onNotify: (message: string) => void;
}

type AdminSubTab = 'directory' | 'activity' | 'manage';

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  token,
  lang,
  onNotify,
}) => {
  const hi = lang === 'hi';
  const [subTab, setSubTab] = useState<AdminSubTab>('directory');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');

  const [revealAll, setRevealAll] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [vaultPassInput, setVaultPassInput] = useState('');
  const [unlockingVault, setUnlockingVault] = useState(false);

  const [editingFarmer, setEditingFarmer] = useState<FarmerRecord | null>(null);
  const [newFarmerPass, setNewFarmerPass] = useState('');

  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addRole, setAddRole] = useState('Farmer');
  const [addBatch, setAddBatch] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addingFarmer, setAddingFarmer] = useState(false);

  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [nextAdminId, setNextAdminId] = useState('');
  const [nextAdminPass, setNextAdminPass] = useState('');
  const [updatingAdmin, setUpdatingAdmin] = useState(false);

  const fetchOverview = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load Admin overview.');
        return;
      }
      setOverview(data);
      if (data.adminId && !nextAdminId) {
        setNextAdminId(data.adminId);
      }
    } catch {
      setError(hi ? 'एडमिन डेटा लोड नहीं हो सका।' : 'Failed to load Admin overview.');
    } finally {
      setLoading(false);
    }
  }, [token, hi, nextAdminId]);

  useEffect(() => {
    fetchOverview();
    const timer = setInterval(fetchOverview, 15000);
    return () => clearInterval(timer);
  }, [fetchOverview]);

  const filteredFarmers = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    return overview.farmers.filter((f) => {
      if (roleFilter !== 'All' && f.role !== roleFilter) return false;
      if (statusFilter === 'online' && !f.isOnline) return false;
      if (statusFilter === 'offline' && f.isOnline) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q) ||
        f.phone.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.batchOrLocation.toLowerCase().includes(q)
      );
    });
  }, [overview, search, roleFilter, statusFilter]);

  const toggleRevealRow = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyCredentials = async (f: FarmerRecord) => {
    const text = `Name: ${f.name}\nLogin ID: ${f.email}\nPassword: ${f.password ?? '(not set)'}\nPhone: ${f.phone}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(f.id);
      onNotify(hi ? `${f.name} का आईडी और पासवर्ड कॉपी हो गया` : `Copied ID & password for ${f.name}`);
      setTimeout(() => setCopiedId((cur) => (cur === f.id ? null : cur)), 2000);
    } catch {
      onNotify(hi ? 'कॉपी नहीं हो सका' : 'Could not copy to clipboard');
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockingVault(true);
    try {
      const res = await fetch('/api/admin/unlock-vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: vaultPassInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Incorrect password');
        return;
      }
      setVaultPassInput('');
      onNotify(hi ? 'क्रेडेंशियल वॉल्ट अनलॉक हो गया' : 'Credential vault unlocked');
      fetchOverview();
    } finally {
      setUnlockingVault(false);
    }
  };

  const handleResetFarmerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFarmer) return;
    try {
      const res = await fetch(`/api/admin/farmers/${encodeURIComponent(editingFarmer.id)}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: newFarmerPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not update password');
        return;
      }
      onNotify(
        hi
          ? `${editingFarmer.name} का पासवर्ड अपडेट हो गया`
          : `Password updated for ${editingFarmer.name}`,
      );
      setEditingFarmer(null);
      setNewFarmerPass('');
      fetchOverview();
    } catch {
      onNotify('Network error updating password');
    }
  };

  const handleRevokeSession = async (f: FarmerRecord) => {
    const res = await fetch(`/api/admin/farmers/${encodeURIComponent(f.id)}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onNotify(hi ? `${f.name} को लॉगआउट कर दिया गया` : `Signed out ${f.name}`);
      fetchOverview();
    }
  };

  const handleDeleteFarmer = async (f: FarmerRecord) => {
    const res = await fetch(`/api/admin/farmers/${encodeURIComponent(f.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onNotify(hi ? `${f.name} का खाता हटा दिया गया` : `Removed ${f.name}`);
      fetchOverview();
    }
  };

  const handleAddFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingFarmer(true);
    try {
      const res = await fetch('/api/admin/farmers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: addName.trim(),
          phone: addPhone.trim(),
          email: addEmail.trim(),
          role: addRole,
          batchOrLocation: addBatch.trim(),
          password: addPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not add farmer');
        return;
      }
      setAddName('');
      setAddPhone('');
      setAddEmail('');
      setAddBatch('');
      setAddPassword('');
      onNotify(hi ? 'नया किसान जोड़ा गया' : 'Farmer account created and vaulted');
      setSubTab('directory');
      fetchOverview();
    } finally {
      setAddingFarmer(false);
    }
  };

  const handleUpdateAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingAdmin(true);
    try {
      const res = await fetch('/api/admin/update-credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: currentAdminPass,
          newAdminId: nextAdminId.trim(),
          newPassword: nextAdminPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not update personal Admin credentials');
        return;
      }
      setCurrentAdminPass('');
      setNextAdminPass('');
      onNotify(hi ? 'निजी एडमिन आईडी और पासवर्ड अपडेट हो गए' : 'Personal Admin credentials updated');
      fetchOverview();
    } finally {
      setUpdatingAdmin(false);
    }
  };

  const downloadCsv = () => {
    if (!overview) return;
    const escCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const headers = [
      'Farmer ID',
      'Full Name',
      'Role',
      'Village / City',
      'Mobile',
      'Login ID (Email)',
      'Password',
      'Status',
      'Sign-In Count',
      'Last Sign-In',
      'Registered At',
    ];
    const rows = filteredFarmers.map((f) =>
      [
        f.id,
        f.name,
        f.role,
        f.batchOrLocation || '-',
        f.phone,
        f.email,
        f.password ?? 'Not vaulted yet',
        f.isOnline ? 'Signed In' : 'Signed Out',
        String(f.loginCount),
        f.lastLoginAt ? new Date(f.lastLoginAt).toLocaleString('en-IN') : 'Never',
        new Date(f.createdAt).toLocaleString('en-IN'),
      ]
        .map(escCsv)
        .join(','),
    );
    const csv = [headers.map(escCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kisan-saathi-farmers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatTime = (iso: string | null) => {
    if (!iso) return hi ? 'कभी नहीं' : 'Never';
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading && !overview) {
    return (
      <div className="glass" style={{ padding: '40px', textAlign: 'center' }}>
        <div className="mut">{hi ? 'एडमिन पोर्टल लोड हो रहा है...' : 'Loading Admin Portal...'}</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Header Banner */}
      <div className="glass" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <span className="chip">
            <span className="dot" />
            <span>{hi ? 'केवल एडमिन के लिए · निजी पोर्टल' : 'Private Administrator Console'}</span>
          </span>
          <h2 style={{ fontSize: '26px', marginTop: '10px' }}>
            {hi ? 'किसान लॉगिन एवं आईडी-पासवर्ड डैशबोर्ड' : 'Farmer Directory & Login Credentials'}
          </h2>
          <div className="mut" style={{ marginTop: '4px' }}>
            {hi
              ? 'सभी साइन-इन और साइन-अप किए गए किसानों की पूरी जानकारी, सक्रिय लॉगिन और आईडी-पासवर्ड यहाँ सुरक्षित हैं।'
              : 'Track every farmer sign-in, inspect account details, and manage farmer IDs & passwords.'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn ghost sm" onClick={fetchOverview}>
            <RefreshCw size={14} />
            <span>{hi ? 'रीफ्रेश' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={downloadCsv}
            disabled={!overview || filteredFarmers.length === 0}
          >
            <Download size={14} />
            <span>{hi ? 'CSV डाउनलोड' : 'Download CSV'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      {/* Vault Unlock Notice if server restarted */}
      {overview && !overview.vaultUnlocked && (
        <form
          onSubmit={handleUnlockVault}
          className="glass"
          style={{ padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderColor: 'var(--amb)' }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--amb)' }}>
              <Lock size={15} />
              <span>{hi ? 'पासवर्ड वॉल्ट अनलॉक करें' : 'Unlock Farmer Credential Vault'}</span>
            </div>
            <div className="mut">
              {hi
                ? 'किसानों के पासवर्ड देखने के लिए अपना निजी एडमिन पासवर्ड दर्ज करें।'
                : 'Re-enter your personal Admin password to decrypt farmer passwords in this session.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              className="inp"
              type="password"
              required
              value={vaultPassInput}
              onChange={(e) => setVaultPassInput(e.target.value)}
              placeholder={hi ? 'एडमिन पासवर्ड' : 'Admin password'}
              style={{ width: '190px', padding: '9px 12px', fontSize: '13px' }}
            />
            <button type="submit" className="btn amber sm" disabled={unlockingVault}>
              {unlockingVault ? '...' : (hi ? 'अनलॉक' : 'Unlock')}
            </button>
          </div>
        </form>
      )}

      {/* 3 Floating KPI Cards */}
      {overview && (
        <div className="three">
          <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
            <div className="ic" style={{ color: 'var(--acc)' }}>
              <Users size={20} />
            </div>
            <div>
              <div className="lbl" style={{ margin: 0 }}>{hi ? 'कुल पंजीकृत किसान' : 'Registered Accounts'}</div>
              <b className="d tabular-nums" style={{ fontSize: '24px' }}>{overview.stats.totalRegistered}</b>
            </div>
          </div>

          <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
            <div className="ic" style={{ color: 'var(--acc)' }}>
              <UserCheck size={20} />
            </div>
            <div>
              <div className="lbl" style={{ margin: 0 }}>{hi ? 'अभी लॉगिन (ऑनलाइन)' : 'Currently Signed In'}</div>
              <b className="d tabular-nums" style={{ fontSize: '24px', color: 'var(--acc)' }}>
                {overview.stats.currentlyLoggedIn}
              </b>
            </div>
          </div>

          <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
            <div className="ic" style={{ color: 'var(--amb)' }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="lbl" style={{ margin: 0 }}>{hi ? 'कुल साइन-इन सत्र' : 'Total Sign-Ins'}</div>
              <b className="d tabular-nums" style={{ fontSize: '24px', color: 'var(--amb)' }}>
                {overview.stats.totalSignIns}
              </b>
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation pills */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`gp ${subTab === 'directory' ? 'on' : ''}`}
            onClick={() => setSubTab('directory')}
          >
            {hi ? 'किसान विवरण व आईडी-पासवर्ड' : 'Farmer Credentials'}
          </button>
          <button
            type="button"
            className={`gp ${subTab === 'activity' ? 'on' : ''}`}
            onClick={() => setSubTab('activity')}
          >
            {hi ? 'साइन-इन गतिविधि लॉग' : 'Sign-In Activity Log'}
          </button>
          <button
            type="button"
            className={`gp ${subTab === 'manage' ? 'on' : ''}`}
            onClick={() => setSubTab('manage')}
          >
            {hi ? 'नया किसान / एडमिन सेटिंग्स' : 'Add Farmer & Admin Security'}
          </button>
        </div>

        {subTab === 'directory' && (
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => setRevealAll((v) => !v)}
          >
            {revealAll ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>{revealAll ? (hi ? 'सभी पासवर्ड छिपाएँ' : 'Hide All Passwords') : (hi ? 'सभी पासवर्ड दिखाएँ' : 'Reveal All Passwords')}</span>
          </button>
        )}
      </div>

      {/* DIRECTORY TAB */}
      {subTab === 'directory' && overview && (
        <div className="glass" style={{ padding: '22px', display: 'grid', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', opacity: 0.6 }} />
              <input
                className="inp"
                style={{ paddingLeft: '38px' }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={hi ? 'नाम, ईमेल आईडी, मोबाइल या गाँव खोजें...' : 'Search by name, login ID, phone, or village...'}
              />
            </div>

            <select
              className="inp"
              style={{ width: 'auto' }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="All">{hi ? 'सभी भूमिकाएँ' : 'All Roles'}</option>
              <option value="Farmer">Farmer</option>
              <option value="Buyer">Buyer</option>
              <option value="Logistics Partner">Logistics Partner</option>
            </select>

            <select
              className="inp"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'online' | 'offline')}
            >
              <option value="all">{hi ? 'सभी स्थिति' : 'All Statuses'}</option>
              <option value="online">{hi ? 'सक्रिय (Signed In)' : 'Signed In Now'}</option>
              <option value="offline">{hi ? 'लॉगआउट (Offline)' : 'Signed Out'}</option>
            </select>
          </div>

          {filteredFarmers.length === 0 ? (
            <div className="empty" style={{ padding: '36px 16px' }}>
              <h3>
                {overview.farmers.length === 0
                  ? (hi ? 'अभी तक कोई किसान पंजीकृत नहीं है' : 'No farmers signed up yet')
                  : (hi ? 'कोई मेल खाने वाला रिकॉर्ड नहीं मिला' : 'No matching records')}
              </h3>
              <p className="mut" style={{ margin: '8px 0 16px' }}>
                {overview.farmers.length === 0
                  ? (hi
                      ? 'जैसे ही किसान साइन अप या साइन इन करेंगे, उनका पूरा विवरण और आईडी-पासवर्ड यहाँ दिखाई देगा।'
                      : 'As soon as farmers sign up or sign in, their details, login IDs, and passwords appear here.')
                  : (hi ? 'खोज या फ़िल्टर बदलें।' : 'Adjust your search or filter.')}
              </p>
              {overview.farmers.length === 0 && (
                <button type="button" className="btn sm" onClick={() => setSubTab('manage')}>
                  + {hi ? 'पहला किसान जोड़ें' : 'Add First Farmer'}
                </button>
              )}
            </div>
          ) : (
            <div className="ks-table-wrap">
              <table className="ks-table">
                <thead>
                  <tr>
                    <th>{hi ? 'किसान / विवरण' : 'Farmer & Details'}</th>
                    <th>{hi ? 'मोबाइल' : 'Phone'}</th>
                    <th>{hi ? 'लॉगिन आईडी' : 'Login ID'}</th>
                    <th>{hi ? 'पासवर्ड' : 'Password'}</th>
                    <th>{hi ? 'स्थिति' : 'Session'}</th>
                    <th style={{ textAlign: 'right' }}>{hi ? 'लॉगिन' : 'Logins'}</th>
                    <th>{hi ? 'अंतिम साइन-इन' : 'Last Sign-In'}</th>
                    <th style={{ textAlign: 'right' }}>{hi ? 'कार्रवाई' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFarmers.map((f) => {
                    const isShown = revealAll || Boolean(revealedIds[f.id]);
                    return (
                      <tr key={f.id}>
                        <td>
                          <b>{f.name}</b>
                          <div className="mut tabular-nums">
                            {f.id} · {f.role}
                            {f.batchOrLocation ? ` · ${f.batchOrLocation}` : ''}
                          </div>
                        </td>
                        <td className="font-mono tabular-nums" style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                          {f.phone}
                        </td>
                        <td className="font-mono" style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                          {f.email}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {f.password ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                className="font-mono"
                                style={{
                                  padding: '4px 8px',
                                  borderRadius: '8px',
                                  background: 'var(--in)',
                                  border: '1px solid var(--gb)',
                                  fontSize: '12px',
                                  minWidth: '88px',
                                  display: 'inline-block',
                                }}
                              >
                                {isShown ? f.password : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleRevealRow(f.id)}
                                title={isShown ? 'Hide' : 'Show'}
                                style={{ padding: '4px' }}
                              >
                                {isShown ? <EyeOff size={15} /> : <Eye size={15} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyCredentials(f)}
                                title={hi ? 'आईडी व पासवर्ड कॉपी करें' : 'Copy ID & Password'}
                                style={{ padding: '4px' }}
                              >
                                {copiedId === f.id ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFarmer(f);
                                setNewFarmerPass('');
                              }}
                              style={{ fontSize: '12px', fontWeight: 700, color: 'var(--amb)' }}
                            >
                              {f.vaultStatus === 'locked'
                                ? (hi ? 'वॉल्ट लॉक है' : 'Vault locked')
                                : (hi ? 'पासवर्ड सेट करें' : 'Set / sync password')}
                            </button>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span className={`badge ${f.isOnline ? 'grn' : ''}`}>
                            {f.isOnline ? (hi ? 'ऑनलाइन' : 'Signed In') : (hi ? 'लॉगआउट' : 'Signed Out')}
                          </span>
                        </td>
                        <td className="font-mono tabular-nums" style={{ textAlign: 'right' }}>
                          {f.loginCount}
                        </td>
                        <td className="mut tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                          {formatTime(f.lastLoginAt)}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn sm ghost"
                              onClick={() => {
                                setEditingFarmer(f);
                                setNewFarmerPass('');
                              }}
                              title={hi ? 'पासवर्ड बदलें' : 'Reset password'}
                            >
                              <KeyRound size={13} />
                            </button>
                            {f.isOnline && (
                              <button
                                type="button"
                                className="btn sm ghost"
                                onClick={() => handleRevokeSession(f)}
                                title={hi ? 'लॉगआउट करें' : 'Force sign out'}
                              >
                                <LogOut size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn sm danger"
                              onClick={() => handleDeleteFarmer(f)}
                              title={hi ? 'खाता हटाएँ' : 'Delete farmer'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ACTIVITY LOG TAB */}
      {subTab === 'activity' && overview && (
        <div className="glass" style={{ padding: '22px', display: 'grid', gap: '14px' }}>
          <h3 style={{ fontSize: '20px' }}>
            {hi ? 'हाल की साइन-इन और साइन-अप गतिविधियाँ' : 'Recent Sign-In & Sign-Up Activity'}
          </h3>
          {overview.loginLogs.length === 0 ? (
            <div className="mut" style={{ padding: '24px', textAlign: 'center' }}>
              {hi ? 'अभी कोई गतिविधि दर्ज नहीं है।' : 'No authentication activity recorded yet.'}
            </div>
          ) : (
            <div className="ks-table-wrap">
              <table className="ks-table">
                <thead>
                  <tr>
                    <th>{hi ? 'समय' : 'Timestamp'}</th>
                    <th>{hi ? 'घटना' : 'Event'}</th>
                    <th>{hi ? 'नाम / भूमिका' : 'User'}</th>
                    <th>{hi ? 'लॉगिन आईडी' : 'Login ID'}</th>
                    <th>{hi ? 'डिवाइस / आईपी' : 'Device & IP'}</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.loginLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="font-mono tabular-nums" style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                        {new Date(log.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            log.event === 'FAILED_LOGIN'
                              ? 'red'
                              : log.event === 'SIGN_OUT'
                              ? ''
                              : 'grn'
                          }`}
                        >
                          {log.event.replace('_', ' ')}
                        </span>
                      </td>
                      <td>
                        <b>{log.name}</b> <span className="mut">· {log.role}</span>
                      </td>
                      <td className="font-mono" style={{ fontSize: '12px' }}>
                        {log.email}
                      </td>
                      <td className="mut" style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.ip} · {log.userAgent}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MANAGE / ADMIN SECURITY TAB */}
      {subTab === 'manage' && overview && (
        <div className="split">
          <form className="glass" onSubmit={handleAddFarmer} style={{ padding: '24px', display: 'grid', gap: '14px' }}>
            <h3 style={{ fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UserPlus size={18} />
              <span>{hi ? 'नया किसान खाता जोड़ें' : 'Register New Farmer'}</span>
            </h3>
            <div className="two">
              <div>
                <label className="lbl">{hi ? 'पूरा नाम' : 'Full name'}</label>
                <input className="inp" required value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="Rameshwar Prasad" />
              </div>
              <div>
                <label className="lbl">{hi ? 'मोबाइल नंबर' : 'Mobile number'}</label>
                <input className="inp" required value={addPhone} onChange={(e) => setAddPhone(e.target.value)} placeholder="+91 98765 43210" />
              </div>
            </div>
            <div className="two">
              <div>
                <label className="lbl">{hi ? 'लॉगिन आईडी या ईमेल' : 'Login ID or Email'}</label>
                <input className="inp" type="text" required value={addEmail} onChange={(e) => setAddEmail(e.target.value)} placeholder="ramesh101 or ramesh@farmer.in" />
              </div>
              <div>
                <label className="lbl">{hi ? 'भूमिका' : 'Role'}</label>
                <select className="inp" value={addRole} onChange={(e) => setAddRole(e.target.value)}>
                  <option value="Farmer">Farmer</option>
                  <option value="Buyer">Buyer</option>
                  <option value="Logistics Partner">Logistics Partner</option>
                </select>
              </div>
            </div>
            <div className="two">
              <div>
                <label className="lbl">{hi ? 'गाँव / शहर' : 'Village / City'}</label>
                <input className="inp" value={addBatch} onChange={(e) => setAddBatch(e.target.value)} placeholder="Muzaffarpur" />
              </div>
              <div>
                <label className="lbl">{hi ? 'पासवर्ड' : 'Password'}</label>
                <input className="inp font-mono" required minLength={6} value={addPassword} onChange={(e) => setAddPassword(e.target.value)} placeholder="Min 6 chars" />
              </div>
            </div>
            <button type="submit" className="btn" disabled={addingFarmer}>
              <UserPlus size={16} />
              <span>{addingFarmer ? (hi ? 'सेव हो रहा है...' : 'Creating...') : (hi ? 'किसान खाता बनाएँ' : 'Create Farmer Account')}</span>
            </button>
          </form>

          <div className="glass" style={{ padding: '24px', display: 'grid', gap: '14px' }}>
            <h3 style={{ fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} color="var(--amb)" />
              <span>{hi ? 'निजी एडमिन आईडी व पासवर्ड' : 'Personal Admin Security'}</span>
            </h3>
            <div className="box" style={{ display: 'block' }}>
              <div className="row">
                <span>{hi ? 'वर्तमान एडमिन आईडी' : 'Current Admin ID'}</span>
                <b className="font-mono">{overview.adminId}</b>
              </div>
              <div className="row t">
                <span>{hi ? 'स्रोत' : 'Source'}</span>
                <b>{overview.adminSource === 'env' ? 'Environment Secrets' : 'Personal In-App Setup'}</b>
              </div>
            </div>

            {overview.adminSource === 'env' ? (
              <div className="mut" style={{ lineHeight: 1.6 }}>
                {hi
                  ? 'एडमिन आईडी और पासवर्ड Environment Secrets (ADMIN_ID / ADMIN_PASSWORD) से नियंत्रित हैं।'
                  : 'Admin ID and password are managed via environment secrets (ADMIN_ID / ADMIN_PASSWORD).'}
              </div>
            ) : (
              <form onSubmit={handleUpdateAdminCredentials} style={{ display: 'grid', gap: '12px' }}>
                <div>
                  <label className="lbl">{hi ? 'वर्तमान पासवर्ड' : 'Current password'}</label>
                  <input className="inp" type="password" required value={currentAdminPass} onChange={(e) => setCurrentAdminPass(e.target.value)} />
                </div>
                <div>
                  <label className="lbl">{hi ? 'नया निजी एडमिन आईडी' : 'New personal Admin ID'}</label>
                  <input className="inp" required minLength={3} value={nextAdminId} onChange={(e) => setNextAdminId(e.target.value)} />
                </div>
                <div>
                  <label className="lbl">{hi ? 'नया निजी पासवर्ड' : 'New personal password'}</label>
                  <input className="inp" type="password" required minLength={6} value={nextAdminPass} onChange={(e) => setNextAdminPass(e.target.value)} />
                </div>
                <button type="submit" className="btn amber" disabled={updatingAdmin}>
                  <span>{updatingAdmin ? (hi ? 'अपडेट हो रहा है...' : 'Updating...') : (hi ? 'निजी एडमिन क्रेडेंशियल बदलें' : 'Update Personal Credentials')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal for resetting farmer password */}
      {editingFarmer && (
        <div className="modal on" onClick={() => setEditingFarmer(null)}>
          <form
            className="mbox glass"
            style={{ maxWidth: '460px' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleResetFarmerPassword}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid var(--gb)' }}>
              <div>
                <h3 style={{ fontSize: '20px' }}>{hi ? 'किसान का पासवर्ड सेट करें' : 'Set Farmer Password'}</h3>
                <div className="mut">
                  {editingFarmer.name} · <span className="font-mono">{editingFarmer.email}</span>
                </div>
              </div>
              <button type="button" className="ic" onClick={() => setEditingFarmer(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div style={{ marginTop: '16px', display: 'grid', gap: '14px' }}>
              <div>
                <label className="lbl">{hi ? 'नया पासवर्ड (कम से कम 6 अक्षर)' : 'New password (min 6 chars)'}</label>
                <input
                  className="inp font-mono"
                  required
                  minLength={6}
                  autoFocus
                  value={newFarmerPass}
                  onChange={(e) => setNewFarmerPass(e.target.value)}
                  placeholder="Enter new password"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn ghost sm" onClick={() => setEditingFarmer(null)}>
                  {hi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button type="submit" className="btn sm">
                  {hi ? 'पासवर्ड सेव करें' : 'Save Password'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
