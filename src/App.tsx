import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Bike,
  BookOpen,
  ClipboardList,
  EyeOff,
  Languages,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Store,
  User as UserIcon,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { auth, db, signInWithGooglePopup, signOutLogoba, testConnection } from './lib/firebase';
import {
  createOrderRecord,
  createProduct,
  createRideRecord,
  fetchKycProfile,
  fetchUserProfile,
  getOrderById,
  getRideById,
  listMerchants,
  listOrdersForRole,
  listProducts,
  listRidesForRole,
  saveKycSubmission,
  seedSampleMarketplace,
  updateUserLanguage,
  updateUserRole,
  upsertUserAndPrivateContact,
} from './lib/firestoreService';
import { KYC_STATUS_LABELS, ROLE_LABELS, tr } from './lib/i18n';
import {
  enqueueOfflineAction,
  readLocalCache,
  readOfflineQueue,
  removeQueuedAction,
  writeLocalCache,
  type QueuedAction,
} from './lib/offlineQueue';
import { AdminPanel } from './components/AdminPanel';
import { ArchitectureDrawer } from './components/ArchitectureDrawer';
import { ClientWorkspace, type ClientTab } from './components/ClientWorkspace';
import { DriverWorkspace, type DriverTab } from './components/DriverWorkspace';
import { KycFormScreen } from './components/KycFormScreen';
import { LogobaMark } from './components/LogobaMark';
import { MerchantWorkspace, type MerchantTab } from './components/MerchantWorkspace';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OnboardingAuthScreen } from './components/OnboardingAuthScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RoleSelectScreen } from './components/RoleSelectScreen';
import { SharedTrackModal } from './components/SharedTrackModal';
import type {
  AppLanguage,
  KycProfile,
  LogobaNotification,
  LogobaUser,
  Merchant,
  Order,
  Product,
  Ride,
  TrackingPoint,
  UserRole,
  VehicleType,
} from './types/logoba';

const ADMIN_EMAIL = 'lawankiliarise@gmail.com';

