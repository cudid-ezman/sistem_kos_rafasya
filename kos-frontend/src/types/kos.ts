export interface Kamar {
  id: number;
  nomor_kamar: string;
  tipe: "individu" | "berdua";
  harga_individu: number;
  harga_berdua: number;
  biaya_fasilitas: number;
  harga_sewa: number;
  fasilitas: string;
  status: "tersedia" | "terisi";
  jumlah_penghuni?: number;
}

export interface Penghuni {
  id: number;
  user: number;
  nama_lengkap: string;
  kamar: number | null;
  nomor_kamar?: string;
  no_kontak: string;
  tanggal_masuk: string;
  status_aktif: boolean;
}

export interface Tagihan {
  id: number;
  periode: string;
  nominal: number;
  denda?: number;
  hari_terlambat?: number;
  total_tagihan?: number;
  jatuh_tempo: string;
  status:
    | "belum_dibayar"
    | "menunggu_verifikasi"
    | "lunas"
    | "ditolak"
    | "terlambat";
  catatan?: string | null;
  tanggal_perpanjangan?: string | null;
  alasan_perpanjangan?: string | null;
  status_perpanjangan?: "tidak_ada" | "menunggu" | "disetujui" | "ditolak";
  nama_penghuni?: string;
  nomor_kamar?: string;
  penghuni?: {
    nama_lengkap?: string;
    kamar?: {
      nomor_kamar?: string;
      tipe?: "individu" | "berdua";
      harga_sewa?: number;
    };
  };
  penghuni_id?: number;
}

/** Baris pada laporan keuangan pemilik: tagihan lunas + tanggal pembayaran (jika server mengirimnya). */
export interface TransaksiLaporan extends Tagihan {
  tanggal_bayar?: string | null;
  tanggal_verifikasi?: string | null;
}

export interface BuktiPembayaran {
  id: number;
  tagihan: number;
  periode_tagihan?: string;
  nominal_pokok?: number;
  denda_tagihan?: number;
  nominal_tagihan?: number;
  nama_penghuni?: string;
  nomor_kamar?: string;
  berkas: string;
  tanggal_bayar: string;
  waktu_unggah: string;
  status: "menunggu_verifikasi" | "diterima" | "ditolak";
  catatan_penolakan?: string | null;
  tanggal_verifikasi?: string | null;
}

export interface KategoriKeluhan {
  id: number;
  nama: string;
}

export interface RiwayatStatusKeluhan {
  id: number;
  status: "diterima" | "diproses" | "selesai";
  catatan: string | null;
  waktu: string;
}

export interface Keluhan {
  id: number;
  penghuni: number;
  nama_penghuni?: string;
  nomor_kamar?: string;
  kategori: number | null;
  nama_kategori?: string;
  deskripsi: string;
  foto: string | null;
  status: "diterima" | "diproses" | "selesai";
  catatan_tindak_lanjut: string | null;
  dieskalasi_pemilik?: boolean;
  nominal_pengajuan?: number;
  catatan_pengajuan?: string | null;
  status_pemilik?: "tidak_diajukan" | "menunggu" | "dicairkan" | "dicairkan_sebagian" | "ditolak";
  nominal_pencairan?: number;
  catatan_pemilik?: string | null;
  tanggal_pencairan?: string | null;
  tanggal_kirim: string;
  tanggal_diperbarui?: string | null;
  riwayat_status?: RiwayatStatusKeluhan[];
}

export interface InformasiItem {
  id: number;
  kategori: string;
  ringkasan: string;
  isi: string;
  ikon: "aturan-kos" | "jadwal-gerbang" | "wifi" | string;
  tanggal_pembaruan: string;
}


export interface PemasukanLainItem {
  id: number;
  tanggal: string;
  keterangan: string;
  nominal: number;
}

export type KategoriPengeluaran =
  | "gaji_pengurus"
  | "wifi"
  | "listrik"
  | "perbaikan"
  | "lainnya";

export interface PengeluaranItem {
  id: number | string;
  keluhan_id?: number;
  tanggal: string;
  periode_bulan: string;
  kategori: KategoriPengeluaran;
  kode_template?: string;
  keterangan: string;
  nominal: number;
  is_rutin: boolean;
  sumber: "rutin" | "manual" | "keluhan";
  readonly: boolean;
}

export interface LaporanKeuanganResponse {
  total_pemasukan: number;
  total_sewa: number;
  total_pemasukan_lain: number;
  total_pengeluaran: number;
  laba_rugi: number;
  transaksi: TransaksiLaporan[];
  pemasukan_lain: PemasukanLainItem[];
  pengeluaran: PengeluaranItem[];
}
