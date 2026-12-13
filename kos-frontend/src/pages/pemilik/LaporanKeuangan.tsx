import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { tagihanService } from '../../services/tagihanService';
import type {
  KategoriPengeluaran,
  PengeluaranItem,
  TransaksiLaporan,
} from '../../types/kos';
import { hariIniISO, namaRapi, rupiah, tglAngka } from '../../lib/format';
import {
  buatGrafikLabaRugi,
  catatanDataBaru,
  catatanSelisih,
  filterItemTanggal,
  filterPeriode,
  geser,
  kodeBulanISO,
  labelPeriode,
  namaSekarang,
  persenPerubahan,
  tanggalTransaksi,
  totalNominal,
} from '../../lib/periode';
import { usePeriode } from '../../lib/usePeriode';
import PageHeader from '../../components/portal/PageHeader';
import StatusPill from '../../components/portal/StatusPill';
import { Skeleton } from '../../components/portal/Skeleton';
import { btnOutline, btnPrimary } from '../../components/portal/buttons';
import {
  ChartIcon,
  DownloadIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
} from '../../components/portal/icons';
import Pagination from '../../components/admin/Pagination';
import SearchInput from '../../components/admin/SearchInput';
import EmptyState from '../../components/admin/EmptyState';
import FilterPeriode from '../../components/admin/FilterPeriode';
import GrafikLabaRugi from '../../components/admin/GrafikLabaRugi';
import Modal from '../../components/admin/Modal';
import { tdCls, thCls } from '../../components/admin/styles';
import GagalMuat from '../../components/common/GagalMuat';

const PER_HALAMAN = 10;

const JUDUL_GRAFIK = {
  semua: 'Perbandingan pemasukan & pengeluaran per bulan',
  minggu: 'Perbandingan pemasukan & pengeluaran per hari',
  bulan: 'Perbandingan pemasukan & pengeluaran per minggu',
  tahun: 'Perbandingan pemasukan & pengeluaran per bulan',
} as const;

const LABEL_KATEGORI: Record<KategoriPengeluaran, string> = {
  gaji_pengurus: 'Gaji Pengurus',
  wifi: 'WiFi / Internet',
  listrik: 'Listrik',
  perbaikan: 'Perbaikan',
  lainnya: 'Tak Terduga / Lainnya',
};

