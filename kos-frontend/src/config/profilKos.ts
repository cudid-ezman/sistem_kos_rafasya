/**
 * Isi halaman "Profil Kos" yang tampil setelah login, untuk semua peran.
 * Ubah file ini saja untuk memperbarui alamat, peta, foto, fasilitas, dan tata tertib.
 */

export interface FotoKos {
  /** File di folder public/galeri (mis. "/galeri/kamar-individu.webp"). */
  src: string;
  /** Keterangan singkat di bawah foto. */
  keterangan: string;
  /** Teks alternatif untuk pembaca layar. */
  alt: string;
}

export const PROFIL_KOS = {
  nama: 'Kost Putra Raffasya',

  /** Wilayah singkat untuk subjudul. */
  wilayah: 'Panam, Pekanbaru',

  /** Nomor WhatsApp pengurus (format: 62xxx, tanpa + atau 0 di depan). Dipakai untuk tombol chat melayang. */
  noWhatsAppPengurus: '6285183380825', // ← GANTI dengan nomor asli pengurus

  /** Alamat lengkap. Kosongkan bila belum ingin ditampilkan. */
  alamat: 'Jl. Bangau Sakti Gg. Kuantan - Panam',

  /**
   * Lokasi di peta. Cara paling akurat: buka lokasi kos di Google Maps, klik kanan pada titiknya,
   * lalu salin angka koordinat ke `lat` dan `lng`. Selama koordinat kosong, peta mencari memakai `kueri`.
   */
  peta: {
    kueri: 'Kost Putra Raffasya',
    lat: null as number | null,
    lng: null as number | null,
  },

  /** Angka nyata yang tampil di halaman depan. Ubah di sini bila tarif atau aturan berubah. */
  tarif: {
    individu: { tanpaFasilitas: 550000, fasilitas: 700000 },
    berdua: { tanpaFasilitas: 800000, fasilitas: 1100000 },
    /** Sudah termasuk di semua tipe kamar. */
    termasuk: 'air, listrik, dan WiFi',
    /** Tambahan di kamar berfasilitas. */
    tambahan: 'lemari, kasur, dan kipas',
  },
    dendaPerHari: 10000,

    /** Foto latar paling atas halaman selamat datang. */
  latar: {
    src: '/galeri/lorong-koss.webp',
    keterangan: 'Lorong kamar Kost Putra Raffasya.',
    alt: 'Lorong kos dengan pintu kamar hijau di kiri dan kanan',
  } as FotoKos,

  /**
   * Foto dokumentasi. Foto pertama jadi latar paling atas. Tambah foto baru dengan menaruh file di
   * public/galeri lalu menambah satu baris di sini. Foto yang gagal dimuat otomatis disembunyikan.
   */
  foto: [
  {
    src: '/galeri/kamar-individu.webp',
    keterangan: 'Kamar dengan fasilitas: kasur, lemari pakaian, dan kipas dinding.',
    alt: 'Kamar individu bercat hijau dengan kasur, lemari, dan kipas dinding',
  },
    {
    src: '/galeri/kamar-kosong.webp',
    keterangan: 'Kamar tanpa fasilitas, lantai keramik putih.',
    alt: 'Kamar kosong bercat hijau berlantai keramik putih',
  },
] as FotoKos[],

  /** Foto suasana bangunan (kolase di halaman profil). Taruh file di public/galeri. */
  suasana: [
    {
      src: '/galeri/tampak-depan.webp',
      keterangan: 'Tampak depan Kost Putra Raffasya.',
      alt: 'Papan nama Kost Putra Raffasya di dinding depan bangunan',
    },
    {
      src: '/galeri/lorong-c.webp',
      keterangan: 'Lorong blok C.',
      alt: 'Lorong blok C dengan pintu hijau dan dinding kuning',
    },
  ] as FotoKos[],

};

/** Alamat yang dipakai untuk iframe peta. */
export function urlPetaTanam(): string {
  const { kueri, lat, lng } = PROFIL_KOS.peta;
  const q = lat !== null && lng !== null ? `${lat},${lng}` : kueri;
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=17&output=embed`;
}

/** Tautan untuk membuka Google Maps (aplikasi di ponsel). */
export function urlPetaBuka(): string {
  const { kueri, lat, lng } = PROFIL_KOS.peta;
  const q = lat !== null && lng !== null ? `${lat},${lng}` : kueri;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function urlPetunjukArah(): string {
  const { kueri, lat, lng } = PROFIL_KOS.peta;
  const q = lat !== null && lng !== null ? `${lat},${lng}` : kueri;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}
