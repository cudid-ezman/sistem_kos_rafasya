import { BATAS_BERKAS_MB } from './format';

/**
 * Foto JPG/PNG yang melebihi batas ukuran dikecilkan otomatis (jadi JPG) supaya lolos validasi.
 * Foto yang sudah kecil dikembalikan apa adanya. Jika gagal, berkas asli dikembalikan
 * sehingga validasi biasa tetap yang memutuskan.
 */
export async function kecilkanGambar(file: File): Promise<File> {
  const batas = BATAS_BERKAS_MB * 1024 * 1024;
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size <= batas) return file;

  try {
    const bmp = await createImageBitmap(file);
    let sisiMaks = 1800;
    for (let putaran = 0; putaran < 4; putaran++) {
      const skala = Math.min(1, sisiMaks / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * skala));
      canvas.height = Math.max(1, Math.round(bmp.height * skala));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      // PNG transparan jadi latar putih saat diubah ke JPG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      for (const mutu of [0.85, 0.7, 0.55]) {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', mutu));
        if (blob && blob.size <= batas * 0.95) {
          bmp.close();
          return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
        }
      }
      sisiMaks = Math.round(sisiMaks * 0.75);
    }
    bmp.close();
  } catch {
    // abaikan: pakai berkas asli
  }
  return file;
}
