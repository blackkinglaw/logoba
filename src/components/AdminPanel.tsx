import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import {
  listAllKycForAdmin,
  listAllOrdersForAdmin,
  listAllRidesForAdmin,
  reviewKycByAdmin,
} from '../lib/firestoreService';
import { formatFcfa, KYC_STATUS_LABELS, ROLE_LABELS, tr } from '../lib/i18n';
import type { AppLanguage, KycProfile, Order, Ride } from '../types/logoba';

interface AdminPanelProps {
  lang: AppLanguage;
}

export function AdminPanel({ lang }: AdminPanelProps) {
  const [kycList, setKycList] = useState<KycProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [noteByUid, setNoteByUid] = useState<Record<string, string>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [k, o, r] = await Promise.all([
        listAllKycForAdmin(),
        listAllOrdersForAdmin(),
        listAllRidesForAdmin(),
      ]);
      setKycList(k);
      setOrders(o);
      setRides(r);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleDecision = async (uid: string, decision: 'verified' | 'rejected') => {
    setBusyUid(uid);
    setNotice(null);
    try {
      await reviewKycByAdmin({
        targetUid: uid,
        decision,
        reviewNote:
          noteByUid[uid] ||
          (decision === 'verified'
            ? 'Dossier validé par Logoba.'
            : 'Merci de compléter vos informations et pièces.'),
      });
      await loadAll();
      setNotice(
        decision === 'verified'
          ? tr(lang, 'Dossier approuvé et utilisateur notifié.', 'KYC approved and user notified.')
          : tr(lang, 'Dossier rejeté avec motif envoyé.', 'KYC rejected with note sent.'),
      );
    } finally {
      setBusyUid(null);
    }
  };

  const pendingCount = kycList.filter((k) => k.status === 'pending_review').length;
  const gmvFcfa =
    orders.reduce((sum, o) => sum + (o.totalFcfa || 0), 0) +
    rides.reduce((sum, r) => sum + (r.fareFcfa || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#C81E2B]">
            {tr(lang, 'Administration Logoba', 'Logoba Admin')}
          </p>
          <h1 className="text-2xl font-extrabold text-[#121915]">
            {tr(lang, 'Supervision & validation KYC', 'Supervision & KYC review')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="min-h-[42px] px-4 rounded-xl border border-[#D4DAD2] bg-white text-xs font-semibold cursor-pointer"
        >
          {tr(lang, 'Actualiser', 'Refresh')}
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'KYC en attente', 'Pending KYC')}</p>
          <p className="text-2xl font-extrabold text-[#C81E2B] tabular-nums">{pendingCount}</p>
        </div>
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Commandes', 'Orders')}</p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">{orders.length}</p>
        </div>
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Trajets', 'Rides')}</p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">{rides.length}</p>
        </div>
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-4">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Volume total', 'Total GMV')}</p>
          <p className="text-xl font-extrabold text-[#008A3E] tabular-nums">{formatFcfa(gmvFcfa)}</p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#121915] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#008A3E]" />
          {tr(lang, 'Dossiers KYC soumis', 'Submitted KYC profiles')}
        </h2>

        {loading ? (
          <p className="text-sm text-[#4A554E]">{tr(lang, 'Chargement...', 'Loading...')}</p>
        ) : kycList.length === 0 ? (
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-6 text-sm text-[#4A554E]">
            {tr(lang, 'Aucun dossier KYC enregistré.', 'No KYC files submitted yet.')}
          </div>
        ) : (
          <div className="space-y-3">
            {kycList.map((k) => (
              <div key={k.uid} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#008A3E]">
                      {ROLE_LABELS[k.role][lang]} · {KYC_STATUS_LABELS[k.status][lang]}
                    </p>
                    <h3 className="text-base font-bold text-[#121915]">{k.fullName}</h3>
                    <p className="text-xs text-[#4A554E]">
                      {k.district || '—'}
                      {k.businessName ? ` · ${k.businessName}` : ''}
                      {k.vehicleType ? ` · ${k.vehicleType} (${k.vehiclePlate || '—'})` : ''}
                    </p>
                    {k.attachmentSummary && (
                      <p className="text-xs text-[#4A554E] mt-1">{k.attachmentSummary}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={noteByUid[k.uid] ?? ''}
                    onChange={(e) => setNoteByUid((prev) => ({ ...prev, [k.uid]: e.target.value }))}
                    placeholder={tr(lang, 'Note ou motif (optionnel)...', 'Review note (optional)...')}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#D4DAD2] text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyUid === k.uid}
                    onClick={() => void handleDecision(k.uid, 'verified')}
                    className="min-h-[42px] px-4 rounded-xl bg-[#008A3E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {tr(lang, 'Approuver', 'Approve')}
                  </button>
                  <button
                    type="button"
                    disabled={busyUid === k.uid}
                    onClick={() => void handleDecision(k.uid, 'rejected')}
                    className="min-h-[42px] px-4 rounded-xl bg-[#FCEEEF] text-[#A01520] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="w-4 h-4" />
                    {tr(lang, 'Rejeter', 'Reject')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
