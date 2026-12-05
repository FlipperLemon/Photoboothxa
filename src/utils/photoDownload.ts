import { FILTER_CONFIG, type FilterPreset } from '../types/booth';

export async function downloadFilteredSinglePhoto(
  dataUrl: string,
  filter: FilterPreset,
  filename: string
): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 640;
      canvas.height = img.naturalHeight || 800;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const cssFilter = FILTER_CONFIG[filter]?.cssFilter ?? 'none';
        ctx.filter = cssFilter === 'none' ? 'none' : cssFilter;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = filename;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }
            resolve();
          },
          'image/png',
          0.95
        );
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = dataUrl;
  });
}
