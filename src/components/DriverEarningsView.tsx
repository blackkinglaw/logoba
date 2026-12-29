import { useMemo, useState } from 'react';
import {
  Bike,
  Download,
  Package,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatFcfa, tr, VEHICLE_LABELS } from '../lib/i18n';
import { getPaymentLabel } from '../lib/payments';
import type { AppLanguage, Order, PaymentMethod, Ride } from '../types/logoba';

type PeriodFilter = 'all' | 'today' | 'week' | 'month';

interface EarningsRow {
  id: string;
  kind: 'order' | 'ride';
  title: string;
  route: string;
  distanceKm: number;
  amountFcfa: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  paymentStatus: string;
  timestampMs: number;
}

interface DriverEarningsViewProps {
  uid: string;
  lang: AppLanguage;
  orders: Order[];
  rides: Ride[];
  onRefreshData: () => Promise<void>;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === 'object') {
    const ts = val as { seconds?: number; toMillis?: () => number };
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  }
  return 0;
}

function formatDateTime(ms: number, lang: AppLanguage): string {
  if (!ms) return tr(lang, 'Date récente', 'Recent');
  try {
    return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-BF' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

export function DriverEarningsView({
  uid,
  lang,
  orders,
  rides,
  onRefreshData,
}: DriverEarningsViewProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const allCompletedRows = useMemo<EarningsRow[]>(() => {
    const deliveredOrders: EarningsRow[] = orders
      .filter((o) => o.driverId === uid && o.status === 'delivered')
      .map((o) => ({
        id: o.id,
        kind: 'order',
        title: o.itemSummary,
        route: `${o.pickupLabel} → ${o.dropoffLabel}`,
        distanceKm: o.distanceKm,
        amountFcfa: o.deliveryFeeFcfa,
        paymentMethod: o.paymentMethod,
        paymentRef: o.paymentRef,
        paymentStatus: o.paymentStatus,
        timestampMs: toTimestampMs(o.updatedAt) || toTimestampMs(o.createdAt),
      }));

    const completedRides: EarningsRow[] = rides
      .filter((r) => r.driverId === uid && r.status === 'completed')
      .map((r) => ({
        id: r.id,
        kind: 'ride',
        title: VEHICLE_LABELS[r.vehicleType][lang],
        route: `${r.pickupLabel} → ${r.dropoffLabel}`,
        distanceKm: r.distanceKm,
        amountFcfa: r.fareFcfa,
        paymentMethod: r.paymentMethod,
        paymentRef: r.paymentRef,
        paymentStatus: r.paymentStatus,
        timestampMs: toTimestampMs(r.updatedAt) || toTimestampMs(r.createdAt),
      }));

    return [...deliveredOrders, ...completedRides].sort(
      (a, b) => b.timestampMs - a.timestampMs,
    );
  }, [orders, rides, uid, lang]);

  const filteredRows = useMemo(() => {
    if (period === 'all') return allCompletedRows;
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();

    const cutoff =
      period === 'today'
        ? startOfToday
        : period === 'week'
          ? startOfToday - 6 * 24 * 60 * 60 * 1000
          : new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return allCompletedRows.filter((row) => row.timestampMs >= cutoff);
  }, [allCompletedRows, period]);

  const pendingAmountFcfa = useMemo(() => {
    const activeOrdersSum = orders
      .filter((o) => o.driverId === uid && !['delivered', 'cancelled'].includes(o.status))
      .reduce((sum, o) => sum + o.deliveryFeeFcfa, 0);
    const activeRidesSum = rides
      .filter((r) => r.driverId === uid && !['completed', 'cancelled'].includes(r.status))
      .reduce((sum, r) => sum + r.fareFcfa, 0);
    return activeOrdersSum + activeRidesSum;
  }, [orders, rides, uid]);

  const stats = useMemo(() => {
    let deliveryTotal = 0;
    let deliveryCount = 0;
    let rideTotal = 0;
    let rideCount = 0;
    let distanceTotal = 0;
    const byPayment: Record<PaymentMethod, number> = {
      cash_on_delivery: 0,
      orange_money: 0,
      wave: 0,
      mtn_momo: 0,
      wallet: 0,
    };

    for (const row of filteredRows) {
      if (row.kind === 'order') {
        deliveryTotal += row.amountFcfa;
        deliveryCount += 1;
      } else {
        rideTotal += row.amountFcfa;
        rideCount += 1;
      }
      distanceTotal += row.distanceKm || 0;
      byPayment[row.paymentMethod] = (byPayment[row.paymentMethod] || 0) + row.amountFcfa;
    }

    const total = deliveryTotal + rideTotal;
    const count = deliveryCount + rideCount;
    const average = count > 0 ? Math.round(total / count) : 0;

    return {
      total,
      count,
      average,
      deliveryTotal,
      deliveryCount,
      rideTotal,
      rideCount,
      distanceTotal: Number(distanceTotal.toFixed(1)),
      byPayment,
    };
  }, [filteredRows]);

  const deliveryPct = stats.total > 0 ? Math.round((stats.deliveryTotal / stats.total) * 100) : 0;
  const ridePct = stats.total > 0 ? 100 - deliveryPct : 0;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshData();
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Mission', 'Trajet', 'Distance km', 'Paiement', 'Gain FCFA'];
    const lines = filteredRows.map((r) => [
      `"${formatDateTime(r.timestampMs, lang)}"`,
      r.kind === 'order' ? 'Livraison' : 'Trajet',
      `"${r.title.replace(/"/g, '""')}"`,
      `"${r.route.replace(/"/g, '""')}"`,
      r.distanceKm,
      `"${getPaymentLabel(r.paymentMethod, lang)}"`,
      r.amountFcfa,
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logoba-revenus-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const paymentKeys: PaymentMethod[] = [
    'cash_on_delivery',
    'orange_money',
    'wave',
    'mtn_momo',
    'wallet',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#008A3E]">
            {tr(lang, 'Espace Livreur / Conducteur', 'Driver / Courier Hub')}
          </p>
          <h1 className="text-2xl font-extrabold text-[#121915]">
            {tr(lang, 'Mes revenus', 'My earnings')}
          </h1>
          <p className="text-sm text-[#4A554E]">
            {tr(
              lang,
              'Suivez vos gains encaissés, vos courses en attente et le détail par moyen de paiement.',
              'Track your completed earnings, pending missions, and breakdown by payment method.',
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            className="min-h-[42px] px-4 rounded-xl border border-[#D4DAD2] bg-white hover:bg-[#F1F3EF] text-xs font-semibold text-[#121915] cursor-pointer disabled:opacity-60"
          >
            {refreshing ? tr(lang, 'Actualisation...', 'Refreshing...') : tr(lang, 'Actualiser', 'Refresh')}
          </button>
          <button
            type="button"
            disabled={filteredRows.length === 0}
            onClick={handleExportCsv}
            className="min-h-[42px] px-4 rounded-xl bg-[#121915] hover:bg-[#1E2A23] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            {tr(lang, 'Exporter CSV', 'Export CSV')}
          </button>
        </div>
      </div>

      {/* Period Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: tr(lang, 'Tout', 'All time') },
            { id: 'today', label: tr(lang, 'Aujourd’hui', 'Today') },
            { id: 'week', label: tr(lang, '7 jours', '7 days') },
            { id: 'month', label: tr(lang, 'Ce mois', 'This month') },
          ] as Array<{ id: PeriodFilter; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPeriod(item.id)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              period === item.id
                ? 'bg-[#008A3E] text-white'
                : 'bg-white border border-[#E1E5DF] text-[#4A554E] hover:text-[#121915]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#4A554E] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#008A3E]" />
            {tr(lang, 'Gains encaissés', 'Total earned')}
          </p>
          <p className="text-2xl font-extrabold text-[#008A3E] tabular-nums">
            {formatFcfa(stats.total)}
          </p>
        </div>

        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#4A554E]">
            {tr(lang, 'Missions terminées', 'Completed missions')}
          </p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">
            {stats.count}
          </p>
          <p className="text-xs text-[#4A554E] tabular-nums">
            {stats.deliveryCount} {tr(lang, 'livr.', 'deliv.')} · {stats.rideCount} {tr(lang, 'trajets', 'rides')}
          </p>
        </div>

        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-1">
          <p className="text-xs text-[#4A554E] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#121915]" />
            {tr(lang, 'Gain moyen / course', 'Avg per mission')}
          </p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">
            {formatFcfa(stats.average)}
          </p>
          <p className="text-xs text-[#4A554E] tabular-nums">
            {stats.distanceTotal} km {tr(lang, 'parcourus', 'driven')}
          </p>
        </div>

        <div className="bg-[#FEF8DF]/70 border border-[#F2C200] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-[#7A5900]">
            {tr(lang, 'En cours à encaisser', 'Active pending')}
          </p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">
            {formatFcfa(pendingAmountFcfa)}
          </p>
        </div>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#121915]">
            {tr(lang, 'Répartition par activité', 'Breakdown by service')}
          </h2>

          <div className="h-3 w-full rounded-full bg-[#EAECE8] overflow-hidden flex">
            {deliveryPct > 0 && (
              <div
                className="h-full bg-[#008A3E] transition-all"
                style={{ width: `${deliveryPct}%` }}
              />
            )}
            {ridePct > 0 && (
              <div
                className="h-full bg-[#C81E2B] transition-all"
                style={{ width: `${ridePct}%` }}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
            <div className="p-3 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] space-y-1">
              <p className="text-xs text-[#4A554E] flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#008A3E]" />
                {tr(lang, 'Livraisons', 'Deliveries')} ({deliveryPct}%)
              </p>
              <p className="text-base font-extrabold text-[#121915]">
                {formatFcfa(stats.deliveryTotal)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] space-y-1">
              <p className="text-xs text-[#4A554E] flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C81E2B]" />
                {tr(lang, 'Trajets', 'Rides')} ({ridePct}%)
              </p>
              <p className="text-base font-extrabold text-[#121915]">
                {formatFcfa(stats.rideTotal)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#121915]">
            {tr(lang, 'Détail par moyen de paiement', 'By payment method')}
          </h2>
          <div className="space-y-2">
            {paymentKeys.map((key) => {
              const amount = stats.byPayment[key] || 0;
              if (amount === 0 && key === 'wallet') return null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-[#E1E5DF]"
                >
                  <span className="font-medium text-[#121915]">
                    {getPaymentLabel(key, lang)}
                  </span>
                  <span className="font-bold text-[#121915] tabular-nums">
                    {formatFcfa(amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Completed Missions History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#121915]">
          {tr(lang, 'Historique des gains', 'Earnings history')} ({filteredRows.length})
        </h2>

        {filteredRows.length === 0 ? (
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center space-y-2">
            <Wallet className="w-8 h-8 text-[#008A3E] mx-auto" />
            <p className="text-base font-bold text-[#121915]">
              {tr(lang, 'Aucun gain sur cette période', 'No earnings in this period')}
            </p>
            <p className="text-xs text-[#4A554E] max-w-sm mx-auto">
              {tr(
                lang,
                'Terminez une livraison ou un trajet pour voir apparaître vos gains ici automatiquement.',
                'Complete a delivery or ride to see your earnings appear here automatically.',
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRows.map((row) => (
              <div
                key={`${row.kind}_${row.id}`}
                className="bg-white border border-[#E1E5DF] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      row.kind === 'order'
                        ? 'bg-[#EBF5EE] text-[#008A3E]'
                        : 'bg-[#FCEEEF] text-[#C81E2B]'
                    }`}
                  >
                    {row.kind === 'order' ? (
                      <Package className="w-5 h-5" />
                    ) : (
                      <Bike className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-[#121915] truncate">{row.title}</p>
                    <p className="text-xs text-[#4A554E] truncate">{row.route}</p>
                    <p className="text-xs text-[#6A756E] tabular-nums">
                      {formatDateTime(row.timestampMs, lang)} · {row.distanceKm} km ·{' '}
                      {getPaymentLabel(row.paymentMethod, lang)}
                      {row.paymentRef ? ` · Ref: ${row.paymentRef}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                  <span className="text-base font-extrabold text-[#008A3E] tabular-nums">
                    +{formatFcfa(row.amountFcfa)}
                  </span>
                  <span className="text-[11px] font-semibold text-[#006B30]">
                    {row.paymentStatus === 'paid'
                      ? tr(lang, 'Payé', 'Paid')
                      : tr(lang, 'En attente', 'Pending')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
