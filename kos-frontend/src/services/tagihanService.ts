import api from './api';
import type {
  Tagihan,
  BuktiPembayaran,
  LaporanKeuanganResponse,
  PemasukanLainItem,
  PengeluaranItem,
} from '../types/kos';

export type { LaporanKeuanganResponse };

export const tagihanService = {
  getAll: () => api.get<Tagihan[]>('/tagihan/'),

  generateBulanan: (periode: string) =>
    api.post('/tagihan/generate/', { periode }),

  uploadBukti: (formData: FormData) => api.post('/bukti-pembayaran/', formData),

  getBuktiPembayaran: () => api.get<BuktiPembayaran[]>('/bukti-pembayaran/'),

  prosesVerifikasi: (buktiId: number, aksi: 'terima' | 'tolak', catatan_penolakan = '') =>
    api.post(`/verifikasi/${encodeURIComponent(String(buktiId))}/`, { aksi, catatan_penolakan }),

  ajukanPerpanjangan: (id: number, tanggal_perpanjangan: string, alasan_perpanjangan: string) =>
    api.post<Tagihan>(`/tagihan/${encodeURIComponent(String(id))}/ajukan-perpanjangan/`, {
      tanggal_perpanjangan,
      alasan_perpanjangan,
    }),

  responPerpanjangan: (id: number, aksi: 'setujui' | 'tolak') =>
    api.post<Tagihan>(`/tagihan/${encodeURIComponent(String(id))}/respon-perpanjangan/`, { aksi }),

  ingatkanTagihan: (id: number) =>
    api.post<{ detail: string }>(`/tagihan/${encodeURIComponent(String(id))}/ingatkan/`),

  getLaporanKeuangan: (bulan?: string) =>
    api.get<LaporanKeuanganResponse>('/laporan-keuangan/', {
      params: bulan ? { bulan } : undefined,
    }),

  tambahPengeluaran: (data: {
    tanggal: string;
    kategori: string;
    keterangan: string;
    nominal: number;
  }) => api.post<PengeluaranItem>('/pengeluaran/', data),

  ubahPengeluaran: (
    id: number | string,
    data: { nominal?: number; keterangan?: string; tanggal?: string; kategori?: string }
  ) => api.patch<PengeluaranItem>(`/pengeluaran/${encodeURIComponent(String(id))}/`, data),

  hapusPengeluaran: (id: number | string) =>
    api.delete(`/pengeluaran/${encodeURIComponent(String(id))}/`),

  tambahPemasukanLain: (data: { tanggal: string; keterangan: string; nominal: number }) =>
    api.post<PemasukanLainItem>('/pemasukan-lain/', data),

  hapusPemasukanLain: (id: number) =>
    api.delete(`/pemasukan-lain/${encodeURIComponent(String(id))}/`),
};
