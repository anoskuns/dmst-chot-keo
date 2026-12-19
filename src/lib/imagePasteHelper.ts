/**
 * Browser-native image helpers for Admin CMS (zero external npm packages):
 * 1. Extract image File blobs from ClipboardEvent (Ctrl+V from Copy Image / Screenshots)
 * 2. Resize & compress images to WebP via <canvas> before uploading to Supabase Storage
 * 3. Mirror external image URLs via /api/admin-fetch-image so Facebook/Google Maps links never expire
 */

const MAX_DIMENSION_PX = 1600;
const WEBP_QUALITY = 0.84;

export async function compressImageToWebp(file: File): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  if (!file.type.startsWith('image/')) return file;
  // Skip tiny images or GIFs
  if (file.type === 'image/gif' || file.size < 60 * 1024) return file;

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w <= 0 || h <= 0) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        if (w > MAX_DIMENSION_PX || h > MAX_DIMENSION_PX) {
          const scale = Math.min(MAX_DIMENSION_PX / w, MAX_DIMENSION_PX / h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || `pasted-${Date.now()}`;
            resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
          },
          'image/webp',
          WEBP_QUALITY
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function extractImagesFromClipboard(clipboardData: DataTransfer | null): File[] {
  if (!clipboardData) return [];
  const files: File[] = [];
  const items = Array.from(clipboardData.items ?? []);
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) {
        const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        const namedFile =
          blob.name && blob.name !== 'image.png'
            ? blob
            : new File([blob], `clipboard-${Date.now()}-${i + 1}.${ext}`, { type: blob.type });
        files.push(namedFile);
      }
    }
  }
  return files;
}

export async function fetchRemoteImageAsFile(
  imageUrl: string,
  supabaseAccessToken: string
): Promise<File> {
  const cleanUrl = imageUrl.trim();
  if (!cleanUrl) {
    throw new Error('Vui lòng dán đường dẫn URL ảnh.');
  }

  const res = await fetch('/api/admin-fetch-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${supabaseAccessToken}`,
    },
    body: JSON.stringify({ url: cleanUrl }),
  });

  const payload = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    contentType?: string;
    base64?: string;
  } | null;

  if (!res.ok || !payload?.ok || !payload.base64) {
    throw new Error(
      payload?.error ||
        'Không tải được ảnh từ URL này. Hãy chuột phải vào ảnh -> "Sao chép hình ảnh" rồi bấm Ctrl+V.'
    );
  }

  const binaryStr = window.atob(payload.base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const contentType = payload.contentType || 'image/jpeg';
  const ext = contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const rawFile = new File([bytes], `url-import-${Date.now()}.${ext}`, { type: contentType });
  return compressImageToWebp(rawFile);
}
