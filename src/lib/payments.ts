import type { AppLanguage, PaymentMethod } from '../types/logoba';

export interface PaymentProviderOption {
  id: PaymentMethod;
  label: string;
  subtitleFr: string;
  subtitleEn: string;
  accentHex: string;
  instantReady: boolean;
}

export const PAYMENT_PROVIDERS: PaymentProviderOption[] = [
  {
    id: 'orange_money',
    label: 'Orange Money',
    subtitleFr: 'Paiement mobile #144#',
    subtitleEn: 'Mobile Money #144#',
    accentHex: '#E06000',
    instantReady: false,
  },
  {
    id: 'wave',
    label: 'Wave',
    subtitleFr: 'Transfert rapide sans frais cachés',
    subtitleEn: 'Fast mobile transfer',
    accentHex: '#0077B6',
    instantReady: false,
  },
  {
    id: 'mtn_momo',
    label: 'Moov / MTN MoMo',
    subtitleFr: 'Portefeuille Mobile Money',
    subtitleEn: 'Mobile Money wallet',
    accentHex: '#B48300',
    instantReady: false,
  },
  {
    id: 'cash_on_delivery',
    label: 'Espèces',
    subtitleFr: 'À la livraison ou fin de course',
    subtitleEn: 'Cash on delivery / arrival',
    accentHex: '#008A3E',
    instantReady: true,
  },
  {
    id: 'wallet',
    label: 'Portefeuille Logoba',
    subtitleFr: 'Solde interne (bientôt)',
    subtitleEn: 'In-app balance (coming soon)',
    accentHex: '#121915',
    instantReady: false,
  },
];

export function getPaymentLabel(method: PaymentMethod, lang: AppLanguage): string {
  const found = PAYMENT_PROVIDERS.find((p) => p.id === method);
  if (!found) return method;
  if (method === 'cash_on_delivery') return lang === 'fr' ? 'Espèces' : 'Cash';
  if (method === 'wallet') return lang === 'fr' ? 'Portefeuille Logoba' : 'Logoba Wallet';
  return found.label;
}
