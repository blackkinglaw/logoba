import { X } from 'lucide-react';
import { tr } from '../lib/i18n';
import type { AppLanguage } from '../types/logoba';

interface ArchitectureDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: AppLanguage;
}

export function ArchitectureDrawer({ open, onClose, lang }: ArchitectureDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#121915]/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-2xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E1E5DF] pb-4">
          <h2 className="text-xl font-extrabold text-[#121915]">
            {tr(lang, 'Architecture Logoba & Déploiement', 'Logoba Architecture & Checklist')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[#F1F3EF] flex items-center justify-center text-[#121915] hover:bg-[#E1E5DF] cursor-pointer"
            aria-label={tr(lang, 'Fermer', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <section className="space-y-2">
          <h3 className="text-base font-bold text-[#008A3E]">
            1. Stack technique recommandée
          </h3>
          <p className="text-sm text-[#4A554E] leading-relaxed">
            React 19 + TypeScript + Vite + Tailwind CSS v4 (encapsulable via Capacitor pour Android/APK).
            Authentification Google OAuth 2.0 et base temps réel Firestore (RBAC, isolation PII, validation stricte).
            Cartographie moderne Google Maps Platform (`@vis.gl/react-google-maps`, Places API New, Routes API, AdvancedMarker).
            Compression image côté client (Canvas JPEG 960px) et file d’attente locale (`localStorage`) pour réseaux 2G/3G.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-bold text-[#008A3E]">
            2. Arborescence du projet
          </h3>
          <pre className="p-4 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF] text-xs font-mono overflow-x-auto text-[#121915] leading-relaxed">
{`logoba/
├── firebase-blueprint.json
├── firestore.rules
├── eslint.config.mjs
├── src/
│   ├── main.tsx                # ErrorBoundary + listener quota Maps
│   ├── App.tsx                 # Machine à états + navigation 4 onglets
│   ├── index.css               # Palette Burkina Faso (vert, rouge, or)
│   ├── types/logoba.ts         # Modèles TypeScript + masquage téléphone
│   ├── lib/
│   │   ├── firebase.ts         # Auth Google + Firestore DB ID
│   │   ├── firestoreService.ts # CRUD sécurisé + seed manuel
│   │   ├── pricing.ts          # Tarification dynamique FCFA + Haversine
│   │   ├── payments.ts         # Abstraction Mobile Money / Cash / Wallet
│   │   ├── imageCompress.ts    # Compression JPEG terrain (2G/3G)
│   │   ├── offlineQueue.ts     # Cache local + file de sync
│   │   └── i18n.ts             # Français (défaut) / Anglais
│   └── components/
│       ├── OnboardingAuthScreen.tsx
│       ├── RoleSelectScreen.tsx
│       ├── KycFormScreen.tsx
│       ├── MapsWorkspace.tsx
│       ├── PlaceSearchInput.tsx
│       ├── ClientWorkspace.tsx
│       ├── MerchantWorkspace.tsx
│       ├── DriverWorkspace.tsx
│       └── ArchitectureDrawer.tsx`}
          </pre>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-bold text-[#008A3E]">
            3. Machine à états Onboarding → Rôle → KYC → Accueil
          </h3>
          <p className="text-sm text-[#4A554E] leading-relaxed">
            <span className="font-mono text-xs text-[#121915]">
              unauthenticated → authenticated_no_role → role_selected → kyc_draft / pending_review / verified / rejected → home(client | merchant | driver)
            </span>
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-bold text-[#008A3E]">
            4. Sécurité & Checklist de déploiement
          </h3>
          <ul className="text-sm text-[#4A554E] space-y-1.5 list-disc pl-5">
            <li>Restreindre la clé Google Maps API (HTTP referrers + APIs Maps JS, Places New, Routes).</li>
            <li>PII isolée dans <span className="font-mono text-xs">users/&#123;uid&#125;/private/contact</span>, lecture propriétaire/admin uniquement.</li>
            <li>Numéros de téléphone masqués (<span className="font-mono text-xs">+226 70 •• •• 56</span>) sur les commandes/trajets.</li>
            <li>Transitions KYC, commandes et trajets contrôlées par <span className="font-mono text-xs">firestore.rules</span>.</li>
            <li>Build Android/APK : <span className="font-mono text-xs">npm run build &amp;&amp; npx cap add android &amp;&amp; npx cap sync</span>.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
