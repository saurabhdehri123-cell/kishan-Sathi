import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgePercent,
  Ban,
  Calculator,
  Camera,
  Check,
  Droplets,
  Eye,
  FlaskConical,
  IndianRupee,
  LayoutGrid,
  Leaf,
  MapPin,
  Mic,
  PiggyBank,
  PlusCircle,
  Receipt,
  Recycle,
  RotateCcw,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  SunMoon,
  Tractor,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import type { AuthUser, HarvestLot, Lang, LedgerEntry } from '../types';
import { AdminPortalView } from './AdminPortalView';

interface KisanWorkspaceProps {
  token: string;
  user: AuthUser;
  lang: Lang;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

type WorkspaceTab = 'marketplace' | 'farmer' | 'ledger' | 'tools' | 'admin';

interface TickerItem {
  e: string;
  n: string;
  b: number;
  p: number;
  d: number;
}

const DEF_LOTS: HarvestLot[] = [
  { id: 'LOT-101', crop: 'Shahi Litchi (GI Tagged)', farmer: 'Rameshwar Prasad', origin: 'Muzaffarpur', category: 'Fruits', grade: 'Export Grade', stock: 600, price: 85, emoji: '🍒' },
  { id: 'LOT-102', crop: 'Katarni Aromatic Rice', farmer: 'Suresh Yadav FPO', origin: 'Bhagalpur', category: 'Grains', grade: 'Grade A', stock: 2400, price: 58, emoji: '🌾' },
  { id: 'LOT-103', crop: 'Organic Red Onions', farmer: 'Anil Deshmukh', origin: 'Nashik', category: 'Vegetables', grade: 'Organic', stock: 1800, price: 24, emoji: '🧅' },
  { id: 'LOT-104', crop: 'Alphonso Hapus Mangoes', farmer: 'Pravin Patil', origin: 'Ratnagiri', category: 'Fruits', grade: 'Export Grade', stock: 450, price: 145, emoji: '🥭' },
  { id: 'LOT-105', crop: 'Sona Masoori Steam Rice', farmer: 'Maheshwari Krishi Samiti', origin: 'Patna', category: 'Grains', grade: 'Grade A', stock: 3000, price: 42, emoji: '🍚' },
  { id: 'LOT-106', crop: 'Organic Nagpur Oranges', farmer: 'Devendra Raut', origin: 'Nagpur', category: 'Fruits', grade: 'Organic', stock: 950, price: 48, emoji: '🍊' },
];

const DEF_LEDGER: LedgerEntry[] = [
  {
    txnId: 'KS-749201',
    timestamp: 'Today, 11:20 AM',
    crop: 'Shahi Litchi (GI Tagged)',
    farmer: 'Rameshwar Prasad',
    route: 'Muzaffarpur → Patna (75 km)',
    qty: 120,
    farmerPayout: 10200,
    logisticsCost: 485,
    platformFee: 153,
    totalPaid: 10838,
    savedVsMandi: 3646,
    stage: 3,
  },
];

const DIST: Record<string, Record<string, number>> = {
  Muzaffarpur: { Patna: 75, Kolkata: 630, Delhi: 1040, Mumbai: 1760, Bengaluru: 2090 },
  Patna: { Patna: 25, Kolkata: 580, Delhi: 1060, Mumbai: 1730, Bengaluru: 2040 },
  Bhagalpur: { Patna: 240, Kolkata: 420, Delhi: 1280, Mumbai: 1940, Bengaluru: 2110 },
  Nashik: { Patna: 1540, Kolkata: 1740, Delhi: 1220, Mumbai: 168, Bengaluru: 1020 },
  Ratnagiri: { Patna: 1890, Kolkata: 1980, Delhi: 1680, Mumbai: 330, Bengaluru: 740 },
  Nagpur: { Patna: 990, Kolkata: 1120, Delhi: 1060, Mumbai: 820, Bengaluru: 1090 },
  Indore: { Patna: 1180, Kolkata: 1590, Delhi: 810, Mumbai: 585, Bengaluru: 1340 },
};

const CAT_EMOJI: Record<string, string> = {
  Fruits: '🥭',
  Grains: '🌾',
  Vegetables: '🥬',
  'Cash Crops': '🌿',
};

const HI_MAP: Record<string, string> = {
  'आम': 'mango',
  'लीची': 'litchi',
  'चावल': 'rice',
  'प्याज': 'onion',
  'संतरा': 'orange',
  'पटना': 'patna',
  'नासिक': 'nashik',
  'मुजफ्फरपुर': 'muzaffarpur',
  'भागलपुर': 'bhagalpur',
};

const BASE_TICKERS: TickerItem[] = [
  ['🍒', 'Litchi', 92],
  ['🌾', 'Rice', 55],
  ['🧅', 'Onion', 23],
  ['🥭', 'Mango', 140],
  ['🍊', 'Orange', 47],
  ['🍅', 'Tomato', 21],
  ['🥔', 'Potato', 17],
  ['🌽', 'Maize', 24],
].map((x) => ({ e: x[0] as string, n: x[1] as string, b: x[2] as number, p: x[2] as number, d: 0 }));

const STAGES: [string, string][] = [
  ['Escrow locked', 'एस्क्रो लॉक'],
  ['Picked up', 'माल उठाया'],
  ['In transit', 'रास्ते में'],
  ['Delivered · paid', 'डिलीवर · भुगतान'],
];

interface CropAiResult {
  isFarmingRelated: boolean;
  detectedSubject: string;
  category: string;
  issueTitle: string;
  severity: string;
  confidence: number;
  issueSummary: string;
  whatToDo: string[];
  organicTreatment: string;
  chemicalTreatment: string;
  preventionTips: string;
}

const BUYERS = [
  { n: 'GreenGas Bio-CNG Plant', types: ['Paddy straw', 'Wheat straw', 'Cotton stalk', 'Vegetable waste'], rate: 1300, km: 28 },
  { n: 'Biomass Pellet Plant', types: ['Paddy straw', 'Rice husk', 'Cotton stalk'], rate: 1600, km: 46 },
  { n: 'Saathi Compost FPO', types: ['Paddy straw', 'Wheat straw', 'Rice husk', 'Cotton stalk', 'Vegetable waste'], rate: 800, km: 12 },
  { n: 'Paper and Board Mill', types: ['Wheat straw', 'Rice husk'], rate: 2000, km: 85 },
];

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

export const KisanWorkspace: React.FC<KisanWorkspaceProps> = ({
  token,
  user,
  lang,
  onToggleLang,
  onToggleTheme,
  onLogout,
  onNotify,
}) => {
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);

