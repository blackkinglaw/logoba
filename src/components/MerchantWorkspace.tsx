import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, MapPin, PackagePlus, Store, Trash2 } from 'lucide-react';
import { resolveProductImage } from '../lib/assets';
import {
  advanceOrderStatus,
  createMerchant,
  createProduct,
  updateProductImage,
} from '../lib/firestoreService';
import { CATEGORY_LABELS, formatFcfa, ORDER_STATUS_LABELS, tr } from '../lib/i18n';
import { compressImageFileToDataUrl, formatBytes } from '../lib/imageCompress';
import { MapsWorkspace } from './MapsWorkspace';
import type {
  AppLanguage,
  BusinessCategory,
  Merchant,
  Order,
  Product,
} from '../types/logoba';

export type MerchantTab = 'shop' | 'catalog' | 'orders';

interface MerchantWorkspaceProps {
  uid: string;
  lang: AppLanguage;
  tab: MerchantTab;
  online: boolean;
  merchants: Merchant[];
  products: Product[];
  orders: Order[];
  onRefreshData: () => Promise<void>;
  onQueueOffline: (kind: 'create_product', label: string, payload: Record<string, unknown>) => void;
}

export function MerchantWorkspace({
  uid,
  lang,
  tab,
  online,
  merchants,
  products,
  orders,
  onRefreshData,
  onQueueOffline,
}: MerchantWorkspaceProps) {
  const myMerchant = merchants.find((m) => m.ownerId === uid) ?? null;
  const myProducts = products.filter((p) => p.ownerId === uid);

  const deliveredRevenue = orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + (o.itemsSubtotalFcfa ?? o.totalFcfa), 0);
  const pendingCount = orders.filter((o) => o.status === 'pending' || o.status === 'accepted_merchant').length;

  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState<BusinessCategory>('boutique');
  const [shopDistrict, setShopDistrict] = useState('Koulouba');
  const [shopLandmark, setShopLandmark] = useState('');
  const [shopDesc, setShopDesc] = useState('');
  const [shopWholesale, setShopWholesale] = useState(true);
  const [shopCoords, setShopCoords] = useState<{ lat: number; lng: number }>({
    lat: 12.3714,
    lng: -1.5197,
  });

  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodUnit, setProdUnit] = useState('pièce');
  const [allowFractional, setAllowFractional] = useState(false);
  const [retailPrice, setRetailPrice] = useState('2500');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [wholesaleMinQty, setWholesaleMinQty] = useState('');
  const [stockQty, setStockQty] = useState('20');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodImageBytes, setProdImageBytes] = useState<number | null>(null);
  const [prodImageError, setProdImageError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [updatingImageId, setUpdatingImageId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCreateShop = async (e: FormEvent) => {
    e.preventDefault();
    if (shopName.trim().length < 2) return;
    setSaving(true);
    setNotice(null);
    try {
      await createMerchant({
        ownerId: uid,
        name: shopName.trim(),
        category: shopCategory,
        description: shopDesc.trim(),
        district: shopDistrict.trim() || 'Ouagadougou',
        landmark: shopLandmark.trim(),
        lat: shopCoords.lat,
        lng: shopCoords.lng,
        wholesaleAvailable: shopWholesale,
      });
      await onRefreshData();
      setNotice(tr(lang, 'Vitrine publiée avec succès.', 'Storefront published.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePickNewProductPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProdImageError(null);
    setCompressing(true);
    try {
      const res = await compressImageFileToDataUrl(file);
      setProdImageUrl(res.dataUrl);
      setProdImageBytes(res.compressedBytes);
    } catch (err: unknown) {
      setProdImageError(
        err instanceof Error
          ? err.message
          : tr(lang, 'Impossible de traiter cette image.', 'Could not process this image.'),
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleReplaceExistingImage = async (productId: string, file?: File) => {
    if (!file || !online) return;
    setUpdatingImageId(productId);
    setProdImageError(null);
    setNotice(null);
    try {
      const res = await compressImageFileToDataUrl(file);
      await updateProductImage(productId, res.dataUrl);
      await onRefreshData();
      setNotice(
        tr(
          lang,
          `Photo mise à jour (${formatBytes(res.compressedBytes)}).`,
          `Photo updated (${formatBytes(res.compressedBytes)}).`,
        ),
      );
    } catch (err: unknown) {
      setProdImageError(
        err instanceof Error
          ? err.message
          : tr(lang, 'Échec de mise à jour de la photo.', 'Failed to update photo.'),
      );
    } finally {
      setUpdatingImageId(null);
    }
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!myMerchant || prodName.trim().length < 2) return;
    const payload = {
      merchantId: myMerchant.id,
      ownerId: uid,
      merchantName: myMerchant.name,
      name: prodName.trim(),
      category: myMerchant.category,
      description: prodDesc.trim(),
      unit: prodUnit.trim() || 'unité',
      allowFractional,
      retailPriceFcfa: Math.max(0, Number(retailPrice) || 0),
      wholesalePriceFcfa: wholesalePrice ? Number(wholesalePrice) : undefined,
      wholesaleMinQty: wholesaleMinQty ? Number(wholesaleMinQty) : undefined,
      stockQty: Math.max(0, Number(stockQty) || 0),
      imageUrl: prodImageUrl.trim() || undefined,
    };

    if (!online) {
      onQueueOffline('create_product', payload.name, payload);
      setProdName('');
      setProdDesc('');
      setProdImageUrl('');
      setProdImageBytes(null);
      setNotice(tr(lang, 'Produit enregistré hors ligne.', 'Product saved offline.'));
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      await createProduct(payload);
      await onRefreshData();
      setProdName('');
      setProdDesc('');
      setWholesalePrice('');
      setWholesaleMinQty('');
      setProdImageUrl('');
      setProdImageBytes(null);
      setNotice(tr(lang, 'Produit ajouté au catalogue.', 'Product added to catalog.'));
    } finally {
      setSaving(false);
    }
  };

  if (!myMerchant) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-[#121915]">
            {tr(lang, 'Créer votre vitrine commerciale', 'Create your storefront')}
          </h1>
          <p className="text-sm text-[#4A554E]">
            {tr(
              lang,
              'Présentez votre boutique, atelier, pépinière ou activité de gros aux clients de votre ville.',
              'Showcase your shop, workshop, nursery or wholesale business to nearby customers.',
            )}
          </p>
        </div>

        <form onSubmit={(e) => void handleCreateShop(e)} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-[#121915]">{tr(lang, 'Nom commercial', 'Business name')} *</label>
              <input required type="text" value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Ex : Pépinière Soleil du Faso" className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] text-sm" />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-[#121915]">{tr(lang, 'Catégorie', 'Category')}</label>
              <select value={shopCategory} onChange={(e) => setShopCategory(e.target.value as BusinessCategory)} className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] text-sm bg-white">
                {(Object.keys(CATEGORY_LABELS) as BusinessCategory[]).map((cat) => (
                  <option key={cat} value={cat}>{CATEGORY_LABELS[cat][lang]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-[#121915]">{tr(lang, 'Quartier', 'District')}</label>
              <input type="text" value={shopDistrict} onChange={(e) => setShopDistrict(e.target.value)} className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] text-sm" />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-[#121915]">{tr(lang, 'Repère local', 'Local landmark')}</label>
              <input type="text" value={shopLandmark} onChange={(e) => setShopLandmark(e.target.value)} className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D4DAD2] text-sm" />
            </div>
          </div>
          <textarea rows={2} value={shopDesc} onChange={(e) => setShopDesc(e.target.value)} maxLength={300} placeholder={tr(lang, 'Description courte', 'Short description')} className="w-full p-3 rounded-xl border border-[#D4DAD2] text-sm" />
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#121915] inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#008A3E]" />
                {tr(lang, 'Emplacement GPS de la boutique', 'Shop GPS location')}
              </span>
              <span className="text-xs text-[#4A554E] tabular-nums">
                {shopCoords.lat.toFixed(4)}, {shopCoords.lng.toFixed(4)}
              </span>
            </div>
            <MapsWorkspace
              pickup={{ lat: shopCoords.lat, lng: shopCoords.lng, label: shopName || shopDistrict }}
              dropoff={null}
              pinMode="pickup"
              onMapPick={(lat, lng) => setShopCoords({ lat, lng })}
              lang={lang}
              online={online}
              heightClass="h-[250px]"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[#121915] cursor-pointer">
            <input type="checkbox" checked={shopWholesale} onChange={(e) => setShopWholesale(e.target.checked)} className="w-4 h-4 accent-[#008A3E]" />
            {tr(lang, 'Vente en gros disponible', 'Wholesale pricing available')}
          </label>
          <button type="submit" disabled={saving} className="w-full min-h-[50px] rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white font-semibold text-sm cursor-pointer disabled:opacity-60">
            {saving ? tr(lang, 'Publication...', 'Publishing...') : tr(lang, 'Ouvrir ma vitrine', 'Publish storefront')}
          </button>
        </form>
      </div>
    );
  }

  if (tab === 'catalog') {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-[#121915]">{tr(lang, 'Ajouter & gérer vos produits', 'Manage catalog')}</h1>
          <p className="text-sm text-[#4A554E]">{myMerchant.name} · {CATEGORY_LABELS[myMerchant.category][lang]}</p>
        </div>

        {notice && (
          <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#008A3E]/25 text-sm text-[#006B30] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleAddProduct(e)} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#008A3E]">
            <PackagePlus className="w-5 h-5" />
            <h2 className="text-base font-bold text-[#121915]">{tr(lang, 'Nouveau produit', 'New product')}</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <input required type="text" value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder={tr(lang, 'Nom du produit *', 'Product name *')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm" />
            <input type="text" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)} placeholder={tr(lang, 'Unité (kg, sac...)', 'Unit')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm" />
            <input required type="number" min="0" value={retailPrice} onChange={(e) => setRetailPrice(e.target.value)} placeholder={tr(lang, 'Prix détail FCFA *', 'Retail FCFA *')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm tabular-nums" />
            <input type="number" min="0" value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} placeholder={tr(lang, 'Prix gros (optionnel)', 'Wholesale price')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm tabular-nums" />
            <input type="number" min="1" value={wholesaleMinQty} onChange={(e) => setWholesaleMinQty(e.target.value)} placeholder={tr(lang, 'Qté min. gros', 'Min wholesale qty')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm tabular-nums" />
            <input type="number" min="0" value={stockQty} onChange={(e) => setStockQty(e.target.value)} placeholder={tr(lang, 'Stock', 'Stock')} className="w-full min-h-[46px] px-3 rounded-xl border border-[#D4DAD2] text-sm tabular-nums" />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[#121915] cursor-pointer">
            <input type="checkbox" checked={allowFractional} onChange={(e) => setAllowFractional(e.target.checked)} className="w-4 h-4 accent-[#008A3E]" />
            {tr(lang, 'Autoriser les quantités fractionnées (ex : 0.5 kg)', 'Allow fractional quantities')}
          </label>

          {/* Product Photo Picker */}
          <div className="space-y-3 pt-2 border-t border-[#E1E5DF]">
            <p className="text-sm font-semibold text-[#121915]">
              {tr(lang, 'Photo du produit (compressée 2G/3G)', 'Product photo (2G/3G compressed)')}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="w-24 h-24 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] overflow-hidden flex items-center justify-center shrink-0">
                {prodImageUrl ? (
                  <img
                    src={prodImageUrl}
                    alt={tr(lang, 'Aperçu produit', 'Product preview')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-6 h-6 text-[#6A756E]" />
                )}
              </div>

              <div className="flex-1 w-full space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePickNewProductPhoto(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={compressing}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] px-4 rounded-xl border border-[#D4DAD2] bg-[#F8F9F7] hover:bg-[#F1F3EF] text-xs font-semibold text-[#121915] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4 text-[#008A3E]" />
                    {compressing
                      ? tr(lang, 'Compression...', 'Compressing...')
                      : tr(lang, 'Choisir / prendre une photo', 'Pick / take photo')}
                  </button>
                  {prodImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setProdImageUrl('');
                        setProdImageBytes(null);
                      }}
                      className="min-h-[42px] px-3 rounded-xl bg-[#FCEEEF] text-[#A01520] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {tr(lang, 'Retirer', 'Remove')}
                    </button>
                  )}
                  {prodImageBytes !== null && (
                    <span className="text-xs font-medium text-[#006B30] tabular-nums">
                      {formatBytes(prodImageBytes)}
                    </span>
                  )}
                </div>

                <input
                  type="url"
                  value={prodImageUrl.startsWith('data:') ? '' : prodImageUrl}
                  onChange={(e) => {
                    setProdImageUrl(e.target.value);
                    setProdImageBytes(null);
                    setProdImageError(null);
                  }}
                  placeholder={tr(lang, 'Ou coller un lien image HTTPS (optionnel)...', 'Or paste an HTTPS image URL (optional)...')}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D4DAD2] text-xs"
                />

                {prodImageError && (
                  <p className="text-xs text-[#A01520]">{prodImageError}</p>
                )}
              </div>
            </div>
          </div>

          <button type="submit" disabled={saving || compressing} className="min-h-[48px] px-6 rounded-xl bg-[#008A3E] hover:bg-[#006B30] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
            {saving ? tr(lang, 'Ajout...', 'Adding...') : tr(lang, 'Publier ce produit', 'Publish product')}
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {myProducts.map((p) => (
            <div key={p.id} className="bg-white border border-[#E1E5DF] rounded-2xl overflow-hidden flex flex-col">
              <div className="relative aspect-[4/3] bg-[#EAECE8] overflow-hidden">
                <img
                  src={resolveProductImage(p)}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {online && (
                  <label className="absolute bottom-2 right-2 min-h-[36px] px-3 rounded-lg bg-white/95 border border-[#D4DAD2] text-[#121915] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer hover:bg-[#F1F3EF]">
                    <Camera className="w-3.5 h-3.5 text-[#008A3E]" />
                    <span>
                      {updatingImageId === p.id
                        ? tr(lang, 'Envoi...', 'Saving...')
                        : tr(lang, 'Changer photo', 'Change photo')}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={updatingImageId === p.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleReplaceExistingImage(p.id, file);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              <div className="p-4 space-y-1.5">
                <p className="text-xs text-[#4A554E]">{p.unit} · {tr(lang, 'Stock', 'Stock')}: {p.stockQty}</p>
                <h3 className="text-base font-bold text-[#121915]">{p.name}</h3>
                <p className="text-sm font-extrabold text-[#008A3E] tabular-nums">{formatFcfa(p.retailPriceFcfa)}</p>
                {p.wholesalePriceFcfa && (
                  <p className="text-xs text-[#4A554E] tabular-nums">{tr(lang, 'Gros', 'Wholesale')}: {formatFcfa(p.wholesalePriceFcfa)} ({p.wholesaleMinQty}+)</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'orders') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-[#121915]">{tr(lang, 'Commandes reçues', 'Incoming orders')}</h1>
        {orders.length === 0 ? (
          <div className="bg-white border border-[#E1E5DF] rounded-2xl p-8 text-center text-sm text-[#4A554E]">
            {tr(lang, 'Aucune commande reçue pour le moment.', 'No orders received yet.')}
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((ord) => (
              <div key={ord.id} className="bg-white border border-[#E1E5DF] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#008A3E]">
                    {ORDER_STATUS_LABELS[ord.status][lang]} · {formatFcfa(ord.totalFcfa)}
                    {ord.paymentRef ? ` · Ref: ${ord.paymentRef}` : ''}
                  </p>
                  <h3 className="text-base font-bold text-[#121915]">{ord.itemSummary}</h3>
                  <p className="text-xs text-[#4A554E]">
                    {ord.dropoffLabel}{ord.dropoffLandmark ? ` (${ord.dropoffLandmark})` : ''}{ord.clientPhoneMasked ? ` · ${ord.clientPhoneMasked}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {ord.status === 'pending' && (
                    <button type="button" onClick={async () => { await advanceOrderStatus(ord.id, 'accepted_merchant'); await onRefreshData(); }} className="min-h-[42px] px-4 rounded-xl bg-[#008A3E] text-white text-xs font-semibold cursor-pointer">
                      {tr(lang, 'Confirmer', 'Confirm')}
                    </button>
                  )}
                  {ord.status === 'accepted_merchant' && (
                    <button type="button" onClick={async () => { await advanceOrderStatus(ord.id, 'ready_pickup'); await onRefreshData(); }} className="min-h-[42px] px-4 rounded-xl bg-[#F2C200] text-[#121915] text-xs font-semibold cursor-pointer">
                      {tr(lang, 'Prête à enlever', 'Ready for pickup')}
                    </button>
                  )}
                  {(ord.status === 'pending' || ord.status === 'accepted_merchant') && (
                    <button type="button" onClick={async () => { await advanceOrderStatus(ord.id, 'cancelled'); await onRefreshData(); }} className="min-h-[42px] px-3 rounded-xl bg-[#FCEEEF] text-[#A01520] text-xs font-semibold cursor-pointer">
                      {tr(lang, 'Refuser', 'Decline')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E1E5DF] rounded-2xl p-6 space-y-2">
        <p className="text-xs font-semibold text-[#008A3E] flex items-center gap-1.5">
          <Store className="w-4 h-4" />
          {CATEGORY_LABELS[myMerchant.category][lang]} · {myMerchant.district}
        </p>
        <h1 className="text-2xl font-extrabold text-[#121915]">{myMerchant.name}</h1>
        {myMerchant.description && <p className="text-sm text-[#4A554E] max-w-xl">{myMerchant.description}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Chiffre d’affaires livré', 'Delivered revenue')}</p>
          <p className="text-2xl font-extrabold text-[#008A3E] tabular-nums">{formatFcfa(deliveredRevenue)}</p>
        </div>
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Commandes à traiter', 'Orders to process')}</p>
          <p className="text-2xl font-extrabold text-[#C81E2B] tabular-nums">{pendingCount}</p>
        </div>
        <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5">
          <p className="text-xs text-[#4A554E]">{tr(lang, 'Articles en vitrine', 'Listed products')}</p>
          <p className="text-2xl font-extrabold text-[#121915] tabular-nums">{myProducts.length}</p>
        </div>
      </div>

      <div className="bg-white border border-[#E1E5DF] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#121915] inline-flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#008A3E]" />
            {tr(lang, 'Localisation de ma boutique', 'My storefront location')}
          </h2>
          <span className="text-xs text-[#4A554E]">
            {myMerchant.landmark || myMerchant.district}
          </span>
        </div>
        <MapsWorkspace
          pickup={null}
          dropoff={null}
          merchantMarkers={[myMerchant]}
          pinMode={null}
          onMapPick={() => undefined}
          lang={lang}
          online={online}
          heightClass="h-[260px]"
        />
      </div>
    </div>
  );
}
