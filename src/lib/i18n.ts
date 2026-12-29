import type { AppLanguage, BusinessCategory, KycStatus, OrderStatus, RideStatus, UserRole, VehicleType } from '../types/logoba';

export const CATEGORY_LABELS: Record<BusinessCategory, Record<AppLanguage, string>> = {
  boutique: { fr: 'Boutique', en: 'Shop' },
  atelier: { fr: 'Atelier', en: 'Workshop' },
  pepiniere: { fr: 'Pépinière', en: 'Nursery' },
  services: { fr: 'Services', en: 'Services' },
  grossiste: { fr: 'Grossiste', en: 'Wholesaler' },
};

export const ROLE_LABELS: Record<UserRole, Record<AppLanguage, string>> = {
  client: { fr: 'Client', en: 'Customer' },
  merchant: { fr: 'Commerçant', en: 'Merchant' },
  driver: { fr: 'Livreur / Conducteur', en: 'Courier / Driver' },
};

export const VEHICLE_LABELS: Record<VehicleType, Record<AppLanguage, string>> = {
  moto: { fr: 'Moto', en: 'Motorbike' },
  tricycle: { fr: 'Tricycle', en: 'Tricycle' },
  car: { fr: 'Voiture / VTC', en: 'Car / Ride' },
};

export const KYC_STATUS_LABELS: Record<KycStatus, Record<AppLanguage, string>> = {
  draft: { fr: 'Brouillon', en: 'Draft' },
  pending_review: { fr: 'En vérification', en: 'Pending review' },
  verified: { fr: 'Vérifié', en: 'Verified' },
  rejected: { fr: 'À corriger', en: 'Needs update' },
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, Record<AppLanguage, string>> = {
  pending: { fr: 'En attente', en: 'Pending' },
  accepted_merchant: { fr: 'Confirmée boutique', en: 'Confirmed' },
  ready_pickup: { fr: 'Prête à enlever', en: 'Ready for pickup' },
  assigned: { fr: 'Livreur assigné', en: 'Courier assigned' },
  in_transit: { fr: 'En cours de livraison', en: 'In transit' },
  delivered: { fr: 'Livrée', en: 'Delivered' },
  cancelled: { fr: 'Annulée', en: 'Cancelled' },
};

export const RIDE_STATUS_LABELS: Record<RideStatus, Record<AppLanguage, string>> = {
  requested: { fr: 'Recherche conducteur', en: 'Finding driver' },
  accepted: { fr: 'Conducteur assigné', en: 'Driver assigned' },
  arriving: { fr: 'En approche', en: 'Arriving' },
  in_progress: { fr: 'Trajet en cours', en: 'In progress' },
  completed: { fr: 'Terminé', en: 'Completed' },
  cancelled: { fr: 'Annulé', en: 'Cancelled' },
};

export function tr(lang: AppLanguage, fr: string, en: string): string {
  return lang === 'fr' ? fr : en;
}

export function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`;
}