type AppStage = 'loading' | 'auth' | 'role_select' | 'kyc' | 'home';
type NavSlot = 'primary' | 'secondary' | 'tertiary' | 'account';

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => readLocalCache<AppLanguage>('lang', 'fr'));
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [quotaBanner, setQuotaBanner] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<LogobaUser | null>(null);
  const [kyc, setKyc] = useState<KycProfile | null>(null);
  const [stage, setStage] = useState<AppStage>('loading');
  const [activeNav, setActiveNav] = useState<NavSlot>('primary');

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedAction[]>(() => readOfflineQueue());
  const [archOpen, setArchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showKyc, setShowKyc] = useState(false);
  const [dataSaver, setDataSaver] = useState<boolean>(() =>
    readLocalCache<boolean>('dataSaver', false),
  );
  const [showLocalHints, setShowLocalHints] = useState<boolean>(() =>
    readLocalCache<boolean>('showLocalHints', false),
  );

  const [merchants, setMerchants] = useState<Merchant[]>(() =>
    readLocalCache<Merchant[]>('merchants', []),
  );
  const [products, setProducts] = useState<Product[]>(() =>
    readLocalCache<Product[]>('products', []),
  );
  const [orders, setOrders] = useState<Order[]>([]);
  const [rides, setRides] = useState<Ride[]>([]);
  const [notifications, setNotifications] = useState<LogobaNotification[]>([]);
  const [sharedMission, setSharedMission] = useState<
    { type: 'order'; data: Order } | { type: 'ride'; data: Ride } | null
  >(null);
  const [sharedLivePoint, setSharedLivePoint] = useState<TrackingPoint | null>(null);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const isAdminUser = Boolean(
    fbUser?.emailVerified && fbUser.email?.toLowerCase() === ADMIN_EMAIL,
  );
  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const onQuota = () => setQuotaBanner(true);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuota);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshData = useCallback(async (uidOverride?: string, roleOverride?: UserRole) => {
    const targetUid = uidOverride ?? fbUser?.uid;
    const targetRole = roleOverride ?? profile?.role;
    try {
      const [mList, pList] = await Promise.all([listMerchants(30), listProducts(40)]);
      setMerchants(mList);
      setProducts(pList);
      writeLocalCache('merchants', mList);
      writeLocalCache('products', pList);

      if (targetUid && targetRole) {
        const [oList, rList] = await Promise.all([
          listOrdersForRole(targetUid, targetRole),
          listRidesForRole(targetUid, targetRole),
        ]);
        setOrders(oList);
        setRides(rList);
      }
    } catch (err) {
      console.error('Data refresh error:', err);
    }
  }, [fbUser?.uid, profile?.role]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setKyc(null);
        setOrders([]);
        setRides([]);
        setNotifications([]);
        setShowAdmin(false);
        setShowKyc(false);
        setSharedMission(null);
        setStage('auth');
        return;
      }
      try {
        const [existingProfile, existingKyc] = await Promise.all([
          fetchUserProfile(user.uid),
          fetchKycProfile(user.uid),
        ]);
        setProfile(existingProfile);
        setKyc(existingKyc);
        if (existingProfile) {
          setLang(existingProfile.language);
          writeLocalCache('lang', existingProfile.language);
          setStage('home');
          await refreshData(user.uid, existingProfile.role);
        } else {
          setStage('role_select');
        }
      } catch {
        setStage('role_select');
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time bounded notifications listener gated on auth & connectivity
  useEffect(() => {
    if (!authReady || !fbUser || !online) return;
    const notifQuery = query(
      collection(db, 'notifications'),
      where('userId', '==', fbUser.uid),
      limit(20),
    );
    const unsub = onSnapshot(
      notifQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LogobaNotification, 'id'>),
        }));
        items.sort((a, b) => {
          const tsA = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const tsB = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return tsB - tsA;
        });
        setNotifications(items);
      },
      (err) => {
        console.warn('Notifications listener error:', err);
      },
    );
    return () => unsub();
  }, [authReady, fbUser, online]);

  // Deep-link hash listener (#track=order:<id> or #track=ride:<id>)
  useEffect(() => {
    if (!authReady || !fbUser) return;
    const loadFromHash = async () => {
      const hash = window.location.hash;
      const match = hash.match(/^#track=(order|ride):([a-zA-Z0-9_-]+)$/);
      if (!match) return;
      const [, kind, id] = match;
      if (kind === 'order') {
        const ord = await getOrderById(id);
        if (ord) setSharedMission({ type: 'order', data: ord });
      } else {
        const rd = await getRideById(id);
        if (rd) setSharedMission({ type: 'ride', data: rd });
      }
    };
    void loadFromHash();
    const onHash = () => void loadFromHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [authReady, fbUser]);

  // Real-time tracking point listener when SharedTrackModal is open
  useEffect(() => {
    if (!sharedMission || !authReady || !fbUser || !online) {
      setSharedLivePoint(null);
      return;
    }
    const trackId = `${sharedMission.type}_${sharedMission.data.id}`;
    const unsub = onSnapshot(
      doc(db, 'tracking_points', trackId),
      (snap) => {
        if (snap.exists()) {
          setSharedLivePoint(snap.data() as TrackingPoint);
        } else {
          setSharedLivePoint(null);
        }
      },
      () => {
        setSharedLivePoint(null);
      },
    );
    return () => unsub();
  }, [sharedMission, authReady, fbUser, online]);

  const handleToggleDataSaver = () => {
    setDataSaver((prev) => {
      const next = !prev;
      writeLocalCache('dataSaver', next);
      return next;
    });
  };

  const handleToggleLocalHints = () => {
    setShowLocalHints((prev) => {
      const next = !prev;
      writeLocalCache('showLocalHints', next);
      return next;
    });
  };

  const handleCloseSharedMission = () => {
    setSharedMission(null);
    setSharedLivePoint(null);
    if (window.location.hash.startsWith('#track=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleChangeLang = async (next: AppLanguage) => {
    setLang(next);
    writeLocalCache('lang', next);
    if (fbUser && profile) {
      setProfile({ ...profile, language: next });
      try {
        await updateUserLanguage(fbUser.uid, next);
      } catch {
        // Keep local preference even if offline
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGooglePopup();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuthError(
        msg.includes('popup-closed')
          ? tr(lang, 'Fenêtre de connexion fermée.', 'Sign-in window closed.')
          : tr(lang, 'Connexion Google impossible. Réessayez.', 'Google sign-in failed. Please try again.'),
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSelectInitialRole = async (role: UserRole) => {
    if (!fbUser) return;
    setSaving(true);
    try {
      const saved = await upsertUserAndPrivateContact({
        uid: fbUser.uid,
        displayName: fbUser.displayName || 'Utilisateur Logoba',
        email: fbUser.email || '',
        photoUrl: fbUser.photoURL || '',
        role,
        language: lang,
        existingUser: profile,
      });
      setProfile(saved);
      setActiveNav('primary');
      setShowKyc(false);
      setShowAdmin(false);
      setStage('home');
      await refreshData(fbUser.uid, role);
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchRole = async (role: UserRole) => {
    if (!fbUser || !profile || profile.role === role) return;
    setSaving(true);
    try {
      await updateUserRole(fbUser.uid, role);
      setProfile({ ...profile, role });
      setActiveNav('primary');
      await refreshData(fbUser.uid, role);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKyc = async (data: {
    submitForReview: boolean;
    fullName: string;
    phone: string;
    district: string;
    landmark: string;
    idDocumentNumber: string;
    businessName: string;
    businessCategory: string;
    rccmIfu: string;
    shopLat?: number;
    shopLng?: number;
    vehicleType: VehicleType | '';
    vehiclePlate: string;
    driverLicenseNumber: string;
    attachmentSummary: string;
  }) => {
    if (!fbUser || !profile) return;
    setSaving(true);
    try {
      const nextStatus = await saveKycSubmission({
        uid: fbUser.uid,
        role: profile.role,
        email: fbUser.email || '',
        existingKyc: kyc,
        existingUser: profile,
        ...data,
      });
      const updatedKyc = await fetchKycProfile(fbUser.uid);
      setKyc(updatedKyc);
      setProfile({
        ...profile,
        kycStatus: data.submitForReview && profile.kycStatus !== 'verified' ? nextStatus : profile.kycStatus,
        district: data.district,
        landmark: data.landmark,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSeedMarketplace = async () => {
    if (!fbUser) return;
    setSeeding(true);
    try {
      await seedSampleMarketplace(fbUser.uid);
      await refreshData(fbUser.uid, profile?.role);
    } finally {
      setSeeding(false);
    }
  };

  const handleQueueOffline = (
    kind: QueuedAction['kind'],
    label: string,
    payload: Record<string, unknown>,
  ) => {
    const next = enqueueOfflineAction({ kind, label, payload });
    setOfflineQueue(next);
  };

  const handleSyncQueue = async () => {
    if (!online || offlineQueue.length === 0) return;
    setSyncing(true);
    try {
      for (const item of offlineQueue) {
        if (item.kind === 'create_order') {
          await createOrderRecord(item.payload as Parameters<typeof createOrderRecord>[0]);
        } else if (item.kind === 'create_ride') {
          await createRideRecord(item.payload as Parameters<typeof createRideRecord>[0]);
        } else if (item.kind === 'create_product') {
          await createProduct(item.payload as Parameters<typeof createProduct>[0]);
        }
        setOfflineQueue(removeQueuedAction(item.id));
      }
      await refreshData();
    } finally {
      setSyncing(false);
    }
  };

  const renderQuotaBanner = () =>
    quotaBanner ? (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
        <span>
          Google Maps Platform quota reached. If you are the app owner, visit{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-amber-950 hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          for instructions to update your account.
        </span>
      </div>
    ) : null;

  const renderOfflineBar = () =>
    !online || offlineQueue.length > 0 ? (
      <div className="bg-[#FEF8DF] border-b border-[#F2C200] text-[#121915] px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 text-[#9A6F00]" />
          {!online
            ? tr(lang, 'Hors connexion — vos actions sont sauvegardées localement.', 'Offline — actions are queued locally.')
            : tr(lang, `${offlineQueue.length} action(s) prête(s) à synchroniser.`, `${offlineQueue.length} queued action(s) ready to sync.`)}
        </span>
        {online && offlineQueue.length > 0 && (
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncQueue()}
            className="px-3 py-1 rounded-lg bg-[#121915] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            {tr(lang, 'Synchroniser', 'Sync now')}
          </button>
        )}
      </div>
    ) : null;

  const renderContent = () => {
    if (!authReady || stage === 'loading') {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F9F7] gap-4">
          <LogobaMark size={44} />
          <p className="text-sm font-medium text-[#4A554E]">
            {tr(lang, 'Chargement de Logoba...', 'Loading Logoba...')}
          </p>
        </div>
      );
    }

    if (stage === 'auth' || !fbUser) {
      return (
        <OnboardingAuthScreen
          lang={lang}
          onChangeLang={(next) => void handleChangeLang(next)}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          loading={authLoading}
          error={authError}
        />
      );
    }

    if (stage === 'role_select' || !profile) {
      return (
        <RoleSelectScreen
          lang={lang}
          userName={fbUser.displayName?.split(' ')[0] || 'logoba'}
          onSelectRole={(role) => void handleSelectInitialRole(role)}
          saving={saving}
        />
      );
    }

    if (stage === 'kyc') {
      return (
        <div className="min-h-screen bg-[#F8F9F7]">
          <div className="h-1.5 w-full logoba-tricolor" />
          <KycFormScreen
            lang={lang}
            role={profile.role}
            defaultName={profile.displayName}
            existingKyc={kyc}
            status={kyc?.status ?? profile.kycStatus}
            onSave={handleSaveKyc}
            onSkipToHome={() => setStage('home')}
            saving={saving}
          />
        </div>
      );
    }

    // Role-specific navigation labels (max 4 tabs!)
    const navItems: Array<{ slot: NavSlot; label: string; icon: typeof ShoppingBag }> =
      profile.role === 'client'
        ? [
            { slot: 'primary', label: tr(lang, 'Marché', 'Market'), icon: ShoppingBag },
            { slot: 'secondary', label: tr(lang, 'Trajets', 'Rides'), icon: MapPin },
            { slot: 'tertiary', label: tr(lang, 'Suivi', 'Track'), icon: Package },
            { slot: 'account', label: tr(lang, 'Profil', 'Profile'), icon: UserIcon },
          ]
        : profile.role === 'merchant'
          ? [
              { slot: 'primary', label: tr(lang, 'Vitrine', 'Shop'), icon: Store },
              { slot: 'secondary', label: tr(lang, 'Catalogue', 'Catalog'), icon: ShoppingBag },
              { slot: 'tertiary', label: tr(lang, 'Commandes', 'Orders'), icon: ClipboardList },
              { slot: 'account', label: tr(lang, 'Profil', 'Profile'), icon: UserIcon },
            ]
          : [
              { slot: 'primary', label: tr(lang, 'Missions', 'Open'), icon: Bike },
              { slot: 'secondary', label: tr(lang, 'En cours', 'Active'), icon: MapPin },
              { slot: 'tertiary', label: tr(lang, 'Revenus', 'Earnings'), icon: Wallet },
              { slot: 'account', label: tr(lang, 'Profil', 'Profile'), icon: UserIcon },
            ];

    const clientTab: ClientTab =
      activeNav === 'secondary' ? 'mobility' : activeNav === 'tertiary' ? 'orders' : 'market';
    const merchantTab: MerchantTab =
      activeNav === 'secondary' ? 'catalog' : activeNav === 'tertiary' ? 'orders' : 'shop';
    const driverTab: DriverTab =
      activeNav === 'secondary' ? 'active' : activeNav === 'tertiary' ? 'earnings' : 'available';

    return (
      <div className="min-h-screen bg-[#F8F9F7] flex flex-col">
        <div className="h-1 w-full logoba-tricolor shrink-0" />

        {/* Desktop & Mobile Top Header (3-zone contract) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E1E5DF]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-6">
            <button
              type="button"
              onClick={() => {
                setShowAdmin(false);
                setShowKyc(false);
                setActiveNav('primary');
              }}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              <LogobaMark size={28} />
              <span className="font-display text-lg font-extrabold tracking-tight text-[#121915] whitespace-nowrap">
                Logoba
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              {navItems.map((item) => (
                <button
                  key={item.slot}
                  type="button"
                  onClick={() => {
                    setShowAdmin(false);
                    setShowKyc(false);
                    setActiveNav(item.slot);
                  }}
                  className={`py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    activeNav === item.slot && !showAdmin && !showKyc
                      ? 'border-[#008A3E] text-[#121915] font-semibold'
                      : 'border-transparent text-[#4A554E] hover:text-[#121915]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton lang={lang} variant="compact" />
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={tr(lang, 'Notifications', 'Notifications')}
                className="relative min-h-[36px] min-w-[36px] px-2 rounded-lg bg-[#F1F3EF] hover:bg-[#E1E5DF] text-[#121915] inline-flex items-center justify-center cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C81E2B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleChangeLang(lang === 'fr' ? 'en' : 'fr')}
                className="min-h-[36px] px-3 rounded-lg bg-[#F1F3EF] hover:bg-[#E1E5DF] text-xs font-semibold text-[#121915] cursor-pointer whitespace-nowrap"
              >
                {lang === 'fr' ? 'EN' : 'FR'}
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          {showAdmin && isAdminUser ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setShowAdmin(false)}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white hover:bg-[#F1F3EF] text-xs font-semibold text-[#121915] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {tr(lang, 'Retour au profil', 'Back to profile')}
              </button>
              <AdminPanel lang={lang} />
            </div>
          ) : showKyc && activeNav === 'account' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setShowKyc(false)}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white hover:bg-[#F1F3EF] text-xs font-semibold text-[#121915] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {tr(lang, 'Retour au profil', 'Back to profile')}
              </button>
              <KycFormScreen
                lang={lang}
                role={profile.role}
                defaultName={profile.displayName}
                existingKyc={kyc}
                status={kyc?.status ?? profile.kycStatus}
                onSave={handleSaveKyc}
                onSkipToHome={() => setShowKyc(false)}
                saving={saving}
              />
            </div>
          ) : activeNav === 'account' ? (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="bg-white border border-[#E1E5DF] rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#008A3E]">
                      {ROLE_LABELS[profile.role][lang]} · {KYC_STATUS_LABELS[kyc?.status ?? profile.kycStatus][lang]}
                    </p>
                    <h1 className="text-2xl font-extrabold text-[#121915]">{profile.displayName}</h1>
                    <p className="text-xs text-[#4A554E]">
                      {profile.district || tr(lang, 'Quartier non renseigné', 'No district set')}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E1E5DF] space-y-2">
                  <p className="text-xs font-semibold text-[#121915]">
                    {tr(lang, 'Changer de rôle', 'Switch role')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['client', 'merchant', 'driver'] as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSwitchRole(r)}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          profile.role === r
                            ? 'bg-[#008A3E] border-[#008A3E] text-white'
                            : 'bg-white border-[#D4DAD2] text-[#121915] hover:bg-[#F1F3EF]'
                        }`}
                      >
                        {ROLE_LABELS[r][lang]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E1E5DF] space-y-3">
                  <p className="text-xs font-semibold text-[#121915]">
                    {tr(lang, 'Préférences terrain', 'Field preferences')}
                  </p>
                  <button
                    type="button"
                    onClick={handleToggleDataSaver}
                    className={`w-full min-h-[48px] px-4 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      dataSaver
                        ? 'bg-[#EBF5EE] border-[#008A3E]/40 text-[#006B30]'
                        : 'bg-[#F8F9F7] border-[#D4DAD2] text-[#121915]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
                      <EyeOff className="w-4 h-4 shrink-0" />
                      {tr(lang, 'Mode économie de données (2G/3G)', 'Data saver mode (2G/3G)')}
                    </span>
                    <span className="text-xs font-bold">
                      {dataSaver ? tr(lang, 'Activé', 'On') : tr(lang, 'Désactivé', 'Off')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleLocalHints}
                    className={`w-full min-h-[48px] px-4 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      showLocalHints
                        ? 'bg-[#FEF8DF] border-[#F2C200] text-[#121915]'
                        : 'bg-[#F8F9F7] border-[#D4DAD2] text-[#121915]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
                      <Languages className="w-4 h-4 shrink-0" />
                      {tr(lang, 'Repères locaux Mooré / Dioula', 'Mooré / Dioula quick hints')}
                    </span>
                    <span className="text-xs font-bold">
                      {showLocalHints ? tr(lang, 'Activé', 'On') : tr(lang, 'Désactivé', 'Off')}
                    </span>
                  </button>
                </div>

                <PWAInstallButton lang={lang} variant="full" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowKyc(true)}
                    className="min-h-[48px] px-4 rounded-xl border border-[#008A3E]/35 bg-[#EBF5EE]/70 hover:bg-[#EBF5EE] text-sm font-semibold text-[#006B30] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#008A3E]" />
                    <span>
                      {tr(lang, 'Vérification KYC', 'KYC verification')} · {KYC_STATUS_LABELS[kyc?.status ?? profile.kycStatus][lang]}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setArchOpen(true)}
                    className="min-h-[48px] px-4 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] hover:bg-[#F1F3EF] text-sm font-semibold text-[#121915] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#121915]" />
                    {tr(lang, 'Architecture & Checklist', 'Architecture & Checklist')}
                  </button>
                </div>

                {isAdminUser && (
                  <button
                    type="button"
                    onClick={() => setShowAdmin(true)}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-[#C81E2B]/30 bg-[#FCEEEF]/60 hover:bg-[#FCEEEF] text-[#A01520] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    {tr(lang, 'Administration & validation KYC', 'Admin & KYC review')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void signOutLogoba()}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#FCEEEF] hover:bg-[#F9DADF] text-[#A01520] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  {tr(lang, 'Se déconnecter', 'Sign out')}
                </button>
              </div>
            </div>
          ) : profile.role === 'client' ? (
            <ClientWorkspace
              uid={fbUser.uid}
              userPhone={kyc?.phone}
              lang={lang}
              tab={clientTab}
              online={online}
              dataSaver={dataSaver}
              showLocalHints={showLocalHints}
              merchants={merchants}
              products={products}
              orders={orders}
              rides={rides}
              onRefreshData={() => refreshData()}
              onSeedMarketplace={handleSeedMarketplace}
              onQueueOffline={handleQueueOffline}
              seeding={seeding}
            />
          ) : profile.role === 'merchant' ? (
            <MerchantWorkspace
              uid={fbUser.uid}
              lang={lang}
              tab={merchantTab}
              online={online}
              merchants={merchants}
              products={products}
              orders={orders}
              onRefreshData={() => refreshData()}
              onQueueOffline={handleQueueOffline}
            />
          ) : (
            <DriverWorkspace
              uid={fbUser.uid}
              lang={lang}
              tab={driverTab}
              online={online}
              orders={orders}
              rides={rides}
              onRefreshData={() => refreshData()}
            />
          )}
        </main>

        {/* Fixed Mobile Bottom Navigation (3-4 tabs max, <= 15% sticky height cap) */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E1E5DF] pb-safe">
          <div className={`grid ${navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-4'} h-16 items-center`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.slot;
              return (
                <button
                  key={item.slot}
                  type="button"
                  onClick={() => {
                    setShowAdmin(false);
                    setShowKyc(false);
                    setActiveNav(item.slot);
                  }}
                  className={`flex flex-col items-center justify-center min-h-[48px] gap-1 text-[11px] font-semibold cursor-pointer ${
                    isActive && !showAdmin && !showKyc ? 'text-[#008A3E]' : 'text-[#4A554E]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="truncate max-w-[76px]">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <ArchitectureDrawer open={archOpen} onClose={() => setArchOpen(false)} lang={lang} />
        <NotificationsDrawer
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          lang={lang}
          items={notifications}
        />
        <SharedTrackModal
          lang={lang}
          online={online}
          mission={sharedMission}
          livePoint={sharedLivePoint}
          onClose={handleCloseSharedMission}
        />
      </div>
    );
  };

  return (
    <>
      {renderQuotaBanner()}
      {renderOfflineBar()}
      {mapsApiKey ? (
        <APIProvider apiKey={mapsApiKey} language={lang} region="BF">
          {renderContent()}
        </APIProvider>
      ) : (
        renderContent()
      )}
    </>
  );
}