export default function LaporanKeuangan() {
  const { mode, anchor, ubah } = usePeriode();
  const [transaksi, setTransaksi] = useState<TransaksiLaporan[]>([]);
  const [pengeluaran, setPengeluaran] = useState<PengeluaranItem[]>([]);
  const [cari, setCari] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [tab, setTab] = useState<'pengeluaran' | 'pemasukan'>('pengeluaran');
  const [halamanKeluar, setHalamanKeluar] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  const [menuCetakTerbuka, setMenuCetakTerbuka] = useState(false);
  const menuCetakRef = useRef<HTMLDivElement | null>(null);

  // State Modal Edit Nominal / Pengeluaran
  const [editItem, setEditItem] = useState<PengeluaranItem | null>(null);
  const [editNominal, setEditNominal] = useState('');
  const [editKeterangan, setEditKeterangan] = useState('');
  const [menyimpanEdit, setMenyimpanEdit] = useState(false);

  // State Modal Tambah Pengeluaran Manual / Tak Terduga
  const [modalPengeluaran, setModalPengeluaran] = useState(false);
  const [tglKeluarBaru, setTglKeluarBaru] = useState(hariIniISO());
  const [katKeluarBaru, setKatKeluarBaru] = useState<KategoriPengeluaran>('lainnya');
  const [ketKeluarBaru, setKetKeluarBaru] = useState('');
  const [nomKeluarBaru, setNomKeluarBaru] = useState('');
  const [menyimpanKeluar, setMenyimpanKeluar] = useState(false);

  const bulanAktif = useMemo(() => kodeBulanISO(anchor), [anchor]);

  const muatLaporan = useCallback(
    (silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setGalat(false);
      }
      return tagihanService
        .getLaporanKeuangan(bulanAktif)
        .then((res) => {
          setTransaksi(res.data.transaksi || []);
          setPengeluaran(res.data.pengeluaran || []);
        })
        .catch((error) => {
          console.error('Gagal memuat laporan keuangan', error);
          setGalat(true);
        })
        .finally(() => setIsLoading(false));
    },
    [bulanAktif]
  );

  useEffect(() => {
    let batal = false;
    tagihanService
      .getLaporanKeuangan(bulanAktif)
      .then((res) => {
        if (batal) return;
        setTransaksi(res.data.transaksi || []);
        setPengeluaran(res.data.pengeluaran || []);
        setGalat(false);
      })
      .catch((error) => {
        console.error('Gagal memuat laporan keuangan', error);
        if (!batal) setGalat(true);
      })
      .finally(() => {
        if (!batal) setIsLoading(false);
      });
    return () => {
      batal = true;
    };
  }, [bulanAktif, percobaan]);

  useEffect(() => {
    if (!menuCetakTerbuka) return;
    const handleKlikLuar = (e: MouseEvent) => {
      if (menuCetakRef.current && !menuCetakRef.current.contains(e.target as Node)) {
        setMenuCetakTerbuka(false);
      }
    };
    document.addEventListener('mousedown', handleKlikLuar);
    return () => document.removeEventListener('mousedown', handleKlikLuar);
  }, [menuCetakTerbuka]);

  const terfilterSewa = useMemo(
    () =>
      filterPeriode(transaksi, mode, anchor).sort(
        (a, b) => tanggalTransaksi(b).getTime() - tanggalTransaksi(a).getTime() || b.id - a.id
      ),
    [transaksi, mode, anchor]
  );

  const terfilterPengeluaran = useMemo(() => {
    const list = filterItemTanggal(pengeluaran, mode, anchor);
    return [...list].sort((a, b) => {
      if (a.is_rutin !== b.is_rutin) return a.is_rutin ? -1 : 1;
      return b.tanggal.localeCompare(a.tanggal);
    });
  }, [pengeluaran, mode, anchor]);

  const totalPemasukan = useMemo(() => totalNominal(terfilterSewa), [terfilterSewa]);
  const totalPengeluaran = useMemo(
    () => terfilterPengeluaran.reduce((s, p) => s + Number(p.nominal || 0), 0),
    [terfilterPengeluaran]
  );
  const labaRugi = totalPemasukan - totalPengeluaran;
  const isRugi = labaRugi < 0;

  const labaSebelumnya = useMemo(() => {
    if (mode === 'semua') return null;
    const prevAnchor = geser(mode, anchor, -1);
    const prevSewa = totalNominal(filterPeriode(transaksi, mode, prevAnchor));
    const prevKeluar = filterItemTanggal(pengeluaran, mode, prevAnchor).reduce(
      (s, p) => s + Number(p.nominal || 0),
      0
    );
    return prevSewa - prevKeluar;
  }, [transaksi, pengeluaran, mode, anchor]);

  const perubahan = labaSebelumnya === null ? null : persenPerubahan(labaRugi, labaSebelumnya);
  const grafik = useMemo(
    () => buatGrafikLabaRugi(transaksi, pengeluaran, mode, anchor),
    [transaksi, pengeluaran, mode, anchor]
  );

  const catatanGrafik = useMemo(() => catatanDataBaru(grafik, mode), [grafik, mode]);
  const konteksSelisih = useMemo(
    () => catatanSelisih(mode, anchor, transaksi, pengeluaran),
    [mode, anchor, transaksi, pengeluaran]
  );

  const tersaringSewa = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return terfilterSewa.filter((t) => {
      const nama = (t.nama_penghuni || t.penghuni?.nama_lengkap || '').toLowerCase();
      const kamar = (t.nomor_kamar || t.penghuni?.kamar?.nomor_kamar || '').toLowerCase();
      return nama.includes(q) || kamar.includes(q) || (t.periode || '').toLowerCase().includes(q);
    });
  }, [terfilterSewa, cari]);

  const barisSewa = tersaringSewa.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

  // Pagination pengeluaran (halaman dijaga agar tidak kosong setelah hapus data)
  const halamanKeluarAman = Math.min(
    halamanKeluar,
    Math.max(1, Math.ceil(terfilterPengeluaran.length / PER_HALAMAN))
  );
  const barisKeluar = terfilterPengeluaran.slice(
    (halamanKeluarAman - 1) * PER_HALAMAN,
    halamanKeluarAman * PER_HALAMAN
  );

  // Data terstruktur untuk Ekspor Excel & PDF
  const barisPemasukanExport = useMemo(
    () =>
      tersaringSewa.map((t, idx) => {
        const pokok = Number(t.nominal || 0);
        const denda = Number(t.denda || 0);
        const nama = namaRapi(t.nama_penghuni || t.penghuni?.nama_lengkap) || '-';
        const kmr = t.nomor_kamar || t.penghuni?.kamar?.nomor_kamar || '-';
        return {
          no: idx + 1,
          tanggal: tglAngka(t.tanggal_bayar || t.tanggal_verifikasi || t.jatuh_tempo),
          periode: t.periode || '-',
          penghuni: nama,
          kamar: `Kamar ${kmr}`,
          pokok,
          denda,
          total: pokok + denda,
        };
      }),
    [tersaringSewa]
  );

  const ringkasanSewaExport = useMemo(
    () =>
      barisPemasukanExport.reduce(
        (acc, r) => ({
          pokok: acc.pokok + r.pokok,
          denda: acc.denda + r.denda,
          total: acc.total + r.total,
        }),
        { pokok: 0, denda: 0, total: 0 }
      ),
    [barisPemasukanExport]
  );

  const barisPengeluaranExport = useMemo(
    () =>
      terfilterPengeluaran.map((p, idx) => ({
        no: idx + 1,
        tanggal: tglAngka(p.tanggal),
        kategori: LABEL_KATEGORI[p.kategori] || p.kategori,
        jenis:
          p.sumber === 'keluhan'
            ? 'Otomatis dari Keluhan'
            : p.is_rutin
              ? 'Templat Rutin Bulanan'
              : 'Manual / Tak Terduga',
        keterangan: p.keterangan,
        nominal: Number(p.nominal || 0),
      })),
    [terfilterPengeluaran]
  );

  const ubahPeriode: typeof ubah = (m, a) => {
    setHalaman(1);
    setHalamanKeluar(1);
    ubah(m, a);
  };

  const bukaModalEdit = (item: PengeluaranItem) => {
    setEditItem(item);
    setEditNominal(String(Math.round(Number(item.nominal || 0))));
    setEditKeterangan(item.keterangan);
  };

  const simpanEditPengeluaran = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setMenyimpanEdit(true);
    try {
      await tagihanService.ubahPengeluaran(editItem.id, {
        nominal: Number(editNominal || 0),
        keterangan: editKeterangan.trim() || editItem.keterangan,
      });
      setEditItem(null);
      await muatLaporan(true);
    } catch (err) {
      console.error('Gagal memperbarui pengeluaran', err);
      alert('Gagal menyimpan perubahan pengeluaran.');
    } finally {
      setMenyimpanEdit(false);
    }
  };

  const simpanPengeluaranBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ketKeluarBaru.trim()) return;
    setMenyimpanKeluar(true);
    try {
      await tagihanService.tambahPengeluaran({
        tanggal: tglKeluarBaru,
        kategori: katKeluarBaru,
        keterangan: ketKeluarBaru.trim(),
        nominal: Number(nomKeluarBaru || 0),
      });
      setModalPengeluaran(false);
      setKetKeluarBaru('');
      setNomKeluarBaru('');
      await muatLaporan(true);
    } catch (err) {
      console.error('Gagal menambah pengeluaran', err);
      alert('Gagal menyimpan pengeluaran baru.');
    } finally {
      setMenyimpanKeluar(false);
    }
  };

  const hapusItemPengeluaran = async (item: PengeluaranItem) => {
    if (item.readonly || item.is_rutin) return;
    if (!window.confirm(`Hapus catatan pengeluaran "${item.keterangan}"?`)) return;
    try {
      await tagihanService.hapusPengeluaran(item.id);
      await muatLaporan(true);
    } catch (err) {
      console.error('Gagal menghapus pengeluaran', err);
      alert('Gagal menghapus data pengeluaran.');
    }
  };

  const handleExportExcel = async () => {
    setMenuCetakTerbuka(false);
    const teksPeriode = labelPeriode(mode, anchor);
    const tanggalCetak = tglAngka(hariIniISO());
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();

    // Sheet 1: Ringkasan Laba Rugi
    const wsRingkasan = XLSX.utils.aoa_to_sheet([
      ['LAPORAN LABA RUGI & ARUS KAS - KOS PUTRA RAFFASYA'],
      [`Periode: ${teksPeriode}`],
      [`Dicetak pada: ${tanggalCetak}`],
      [],
      ['Komponen Keuangan', 'Nominal (Rp)'],
      ['Total Pemasukan Sewa (Tagihan Lunas)', totalPemasukan],
      ['Total Pengeluaran (Rutin, Perbaikan & Tak Terduga)', totalPengeluaran],
      [isRugi ? 'RUGI BERSIH PERIODE INI' : 'LABA BERSIH PERIODE INI', labaRugi],
    ]);
    wsRingkasan['!cols'] = [{ wch: 52 }, { wch: 24 }];
    wsRingkasan['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 1 } },
    ];
    XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Ringkasan Laba Rugi');

    // Sheet 2: Rincian Pemasukan Sewa
    const wsMasuk = XLSX.utils.aoa_to_sheet([
      ['RINCIAN PEMASUKAN SEWA - KOS PUTRA RAFFASYA'],
      [`Periode: ${teksPeriode}`],
      [],
      ['No', 'Tanggal Bayar', 'Periode', 'Penghuni', 'Nomor Kamar', 'Pokok Sewa (Rp)', 'Denda (Rp)', 'Total Masuk (Rp)'],
      ...barisPemasukanExport.map((r) => [
        r.no,
        r.tanggal,
        r.periode,
        r.penghuni,
        r.kamar,
        r.pokok,
        r.denda,
        r.total,
      ]),
      ['', '', '', '', 'TOTAL PEMASUKAN', ringkasanSewaExport.pokok, ringkasanSewaExport.denda, ringkasanSewaExport.total],
    ]);
    wsMasuk['!cols'] = [
      { wch: 5 },
      { wch: 15 },
      { wch: 18 },
      { wch: 24 },
      { wch: 14 },
      { wch: 18 },
      { wch: 14 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, wsMasuk, 'Rincian Pemasukan');

    // Sheet 3: Rincian Pengeluaran
    const wsKeluar = XLSX.utils.aoa_to_sheet([
      ['RINCIAN PENGELUARAN - KOS PUTRA RAFFASYA'],
      [`Periode: ${teksPeriode}`],
      [],
      ['No', 'Tanggal', 'Kategori', 'Jenis Pencatatan', 'Keterangan', 'Nominal (Rp)'],
      ...barisPengeluaranExport.map((r) => [
        r.no,
        r.tanggal,
        r.kategori,
        r.jenis,
        r.keterangan,
        r.nominal,
      ]),
      ['', '', '', '', 'TOTAL PENGELUARAN', totalPengeluaran],
    ]);
    wsKeluar['!cols'] = [
      { wch: 5 },
      { wch: 15 },
      { wch: 20 },
      { wch: 24 },
      { wch: 44 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, wsKeluar, 'Rincian Pengeluaran');

    const slugPeriode = teksPeriode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    XLSX.writeFile(wb, `Laporan-Laba-Rugi-Kos-Raffasya-${slugPeriode}.xlsx`);
  };

  const handleCetakPdf = () => {
    setMenuCetakTerbuka(false);
    window.setTimeout(() => window.print(), 100);
  };

  if (galat) {
    return (
      <GagalMuat
        judul="Laporan keuangan belum bisa dimuat"
        onCoba={() => {
          setGalat(false);
          setIsLoading(true);
          setPercobaan((n) => n + 1);
        }}
      />
    );
  }

  if (isLoading) {
    return (
      <div aria-busy="true">
        <Skeleton className="mb-3 h-4 w-40" />
        <Skeleton className="mb-6 h-9 w-72" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const labelJudulLaba =
    mode === 'semua' ? 'Selisih seluruh waktu' : `Selisih ${namaSekarang[mode]}`;

  return (
    <div>
      {/* === TAMPILAN WEB INTERAKTIF === */}
      <div className="print:hidden">
        <PageHeader
          crumbs={[{ label: 'Beranda', to: '/dashboard' }, { label: 'Laporan Keuangan' }]}
          title="Laporan Laba Rugi"
          subtitle="Pemasukan otomatis dari tagihan lunas penghuni dikurangi pengeluaran rutin bulanan, perbaikan keluhan, dan biaya tak terduga."
          action={
            <div ref={menuCetakRef} className="relative">
              <button
                type="button"
                aria-expanded={menuCetakTerbuka}
                aria-haspopup="menu"
                onClick={() => setMenuCetakTerbuka((v) => !v)}
                className={btnPrimary}
              >
                <PrinterIcon size={17} />
                <span>Cetak / Simpan Laporan</span>
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              {menuCetakTerbuka && (
                <div className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-2xl border border-field-line bg-white py-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="flex w-full cursor-pointer items-start gap-3 px-4 py-2.5 text-left transition hover:bg-cream"
                  >
                    <DownloadIcon size={17} className="mt-0.5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-xs font-bold text-ink">Simpan Excel (.xlsx)</p>
                      <p className="text-xs text-ink-soft">
                        3 sheet: Laba Rugi, Pemasukan &amp; Pengeluaran
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleCetakPdf}
                    className="flex w-full cursor-pointer items-start gap-3 border-t border-field-line px-4 py-2.5 text-left transition hover:bg-cream"
                  >
                    <PrinterIcon size={17} className="mt-0.5 shrink-0 text-kos-700" />
                    <div>
                      <p className="text-xs font-bold text-ink">Cetak / Simpan PDF</p>
                      <p className="text-xs text-ink-soft">
                        Laporan resmi Laba Rugi siap cetak
                      </p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          }
        />

        <div className="mb-5">
          <FilterPeriode mode={mode} anchor={anchor} onChange={ubahPeriode} />
        </div>

        {/* Ringkasan Laba Bulan Ini + Grafik Garis Ganda */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-field-line bg-field p-6 lg:p-7">
          <div className="flex flex-col gap-4 border-b border-field-line pb-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-ink-soft">{labelJudulLaba}</p>
                <span className="rounded-md bg-cream px-2.5 py-0.5 text-xs font-semibold text-gerbang">
                  {labelPeriode(mode, anchor)}
                </span>
                {isRugi && (
                  <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-bold text-gerbang">
                    Pengeluaran lebih besar dari pemasukan
                  </span>
                )}
              </div>
              <p
                className={`mt-2 whitespace-nowrap font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl ${
                  isRugi ? 'text-ink' : 'text-emerald-700'
                }`}
              >
                {isRugi ? `−${rupiah(Math.abs(labaRugi))}` : rupiah(labaRugi)}
              </p>
              {konteksSelisih && <p className="mt-1.5 max-w-md text-xs text-ink-soft">{konteksSelisih}</p>}
              {perubahan !== null && (
                <p className="mt-1.5 text-xs text-ink-soft">
                  <span
                    className={`font-semibold ${perubahan >= 0 ? 'text-emerald-700' : 'text-amber-800'}`}
                  >
                    {perubahan >= 0 ? '▲' : '▼'} {Math.abs(perubahan).toFixed(1).replace('.', ',')}%
                  </span>{' '}
                  dibanding periode sebelumnya ({rupiah(labaSebelumnya || 0)})
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:min-w-[420px]">
              <div className="min-w-0 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3">
                <p className="text-xs font-semibold text-emerald-800">Total pemasukan</p>
                <p className="mt-1 whitespace-nowrap text-lg font-extrabold text-emerald-700 tabular-nums">
                  {rupiah(totalPemasukan)}
                </p>
                <p className="text-xs text-emerald-900/70">{terfilterSewa.length} tagihan lunas</p>
              </div>
              <div className="min-w-0 rounded-xl border border-amber-300/80 bg-amber-50/70 px-4 py-3">
                <p className="text-xs font-semibold text-amber-900">Total pengeluaran</p>
                <p className="mt-1 whitespace-nowrap text-lg font-extrabold text-[#9A6B16] tabular-nums">
                  {rupiah(totalPengeluaran)}
                </p>
                <p className="text-xs text-amber-900/75">{terfilterPengeluaran.length} pos biaya</p>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-ink">
              <ChartIcon size={18} className="text-kos-600" /> {JUDUL_GRAFIK[mode]}
            </h2>
            <GrafikLabaRugi data={grafik} judul={JUDUL_GRAFIK[mode]} catatan={catatanGrafik} />
          </div>
        </section>

        {/* === TAB: PENGELUARAN | PEMASUKAN === */}
        <div
          role="tablist"
          className="mt-6 inline-flex gap-1 rounded-xl border border-field-line bg-cream/60 p-1"
        >
          {([
            ['pengeluaran', 'Pengeluaran', terfilterPengeluaran.length],
            ['pemasukan', 'Pemasukan', terfilterSewa.length],
          ] as const).map(([kunci, label, jumlah]) => (
            <button
              key={kunci}
              type="button"
              role="tab"
              aria-selected={tab === kunci}
              onClick={() => setTab(kunci)}
              className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === kunci
                  ? 'bg-white text-kos-700 shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              {label}
              <span className="ml-1.5 rounded-full bg-cream px-2 py-0.5 text-xs tabular-nums">
                {jumlah}
              </span>
            </button>
          ))}
        </div>

        {/* === BAGIAN PENGELUARAN (TEMPLAT RUTIN + KELUHAN OTOMATIS + TAK TERDUGA) === */}
        {tab === 'pengeluaran' && (
          <section className="mt-4 overflow-hidden rounded-2xl border border-field-line bg-field">
            <div className="flex flex-col gap-3 border-b border-field-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-ink">Rincian Pengeluaran</h2>
                <p className="text-xs text-ink-soft">
                  Templat rutin bulanan (Gaji, WiFi, Listrik) dibuat otomatis; dana perbaikan dari
                  Keluhan masuk tanpa perlu ketik ulang.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTglKeluarBaru(hariIniISO());
                  setKatKeluarBaru('lainnya');
                  setKetKeluarBaru('');
                  setNomKeluarBaru('');
                  setModalPengeluaran(true);
                }}
                className={btnPrimary}
              >
                <PlusIcon size={16} />
                <span>Tambah Pengeluaran</span>
              </button>
            </div>

            {terfilterPengeluaran.length === 0 ? (
              <EmptyState
                icon={<ChartIcon size={26} />}
                title="Belum ada pengeluaran pada rentang ini"
                text="Pilih tampilan Bulan untuk melihat templat gaji pengurus, WiFi, dan listrik otomatis, atau tambahkan pengeluaran manual."
              />
            ) : (
              <>
                {/* Kartu Mobile untuk Rincian Pengeluaran */}
                <ul className="divide-y divide-field-line md:hidden">
                  {barisKeluar.map((item) => (
                    <li key={String(item.id)} className="space-y-2.5 px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink">
                              {LABEL_KATEGORI[item.kategori] || item.kategori}
                            </span>
                            {item.is_rutin && (
                              <span className="rounded-md bg-kos-50 px-2 py-0.5 text-[10.5px] font-semibold text-kos-700">
                                Rutin Bulanan
                              </span>
                            )}
                            {item.sumber === 'keluhan' && (
                              <span className="rounded-md bg-amber-100/90 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900">
                                Otomatis dari Keluhan
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-ink-soft">{item.keterangan}</p>
                          <p className="mt-1 text-xs text-ink-soft tabular-nums">{tglAngka(item.tanggal)}</p>
                        </div>
                        <p className="shrink-0 text-sm font-extrabold text-[#9A6B16] tabular-nums">
                          {rupiah(item.nominal)}
                        </p>
                      </div>
                      {!item.readonly && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => bukaModalEdit(item)}
                            className="cursor-pointer rounded-lg border border-field-line bg-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-kos-600 hover:text-kos-700"
                          >
                            Ubah Nominal
                          </button>
                          {!item.is_rutin && (
                            <button
                              type="button"
                              onClick={() => hapusItemPengeluaran(item)}
                              title="Hapus pengeluaran"
                              className="cursor-pointer rounded-lg border border-field-line bg-white p-1.5 text-ink-soft transition hover:bg-amber-50 hover:text-amber-900"
                            >
                              <TrashIcon size={15} />
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>

                {/* Tabel Desktop untuk Rincian Pengeluaran */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="tabel-lekat w-full">
                    <thead className="bg-cream/50">
                      <tr>
                        <th className={thCls}>Tanggal</th>
                        <th className={thCls}>Kategori</th>
                        <th className={thCls}>Keterangan</th>
                        <th className={`${thCls} text-right`}>Nominal</th>
                        <th className={`${thCls} text-right`}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-field-line">
                      {barisKeluar.map((item) => (
                        <tr key={String(item.id)} className="transition hover:bg-cream/40">
                          <td className={`${tdCls} whitespace-nowrap tabular-nums`}>
                            {tglAngka(item.tanggal)}
                          </td>
                          <td className={tdCls}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-ink">
                                {LABEL_KATEGORI[item.kategori] || item.kategori}
                              </span>
                              {item.is_rutin && (
                                <span className="rounded-md bg-kos-50 px-2 py-0.5 text-[10.5px] font-semibold text-kos-700">
                                  Rutin Bulanan
                                </span>
                              )}
                              {item.sumber === 'keluhan' && (
                                <span className="rounded-md bg-amber-100/90 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900">
                                  Otomatis dari Keluhan
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={tdCls}>{item.keterangan}</td>
                          <td className={`${tdCls} text-right font-bold text-[#9A6B16] tabular-nums`}>
                            {rupiah(item.nominal)}
                          </td>
                          <td className={`${tdCls} text-right whitespace-nowrap`}>
                            {item.readonly ? (
                              <span className="text-xs text-ink-soft">Sinkron Keluhan</span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => bukaModalEdit(item)}
                                  className="cursor-pointer rounded-lg border border-field-line bg-white px-2.5 py-1 text-xs font-semibold text-ink transition hover:border-kos-600 hover:text-kos-700"
                                >
                                  Ubah Nominal
                                </button>
                                {!item.is_rutin && (
                                  <button
                                    type="button"
                                    onClick={() => hapusItemPengeluaran(item)}
                                    title="Hapus pengeluaran"
                                    className="cursor-pointer rounded-lg p-1.5 text-ink-soft transition hover:bg-amber-50 hover:text-amber-900"
                                  >
                                    <TrashIcon size={15} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <Pagination
              total={terfilterPengeluaran.length}
              page={halamanKeluarAman}
              perPage={PER_HALAMAN}
              onChange={setHalamanKeluar}
            />
          </section>
        )}

        {/* === BAGIAN PEMASUKAN SEWA LUNAS (100% OTOMATIS DARI PEMBAYARAN PENGHUNI) === */}
        {tab === 'pemasukan' && (
          <section className="mt-4 overflow-hidden rounded-2xl border border-field-line bg-field">
            <div className="flex flex-col gap-3 border-b border-field-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-ink">Rincian Pemasukan Sewa</h2>
                <p className="text-xs text-ink-soft">
                  Otomatis dari pembayaran sewa penghuni yang sudah lunas pada{' '}
                  {mode === 'semua' ? 'semua waktu' : labelPeriode(mode, anchor)}.
                </p>
              </div>
              <div>
                <SearchInput
                  value={cari}
                  onChange={(v) => {
                    setCari(v);
                    setHalaman(1);
                  }}
                  placeholder="Cari periode, nama, atau kamar..."
                />
              </div>
            </div>

            {tersaringSewa.length === 0 ? (
              <EmptyState
                icon={<ChartIcon size={26} />}
                title="Tidak ada tagihan lunas pada periode ini"
                text={
                  transaksi.length === 0
                    ? 'Pemasukan sewa akan muncul otomatis setelah pengurus memverifikasi pembayaran.'
                    : 'Coba geser periode atau pilih rentang waktu lain.'
                }
              />
            ) : (
              <>
                {/* Kartu Mobile untuk Rincian Pemasukan Sewa */}
                <ul className="divide-y divide-field-line md:hidden">
                  {barisSewa.map((t) => (
                    <li key={t.id} className="space-y-2 px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">
                            {namaRapi(t.nama_penghuni || t.penghuni?.nama_lengkap) || '-'}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-soft capitalize">
                            Kamar {t.nomor_kamar || t.penghuni?.kamar?.nomor_kamar || '-'} • {t.periode}
                          </p>
                        </div>
                        <StatusPill status={t.status} />
                      </div>
                      <div className="flex items-baseline justify-between gap-2 pt-0.5">
                        <span className="text-xs text-ink-soft tabular-nums">
                          Bayar {tglAngka(t.tanggal_bayar || t.tanggal_verifikasi || t.jatuh_tempo)}
                        </span>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-emerald-700 tabular-nums">
                            {rupiah(Number(t.nominal || 0) + Number(t.denda || 0))}
                          </p>
                          {Number(t.denda || 0) > 0 && (
                            <p className="text-[10.5px] text-ink-soft">
                              Pokok {rupiah(t.nominal)} + denda {rupiah(t.denda || 0)}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Tabel Desktop untuk Rincian Pemasukan Sewa */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="tabel-lekat w-full">
                    <thead className="bg-cream/50">
                      <tr>
                        <th className={thCls}>Tanggal Bayar</th>
                        <th className={thCls}>Periode</th>
                        <th className={thCls}>Penghuni</th>
                        <th className={thCls}>Nomor Kamar</th>
                        <th className={`${thCls} text-right`}>Nominal Masuk</th>
                        <th className={thCls}>Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-field-line">
                      {barisSewa.map((t) => (
                        <tr key={t.id} className="transition hover:bg-cream/40">
                          <td className={`${tdCls} whitespace-nowrap tabular-nums`}>
                            {tglAngka(t.tanggal_bayar || t.tanggal_verifikasi || t.jatuh_tempo)}
                          </td>
                          <td className={`${tdCls} font-semibold capitalize`}>{t.periode}</td>
                          <td className={tdCls}>
                            {namaRapi(t.nama_penghuni || t.penghuni?.nama_lengkap) || '-'}
                          </td>
                          <td className={tdCls}>
                            Kamar {t.nomor_kamar || t.penghuni?.kamar?.nomor_kamar || '-'}
                          </td>
                          <td className={`${tdCls} text-right font-bold text-emerald-700 tabular-nums`}>
                            <div>{rupiah(Number(t.nominal || 0) + Number(t.denda || 0))}</div>
                            {Number(t.denda || 0) > 0 && (
                              <div className="text-xs font-medium text-ink-soft">
                                Pokok {rupiah(t.nominal)} + denda {rupiah(t.denda || 0)}
                              </div>
                            )}
                          </td>
                          <td className={tdCls}>
                            <StatusPill status={t.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <Pagination
              total={tersaringSewa.length}
              page={halaman}
              perPage={PER_HALAMAN}
              onChange={setHalaman}
            />
          </section>
        )}
      </div>

      {/* === MODAL UBAH NOMINAL PENGELUARAN === */}
      <Modal
        open={Boolean(editItem)}
        title={editItem?.is_rutin ? 'Ubah Nominal Pengeluaran Rutin' : 'Ubah Pengeluaran'}
        onClose={() => setEditItem(null)}
      >
        <form onSubmit={simpanEditPengeluaran} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">Keterangan Pos Biaya</label>
            <input
              type="text"
              value={editKeterangan}
              onChange={(e) => setEditKeterangan(e.target.value)}
              disabled={editItem?.is_rutin}
              className="w-full rounded-xl border border-field-line bg-cream/40 px-3.5 py-2.5 text-sm text-ink disabled:opacity-75"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">Nominal (Rp)</label>
            <input
              type="number"
              min={0}
              step={1}
              value={editNominal}
              onChange={(e) => setEditNominal(e.target.value)}
              className="w-full rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm font-bold text-ink tabular-nums focus:border-kos-600 focus:outline-none"
              required
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditItem(null)} className={btnOutline}>
              Batal
            </button>
            <button type="submit" disabled={menyimpanEdit} className={btnPrimary}>
              {menyimpanEdit ? 'Menyimpan...' : 'Simpan Nominal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* === MODAL TAMBAH PENGELUARAN TAK TERDUGA / MANUAL === */}
      <Modal
        open={modalPengeluaran}
        title="Tambah Pengeluaran Manual"
        onClose={() => setModalPengeluaran(false)}
      >
        <form onSubmit={simpanPengeluaranBaru} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">Tanggal</label>
              <input
                type="date"
                value={tglKeluarBaru}
                onChange={(e) => setTglKeluarBaru(e.target.value)}
                className="w-full rounded-xl border border-field-line bg-white px-3 py-2 text-sm text-ink"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">Kategori</label>
              <select
                value={katKeluarBaru}
                onChange={(e) => setKatKeluarBaru(e.target.value as KategoriPengeluaran)}
                className="w-full rounded-xl border border-field-line bg-white px-3 py-2 text-sm text-ink"
              >
                <option value="lainnya">Tak Terduga / Lainnya</option>
                <option value="listrik">Listrik Tambahan</option>
                <option value="wifi">WiFi / Internet</option>
                <option value="gaji_pengurus">Gaji / Bonus Pengurus</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">Keterangan</label>
            <input
              type="text"
              placeholder="Contoh: Sedot WC, beli token air, iuran sampah..."
              value={ketKeluarBaru}
              onChange={(e) => setKetKeluarBaru(e.target.value)}
              className="w-full rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm text-ink"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">Nominal (Rp)</label>
            <input
              type="number"
              min={1}
              step={1}
              placeholder="Contoh: 150000"
              value={nomKeluarBaru}
              onChange={(e) => setNomKeluarBaru(e.target.value)}
              className="w-full rounded-xl border border-field-line bg-white px-3.5 py-2.5 text-sm font-bold text-ink tabular-nums"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalPengeluaran(false)} className={btnOutline}>
              Batal
            </button>
            <button type="submit" disabled={menyimpanKeluar} className={btnPrimary}>
              {menyimpanKeluar ? 'Menyimpan...' : 'Simpan Pengeluaran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* === TAMPILAN CETAK PDF RESMI (LABA RUGI + PEMASUKAN + PENGELUARAN) === */}
      <div className="hidden text-black print:block">
        <div className="mb-4 border-b-2 border-slate-900 pb-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
                Dokumen Administrasi &amp; Keuangan
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-900">
                KOS PUTRA RAFFASYA
              </h1>
              <p className="text-xs text-slate-600">
                Jl. Balam Sakti Gang Kuantan, Kel. Simpang Baru, Kec. Bina Widya (Panam), Pekanbaru, Riau
              </p>
            </div>
            <div className="text-right text-xs text-slate-700">
              <p className="font-bold text-slate-900">LAPORAN LABA RUGI &amp; ARUS KAS</p>
              <p className="mt-0.5">
                Periode: <span className="font-semibold">{labelPeriode(mode, anchor)}</span>
              </p>
              <p>Dicetak: {tglAngka(hariIniISO())}</p>
            </div>
          </div>
        </div>

        {/* Ringkasan Laba Rugi PDF */}
        <table className="mb-5 w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-3 py-1.5 text-left font-bold">
                Ringkasan Laba Rugi ({labelPeriode(mode, anchor)})
              </th>
              <th className="border border-slate-400 px-3 py-1.5 text-right font-bold">
                Nominal
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-400 px-3 py-1">
                Total Pemasukan Sewa (Tagihan Lunas)
              </td>
              <td className="border border-slate-400 px-3 py-1 text-right font-semibold tabular-nums">
                {rupiah(totalPemasukan)}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-1">
                Total Pengeluaran (Rutin, Perbaikan &amp; Tak Terduga)
              </td>
              <td className="border border-slate-400 px-3 py-1 text-right font-semibold tabular-nums">
                {rupiah(totalPengeluaran)}
              </td>
            </tr>
            <tr className="bg-slate-100 font-bold">
              <td className="border border-slate-400 px-3 py-1.5">
                {isRugi ? 'RUGI BERSIH' : 'LABA BERSIH'}
              </td>
              <td className="border border-slate-400 px-3 py-1.5 text-right tabular-nums">
                {isRugi ? `-${rupiah(Math.abs(labaRugi))}` : rupiah(labaRugi)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Tabel Pemasukan Sewa PDF */}
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-800">
          I. Rincian Pemasukan Sewa
        </p>
        <table className="mb-5 w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-1 text-center font-bold">No</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Tanggal Bayar</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Periode</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Penghuni</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Nomor Kamar</th>
              <th className="border border-slate-400 px-2 py-1 text-right font-bold">Pokok Sewa</th>
              <th className="border border-slate-400 px-2 py-1 text-right font-bold">Denda</th>
              <th className="border border-slate-400 px-2 py-1 text-right font-bold">Total Masuk</th>
            </tr>
          </thead>
          <tbody>
            {barisPemasukanExport.length === 0 ? (
              <tr>
                <td colSpan={8} className="border border-slate-400 px-3 py-3 text-center text-slate-500">
                  Tidak ada tagihan lunas pada periode ini.
                </td>
              </tr>
            ) : (
              barisPemasukanExport.map((r) => (
                <tr key={r.no} className="break-inside-avoid">
                  <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">{r.no}</td>
                  <td className="border border-slate-400 px-2 py-1 whitespace-nowrap tabular-nums">{r.tanggal}</td>
                  <td className="border border-slate-400 px-2 py-1 capitalize">{r.periode}</td>
                  <td className="border border-slate-400 px-2 py-1">{r.penghuni}</td>
                  <td className="border border-slate-400 px-2 py-1">{r.kamar}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{rupiah(r.pokok)}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{rupiah(r.denda)}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-semibold tabular-nums">
                    {rupiah(r.total)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={5} className="border border-slate-400 px-2 py-1 text-right">
                TOTAL PEMASUKAN
              </td>
              <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                {rupiah(ringkasanSewaExport.pokok)}
              </td>
              <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                {rupiah(ringkasanSewaExport.denda)}
              </td>
              <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                {rupiah(ringkasanSewaExport.total)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Tabel Pengeluaran PDF */}
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-800">
          II. Rincian Pengeluaran
        </p>
        <table className="w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-1 text-center font-bold">No</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Tanggal</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Kategori</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Keterangan</th>
              <th className="border border-slate-400 px-2 py-1 text-right font-bold">Nominal</th>
            </tr>
          </thead>
          <tbody>
            {barisPengeluaranExport.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-400 px-3 py-3 text-center text-slate-500">
                  Tidak ada pengeluaran pada periode ini.
                </td>
              </tr>
            ) : (
              barisPengeluaranExport.map((r) => (
                <tr key={r.no} className="break-inside-avoid">
                  <td className="border border-slate-400 px-2 py-1 text-center tabular-nums">{r.no}</td>
                  <td className="border border-slate-400 px-2 py-1 whitespace-nowrap tabular-nums">{r.tanggal}</td>
                  <td className="border border-slate-400 px-2 py-1">{r.kategori}</td>
                  <td className="border border-slate-400 px-2 py-1">{r.keterangan}</td>
                  <td className="border border-slate-400 px-2 py-1 text-right font-semibold tabular-nums">
                    {rupiah(r.nominal)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td colSpan={4} className="border border-slate-400 px-2 py-1 text-right">
                TOTAL PENGELUARAN
              </td>
              <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">
                {rupiah(totalPengeluaran)}
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="mt-7 flex justify-end text-xs text-slate-800">
          <div className="w-56 text-center">
            <p>Pekanbaru, {tglAngka(hariIniISO())}</p>
            <p className="font-semibold">Pemilik Kos Putra Raffasya</p>
            <div className="h-14" />
            <p className="border-t border-slate-400 pt-1 font-semibold">( ______________________ )</p>
          </div>
        </div>
      </div>
    </div>
  );
}