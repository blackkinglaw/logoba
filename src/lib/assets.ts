export const LOGOBA_IMAGES = {
  hero: '/src/assets/images/logoba_hero_ouaga_1798489042228.jpg',
  pepiniere: '/src/assets/images/logoba_shop_nursery_1798489044386.jpg',
  boutique: '/src/assets/images/logoba_shop_market_1798489042946.jpg',
  grossiste: '/src/assets/images/logoba_shop_market_1798489042946.jpg',
  atelier: '/src/assets/images/logoba_shop_workshop_1798489043533.jpg',
  services: '/src/assets/images/logoba_shop_workshop_1798489043533.jpg',
  mobility: '/src/assets/images/logoba_mobility_moto_1798489043910.jpg',
} as const;

export type ImageKey = keyof typeof LOGOBA_IMAGES;

export function resolveImage(key?: string): string {
  if (!key) return LOGOBA_IMAGES.boutique;
  if (key in LOGOBA_IMAGES) {
    return LOGOBA_IMAGES[key as ImageKey];
  }
  return LOGOBA_IMAGES.boutique;
}

export function isSafeProductImageUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/webp;base64,')
  );
}

export function resolveProductImage(product: {
  imageUrl?: string;
  imageKey?: string;
  category?: string;
}): string {
  if (isSafeProductImageUrl(product.imageUrl)) {
    return product.imageUrl!;
  }
  return resolveImage(product.imageKey || product.category);
}
