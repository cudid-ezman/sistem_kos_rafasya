import api from './api';
import type { Tagihan, BuktiPembayaran, TransaksiLaporan } from '../types/kos';

export interface LaporanKeuanganResponse {
  total_pemasukan: number;
  transaksi: TransaksiLaporan[];
}

export const tagihanService = {
  getAll: () => api.get<Tagihan[]>('/tagihan/'),
  
  generateBulanan: (periode: string) => 
    api.post('/tagihan/generate/', { periode }),

  uploadBukti: (formData: FormData) =>
    api.post('/bukti-pembayaran/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getBuktiPembayaran: () => api.get<BuktiPembayaran[]>('/bukti-pembayaran/'),

  prosesVerifikasi: (buktiId: number, aksi: 'terima' | 'tolak', catatan_penolakan = '') =>
    api.post(`/verifikasi/${buktiId}/`, { aksi, catatan_penolakan }),

  ajukanPerpanjangan: (id: number, tanggal_perpanjangan: string, alasan_perpanjangan: string) =>
    api.post<Tagihan>(`/tagihan/${id}/ajukan-perpanjangan/`, {
      tanggal_perpanjangan,
      alasan_perpanjangan,
    }),

  responPerpanjangan: (id: number, aksi: 'setujui' | 'tolak') =>
    api.post<Tagihan>(`/tagihan/${id}/respon-perpanjangan/`, { aksi }),

  ingatkanTagihan: (id: number) =>
    api.post<{ detail: string }>(`/tagihan/${id}/ingatkan/`),

  getLaporanKeuangan: () =>
    api.get<LaporanKeuanganResponse>('/laporan-keuangan/'),
};