const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB before compression
const MAX_DIMENSION = 1080;

export interface ProcessedImageResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  dominantColorTag: string;
}

export function validateImageFile(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only JPEG, PNG, WebP, or GIF image files are allowed.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image is too large. Please choose a photo under 10 MB.');
  }
}

function classifyRgbColor(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 55) return 'black';
  if (min > 205) return 'white';
  if (max - min < 25) return 'gray';
  if (r > g + 35 && r > b + 35) return 'red';
  if (b > r + 25 && b > g + 15) return 'blue';
  if (g > r + 20 && g > b + 20) return 'green';
  if (r > 180 && g > 140 && b < 100) return 'yellow-gold';
  return 'brown-tan';
}

export async function compressImageFile(file: File): Promise<ProcessedImageResult> {
  validateImageFile(file);

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = imageUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / targetWidth, MAX_DIMENSION / targetHeight);
      targetWidth = Math.max(1, Math.round(targetWidth * ratio));
      targetHeight = Math.max(1, Math.round(targetHeight * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image compression.');
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    // Sample center region for dominant color label (helps optional image matching)
    let dominantColorTag = 'neutral';
    try {
      const sampleX = Math.floor(targetWidth * 0.25);
      const sampleY = Math.floor(targetHeight * 0.25);
      const sampleW = Math.max(1, Math.floor(targetWidth * 0.5));
      const sampleH = Math.max(1, Math.floor(targetHeight * 0.5));
      const data = ctx.getImageData(sampleX, sampleY, sampleW, sampleH).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 16) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
        count += 1;
      }
      if (count > 0) {
        dominantColorTag = classifyRgbColor(rSum / count, gSum / count, bSum / count);
      }
    } catch {
      dominantColorTag = 'neutral';
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Image compression failed.'));
        },
        'image/jpeg',
        0.78
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);

    return {
      dataUrl,
      blob,
      width: targetWidth,
      height: targetHeight,
      sizeBytes: blob.size,
      dominantColorTag,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
