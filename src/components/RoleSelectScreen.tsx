import { ArrowRight, Bike, ShoppingBag, Store } from 'lucide-react';
import { LogobaMark } from './LogobaMark';
import { tr } from '../lib/i18n';
import type { AppLanguage, UserRole } from '../types/logoba';

interface RoleSelectScreenProps {
  lang: AppLanguage;
  userName: string;
  onSelectRole: (role: UserRole) => void;
  saving: boolean;
}

export function RoleSelectScreen({
  lang,
  userName,
  onSelectRole,
  saving,
}: RoleSelectScreenProps) {
  const options: Array<{
    role: UserRole;
    title: string;
    subtitle: string;
    detail: string;
    icon: typeof ShoppingBag;
    accentBg: string;
    accentText: string;
  }> = [
    {
      role: 'client',
      title: tr(lang, 'Client', 'Customer'),
      subtitle: tr(lang, 'Acheter, livrer ou se déplacer', 'Shop, send parcels or ride'),
      detail: tr(
        lang,
        'Accédez aux boutiques locales, commandez un colis ou réservez une moto, un tricycle ou un VTC.',
        'Browse local shops, send a parcel, or book a motorbike, tricycle or car ride.',
      ),
      icon: ShoppingBag,
      accentBg: 'bg-[#EBF5EE]',
      accentText: 'text-[#008A3E]',
    },
    {
      role: 'merchant',
      title: tr(lang, 'Commerçant', 'Merchant'),
      subtitle: tr(lang, 'Boutique, atelier, pépinière, grossiste', 'Shop, workshop, nursery, wholesale'),
      detail: tr(
        lang,
        'Créez votre vitrine, gérez vos produits en gros/détail et préparez vos commandes.',
        'Publish your storefront, manage retail/wholesale products and fulfill orders.',
      ),
      icon: Store,
      accentBg: 'bg-[#FEF8DF]',
      accentText: 'text-[#9A6F00]',
    },
    {
      role: 'driver',
      title: tr(lang, 'Livreur / Conducteur', 'Courier / Driver'),
      subtitle: tr(lang, 'Courses et transport de personnes', 'Deliveries and passenger rides'),
      detail: tr(
        lang,
        'Acceptez des missions de livraison ou de trajet avec votre moto, tricycle ou voiture.',
        'Accept delivery or ride missions using your motorbike, tricycle or car.',
      ),
      icon: Bike,
      accentBg: 'bg-[#FCEEEF]',
      accentText: 'text-[#C81E2B]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9F7] flex flex-col">
      <div className="h-1.5 w-full logoba-tricolor shrink-0" />
      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-10 flex flex-col justify-center gap-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <LogobaMark size={30} />
            <span className="font-display text-lg font-extrabold text-[#121915]">Logoba</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#121915]">
            {tr(lang, `Bienvenue ${userName}, choisissez votre rôle`, `Welcome ${userName}, choose your role`)}
          </h1>
          <p className="text-sm sm:text-base text-[#4A554E] max-w-xl">
            {tr(
              lang,
              'Le formulaire de vérification (KYC) et votre écran d’accueil s’adapteront automatiquement à votre activité. Vous pourrez aussi basculer plus tard.',
              'Verification (KYC) and your home screen automatically adapt to your activity. You can also switch later.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {options.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.role}
                type="button"
                disabled={saving}
                onClick={() => onSelectRole(item.role)}
                className="group text-left bg-white border border-[#D4DAD2] hover:border-[#008A3E] rounded-2xl p-6 flex flex-col justify-between gap-6 transition-colors min-h-[210px] cursor-pointer disabled:opacity-60"
              >
                <div className="space-y-4">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${item.accentBg} ${item.accentText}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-[#121915]">{item.title}</h2>
                    <p className="text-xs font-semibold text-[#008A3E]">{item.subtitle}</p>
                    <p className="text-sm text-[#4A554E] leading-relaxed pt-1">{item.detail}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-sm font-semibold text-[#121915] group-hover:text-[#008A3E]">
                  <span>{tr(lang, 'Sélectionner', 'Select')}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