  const [tab, setTab] = useState<WorkspaceTab>(user.isAdmin ? 'admin' : 'marketplace');
  const pillRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Slide navigation pill smoothly whenever tab or language changes
  useEffect(() => {
    const updatePill = () => {
      const btn = tabRefs.current[tab];
      const pill = pillRef.current;
      if (btn && pill) {
        pill.style.width = `${btn.offsetWidth}px`;
        pill.style.transform = `translateX(${btn.offsetLeft}px)`;
      }
    };
    requestAnimationFrame(updatePill);
    window.addEventListener('resize', updatePill);
    document.fonts?.ready?.then(updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [tab, lang, user.isAdmin]);

  // Marketplace & Ledger state
  const [lots, setLots] = useState<HarvestLot[]>(() => {
    try {
      const saved = localStorage.getItem('kisansaathi_listings_v2');
      return saved ? (JSON.parse(saved) as HarvestLot[]) : DEF_LOTS;
    } catch {
      return DEF_LOTS;
    }
  });
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem('kisansaathi_ledger_v2');
      return saved ? (JSON.parse(saved) as LedgerEntry[]) : DEF_LEDGER;
    } catch {
      return DEF_LEDGER;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('kisansaathi_listings_v2', JSON.stringify(lots));
      localStorage.setItem('kisansaathi_ledger_v2', JSON.stringify(ledger));
    } catch {
      // ignore
    }
  }, [lots, ledger]);

  // Live ticker rates updating every 3s
  const [tickers, setTickers] = useState<TickerItem[]>(BASE_TICKERS);
  useEffect(() => {
    const id = setInterval(() => {
      setTickers((prev) =>
        prev.map((x) => {
          const p = Math.max(5, +(x.p * (1 + (Math.random() - 0.5) * 0.03)).toFixed(1));
          const d = ((p - x.b) / x.b) * 100;
          return { ...x, p, d };
        }),
      );
    }, 3000);
    return () => clearInterval(id);
  }, []);

  // Auto-advance active ledger stages every 7s
  useEffect(() => {
    const id = setInterval(() => {
      setLedger((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.stage !== undefined && t.stage < 3) {
            changed = true;
            const ns = t.stage + 1;
            if (ns === 3) {
              onNotify(tr('Delivered. Farmer paid ', 'डिलीवर हुआ। किसान को भुगतान ') + inr(t.farmerPayout));
            }
            return { ...t, stage: ns };
          }
          return t;
        });
        return changed ? next : prev;
      });
    }, 7000);
    return () => clearInterval(id);
  }, [onNotify, hi]);

  // Marketplace filters & voice search
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [sortBy, setSortBy] = useState<'new' | 'lo' | 'hi' | 'stock'>('new');
  const [gradeFilter, setGradeFilter] = useState<'All' | 'Grade A' | 'Export Grade' | 'Organic'>('All');

  const startVoiceSearch = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void; onend: () => void; onerror: () => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void; onend: () => void; onerror: () => void; start: () => void };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      onNotify(tr('Voice search is not supported in this browser', 'इस ब्राउज़र में वॉइस सर्च उपलब्ध नहीं है'));
      return;
    }
    const r = new Rec();
    r.lang = hi ? 'hi-IN' : 'en-IN';
    setListening(true);
    r.onresult = (e) => setQuery(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => {
      setListening(false);
      onNotify(tr('Could not hear you. Try again.', 'सुनाई नहीं दिया। फिर से बोलें।'));
    };
    try {
      r.start();
    } catch {
      setListening(false);
    }
  };

  const filteredLots = useMemo(() => {
    let q = query.trim().toLowerCase();
    for (const k of Object.keys(HI_MAP)) {
      q = q.split(k).join(HI_MAP[k]);
    }
    const list = lots.filter(
      (i) =>
        (gradeFilter === 'All' || i.grade === gradeFilter) &&
        (!q || [i.crop, i.farmer, i.origin, i.category].some((v) => v.toLowerCase().includes(q))),
    );
    if (sortBy === 'lo') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'hi') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'stock') return [...list].sort((a, b) => b.stock - a.stock);
    return [...list].reverse();
  }, [lots, query, sortBy, gradeFilter]);

  // Order Modal & UPI Demo Payment Window
  const [orderLot, setOrderLot] = useState<HarvestLot | null>(null);
  const [orderQty, setOrderQty] = useState(100);
  const [orderDest, setOrderDest] = useState('Patna');
  const [payStage, setPayStage] = useState<'quote' | 'qr' | 'verifying' | 'done'>('quote');
  const [utrInput, setUtrInput] = useState('');
  const [utrError, setUtrError] = useState('');
  const [doneTxn, setDoneTxn] = useState<LedgerEntry | null>(null);
  const [orderRef, setOrderRef] = useState('');

  const quote = useMemo(() => {
    if (!orderLot) return null;
    const km = DIST[orderLot.origin]?.[orderDest] ?? 450;
    const fp = orderQty * orderLot.price;
    const lg = Math.round(150 + km * orderQty * 0.0372);
    const pf = Math.round(fp * 0.015);
    const tot = fp + lg + pf;
    const mandi = fp * 1.42;
    const saved = Math.max(0, Math.round(mandi - tot));
    const hrs = Math.round(km / 42 + 3);
    const eta = 'ETA ~' + (hrs < 48 ? `${hrs} hrs` : `${Math.ceil(hrs / 24)} days`) + ` · ${km} km` + (orderLot.category === 'Fruits' ? ' · cold-chain' : '');
    return { km, fp, lg, pf, tot, mandi, saved, eta };
  }, [orderLot, orderQty, orderDest]);

  const openOrderModal = (lot: HarvestLot) => {
    if (lot.stock <= 0) return;
    setOrderLot(lot);
    setOrderQty(Math.min(100, lot.stock));
    setPayStage('quote');
    setUtrInput('');
    setUtrError('');
    setDoneTxn(null);
  };

  const startDemoPayment = () => {
    setOrderRef('ORD-' + Date.now().toString(36).toUpperCase());
    setPayStage('qr');
  };

  const completeDemoPayment = () => {
    if (!orderLot || !quote) return;
    const u = utrInput.trim();
    if (u && !/^\d{12}$/.test(u)) {
      setUtrError(tr('Transaction ID must be exactly 12 digits.', 'ट्रांज़ैक्शन ID ठीक 12 अंकों की होनी चाहिए।'));
      return;
    }
    setUtrError('');
    setPayStage('verifying');
    setTimeout(() => {
      const txn: LedgerEntry = {
        txnId: 'KS-' + Math.floor(100000 + Math.random() * 900000),
        timestamp: 'Today, ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        crop: orderLot.crop,
        farmer: orderLot.farmer,
        route: `${orderLot.origin} → ${orderDest} (${quote.km} km)`,
        qty: orderQty,
        farmerPayout: quote.fp,
        logisticsCost: quote.lg,
        platformFee: quote.pf,
        totalPaid: quote.tot,
        savedVsMandi: quote.saved,
        stage: 0,
      };
      setLots((prev) =>
        prev.map((l) => (l.id === orderLot.id ? { ...l, stock: Math.max(0, l.stock - orderQty) } : l)),
      );
      setLedger((prev) => [txn, ...prev]);
      setDoneTxn(txn);
      setPayStage('done');
    }, 1500);
  };

  // Farmer listing form + AI Saathi price advisor
  const [fCrop, setFCrop] = useState('');
  const [fFarmer, setFFarmer] = useState(user.name || '');
  const [fOrigin, setFOrigin] = useState('Muzaffarpur');
  const [fCat, setFCat] = useState<HarvestLot['category']>('Fruits');
  const [fGrade, setFGrade] = useState<HarvestLot['grade']>('Grade A');
  const [fStock, setFStock] = useState('500');
  const [fPrice, setFPrice] = useState('85');

  const aiAdvisor = useMemo(() => {
    const c = fCrop.trim().toLowerCase();
    if (c.length < 3) return null;
    const basePairs: [string, number][] = [
      ['litchi', 85], ['rice', 52], ['onion', 22], ['mango', 130], ['orange', 45],
      ['tomato', 20], ['potato', 17], ['wheat', 28], ['maize', 24], ['banana', 30], ['dal', 80],
    ];
    const hit = basePairs.find(([k]) => c.includes(k));
    const cb: Record<string, number> = { Fruits: 70, Grains: 40, Vegetables: 25, 'Cash Crops': 60 };
    const gm: Record<string, number> = { 'Grade A': 1, 'Export Grade': 1.18, Organic: 1.12 };
    let h = 0;
    for (const ch of c) h = (h * 31 + ch.charCodeAt(0)) % 97;
    const demand = 45 + (h % 50);
    const fair = Math.round((hit ? hit[1] : cb[fCat]) * gm[fGrade] * (1 + (demand - 70) / 400));
    const p = Number(fPrice) || 0;
    const ratio = p / fair;
    const days = Math.min(14, Math.max(1, Math.round(2 + (ratio - 1) * 20 + (100 - demand) / 20)));
    const note = !p
      ? tr('Fair price from grade, season and demand', 'ग्रेड, मौसम और माँग के आधार पर उचित भाव')
      : ratio < 0.92
      ? tr('Below fair price. You may be leaving money on the table.', 'उचित भाव से कम। आप कम कमा रहे हैं।')
      : ratio <= 1.08
      ? tr(`Fair price. Likely to sell in about ${days} days.`, `उचित भाव। लगभग ${days} दिन में बिकने की संभावना।`)
      : tr(`Above market. May take about ${days} days to sell.`, `बाज़ार से ऊपर। बिकने में लगभग ${days} दिन लग सकते हैं।`);
    return { fair, demand, note };
  }, [fCrop, fCat, fGrade, fPrice, hi]);

  const handleAddLot = (e: React.FormEvent) => {
    e.preventDefault();
    const stock = Math.max(20, Number(fStock) || 0);
    const price = Math.max(5, Number(fPrice) || 0);
    const nextNum = lots.reduce((m, x) => Math.max(m, parseInt(x.id.replace(/\D/g, ''), 10) || 0), 100) + 1;
    setLots((prev) => [
      ...prev,
      {
        id: `LOT-${nextNum}`,
        crop: fCrop.trim(),
        farmer: fFarmer.trim(),
        origin: fOrigin,
        category: fCat,
        grade: fGrade,
        stock,
        price,
        emoji: CAT_EMOJI[fCat] || '🌱',
      },
    ]);
    setFCrop('');
    onNotify(tr('Harvest published to the live marketplace', 'फसल लाइव बाज़ार में प्रकाशित हो गई'));
  };

  // Kisan Saathi floating assistant
  const [saOpen, setSaOpen] = useState(false);
  const [saText, setSaText] = useState('');
  const typeOut = (msg: string) => {
    let idx = 0;
    setSaText('');
    const t = setInterval(() => {
      idx++;
      setSaText(msg.slice(0, idx));
      if (idx >= msg.length) clearInterval(t);
    }, 16);
  };
  const askSaathi = (kind: 'c' | 's' | 'n' | 'm') => {
    const avail = lots.filter((x) => x.stock > 0);
    if (kind === 'm') {
      const top = [...tickers].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      typeOut(
        tr(
          `${top.n} is moving most: ${top.d >= 0 ? 'up' : 'down'} ${Math.abs(top.d).toFixed(1)}% to ₹${top.p}/kg.`,
          `${top.n} का भाव सबसे ज़्यादा ${top.d >= 0 ? 'बढ़ा' : 'घटा'}: ${Math.abs(top.d).toFixed(1)}%, अब ₹${top.p}/किग्रा।`,
        ),
      );
      return;
    }
    if (!avail.length) {
      typeOut(tr('No lots in stock right now.', 'अभी कोई लॉट स्टॉक में नहीं है।'));
      return;
    }
    const chosen =
      kind === 'c'
        ? [...avail].sort((a, b) => a.price - b.price)[0]
        : kind === 's'
        ? [...avail].sort((a, b) => b.stock - a.stock)[0]
        : [...avail].sort((a, b) => (DIST[a.origin]?.Patna ?? 999) - (DIST[b.origin]?.Patna ?? 999))[0];
    typeOut(
      `${chosen.emoji} ${chosen.crop}: ₹${chosen.price}/kg, ${chosen.stock.toLocaleString('en-IN')} kg, ${chosen.farmer} (${chosen.origin}, ${DIST[chosen.origin]?.Patna ?? 100} km ${tr('from Patna', 'पटना से')}).`,
    );
  };

  // Smart Farm 6 modules modal
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [leafPreview, setLeafPreview] = useState<string | null>(null);
  const [leafMime, setLeafMime] = useState<string>('image/jpeg');
  const [leafNotes, setLeafNotes] = useState<string>('');
  const [leafScanning, setLeafScanning] = useState(false);
  const [leafError, setLeafError] = useState<string>('');
  const [leafResult, setLeafResult] = useState<CropAiResult | null>(null);

  const [irrSoil, setIrrSoil] = useState<'Sandy' | 'Loam' | 'Clay'>('Loam');
  const [irrCrop, setIrrCrop] = useState('Wheat');
  const [irrStage, setIrrStage] = useState('Vegetative');
  const [irrWeather, setIrrWeather] = useState('Normal');
  const [irrArea, setIrrArea] = useState('1');

  const [priceCrop, setPriceCrop] = useState('Litchi');

  const [fertCrop, setFertCrop] = useState('Wheat');
  const [fertN, setFertN] = useState('250');
  const [fertP, setFertP] = useState('12');
  const [fertK, setFertK] = useState('150');

  const [wasteType, setWasteType] = useState('Paddy straw');
  const [wasteQty, setWasteQty] = useState('10');

  const compressToDataUrl = (file: File): Promise<{ dataUrl: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const img = new Image();
        img.onload = () => {
          const maxDim = 1024;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: rawUrl, mimeType: file.type || 'image/jpeg' });
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), mimeType: 'image/jpeg' });
        };
        img.onerror = () => resolve({ dataUrl: rawUrl, mimeType: file.type || 'image/jpeg' });
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });

  const buildSampleLeafDataUrl = (): { dataUrl: string; mimeType: string } => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#e7efe4';
      ctx.fillRect(0, 0, 640, 480);
      // Leaf shape
      ctx.save();
      ctx.translate(320, 240);
      ctx.rotate(-0.22);
      const grad = ctx.createLinearGradient(-180, -100, 180, 100);
      grad.addColorStop(0, '#166534');
      grad.addColorStop(0.55, '#22c55e');
      grad.addColorStop(1, '#15803d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-210, 0);
      ctx.quadraticCurveTo(-40, -155, 210, 0);
      ctx.quadraticCurveTo(-40, 155, -210, 0);
      ctx.fill();
      // Midrib & veins
      ctx.strokeStyle = 'rgba(220,252,231,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-205, 0);
      ctx.lineTo(195, 0);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let x = -130; x <= 120; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 36, -64);
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 36, 64);
        ctx.stroke();
      }
      // Blight lesions with yellow halo
      const spots = [
        { x: -60, y: -38, r: 28 },
        { x: 45, y: 32, r: 34 },
        { x: 110, y: -22, r: 24 },
        { x: -120, y: 26, r: 20 },
      ];
      for (const s of spots) {
        ctx.fillStyle = 'rgba(234,179,8,0.68)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r + 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6b3410';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    return { dataUrl: canvas.toDataURL('image/png'), mimeType: 'image/png' };
  };

  const analyzeImageWithAi = async (dataUrl: string, mimeType: string, customNotes?: string) => {
    setLeafError('');
    setLeafResult(null);
    setLeafScanning(true);
    try {
      const res = await fetch('/api/ai/crop-detect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          lang,
          notes: (customNotes ?? leafNotes).trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLeafError(data.error || tr('AI analysis failed. Please try again.', 'AI जाँच असफल रही। कृपया फिर प्रयास करें।'));
        return;
      }
      setLeafResult(data as CropAiResult);
    } catch {
      setLeafError(tr('Could not reach AI analysis server.', 'AI सर्वर से संपर्क नहीं हो सका।'));
    } finally {
      setLeafScanning(false);
    }
  };

  const runLeafScan = async (file: File | null) => {
    setLeafResult(null);
    setLeafError('');
    if (file) {
      try {
        const { dataUrl, mimeType } = await compressToDataUrl(file);
        setLeafPreview(dataUrl);
        setLeafMime(mimeType);
        await analyzeImageWithAi(dataUrl, mimeType);
      } catch {
        setLeafError(tr('Could not read the selected image.', 'चुनी गई फोटो पढ़ी नहीं जा सकी।'));
      }
    } else {
      const { dataUrl, mimeType } = buildSampleLeafDataUrl();
      setLeafPreview(dataUrl);
      setLeafMime(mimeType);
      await analyzeImageWithAi(dataUrl, mimeType);
    }
  };

  const resetDemo = () => {
    setLots(DEF_LOTS);
    setLedger(DEF_LEDGER);
    onNotify(tr('Demo data restored', 'डेमो डेटा रीसेट किया गया'));
  };

  const irrigationResult = useMemo(() => {
    const et: Record<string, number> = { 'Hot & dry': 6.5, Normal: 4.5, Humid: 3.5, Rainy: 1 };
    const kc: Record<string, number> = { Sowing: 0.45, Vegetative: 0.85, Flowering: 1.15, Maturity: 0.7 };
    const cf: Record<string, number> = { Rice: 1.3, Wheat: 0.9, Maize: 1, Tomato: 1.05, Sugarcane: 1.2, Potato: 0.95 };
    const sf: Record<string, number> = { Sandy: 1.2, Loam: 1, Clay: 0.85 };
    const area = Math.max(0.1, Number(irrArea) || 1);
    const mm = et[irrWeather] * kc[irrStage] * cf[irrCrop] * sf[irrSoil];
    const lpa = Math.round(mm * 4047);
    return { mm, lpa, total: Math.round(lpa * area) };
  }, [irrWeather, irrStage, irrCrop, irrSoil, irrArea]);

  const fertResult = useMemo(() => {
    const req: Record<string, [number, number, number]> = {
      Wheat: [48.6, 24.3, 16.2],
      Rice: [48.6, 24.3, 16.2],
      Maize: [60.7, 30.4, 20.2],
      Tomato: [60.7, 40.5, 40.5],
      Sugarcane: [101, 34, 46.5],
      Potato: [73, 36, 40.5],
    };
    const [rN, rP, rK] = req[fertCrop] || [48.6, 24.3, 16.2];
    const mult = (v: number, a: number, b: number) => (v < a ? 1.25 : v <= b ? 1 : 0.75);
    const N = rN * mult(Number(fertN) || 0, 280, 560);
    const P = rP * mult(Number(fertP) || 0, 10, 25);
    const K = rK * mult(Number(fertK) || 0, 110, 280);
    const dap = P / 0.46;
    const mop = K / 0.6;
    const urea = Math.max(0, (N - dap * 0.18) / 0.46);
    return { urea: Math.round(urea), dap: Math.round(dap), mop: Math.round(mop), N: Math.round(N), P: Math.round(P), K: Math.round(K) };
  }, [fertCrop, fertN, fertP, fertK]);

  const MODS = [
    { k: 'dis', id: 'HS19', icon: ScanSearch, t: ['AI Crop Disease Detection', 'AI फसल रोग पहचान'], d: ['Upload or capture a leaf photo and get a diagnosis with treatment steps.', 'पत्ती की फोटो डालें और रोग व इलाज जानें।'] },
    { k: 'irr', id: 'HS20', icon: Droplets, t: ['Smart Irrigation Advisor', 'स्मार्ट सिंचाई सलाह'], d: ['Water needed in litres per acre and a ready irrigation schedule.', 'प्रति एकड़ पानी की ज़रूरत और सिंचाई का समय।'] },
    { k: 'prc', id: 'HS21', icon: TrendingUp, t: ['AI Crop Price Prediction', 'AI फसल भाव अनुमान'], d: ['30-day price forecast, demand score and the best time to sell.', '30 दिन का भाव अनुमान और बेचने का सही समय।'] },
    { k: 'mkt', id: 'HS22', icon: Store, t: ['Farmer-to-Market Direct', 'किसान से सीधा बाज़ार'], d: ['Direct marketplace with logistics quotes and an escrow split ledger.', 'सीधा बाज़ार, ढुलाई भाव और एस्क्रो बँटवारा।'] },
    { k: 'fer', id: 'HS23', icon: FlaskConical, t: ['Smart Fertilizer Recommendation', 'स्मार्ट खाद सलाह'], d: ['Enter soil test NPK and get exact fertilizer dosage per acre.', 'मिट्टी जाँच के NPK से प्रति एकड़ सही खाद मात्रा।'] },
    { k: 'wst', id: 'HS24', icon: Recycle, t: ['Agri Waste-to-Wealth', 'कृषि कचरे से कमाई'], d: ['List crop residue and match it with bio-energy, compost and industrial buyers.', 'पराली व फसल अवशेष के लिए खरीदार चुनें।'] },
  ];

  const renderTickerTrack = () => (
    <>
      <div className="tk">
        <span className="dot" />
        {tr('Live mandi rates (simulated)', 'लाइव मंडी भाव (सिमुलेटेड)')}
      </div>
      {tickers.map((x) => (
        <div
          key={x.n}
          className="tk"
          style={{ cursor: 'pointer' }}
          title="30-day forecast"
          onClick={() => {
            setPriceCrop(x.n);
            setActiveTool('prc');
          }}
        >
          <span>{x.e}</span>
          <span>{x.n}</span>
          <b>₹{x.p}/kg</b>
          <span className={x.d >= 0 ? 'up' : 'dn'}>
            {x.d >= 0 ? '▲ ' : '▼ '}
            {Math.abs(x.d).toFixed(1)}%
          </span>
        </div>
      ))}
    </>
  );

  return (
    <>
      <header className="ks-header">
        <div className="wrap">
          <div className="nav glass">
            <div className="brand" onClick={() => setTab('marketplace')}>
              <div className="logo">
                <svg className="mk" viewBox="0 0 64 64" aria-hidden="true">
                  <use href="#ks-mark" />
                </svg>
              </div>
              <div>
                <b>
                  Kisan<i>Saathi</i>
                </b>
                <span className="tag">AI · Zero Middlemen</span>
                <div className="mut">किसान साथी · Farm-gate escrow &amp; geo-logistics</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <nav className="tabs" id="tabs">
                <div
                  ref={pillRef}
                  className={`pill ${tab === 'admin' ? 'admin-pill' : ''}`}
                />
                <button
                  ref={(el) => { tabRefs.current.marketplace = el; }}
                  type="button"
                  className={`tab ${tab === 'marketplace' ? 'on' : ''}`}
                  onClick={() => setTab('marketplace')}
                >
                  <Store size={16} />
                  <span>{tr('Marketplace', 'बाज़ार')}</span>
                  <span className="cnt">{lots.length}</span>
                </button>
                <button
                  ref={(el) => { tabRefs.current.farmer = el; }}
                  type="button"
                  className={`tab ${tab === 'farmer' ? 'on' : ''}`}
                  onClick={() => setTab('farmer')}
                >
                  <Tractor size={16} />
                  <span>{tr('Farmer Portal', 'किसान पोर्टल')}</span>
                </button>
                <button
                  ref={(el) => { tabRefs.current.ledger = el; }}
                  type="button"
                  className={`tab ${tab === 'ledger' ? 'on' : ''}`}
                  onClick={() => setTab('ledger')}
                >
                  <Receipt size={16} />
                  <span>{tr('Ledger', 'हिसाब-खाता')}</span>
                  <span className="cnt">{ledger.length}</span>
                </button>
                <button
                  ref={(el) => { tabRefs.current.tools = el; }}
                  type="button"
                  className={`tab ${tab === 'tools' ? 'on' : ''}`}
                  onClick={() => setTab('tools')}
                >
                  <LayoutGrid size={16} />
                  <span>{tr('Smart Farm', 'स्मार्ट खेती')}</span>
                  <span className="cnt">6</span>
                </button>
                {user.isAdmin && (
                  <button
                    ref={(el) => { tabRefs.current.admin = el; }}
                    type="button"
                    className={`tab ${tab === 'admin' ? 'on' : ''}`}
                    onClick={() => setTab('admin')}
                  >
                    <ShieldCheck size={16} />
                    <span>{tr('Admin Portal', 'एडमिन पोर्टल')}</span>
                  </button>
                )}
              </nav>

              <button
                type="button"
                className="ic"
                onClick={onToggleLang}
                title="हिंदी / English"
                style={{ fontWeight: 800 }}
              >
                अ/A
              </button>
              <button type="button" className="ic" onClick={onToggleTheme} title="Light / Dark">
                <SunMoon size={18} />
              </button>
              <button type="button" className="ic" onClick={resetDemo} title="Reset demo data">
                <RotateCcw size={18} />
              </button>
              <div className="user-chip">
                <span className={`user-avatar ${user.isAdmin ? 'admin' : ''}`}>
                  {user.isAdmin ? 'A' : (user.name || 'U').trim().charAt(0).toUpperCase()}
                </span>
                <span>{user.isAdmin ? 'Admin' : user.name}</span>
              </div>
              <button type="button" className="btn sm ghost" onClick={onLogout}>
                {tr('Logout', 'लॉगआउट')}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="wrap ks-main">
        {/* ADMIN PORTAL VIEW (Strictly for logged-in Admin) */}
        {tab === 'admin' && user.isAdmin && (
          <section className="ks-section">
            <AdminPortalView token={token} lang={lang} onNotify={onNotify} />
          </section>
        )}

        {/* MARKETPLACE VIEW */}
        {tab === 'marketplace' && (
          <section className="ks-section">
            <div className="ticker glass">
              <div className="track">
                {renderTickerTrack()}
                {renderTickerTrack()}
              </div>
            </div>

            <div className="hero glass">
              <div>
                <span className="chip">
                  <span className="dot" />
                  <span>{tr('Direct farm-to-market escrow network', 'सीधा खेत-से-बाज़ार एस्क्रो नेटवर्क')}</span>
                </span>
                <h1>
                  {hi ? (
                    <>
                      बिचौलिए हटाइए।
                      <br />
                      <span className="grad">किसान को 100% सीधा भुगतान।</span>
                    </>
                  ) : (
                    <>
                      Bypass intermediaries.
                      <br />
                      <span className="grad">Pay farmers 100% direct.</span>
                    </>
                  )}
                </h1>
                <p className="mut" style={{ fontSize: '15px', maxWidth: '560px', lineHeight: 1.6 }}>
                  {tr(
                    'Verified harvest lots straight from Indian farms, with instant distance-based logistics quotes and a transparent rupee split before you pay.',
                    'भारतीय खेतों से सीधे जाँची हुई फसल, तुरंत दूरी-आधारित ढुलाई का भाव और भुगतान से पहले पूरा पारदर्शी बँटवारा।',
                  )}
                </p>
              </div>
              <div>
                <div className="stat glass">
                  <div className="ic" style={{ color: 'var(--acc)' }}><BadgePercent size={20} /></div>
                  <div><b>0% middleman cut</b><small>Skips the typical 42% mandi markup</small></div>
                </div>
                <div className="stat glass">
                  <div className="ic" style={{ color: 'var(--amb)' }}><Eye size={20} /></div>
                  <div><b>Full price transparency</b><small>Itemised split before you pay</small></div>
                </div>
                <div className="stat glass">
                  <div className="ic" style={{ color: 'var(--acc)' }}><Zap size={20} /></div>
                  <div><b>Instant escrow split</b><small>Farmer, fleet and platform settle together</small></div>
                </div>
                <div className="stat glass">
                  <div className="ic" style={{ color: 'var(--amb)' }}><Sparkles size={20} /></div>
                  <div><b>AI Saathi price advisor</b><small>Fair price and buyer demand for every lot</small></div>
                </div>
              </div>
            </div>

            <div className="bar glass">
              <div style={{ position: 'relative', flex: 1, minWidth: '230px' }}>
                <Search size={16} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', opacity: 0.6 }} />
                <input
                  className="inp"
                  style={{ paddingLeft: '38px', paddingRight: '46px' }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr('Search crop, farmer or city (Nashik, Muzaffarpur…)', 'फसल, किसान या शहर खोजें (नासिक, मुज़फ़्फ़रपुर…)')}
                />
                <button
                  type="button"
                  className={`ic ${listening ? 'rec' : ''}`}
                  onClick={startVoiceSearch}
                  title="Voice search"
                  style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)', width: '34px', height: '34px', borderRadius: '11px' }}
                >
                  <Mic size={16} />
                </button>
              </div>
              <select
                className="inp"
                style={{ width: 'auto' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'new' | 'lo' | 'hi' | 'stock')}
              >
                <option value="new">{tr('Newest', 'नवीनतम')}</option>
                <option value="lo">{tr('Price: low → high', 'भाव: कम → ज़्यादा')}</option>
                <option value="hi">{tr('Price: high → low', 'भाव: ज़्यादा → कम')}</option>
                <option value="stock">{tr('Most stock', 'सबसे ज़्यादा स्टॉक')}</option>
              </select>
              <div style={{ display: 'flex', gap: '8px', overflowX: 'auto' }}>
                {(['All', 'Grade A', 'Export Grade', 'Organic'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`gp ${gradeFilter === g ? 'on' : ''}`}
                    onClick={() => setGradeFilter(g)}
                  >
                    {g === 'All' ? tr('All lots', 'सभी') : g}
                  </button>
                ))}
              </div>
            </div>

            {filteredLots.length === 0 ? (
              <div className="empty glass">
                <h3>{tr('No matching lots', 'कोई फसल नहीं मिली')}</h3>
                <p className="mut" style={{ margin: '6px 0 16px' }}>
                  Clear the filters or list a new harvest from the Farmer Portal.
                </p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setQuery('');
                    setGradeFilter('All');
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid">
                {filteredLots.map((i, n) => {
                  const out = i.stock <= 0;
                  return (
                    <article
                      key={i.id}
                      className="card glass lift"
                      style={{ animationDelay: `${n * 60}ms` }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                        <div className="ic" style={{ width: '50px', height: '50px', fontSize: '26px' }}>
                          {i.emoji || '🌱'}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end', alignContent: 'start' }}>
                          <span className={`badge ${i.grade === 'Export Grade' ? 'amb' : i.grade === 'Organic' ? 'grn' : ''}`}>
                            {i.grade}
                          </span>
                          <span className="badge">{i.category}</span>
                        </div>
                      </div>
                      <div>
                        <h3 style={{ fontSize: '20px', lineHeight: 1.25 }}>{i.crop}</h3>
                        <div className="mut" style={{ display: 'flex', gap: '14px', marginTop: '6px' }}>
                          <span style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                            <UserCheck size={14} /> {i.farmer}
                          </span>
                          <span style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                            <MapPin size={14} /> {i.origin}
                          </span>
                        </div>
                      </div>
                      <div className="box">
                        <div>
                          <div className="lbl" style={{ margin: 0 }}>Direct farm-gate</div>
                          <span className="price d tabular-nums">₹{i.price}</span>{' '}
                          <span className="mut">/ kg</span>{' '}
                          <span className="old tabular-nums">₹{Math.round(i.price * 1.42)}</span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="lbl" style={{ margin: 0 }}>Available</div>
                          <b className="d tabular-nums" style={{ color: out ? '#ef4444' : 'inherit' }}>
                            {out ? 'Sold out' : `${i.stock.toLocaleString('en-IN')} kg`}
                          </b>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn"
                        disabled={out}
                        onClick={() => openOrderModal(i)}
                      >
                        {out ? <Ban size={16} /> : <Calculator size={16} />}
                        <span>{out ? 'Lot sold out' : 'Order & get quote'}</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* FARMER PORTAL VIEW */}
        {tab === 'farmer' && (
          <section className="ks-section">
            <div className="split">
              <div className="glass" style={{ padding: '26px' }}>
                <span className="mut" style={{ color: 'var(--amb)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.08em' }}>
                  Farmer onboarding
                </span>
                <h2 style={{ fontSize: '26px', margin: '2px 0 18px' }}>List your harvest lot</h2>
                <form onSubmit={handleAddLot} style={{ display: 'grid', gap: '14px' }}>
                  <div className="two">
                    <div>
                      <label className="lbl">Crop / variety *</label>
                      <input className="inp" required maxLength={50} value={fCrop} onChange={(e) => setFCrop(e.target.value)} placeholder="Shahi Litchi" />
                    </div>
                    <div>
                      <label className="lbl">Farmer / FPO *</label>
                      <input className="inp" required maxLength={40} value={fFarmer} onChange={(e) => setFFarmer(e.target.value)} placeholder="Rameshwar Singh" />
                    </div>
                  </div>
                  <div className="three">
                    <div>
                      <label className="lbl">Origin *</label>
                      <select className="inp" value={fOrigin} onChange={(e) => setFOrigin(e.target.value)}>
                        {Object.keys(DIST).map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="lbl">Category *</label>
                      <select className="inp" value={fCat} onChange={(e) => setFCat(e.target.value as HarvestLot['category'])}>
                        <option value="Fruits">Fruits</option>
                        <option value="Grains">Grains</option>
                        <option value="Vegetables">Vegetables</option>
                        <option value="Cash Crops">Cash Crops</option>
                      </select>
                    </div>
                    <div>
                      <label className="lbl">Grade *</label>
                      <select className="inp" value={fGrade} onChange={(e) => setFGrade(e.target.value as HarvestLot['grade'])}>
                        <option value="Grade A">Grade A</option>
                        <option value="Export Grade">Export Grade</option>
                        <option value="Organic">Organic</option>
                      </select>
                    </div>
                  </div>
                  <div className="two">
                    <div>
                      <label className="lbl">Quantity (kg) *</label>
                      <input className="inp" type="number" min={20} max={50000} step={10} required value={fStock} onChange={(e) => setFStock(e.target.value)} />
                    </div>
                    <div>
                      <label className="lbl">Farm-gate price (₹/kg) *</label>
                      <input className="inp" type="number" min={5} max={2000} required value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
                    </div>
                  </div>

                  {/* AI Saathi Price Advisor */}
                  <div className="box" style={{ display: 'block' }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <div className="orbai"><Sparkles size={20} /></div>
                      <div style={{ flex: 1 }}>
                        <div className="lbl" style={{ margin: 0 }}>AI Saathi price advisor</div>
                        <b className="d">
                          {aiAdvisor
                            ? tr(`₹${aiAdvisor.fair}/kg suggested`, `₹${aiAdvisor.fair}/किग्रा सुझाव`)
                            : tr('Type a crop name to get a fair price', 'उचित भाव के लिए फसल का नाम लिखें')}
                        </b>
                        {aiAdvisor && <div className="mut">{aiAdvisor.note}</div>}
                      </div>
                      {aiAdvisor && (
                        <button type="button" className="btn sm ghost" onClick={() => setFPrice(String(aiAdvisor.fair))}>
                          {tr('Use', 'लगाएँ')}
                        </button>
                      )}
                    </div>
                    <div className="sbar" style={{ marginTop: '10px' }}>
                      <i style={{ width: `${aiAdvisor ? aiAdvisor.demand : 0}%`, background: 'linear-gradient(90deg,#10b981,#f59e0b)' }} />
                    </div>
                    {aiAdvisor && (
                      <div className="mut" style={{ marginTop: '6px' }}>
                        {tr(`Buyer demand ${aiAdvisor.demand}%`, `खरीदार माँग ${aiAdvisor.demand}%`)}
                      </div>
                    )}
                  </div>

                  <div className="payout">
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase' }}>
                        Guaranteed lot value
                      </div>
                      <b className="d tabular-nums">{inr((Number(fStock) || 0) * (Number(fPrice) || 0))}</b>
                    </div>
                    <div style={{ fontSize: '12px', maxWidth: '180px', textAlign: 'right' }}>
                      100% to your account. Logistics and the 1.5% fee are paid by the buyer.
                    </div>
                  </div>

                  <button className="btn" type="submit">
                    <PlusCircle size={18} />
                    <span>Publish to live marketplace</span>
                  </button>
                </form>
              </div>

              <div className="glass" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <div>
                    <h3 style={{ fontSize: '20px' }}>Active inventory</h3>
                    <div className="mut">Synced live with the marketplace</div>
                  </div>
                  <span className="badge grn">{lots.length} active lots</span>
                </div>
                <div style={{ display: 'grid', gap: '10px', maxHeight: '560px', overflowY: 'auto' }}>
                  {[...lots].reverse().map((i) => (
                    <div key={i.id} className="box" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <b>{i.emoji} {i.crop}</b>
                        <div className="mut">{i.farmer} · {i.origin} · {i.grade}</div>
                        <div className="tabular-nums" style={{ fontSize: '13px', fontWeight: 700, marginTop: '4px' }}>
                          {i.stock.toLocaleString('en-IN')} kg @ ₹{i.price}/kg ={' '}
                          <span style={{ color: 'var(--acc)' }}>{inr(i.stock * i.price)}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={() =>
                            setLots((prev) => prev.map((x) => (x.id === i.id ? { ...x, stock: x.stock + 100 } : x)))
                          }
                        >
                          +100
                        </button>
                        <button
                          type="button"
                          className="btn sm danger"
                          onClick={() => setLots((prev) => prev.filter((x) => x.id !== i.id))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* LEDGER VIEW */}
        {tab === 'ledger' && (
          <section className="ks-section">
            <div className="three" style={{ marginBottom: '22px' }}>
              <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
                <div className="ic" style={{ color: 'var(--acc)' }}><IndianRupee size={20} /></div>
                <div>
                  <div className="lbl" style={{ margin: 0 }}>Direct farmer payouts</div>
                  <b className="d tabular-nums" style={{ fontSize: '24px' }}>
                    {inr(ledger.reduce((s, t) => s + t.farmerPayout, 0))}
                  </b>
                </div>
              </div>
              <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
                <div className="ic" style={{ color: 'var(--amb)' }}><PiggyBank size={20} /></div>
                <div>
                  <div className="lbl" style={{ margin: 0 }}>Mandi margin saved</div>
                  <b className="d tabular-nums" style={{ fontSize: '24px', color: 'var(--amb)' }}>
                    {inr(ledger.reduce((s, t) => s + t.savedVsMandi, 0))}
                  </b>
                </div>
              </div>
              <div className="glass lift" style={{ padding: '20px', display: 'flex', gap: '14px', alignItems: 'center' }}>
                <div className="ic" style={{ color: 'var(--acc)' }}><ShieldCheck size={20} /></div>
                <div>
                  <div className="lbl" style={{ margin: 0 }}>Escrow settlements</div>
                  <b className="d tabular-nums" style={{ fontSize: '24px' }}>
                    {ledger.length} {ledger.length === 1 ? 'order' : 'orders'}
                  </b>
                </div>
              </div>
            </div>

            <div className="glass" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingBottom: '14px', borderBottom: '1px solid var(--gb)' }}>
                <div>
                  <h2 style={{ fontSize: '22px' }}>Escrow settlement &amp; split ledger</h2>
                  <div className="mut">Every order splits between farmer, logistics partner and platform</div>
                </div>
                <button type="button" className="btn sm" onClick={() => setTab('marketplace')}>
                  + New order
                </button>
              </div>
              <div style={{ display: 'grid', gap: '14px', marginTop: '16px' }}>
                {ledger.map((t) => {
                  const f = (t.farmerPayout / t.totalPaid) * 100;
                  const l = (t.logisticsCost / t.totalPaid) * 100;
                  const p = 100 - f - l;
                  const st = t.stage ?? 3;
                  return (
                    <div key={t.txnId} className="box" style={{ display: 'block' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                        <div>
                          <b className="d" style={{ fontSize: '17px' }}>{t.crop}</b>
                          <div className="mut tabular-nums">
                            #{t.txnId} · {t.timestamp} · {t.route} · {t.qty} kg
                          </div>
                        </div>
                        <span className="badge amb tabular-nums">Saved {inr(t.savedVsMandi)}</span>
                      </div>
                      <div className="trk">
                        {STAGES.map((n, idx) => (
                          <div key={n[0]} className={`st ${idx < st ? 'fin' : idx === st ? 'cur' : ''}`}>
                            <i />
                            {tr(n[0], n[1])}
                          </div>
                        ))}
                      </div>
                      <div className="sbar" style={{ margin: '12px 0 8px' }}>
                        <i style={{ width: `${f}%`, background: '#10b981' }} />
                        <i style={{ width: `${l}%`, background: '#f59e0b' }} />
                        <i style={{ width: `${p}%`, background: '#0f766e' }} />
                      </div>
                      <div className="leg tabular-nums" style={{ margin: 0 }}>
                        <span style={{ ['--c' as string]: '#10b981' }}>Farmer {inr(t.farmerPayout)}</span>
                        <span style={{ ['--c' as string]: '#f59e0b' }}>Logistics {inr(t.logisticsCost)}</span>
                        <span style={{ ['--c' as string]: '#0f766e' }}>Platform {inr(t.platformFee)}</span>
                        <b style={{ marginLeft: 'auto', color: 'var(--ink)' }}>Total {inr(t.totalPaid)}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* SMART FARM TOOLS VIEW */}
        {tab === 'tools' && (
          <section className="ks-section">
            <div style={{ margin: '6px 4px 18px' }}>
              <h2 className="d" style={{ fontSize: '28px' }}>{tr('Smart Farm Toolkit', 'स्मार्ट खेती टूलकिट')}</h2>
              <div className="mut">Six modules from seed to market. Tap a card for details.</div>
            </div>
            <div className="grid">
              {MODS.map((m, n) => {
                const Icon = m.icon;
                return (
                  <article key={m.k} className="card glass lift" style={{ animationDelay: `${n * 60}ms` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <div className="ic" style={{ width: '50px', height: '50px', color: 'var(--acc)' }}>
                        <Icon size={22} />
                      </div>
                      <span className="badge amb">{m.id}</span>
                    </div>
                    <div>
                      <h3 style={{ fontSize: '20px', lineHeight: 1.25 }}>{m.t[hi ? 1 : 0]}</h3>
                      <div className="mut" style={{ marginTop: '6px', lineHeight: 1.5 }}>{m.d[hi ? 1 : 0]}</div>
                    </div>
                    <button type="button" className="btn" onClick={() => setActiveTool(m.k)}>
                      {tr('View details', 'विवरण देखें')}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Original Footer */}
      <footer className="wrap foot">
        <div className="foot-in glass">
          <div className="logo">
            <svg className="mk" viewBox="0 0 64 64" aria-hidden="true">
              <use href="#ks-mark" />
            </svg>
          </div>
          <div>
            <b className="d">Kisan<span>Saathi</span></b>
            <div className="mut">किसान साथी · Farm-gate escrow &amp; geo-logistics</div>
          </div>
          <div className="mut foot-note">Demo build. Mandi rates, forecasts and payments are simulated.</div>
        </div>
      </footer>

      {/* Order Quote & Animated Route + UPI QR Modal */}
      {orderLot && quote && (
        <div className="modal on" onClick={() => setOrderLot(null)}>
          <div className="mbox glass" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--gb)' }}>
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                <div className="ic" style={{ width: '52px', height: '52px', fontSize: '26px' }}>{orderLot.emoji}</div>
                <div>
                  <h3 style={{ fontSize: '22px' }}>{orderLot.crop}</h3>
                  <div className="mut">{orderLot.farmer} · {orderLot.origin} · {orderLot.grade} · ₹{orderLot.price}/kg</div>
                </div>
              </div>
              <button type="button" className="ic" onClick={() => setOrderLot(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {payStage === 'quote' && (
              <div style={{ display: 'grid', gap: '16px', marginTop: '16px' }}>
                <div className="two">
                  <div className="box" style={{ display: 'block' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="lbl">Quantity (kg)</span>
                      <span className="mut">Max {orderLot.stock.toLocaleString('en-IN')} kg</span>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <input
                        type="range"
                        min={Math.min(10, orderLot.stock)}
                        max={orderLot.stock}
                        step={5}
                        value={orderQty}
                        onChange={(e) => setOrderQty(Number(e.target.value))}
                      />
                      <input
                        className="inp"
                        type="number"
                        min={Math.min(10, orderLot.stock)}
                        max={orderLot.stock}
                        value={orderQty}
                        onChange={(e) =>
                          setOrderQty(Math.min(orderLot.stock, Math.max(1, Number(e.target.value) || 1)))
                        }
                        style={{ width: '92px', textAlign: 'center' }}
                      />
                    </div>
                  </div>
                  <div className="box" style={{ display: 'block' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="lbl">Destination hub</span>
                      <span className="badge amb">{quote.km} km</span>
                    </div>
                    <select className="inp" value={orderDest} onChange={(e) => setOrderDest(e.target.value)}>
                      <option value="Patna">Patna Hub (Bihar)</option>
                      <option value="Kolkata">Kolkata Market (WB)</option>
                      <option value="Delhi">Delhi NCR (Azadpur)</option>
                      <option value="Mumbai">Mumbai APMC (Vashi)</option>
                      <option value="Bengaluru">Bengaluru Logistics Park</option>
                    </select>
                  </div>
                </div>

                {/* Animated Live Route SVG with moving truck */}
                <div className="box" style={{ display: 'block' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <b className="d">Live route</b>
                    <span className="badge grn">{quote.eta}</span>
                  </div>
                  <svg viewBox="0 0 400 92" style={{ width: '100%', height: 'auto', marginTop: '6px' }}>
                    <path id="rp" d="M30 62 C120 -10 280 120 370 28" fill="none" stroke="var(--acc)" strokeWidth="3" strokeDasharray="3 9" strokeLinecap="round">
                      <animate attributeName="stroke-dashoffset" from="24" to="0" dur="1.2s" repeatCount="indefinite" />
                    </path>
                    <circle cx="30" cy="62" r="7" fill="var(--acc)" />
                    <circle cx="370" cy="28" r="7" fill="var(--amb)" />
                    <text x="30" y="84" fontSize="11" fontWeight="700" fill="var(--ink)">{orderLot.origin}</text>
                    <text x="370" y="52" textAnchor="end" fontSize="11" fontWeight="700" fill="var(--ink)">{orderDest}</text>
                    <text fontSize="20" textAnchor="middle" dy="6">
                      <animateMotion dur="5s" repeatCount="indefinite">
                        <mpath href="#rp" />
                      </animateMotion>
                      🚚
                    </text>
                  </svg>
                </div>

                <div className="box" style={{ display: 'block' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                    <b className="d">Price transparency &amp; escrow split</b>
                    <span className="badge amb">You save {inr(quote.saved)} vs mandi</span>
                  </div>
                  <div className="sbar">
                    <i style={{ width: `${(quote.fp / quote.tot) * 100}%`, background: '#10b981' }} />
                    <i style={{ width: `${(quote.lg / quote.tot) * 100}%`, background: '#f59e0b' }} />
                    <i style={{ width: `${(quote.pf / quote.tot) * 100}%`, background: '#0f766e' }} />
                  </div>
                  <div className="leg">
                    <span style={{ ['--c' as string]: '#10b981' }}>Farmer payout</span>
                    <span style={{ ['--c' as string]: '#f59e0b' }}>Logistics</span>
                    <span style={{ ['--c' as string]: '#0f766e' }}>Platform 1.5%</span>
                    <span style={{ marginLeft: 'auto', color: 'var(--acc)' }}>
                      {((quote.fp / quote.tot) * 100).toFixed(1)}% direct to farmer
                    </span>
                  </div>
                  <div className="two" style={{ marginTop: '14px' }}>
                    <div className="box" style={{ display: 'block', opacity: 0.85 }}>
                      <div className="lbl">Traditional mandi</div>
                      <div className="row"><span>Farmer receives</span><b>{inr(quote.fp)}</b></div>
                      <div className="row" style={{ color: '#ef4444' }}><span>Dalal / agents (+42%)</span><b>+{inr(quote.mandi - quote.fp)}</b></div>
                      <div className="row t"><span>Buyer cost</span><b style={{ textDecoration: 'line-through' }}>{inr(quote.mandi + quote.lg)}</b></div>
                    </div>
                    <div className="box" style={{ display: 'block', borderColor: 'var(--acc)' }}>
                      <div className="lbl" style={{ color: 'var(--acc)' }}>Kisan Saathi escrow</div>
                      <div className="row"><span>Farmer payout</span><b style={{ color: 'var(--acc)' }}>{inr(quote.fp)}</b></div>
                      <div className="row"><span>Logistics</span><b>{inr(quote.lg)}</b></div>
                      <div className="row"><span>Platform (1.5%)</span><b>{inr(quote.pf)}</b></div>
                      <div className="row t"><span>Total payable</span><b style={{ color: 'var(--acc)', fontSize: '16px' }}>{inr(quote.tot)}</b></div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button type="button" className="btn ghost" onClick={() => setOrderLot(null)}>Cancel</button>
                  <button type="button" className="btn" onClick={startDemoPayment}>
                    <ShieldCheck size={18} />
                    <span>Simulate escrow payment</span>
                  </button>
                </div>
              </div>
            )}

            {(payStage === 'qr' || payStage === 'verifying') && (
              <div style={{ marginTop: '18px', display: 'grid', gap: '12px', textAlign: 'center', maxWidth: '380px', marginInline: 'auto' }}>
                <h3 style={{ fontSize: '20px' }}>{tr('UPI / QR Payment', 'UPI / QR भुगतान')}</h3>
                <div className="mut">Order: <b>{orderRef}</b> · UPI: <b>kisansaathi.escrow@upi</b></div>
                <div className="d tabular-nums" style={{ fontSize: '30px', fontWeight: 700 }}>{inr(quote.tot)}</div>
                <div className="ks-qrbox" style={{ width: '190px', height: '190px', display: 'grid', placeItems: 'center' }}>
                  <svg viewBox="0 0 100 100" width="160" height="160" aria-hidden="true">
                    <rect x="6" y="6" width="26" height="26" fill="none" stroke="#052e22" strokeWidth="5" />
                    <rect x="13" y="13" width="12" height="12" fill="#052e22" />
                    <rect x="68" y="6" width="26" height="26" fill="none" stroke="#052e22" strokeWidth="5" />
                    <rect x="75" y="13" width="12" height="12" fill="#052e22" />
                    <rect x="6" y="68" width="26" height="26" fill="none" stroke="#052e22" strokeWidth="5" />
                    <rect x="13" y="75" width="12" height="12" fill="#052e22" />
                    <path d="M40 10h8v8h-8zm12 0h8v8h-8zm-12 14h16v8H40zm0 16h8v16h-8zm16 0h16v8H56zm-36 16h12v8H20zm28 8h24v8H48zm28 12h16v16H76zm-24 8h16v8H52z" fill="#052e22" />
                  </svg>
                  <i className="ks-laser" />
                </div>
                <div className="mut" style={{ fontSize: '12px' }}>
                  {tr('DEMO MODE: simulated UPI verification for preview.', 'डेमो मोड: प्रीव्यू के लिए सिमुलेटेड UPI सत्यापन।')}
                </div>
                <div style={{ textAlign: 'left' }}>
                  <label className="lbl">UPI Transaction ID (optional, 12 digits)</label>
                  <input className="inp" maxLength={12} value={utrInput} onChange={(e) => setUtrInput(e.target.value)} placeholder="123456789012" />
                  {utrError && <div style={{ color: '#dc2626', fontSize: '12px', fontWeight: 700, marginTop: '4px' }}>{utrError}</div>}
                </div>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn" disabled={payStage === 'verifying'} onClick={completeDemoPayment}>
                    {payStage === 'verifying' && <span className="ks-spin" />}
                    <span>{payStage === 'verifying' ? 'Simulating verification...' : 'Verify & Complete Scan Payment (DEMO)'}</span>
                  </button>
                  <button type="button" className="btn ghost sm" onClick={() => setPayStage('quote')}>Cancel</button>
                </div>
              </div>
            )}

            {payStage === 'done' && doneTxn && (
              <div style={{ textAlign: 'center', marginTop: '20px' }}>
                <svg className="ks-check" viewBox="0 0 52 52" width="72" height="72" style={{ margin: 'auto' }}>
                  <circle cx="26" cy="26" r="24" fill="none" stroke="#10b981" strokeWidth="3" />
                  <path d="M14 27l8 8 16-17" fill="none" stroke="#10b981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <h3 style={{ fontSize: '24px', margin: '14px 0 4px' }}>Payout split dispatched!</h3>
                <div className="mut">Transaction ID: #{doneTxn.txnId} · {orderRef}</div>
                <div className="box" style={{ display: 'block', maxWidth: '420px', margin: '16px auto', textAlign: 'left' }}>
                  <div className="row"><span>Crop</span><b>{doneTxn.crop} ({doneTxn.qty} kg)</b></div>
                  <div className="row"><span>Farmer paid</span><b>{inr(doneTxn.farmerPayout)}</b></div>
                  <div className="row"><span>Logistics fleet</span><b>{inr(doneTxn.logisticsCost)}</b></div>
                  <div className="row"><span>Platform fee</span><b>{inr(doneTxn.platformFee)}</b></div>
                  <div className="row t"><span>Total paid</span><b>{inr(doneTxn.totalPaid)}</b></div>
                </div>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn" onClick={() => { setOrderLot(null); setTab('ledger'); }}>View ledger</button>
                  <button type="button" className="btn ghost" onClick={() => setOrderLot(null)}>Continue browsing</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Smart Farm Tool Modal */}
      {activeTool && (
        <div className="modal on" onClick={() => setActiveTool(null)}>
          <div className="mbox glass" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--gb)' }}>
              <div>
                <h3 style={{ fontSize: '22px' }}>{MODS.find((m) => m.k === activeTool)?.t[hi ? 1 : 0]}</h3>
                <div className="mut">{MODS.find((m) => m.k === activeTool)?.d[hi ? 1 : 0]}</div>
              </div>
              <button type="button" className="ic" onClick={() => setActiveTool(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div style={{ marginTop: '16px', display: 'grid', gap: '14px' }}>
              {activeTool === 'dis' && (
                <>
                  <div className="box" style={{ display: 'block', textAlign: 'center' }}>
                    <div
                      className={`lf ${leafScanning ? 'scan' : ''}`}
                      style={
                        leafPreview
                          ? {
                              backgroundImage: `url(${leafPreview})`,
                            }
                          : undefined
                      }
                    >
                      {!leafPreview && tr('Upload any crop, leaf, or photo to detect issues', 'रोग या समस्या जानने के लिए कोई भी फसल / पत्ती या फोटो अपलोड करें')}
                    </div>

                    <div style={{ marginTop: '12px', textAlign: 'left' }}>
                      <label className="lbl" htmlFor="leafNotesInput">
                        {tr('Optional crop / symptom note', 'वैकल्पिक फसल / लक्षण जानकारी')}
                      </label>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <input
                          id="leafNotesInput"
                          className="inp"
                          maxLength={250}
                          value={leafNotes}
                          onChange={(e) => setLeafNotes(e.target.value)}
                          placeholder={tr('e.g. Tomato leaf turning yellow since 3 days...', 'जैसे: टमाटर की पत्ती 3 दिन से पीली हो रही है...')}
                          style={{ flex: 1, minWidth: '200px' }}
                        />
                        {leafPreview && (
                          <button
                            type="button"
                            className="btn ghost"
                            disabled={leafScanning}
                            onClick={() => analyzeImageWithAi(leafPreview, leafMime)}
                          >
                            <Sparkles size={15} />
                            <span>{leafScanning ? tr('Scanning...', 'जाँच जारी...') : tr('Re-scan with AI', 'फिर से जाँचें')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '12px' }}>
                      <label className="btn" style={{ cursor: leafScanning ? 'not-allowed' : 'pointer', opacity: leafScanning ? 0.6 : 1 }}>
                        <Upload size={16} />
                        <span>{tr('Upload photo', 'फोटो चुनें')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={leafScanning}
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            e.currentTarget.value = '';
                            if (f) void runLeafScan(f);
                          }}
                        />
                      </label>
                      <label className="btn ghost" style={{ cursor: leafScanning ? 'not-allowed' : 'pointer', opacity: leafScanning ? 0.6 : 1 }}>
                        <Camera size={16} />
                        <span>{tr('Use camera', 'कैमरा खोलें')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          hidden
                          disabled={leafScanning}
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null;
                            e.currentTarget.value = '';
                            if (f) void runLeafScan(f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="btn ghost"
                        disabled={leafScanning}
                        onClick={() => void runLeafScan(null)}
                      >
                        {tr('Try sample leaf', 'सैंपल पत्ती जाँचें')}
                      </button>
                    </div>
                  </div>

                  {leafScanning && (
                    <div className="box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <span className="ks-spin" />
                      <b>{tr('Smart AI is inspecting the image for crop or general issues...', 'स्मार्ट AI फोटो में फसल रोग या अन्य समस्या की जाँच कर रहा है...')}</b>
                    </div>
                  )}

                  {leafError && (
                    <div className="box" style={{ display: 'block', borderColor: '#ef4444' }} role="alert">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', fontWeight: 700 }}>
                        <AlertTriangle size={16} />
                        <span>{leafError}</span>
                      </div>
                    </div>
                  )}

                  {leafResult && (
                    <div
                      className="box"
                      style={{
                        display: 'block',
                        borderColor: !leafResult.isFarmingRelated
                          ? 'var(--amb)'
                          : leafResult.severity === 'Healthy'
                          ? '#10b981'
                          : leafResult.severity === 'High'
                          ? '#ef4444'
                          : 'var(--amb)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {!leafResult.isFarmingRelated ? (
                            <AlertTriangle size={20} style={{ color: 'var(--amb)' }} />
                          ) : (
                            <Leaf size={20} style={{ color: leafResult.severity === 'Healthy' ? '#10b981' : 'var(--amb)' }} />
                          )}
                          <b className="d" style={{ fontSize: '20px', color: !leafResult.isFarmingRelated || leafResult.severity !== 'Healthy' ? 'var(--amb)' : '#10b981' }}>
                            {leafResult.issueTitle}
                          </b>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <span className={`badge ${!leafResult.isFarmingRelated ? 'amb' : 'grn'}`}>
                            {leafResult.detectedSubject}
                          </span>
                          <span className="badge">{leafResult.category}</span>
                          <span className={`badge ${leafResult.severity === 'High' ? 'red' : leafResult.severity === 'Healthy' ? 'grn' : 'amb'}`}>
                            {leafResult.confidence}% AI
                          </span>
                        </div>
                      </div>

                      <div className="sbar" style={{ margin: '10px 0' }}>
                        <i
                          style={{
                            width: `${leafResult.confidence}%`,
                            background: !leafResult.isFarmingRelated
                              ? '#f59e0b'
                              : leafResult.severity === 'High'
                              ? '#ef4444'
                              : '#10b981',
                          }}
                        />
                      </div>

                      <div style={{ display: 'grid', gap: '10px', textAlign: 'left' }}>
                        <div>
                          <div className="lbl" style={{ marginBottom: '2px' }}>
                            {leafResult.isFarmingRelated
                              ? tr('Detected Issue & Symptoms', 'पहचानी गई समस्या और लक्षण')
                              : tr('Non-Farming Image Issue', 'गैर-कृषि इमेज समस्या')}
                          </div>
                          <p style={{ margin: 0, lineHeight: 1.55, fontSize: '14px' }}>{leafResult.issueSummary}</p>
                        </div>

                        {leafResult.whatToDo.length > 0 && (
                          <div>
                            <div className="lbl" style={{ marginBottom: '4px', color: 'var(--acc)' }}>
                              {leafResult.isFarmingRelated
                                ? tr('What to do (Action Plan)', 'इसमें क्या करना है (कदम-दर-कदम)')
                                : tr('What to do next', 'आगे क्या करना है')}
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '4px', fontSize: '14px', lineHeight: 1.5 }}>
                              {leafResult.whatToDo.map((step, idx) => (
                                <li key={idx}>{step}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {leafResult.isFarmingRelated && (
                          <>
                            <div className="row">
                              <span>{tr('Organic Care', 'जैविक उपचार')}</span>
                              <b>{leafResult.organicTreatment}</b>
                            </div>
                            <div className="row">
                              <span>{tr('Chemical Care', 'रासायनिक उपचार')}</span>
                              <b>{leafResult.chemicalTreatment}</b>
                            </div>
                          </>
                        )}

                        {leafResult.preventionTips && (
                          <div className="row">
                            <span>{leafResult.isFarmingRelated ? tr('Prevention', 'बचाव / रोकथाम') : tr('Capture Tip', 'फोटो सलाह')}</span>
                            <b>{leafResult.preventionTips}</b>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTool === 'irr' && (
                <>
                  <div className="two">
                    <div><label className="lbl">Soil type</label><select className="inp" value={irrSoil} onChange={(e) => setIrrSoil(e.target.value as 'Sandy' | 'Loam' | 'Clay')}><option>Sandy</option><option>Loam</option><option>Clay</option></select></div>
                    <div><label className="lbl">Crop</label><select className="inp" value={irrCrop} onChange={(e) => setIrrCrop(e.target.value)}><option>Wheat</option><option>Rice</option><option>Maize</option><option>Tomato</option><option>Sugarcane</option><option>Potato</option></select></div>
                    <div><label className="lbl">Crop stage</label><select className="inp" value={irrStage} onChange={(e) => setIrrStage(e.target.value)}><option>Sowing</option><option>Vegetative</option><option>Flowering</option><option>Maturity</option></select></div>
                    <div><label className="lbl">Weather</label><select className="inp" value={irrWeather} onChange={(e) => setIrrWeather(e.target.value)}><option>Hot &amp; dry</option><option>Normal</option><option>Humid</option><option>Rainy</option></select></div>
                  </div>
                  <div><label className="lbl">Field area (acres)</label><input className="inp" type="number" min="0.1" step="0.5" value={irrArea} onChange={(e) => setIrrArea(e.target.value)} /></div>
                  <div className="payout">
                    <div><div className="lbl" style={{ color: '#a7f3d0', margin: 0 }}>Water requirement</div><b className="d tabular-nums">{irrigationResult.total.toLocaleString('en-IN')} L/day</b></div>
                    <div style={{ fontSize: '12px', textAlign: 'right' }}>{irrigationResult.lpa.toLocaleString('en-IN')} L/acre/day · ET {irrigationResult.mm.toFixed(1)} mm</div>
                  </div>
                </>
              )}

              {activeTool === 'prc' && (
                <>
                  <div>
                    <label className="lbl">Crop</label>
                    <select className="inp" value={priceCrop} onChange={(e) => setPriceCrop(e.target.value)}>
                      {tickers.map((t) => <option key={t.n} value={t.n}>{t.n}</option>)}
                    </select>
                  </div>
                  {(() => {
                    const idx = Math.max(0, tickers.findIndex((t) => t.n === priceCrop));
                    const cur = tickers[idx] || tickers[0];
                    const drift = ((idx * 7) % 11 - 5) / 100;
                    const pts: number[] = [];
                    for (let d = 0; d <= 30; d++) {
                      pts.push(cur.p * (1 + (drift * d) / 30 + 0.06 * Math.sin((d / 30) * 6.28 * (1 + (idx % 2)) + idx)));
                    }
                    const mx = Math.max(...pts);
                    const mn = Math.min(...pts);
                    const pk = pts.indexOf(mx);
                    const X = (d: number) => 10 + (d / 30) * 380;
                    const Y = (v: number) => 112 - ((v - mn) / (mx - mn || 1)) * 92;
                    const ln = pts.map((v, d) => `${d ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
                    return (
                      <>
                        <div className="box" style={{ display: 'block' }}>
                          <div className="lbl">30-day forecast for {cur.n}, ₹/kg</div>
                          <svg viewBox="0 0 400 140" style={{ width: '100%' }}>
                            <path d={`${ln}L390 122L10 122Z`} fill="rgba(16,185,129,0.22)" />
                            <path d={ln} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinecap="round" />
                            <circle cx={X(pk)} cy={Y(mx)} r="6" fill="var(--amb)" />
                            <text x="10" y="136" fontSize="10" fill="var(--mut)">Today</text>
                            <text x="390" y="136" fontSize="10" textAnchor="end" fill="var(--mut)">Day 30</text>
                          </svg>
                        </div>
                        <div className="three">
                          <div className="box" style={{ display: 'block' }}><div className="lbl">Today</div><b className="d">₹{cur.p}</b></div>
                          <div className="box" style={{ display: 'block' }}><div className="lbl">Peak, day {pk}</div><b className="d" style={{ color: 'var(--amb)' }}>₹{mx.toFixed(1)}</b></div>
                          <div className="box" style={{ display: 'block' }}><div className="lbl">Demand</div><b className="d">{50 + ((idx * 13) % 45)}/100</b></div>
                        </div>
                      </>
                    );
                  })()}
                </>
              )}

              {activeTool === 'fer' && (
                <>
                  <div>
                    <label className="lbl">Crop</label>
                    <select className="inp" value={fertCrop} onChange={(e) => setFertCrop(e.target.value)}>
                      <option>Wheat</option><option>Rice</option><option>Maize</option><option>Tomato</option><option>Sugarcane</option><option>Potato</option>
                    </select>
                  </div>
                  <div className="three">
                    <div><label className="lbl">Nitrogen (kg/ha)</label><input className="inp" type="number" value={fertN} onChange={(e) => setFertN(e.target.value)} /></div>
                    <div><label className="lbl">Phosphorus (kg/ha)</label><input className="inp" type="number" value={fertP} onChange={(e) => setFertP(e.target.value)} /></div>
                    <div><label className="lbl">Potash (kg/ha)</label><input className="inp" type="number" value={fertK} onChange={(e) => setFertK(e.target.value)} /></div>
                  </div>
                  <div className="box" style={{ display: 'block' }}>
                    <div className="row"><span>Urea (46% N)</span><b>{fertResult.urea} kg/acre</b></div>
                    <div className="row"><span>DAP (18-46-0)</span><b>{fertResult.dap} kg/acre</b></div>
                    <div className="row"><span>MOP (60% K₂O)</span><b>{fertResult.mop} kg/acre</b></div>
                    <div className="row t"><span>Target N-P-K</span><b>{fertResult.N}-{fertResult.P}-{fertResult.K} kg/acre</b></div>
                  </div>
                </>
              )}

              {activeTool === 'wst' && (
                <>
                  <div className="two">
                    <div><label className="lbl">Waste type</label><select className="inp" value={wasteType} onChange={(e) => setWasteType(e.target.value)}><option>Paddy straw</option><option>Wheat straw</option><option>Rice husk</option><option>Cotton stalk</option><option>Vegetable waste</option></select></div>
                    <div><label className="lbl">Quantity (tonnes)</label><input className="inp" type="number" min="1" value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} /></div>
                  </div>
                  {BUYERS.filter((b) => b.types.includes(wasteType)).map((b) => (
                    <div key={b.n} className="box">
                      <div><b>{b.n}</b><div className="mut">{b.km} km · ₹{b.rate}/tonne</div></div>
                      <b className="d tabular-nums" style={{ color: 'var(--acc)' }}>{inr(Math.max(0, b.rate - b.km * 6) * (Number(wasteQty) || 0))}</b>
                    </div>
                  ))}
                </>
              )}

              {activeTool === 'mkt' && (
                <div className="box" style={{ display: 'block' }}>
                  <div className="row"><span>Live lots</span><b>{lots.length}</b></div>
                  <div className="row"><span>Escrow settlements</span><b>{ledger.length}</b></div>
                  <div className="row t"><span>Saved vs mandi</span><b style={{ color: 'var(--amb)' }}>{inr(ledger.reduce((s, t) => s + t.savedVsMandi, 0))}</b></div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Original Floating Kisan Saathi AI Button & Popup */}
      <button
        type="button"
        className="fab glass"
        onClick={() => {
          setSaOpen((v) => !v);
          if (!saOpen) setSaText(tr('Ask me about prices, lots or routes.', 'भाव, लॉट या रूट के बारे में पूछें।'));
        }}
        aria-label="Kisan Saathi assistant"
      >
        <span className="logo">
          <svg className="mk" viewBox="0 0 64 64" aria-hidden="true">
            <use href="#ks-mark" />
          </svg>
        </span>
      </button>

      <div className={`sa glass ${saOpen ? 'on' : ''}`}>
        <div className="sa-head">
          <span className="logo">
            <svg className="mk" viewBox="0 0 64 64" aria-hidden="true">
              <use href="#ks-mark" />
            </svg>
          </span>
          <b className="d">किसान साथी AI</b>
        </div>
        <div className="mut" style={{ margin: '8px 0 12px', minHeight: '44px', lineHeight: 1.5 }}>
          {saText || tr('Ask me about prices, lots or routes.', 'भाव, लॉट या रूट के बारे में पूछें।')}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="gp" onClick={() => askSaathi('c')}>{tr('Cheapest lot', 'सबसे सस्ता लॉट')}</button>
          <button type="button" className="gp" onClick={() => askSaathi('s')}>{tr('Biggest stock', 'सबसे ज़्यादा स्टॉक')}</button>
          <button type="button" className="gp" onClick={() => askSaathi('n')}>{tr('Nearest to Patna', 'पटना के सबसे पास')}</button>
          <button type="button" className="gp" onClick={() => askSaathi('m')}>{tr('Top mover today', 'आज का सबसे तेज़ भाव')}</button>
        </div>
      </div>
    </>
  );
};
