import { useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, FileCheck2, MapPin, ShieldAlert } from 'lucide-react';
import { compressImageFile, formatBytes, type CompressedMediaResult } from '../lib/imageCompress';
import { CATEGORY_LABELS, KYC_STATUS_LABELS, ROLE_LABELS, tr, VEHICLE_LABELS } from '../lib/i18n';
import type {
  AppLanguage,
  BusinessCategory,
  KycProfile,
  KycStatus,
  UserRole,
  VehicleType,
} from '../types/logoba';

interface KycFormScreenProps {
  lang: AppLanguage;
  role: UserRole;
  defaultName: string;
  existingKyc: KycProfile | null;
  status: KycStatus;
  onSave: (data: {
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
  }) => Promise<void>;
  onSkipToHome: () => void;
  saving: boolean;
}

export function KycFormScreen({
  lang,
  role,
  defaultName,
  existingKyc,
  status,
  onSave,
  onSkipToHome,
  saving,
}: KycFormScreenProps) {
  const [fullName, setFullName] = useState(existingKyc?.fullName || defaultName);
  const [phone, setPhone] = useState(existingKyc?.phone || '+226 ');
  const [district, setDistrict] = useState(existingKyc?.district || 'Ouaga 2000');
  const [landmark, setLandmark] = useState(existingKyc?.landmark || '');
  const [idDocumentNumber, setIdDocumentNumber] = useState(existingKyc?.idDocumentNumber || '');

  // Merchant fields
  const [businessName, setBusinessName] = useState(existingKyc?.businessName || '');
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>(
    (existingKyc?.businessCategory as BusinessCategory) || 'boutique',
  );
  const [rccmIfu, setRccmIfu] = useState(existingKyc?.rccmIfu || '');
  const [shopLat, setShopLat] = useState<number>(existingKyc?.shopLat ?? 12.3714);
  const [shopLng, setShopLng] = useState<number>(existingKyc?.shopLng ?? -1.5197);

  // Driver fields
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    (existingKyc?.vehicleType as VehicleType) || 'moto',
  );
  const [vehiclePlate, setVehiclePlate] = useState(existingKyc?.vehiclePlate || '');
  const [driverLicenseNumber, setDriverLicenseNumber] = useState(
    existingKyc?.driverLicenseNumber || '',
  );

  const [attachments, setAttachments] = useState<CompressedMediaResult[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleCompressUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFormError(null);
    try {
      const file = fileList[0];
      const compressed = await compressImageFile(file, 960, 0.72);
      setAttachments((prev) => [...prev.slice(-2), compressed]);
    } catch {
      setFormError(tr(lang, 'Impossible de compresser cette image.', 'Could not compress this image.'));
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setShopLat(Number(pos.coords.latitude.toFixed(5)));
        setShopLng(Number(pos.coords.longitude.toFixed(5)));
      },
      () => {
        setFormError(tr(lang, 'Activez la localisation pour capturer la position exacte.', 'Enable location to capture coordinates.'));
      },
    );
  };

  const handleSubmit = async (e: FormEvent, submitForReview: boolean) => {
    e.preventDefault();
    setFormError(null);
    setSavedNotice(null);

    if (fullName.trim().length < 2) {
      setFormError(tr(lang, 'Veuillez renseigner votre nom complet.', 'Please enter your full name.'));
      return;
    }
    if (submitForReview && role === 'merchant' && businessName.trim().length < 2) {
      setFormError(tr(lang, 'Indiquez le nom de votre boutique ou atelier.', 'Enter your business name.'));
      return;
    }
    if (submitForReview && role === 'driver') {
      if (idDocumentNumber.trim().length < 4) {
        setFormError(tr(lang, 'Indiquez le numéro de votre CNI ou Passeport.', 'Enter your ID or Passport number.'));
        return;
      }
      if (vehicleType === 'car' && driverLicenseNumber.trim().length < 3) {
        setFormError(tr(lang, 'Le permis de conduire est requis pour une voiture.', 'Driver license is required for a car.'));
        return;
      }
    }

    const attachmentSummary = attachments
      .map((a) => `${a.fileName} (${formatBytes(a.compressedBytes)})`)
      .join(' · ')
      .slice(0, 380);

    await onSave({
      submitForReview,
      fullName: fullName.trim(),
      phone: phone.trim(),
      district: district.trim(),
      landmark: landmark.trim(),
      idDocumentNumber: idDocumentNumber.trim(),
      businessName: businessName.trim(),
      businessCategory,
      rccmIfu: rccmIfu.trim(),
      shopLat: role === 'merchant' ? shopLat : undefined,
      shopLng: role === 'merchant' ? shopLng : undefined,
      vehicleType: role === 'driver' ? vehicleType : '',
      vehiclePlate: vehiclePlate.trim(),
      driverLicenseNumber: driverLicenseNumber.trim(),
      attachmentSummary: attachmentSummary || existingKyc?.attachmentSummary || '',
    });

    setSavedNotice(
      submitForReview
        ? tr(lang, 'Dossier envoyé pour vérification.', 'File submitted for review.')
        : tr(lang, 'Brouillon enregistré.', 'Draft saved.'),
    );
  };

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E1E5DF] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#008A3E]">
            {ROLE_LABELS[role][lang]} · {KYC_STATUS_LABELS[status][lang]}
          </p>
          <h1 className="text-2xl font-extrabold text-[#121915]">
            {tr(lang, 'Vérification du compte', 'Account verification')}
          </h1>
          <p className="text-sm text-[#4A554E]">
            {tr(
              lang,
              'Les images sont compressées localement avant envoi pour économiser vos données 2G/3G.',
              'Images are compressed on-device before upload to save 2G/3G data.',
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onSkipToHome}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DAD2] bg-white text-sm font-semibold text-[#121915] hover:bg-[#F1F3EF] cursor-pointer whitespace-nowrap"
        >
          {tr(lang, 'Accéder à l’accueil', 'Go to home')}
        </button>
      </header>

      {status === 'rejected' && existingKyc?.reviewNote && (
        <div className="p-4 rounded-xl bg-[#FCEEEF] border border-[#C81E2B]/25 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#C81E2B] shrink-0 mt-0.5" />
          <p className="text-sm text-[#A01520]">{existingKyc.reviewNote}</p>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e, true)} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'Nom complet', 'Full name')} *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              maxLength={100}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'Téléphone (Burkina / UEMOA)', 'Phone number')}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={32}
              placeholder="+226 70 00 00 00"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm tabular-nums focus:border-[#008A3E] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'Quartier / Secteur', 'District / Sector')}
            </label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              maxLength={120}
              placeholder="Ouaga 2000, Koulouba, Gounghin..."
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'Repère local', 'Local landmark')}
            </label>
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              maxLength={160}
              placeholder={tr(lang, 'Ex : Carrefour, école, pharmacie...', 'e.g., Crossroads, school, market...')}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
            />
          </div>
        </div>

        {/* Role-specific fields */}
        {role === 'merchant' && (
          <div className="pt-4 border-t border-[#E1E5DF] space-y-4">
            <h2 className="text-base font-bold text-[#121915]">
              {tr(lang, 'Informations commerce', 'Business details')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'Nom commercial', 'Business name')} *
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  maxLength={100}
                  placeholder="Ex : Pépinière du Faso"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'Catégorie d’activité', 'Category')}
                </label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value as BusinessCategory)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
                >
                  {(Object.keys(CATEGORY_LABELS) as BusinessCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat][lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'RCCM / IFU (optionnel)', 'RCCM / Tax ID (optional)')}
                </label>
                <input
                  type="text"
                  value={rccmIfu}
                  onChange={(e) => setRccmIfu(e.target.value)}
                  maxLength={64}
                  placeholder="BF-OUA-..."
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'Localisation GPS boutique', 'Shop GPS coordinates')}
                </label>
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] hover:bg-[#F1F3EF] text-sm font-medium text-[#121915] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="tabular-nums truncate">
                    {shopLat.toFixed(4)}, {shopLng.toFixed(4)}
                  </span>
                  <MapPin className="w-4 h-4 text-[#008A3E] shrink-0" />
                </button>
              </div>
            </div>
          </div>
        )}

        {role === 'driver' && (
          <div className="pt-4 border-t border-[#E1E5DF] space-y-4">
            <h2 className="text-base font-bold text-[#121915]">
              {tr(lang, 'Identité & véhicule', 'ID & vehicle details')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'N° CNI / Passeport', 'ID / Passport number')} *
                </label>
                <input
                  type="text"
                  value={idDocumentNumber}
                  onChange={(e) => setIdDocumentNumber(e.target.value)}
                  maxLength={64}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'Type de véhicule', 'Vehicle type')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['moto', 'tricycle', 'car'] as VehicleType[]).map((vt) => (
                    <button
                      key={vt}
                      type="button"
                      onClick={() => setVehicleType(vt)}
                      className={`min-h-[48px] px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        vehicleType === vt
                          ? 'bg-[#008A3E] border-[#008A3E] text-white'
                          : 'bg-white border-[#D4DAD2] text-[#121915] hover:bg-[#F1F3EF]'
                      }`}
                    >
                      {VEHICLE_LABELS[vt][lang].split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(lang, 'Plaque d’immatriculation', 'License plate')}
                </label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  maxLength={32}
                  placeholder="11 AA 1234"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm uppercase focus:border-[#008A3E] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#121915]">
                  {tr(
                    lang,
                    vehicleType === 'car' ? 'Permis de conduire *' : 'Permis (optionnel)',
                    vehicleType === 'car' ? 'Driver license *' : 'License (optional)',
                  )}
                </label>
                <input
                  type="text"
                  value={driverLicenseNumber}
                  onChange={(e) => setDriverLicenseNumber(e.target.value)}
                  maxLength={64}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {role === 'client' && (
          <div className="pt-4 border-t border-[#E1E5DF] space-y-1.5">
            <label className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'N° pièce d’identité (optionnel, plafond élevé)', 'ID number (optional, higher limit)')}
            </label>
            <input
              type="text"
              value={idDocumentNumber}
              onChange={(e) => setIdDocumentNumber(e.target.value)}
              maxLength={64}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] bg-white text-sm focus:border-[#008A3E] focus:outline-none"
            />
          </div>
        )}

        {/* Lightweight local image compression */}
        <div className="pt-4 border-t border-[#E1E5DF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#121915]">
                {role === 'merchant'
                  ? tr(lang, 'Photo devanture / selfie gérant', 'Storefront photo / owner selfie')
                  : role === 'driver'
                    ? tr(lang, 'CNI, selfie et photo du véhicule', 'ID, selfie & vehicle photo')
                    : tr(lang, 'Pièce justificative (optionnel)', 'Supporting document (optional)')}
              </p>
              <p className="text-xs text-[#4A554E]">
                {tr(lang, 'Compressé automatiquement à ~960px JPEG (mode économe)', 'Auto-compressed to ~960px JPEG (low bandwidth)')}
              </p>
            </div>
            <label className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F1F3EF] hover:bg-[#E1E5DF] text-sm font-semibold text-[#121915] inline-flex items-center gap-2 cursor-pointer">
              <Camera className="w-4 h-4" />
              {tr(lang, 'Ajouter une photo', 'Add photo')}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleCompressUpload(e.target.files)}
              />
            </label>
          </div>

          {attachments.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {attachments.map((att, idx) => (
                <div key={`${att.fileName}_${idx}`} className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F8F9F7] border border-[#E1E5DF]">
                  <img
                    src={att.previewUrl}
                    alt={att.fileName}
                    className="w-12 h-12 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[#121915] truncate">{att.fileName}</p>
                    <p className="text-[#4A554E] tabular-nums">
                      {formatBytes(att.originalBytes)} → {formatBytes(att.compressedBytes)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {existingKyc?.attachmentSummary && attachments.length === 0 && (
            <p className="text-xs text-[#4A554E] flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-[#008A3E]" />
              {existingKyc.attachmentSummary}
            </p>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-[#FCEEEF] border border-[#C81E2B]/25 text-sm text-[#A01520]">
            {formError}
          </div>
        )}

        {savedNotice && (
          <div className="p-3 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={(e) => void handleSubmit(e, false)}
            className="sm:flex-1 min-h-[50px] px-5 rounded-xl border border-[#D4DAD2] bg-white hover:bg-[#F1F3EF] text-sm font-semibold text-[#121915] cursor-pointer disabled:opacity-60"
          >
            {tr(lang, 'Sauvegarder en brouillon', 'Save draft')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="sm:flex-1 min-h-[50px] px-5 rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            {saving
              ? tr(lang, 'Enregistrement...', 'Saving...')
              : tr(lang, 'Soumettre pour vérification', 'Submit for verification')}
          </button>
        </div>
      </form>
    </div>
  );
}
