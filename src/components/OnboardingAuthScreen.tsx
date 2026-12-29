import { Bike, Package, ShieldCheck, Store } from 'lucide-react';
import { LogobaMark } from './LogobaMark';
import { LOGOBA_IMAGES } from '../lib/assets';
import { tr } from '../lib/i18n';
import type { AppLanguage } from '../types/logoba';

interface OnboardingAuthScreenProps {
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  onGoogleSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export function OnboardingAuthScreen({
  lang,
  onChangeLang,
  onGoogleSignIn,
  loading,
  error,
}: OnboardingAuthScreenProps) {
  return (
    <div className="min-h-screen bg-[#F8F9F7] flex flex-col">
      {/* Subtle Burkina tricolor top bar */}
      <div className="h-1.5 w-full logoba-tricolor shrink-0" />

      {/* Clean single-row header */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <LogobaMark size={32} />
          <span className="font-display text-xl font-extrabold tracking-tight text-[#121915] whitespace-nowrap">
            Logoba
          </span>
        </div>

        <div className="flex items-center gap-1 bg-[#F1F3EF] p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeLang('fr')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              lang === 'fr' ? 'bg-white text-[#121915] shadow-sm' : 'text-[#4A554E] hover:text-[#121915]'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              lang === 'en' ? 'bg-white text-[#121915] shadow-sm' : 'text-[#4A554E] hover:text-[#121915]'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 lg:py-10 flex flex-col gap-10">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-semibold text-[#008A3E]">
                {tr(
                  lang,
                  'Burkina Faso · Afrique de l’Ouest',
                  'Burkina Faso · West Africa',
                )}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.1] text-[#121915]">
                {tr(
                  lang,
                  'Achetez local, livrez vite, déplacez-vous sereinement.',
                  'Shop local, deliver fast, move with confidence.',
                )}
              </h1>
              <p className="text-base text-[#4A554E] leading-relaxed max-w-prose">
                {tr(
                  lang,
                  'Logoba réunit boutiques, pépinières, artisans, livreurs et conducteurs dans une seule application claire et légère, pensée pour le terrain.',
                  'Logoba connects local shops, nurseries, workshops, couriers and drivers in one clear, low-bandwidth app built for the field.',
                )}
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[54px] px-5 py-3.5 rounded-xl bg-[#008A3E] hover:bg-[#006B30] disabled:opacity-60 text-white font-semibold text-base flex items-center justify-center gap-3 shadow-sm transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-white text-[#121915] flex items-center justify-center text-xs font-extrabold">
                  G
                </span>
                <span>
                  {loading
                    ? tr(lang, 'Connexion en cours...', 'Signing in...')
                    : tr(lang, 'Continuer avec Google', 'Continue with Google')}
                </span>
              </button>

              {error && (
                <div className="p-3 rounded-xl bg-[#FCEEEF] border border-[#C81E2B]/25 text-sm text-[#A01520]">
                  {error}
                </div>
              )}

              <p className="text-xs text-[#4A554E] leading-relaxed">
                {tr(
                  lang,
                  'Connexion sécurisée Google OAuth 2.0. Le fallback téléphone/OTP s’active dès la configuration du fournisseur Phone dans la console Firebase.',
                  'Secured by Google OAuth 2.0. Phone/OTP fallback activates once Phone auth is enabled in Firebase Console.',
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-xs text-[#4A554E] border-t border-[#E1E5DF]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#008A3E]" />
                {tr(lang, 'KYC adapté au rôle', 'Role-based KYC')}
              </span>
              <span aria-hidden="true">·</span>
              <span>{tr(lang, 'Mode 2G/3G hors ligne', '2G/3G offline queue')}</span>
              <span aria-hidden="true">·</span>
              <span>FCFA · Mobile Money</span>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[360px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-[#E1E5DF] bg-[#EAECE8]">
            <img
              src={LOGOBA_IMAGES.hero}
              alt={tr(lang, 'Livreur à moto dans les rues ensoleillées de Ouagadougou', 'Motorbike courier on a sunlit avenue in Ouagadougou')}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121915]/75 via-[#121915]/15 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#F2C200]">
                  {tr(lang, 'Ouagadougou · Bobo-Dioulasso', 'Ouagadougou · Bobo-Dioulasso')}
                </p>
                <p className="text-lg font-bold">
                  {tr(lang, 'Une app, trois métiers du quotidien', 'One app, three daily essentials')}
                </p>
              </div>
              <p className="text-xs text-white/85 tabular-nums">
                {tr(lang, 'Repères locaux · Suivi GPS', 'Local landmarks · Live GPS')}
              </p>
            </div>
          </div>
        </section>

        {/* Three domain pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 pb-8">
          <article className="bg-white border border-[#E1E5DF] rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EAECE8] overflow-hidden">
              <img
                src={LOGOBA_IMAGES.boutique}
                alt={tr(lang, 'Boutique locale Faso Dan Fani et karité', 'Local Faso Dan Fani and shea butter shop')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[#008A3E]">
                <Store className="w-4 h-4" />
                <h2 className="text-base font-bold text-[#121915]">
                  {tr(lang, 'Commerce local', 'Local commerce')}
                </h2>
              </div>
              <p className="text-sm text-[#4A554E]">
                {tr(
                  lang,
                  'Boutiques, pépinières, ateliers et grossistes. Vente détail, gros et quantités fractionnées.',
                  'Shops, nurseries, workshops and wholesalers. Retail, wholesale and fractional quantities.',
                )}
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E1E5DF] rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EAECE8] overflow-hidden">
              <img
                src={LOGOBA_IMAGES.pepiniere}
                alt={tr(lang, 'Pépinière locale et livraison de plants', 'Local plant nursery and sapling delivery')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[#C81E2B]">
                <Package className="w-4 h-4" />
                <h2 className="text-base font-bold text-[#121915]">
                  {tr(lang, 'Livraison de colis', 'Parcel delivery')}
                </h2>
              </div>
              <p className="text-sm text-[#4A554E]">
                {tr(
                  lang,
                  'Tarif calculé selon la distance, le poids et la zone avec repères (marché, carrefour, école).',
                  'Dynamic fare by distance, weight and zone using local landmarks.',
                )}
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E1E5DF] rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#EAECE8] overflow-hidden">
              <img
                src={LOGOBA_IMAGES.mobility}
                alt={tr(lang, 'Tricycle taxi et moto de livraison', 'Tricycle taxi and delivery motorbike')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[#B48300]">
                <Bike className="w-4 h-4" />
                <h2 className="text-base font-bold text-[#121915]">
                  {tr(lang, 'Mobilité urbaine', 'Urban mobility')}
                </h2>
              </div>
              <p className="text-sm text-[#4A554E]">
                {tr(
                  lang,
                  'Motos, tricycles et VTC pour vos trajets urbains et périurbains avec suivi en temps réel.',
                  'Motorbikes, tricycles and cars for city and periurban rides with live tracking.',
                )}
              </p>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
