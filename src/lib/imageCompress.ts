export interface CompressedMediaResult {
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  previewUrl: string;
  mimeType: string;
}

/**
 * Compresses an uploaded image on-device via Canvas (low-bandwidth 2G/3G friendly)
 * before upload to object storage. Only compact metadata is stored in Firestore
 * to stay well under the 1MB document limit.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.72,
): Promise<CompressedMediaResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire le fichier image'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non disponible');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Échec de la compression'));
        },
        'image/jpeg',
        quality,
      );
    });

    const previewUrl = URL.createObjectURL(blob);
    return {
      fileName: file.name,
      originalBytes: file.size,
      compressedBytes: blob.size,
      width,
      height,
      previewUrl,
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface CompressedDataUrlResult {
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  dataUrl: string;
}

/**
 * Compresses a product photo into a lightweight JPEG data URL strictly under maxChars
 * (default ~85 KB) so Firestore documents remain compact and 2G/3G friendly.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxChars = 110000,
): Promise<CompressedDataUrlResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de lire le fichier image'));
      el.src = objectUrl;
    });

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 560, quality: 0.72 },
      { maxDim: 480, quality: 0.62 },
      { maxDim: 400, quality: 0.54 },
      { maxDim: 320, quality: 0.45 },
    ];

    let chosenDataUrl = '';
    let chosenWidth = 0;
    let chosenHeight = 0;

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas non disponible');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const url = canvas.toDataURL('image/jpeg', attempt.quality);
      chosenDataUrl = url;
      chosenWidth = width;
      chosenHeight = height;
      if (url.length <= maxChars) {
        break;
      }
    }

    if (chosenDataUrl.length > maxChars) {
      throw new Error('Image trop volumineuse après compression. Choisissez une photo plus simple.');
    }

    const approxBytes = Math.round((chosenDataUrl.length * 3) / 4);
    return {
      fileName: file.name,
      originalBytes: file.size,
      compressedBytes: approxBytes,
      width: chosenWidth,
      height: chosenHeight,
      dataUrl: chosenDataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}
