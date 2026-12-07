import { describe, expect, it } from 'vitest';
import {
  DENDA_PER_HARI,
  hitungDenda,
  inisial,
  keISO,
  pecahKamar,
  rupiah,
  statusTampil,
  sudahTerbitH7,
  tanggalTerbitH7,
  tglPendek,
  validasiGambar,
} from '../format';

describe('Utilitas Bisnis & Keuangan Kost Putra Raffasya', () => {
  it('memformat nominal ke Rupiah Indonesia', () => {
    expect(rupiah(550000)).toBe('Rp 550.000');
    expect(rupiah(0)).toBe('Rp 0');
  });

  it('memformat tanggal ISO ke format pendek Indonesia', () => {
    expect(tglPendek('2026-12-04')).toBe('04 Des 2026');
    expect(tglPendek(null)).toBe('-');
  });

  it('menghitung denda Rp10.000/hari saat melewati jatuh tempo', () => {
    const kemarin = new Date();
    kemarin.setDate(kemarin.getDate() - 3);
    const res = hitungDenda({
      jatuh_tempo: keISO(kemarin),
      status: 'belum_dibayar',
      status_perpanjangan: 'tidak_ada',
      tanggal_perpanjangan: null,
      denda: 0,
      hari_terlambat: 0,
    });
    expect(res.hari).toBe(3);
    expect(res.denda).toBe(3 * DENDA_PER_HARI);
  });

  it('membebaskan denda jika dispensasi perpanjangan disetujui', () => {
    const kemarin = new Date();
    kemarin.setDate(kemarin.getDate() - 2);
    const besok = new Date();
    besok.setDate(besok.getDate() + 2);
    const res = hitungDenda({
      jatuh_tempo: keISO(kemarin),
      status: 'belum_dibayar',
      status_perpanjangan: 'disetujui',
      tanggal_perpanjangan: keISO(besok),
      denda: 0,
      hari_terlambat: 0,
    });
    expect(res.hari).toBe(0);
    expect(res.denda).toBe(0);
  });

  it('menentukan status tampil terlambat untuk tagihan belum dibayar yang lewat jatuh tempo', () => {
    const lalu = new Date();
    lalu.setDate(lalu.getDate() - 1);
    const status = statusTampil({
      jatuh_tempo: keISO(lalu),
      status: 'belum_dibayar',
      status_perpanjangan: 'tidak_ada',
      tanggal_perpanjangan: null,
      denda: 0,
      hari_terlambat: 0,
    });
    expect(status).toBe('terlambat');
  });

  it('menghitung jendela terbit tagihan H-7 dengan benar', () => {
    expect(tanggalTerbitH7('2026-12-15')).toBe('2026-12-08');
    const sepuluhHariLagi = new Date();
    sepuluhHariLagi.setDate(sepuluhHariLagi.getDate() + 10);
    expect(sudahTerbitH7({ jatuh_tempo: keISO(sepuluhHariLagi), status: 'belum_dibayar' }, false)).toBe(false);
    expect(sudahTerbitH7({ jatuh_tempo: keISO(sepuluhHariLagi), status: 'belum_dibayar' }, true)).toBe(true);
  });

  it('memecah blok & nomor kamar dan mengambil inisial nama', () => {
    expect(pecahKamar('A01')).toEqual({ blok: 'A', nomor: 1 });
    expect(pecahKamar('b-12')).toEqual({ blok: 'B', nomor: 12 });
    expect(inisial('Ahmad Hadid')).toBe('AH');
  });

  it('memvalidasi tipe dan ukuran berkas bukti gambar maks 2 MB', () => {
    const validFile = new File([new Uint8Array(1024)], 'bukti.jpg', { type: 'image/jpeg' });
    const invalidType = new File([new Uint8Array(1024)], 'dokumen.pdf', { type: 'application/pdf' });
    const tooLarge = new File([new Uint8Array(3 * 1024 * 1024)], 'besar.png', { type: 'image/png' });

    expect(validasiGambar(validFile)).toBeNull();
    expect(validasiGambar(invalidType)).toBe('Format berkas harus JPG atau PNG.');
    expect(validasiGambar(tooLarge)).toBe('Ukuran berkas melebihi 2 MB.');
  });
});
