import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Kamar, PemasukanLainItem, PengeluaranItem, TransaksiLaporan } from '../../types/kos';
import { kamarService } from '../../services/kamarService';
import { tagihanService } from '../../services/tagihanService';
import { rupiah, tglAngka } from '../../lib/format';
import {
  buatGrafikLabaRugi,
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
import {
  DeretanKamar,
  Hero,
  IkonKotak,
  Ring,
  heroBtn,
  panelCls,
  panelHeadCls,
  panelTitleCls,
} from '../../components/admin/DashboardParts';
import FilterPeriode from '../../components/admin/FilterPeriode';
import GrafikLabaRugi from '../../components/admin/GrafikLabaRugi';
import { Skeleton } from '../../components/portal/Skeleton';
import { ArrowRightIcon, CheckCircleIcon } from '../../components/portal/icons';
import GagalMuat from '../../components/common/GagalMuat';

const JUDUL_GRAFIK = {
  semua: 'Arus kas pemasukan & pengeluaran per bulan',
  minggu: 'Arus kas pemasukan & pengeluaran per hari',
  bulan: 'Arus kas pemasukan & pengeluaran per minggu',
  tahun: 'Arus kas pemasukan & pengeluaran per bulan',
} as const;

export default function BerandaPemilik({ nama }: { nama: string }) {
  const { mode, anchor, ubah, query } = usePeriode();
  const [transaksi, setTransaksi] = useState<TransaksiLaporan[]>([]);
  const [pemasukanLain, setPemasukanLain] = useState<PemasukanLainItem[]>([]);
  const [pengeluaran, setPengeluaran] = useState<PengeluaranItem[]>([]);
  const [kamar, setKamar] = useState<Kamar[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);

  const bulanAktif = useMemo(() => kodeBulanISO(anchor), [anchor]);

  useEffect(() => {
    let batal = false;
    Promise.all([tagihanService.getLaporanKeuangan(bulanAktif), kamarService.getAllKamar()])
      .then(([lap, km]) => {
        if (batal) return;
        setTransaksi(lap.data.transaksi || []);
        setPemasukanLain(lap.data.pemasukan_lain || []);
        setPengeluaran(lap.data.pengeluaran || []);
        setKamar(km.data);
      })
      .catch((e) => {
        console.error('Gagal memuat ringkasan pemilik', e);
        if (!batal) setGalat(true);
      })
      .finally(() => !batal && setLoading(false));
    return () => {
      batal = true;
    };
  }, [percobaan, bulanAktif]);

  const terfilterMasuk = useMemo(() => filterPeriode(transaksi, mode, anchor), [transaksi, mode, anchor]);
  const terfilterMasukLain = useMemo(
    () => filterItemTanggal(pemasukanLain, mode, anchor),
    [pemasukanLain, mode, anchor]
  );
  const terfilterKeluar = useMemo(
    () => filterItemTanggal(pengeluaran, mode, anchor),
    [pengeluaran, mode, anchor]
  );

  const totalMasuk = useMemo(
    () =>
      totalNominal(terfilterMasuk) +
      terfilterMasukLain.reduce((s, p) => s + Number(p.nominal || 0), 0),
    [terfilterMasuk, terfilterMasukLain]
  );
  const totalKeluar = useMemo(
    () => terfilterKeluar.reduce((s, p) => s + Number(p.nominal || 0), 0),
    [terfilterKeluar]
  );
  const labaRugi = totalMasuk - totalKeluar;
  const isRugi = labaRugi < 0;

  const labaSebelumnya = useMemo(() => {
    if (mode === 'semua') return null;
    const prevAnchor = geser(mode, anchor, -1);
    const prevSewa = totalNominal(filterPeriode(transaksi, mode, prevAnchor));
    const prevLain = filterItemTanggal(pemasukanLain, mode, prevAnchor).reduce(
      (s, p) => s + Number(p.nominal || 0),
      0
    );
    const prevKeluar = filterItemTanggal(pengeluaran, mode, prevAnchor).reduce(
      (s, p) => s + Number(p.nominal || 0),
      0
    );
    return prevSewa + prevLain - prevKeluar;
  }, [transaksi, pemasukanLain, pengeluaran, mode, anchor]);

  const perubahan = labaSebelumnya === null ? null : persenPerubahan(labaRugi, labaSebelumnya);
  const grafik = useMemo(
    () => buatGrafikLabaRugi(transaksi, pemasukanLain, pengeluaran, mode, anchor),
    [transaksi, pemasukanLain, pengeluaran, mode, anchor]
  );
  const terbaru = useMemo(
    () =>
      [...terfilterMasuk]
        .sort((a, b) => tanggalTransaksi(b).getTime() - tanggalTransaksi(a).getTime() || b.id - a.id)
        .slice(0, 5),
    [terfilterMasuk]
  );

  const terisi = kamar.filter((k) => k.status === 'terisi').length;
  const tersedia = kamar.filter((k) => k.status === 'tersedia').length;
  const okupansi = kamar.length ? (terisi / kamar.length) * 100 : 0;

  if (galat) {
    return (
      <GagalMuat
        judul="Beranda belum bisa dimuat"
        onCoba={() => {
          setGalat(false);
          setLoading(true);
          setPercobaan((n) => n + 1);
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true">
        <Skeleton className="h-40" />
        <Skeleton className="h-12" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const labelJudulLaba = mode === 'bulan' ? 'Laba bulan ini' : `Laba ${namaSekarang[mode]}`;

  return (
    <div className="space-y-5">
      <Hero
        nama={nama}
        role="Pemilik"
        ringkasan={`${terisi} dari ${kamar.length} kamar terisi, ${tersedia} siap disewakan.`}
        bawah={kamar.length > 0 ? <DeretanKamar kamar={kamar} /> : undefined}
      >
        <Link to={`/dashboard/laporan${query}`} className={heroBtn}>
          Kelola laporan &amp; pengeluaran <ArrowRightIcon size={15} />
        </Link>
      </Hero>

      <section className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-ink">Laba &amp; Arus Kas</h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            Pemasukan lunas dikurangi pengeluaran rutin dan perbaikan pada rentang waktu terpilih.
          </p>
        </div>
        <FilterPeriode mode={mode} anchor={anchor} onChange={ubah} />
      </section>

      <section className={`${panelCls} grid min-w-0 lg:grid-cols-[1fr_300px]`}>
        <div className="min-w-0 p-6 lg:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink-soft">{labelJudulLaba}</p>
            <span className="rounded-md bg-cream px-2 py-0.5 text-xs font-semibold text-gerbang">
              {labelPeriode(mode, anchor)}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isRugi ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {isRugi ? 'Rugi Bersih' : 'Laba Bersih'}
            </span>
          </div>

          <p
            className={`mt-2 font-display text-5xl font-extrabold tracking-tight tabular-nums ${
              isRugi ? 'text-[#9A6B16]' : 'text-emerald-700'
            }`}
          >
            {isRugi ? `-${rupiah(Math.abs(labaRugi))}` : rupiah(labaRugi)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-ink-soft tabular-nums">
            <span>
              Pemasukan:{' '}
              <strong className="font-bold text-emerald-700">{rupiah(totalMasuk)}</strong>
            </span>
            <span>
              Pengeluaran:{' '}
              <strong className="font-bold text-[#9A6B16]">{rupiah(totalKeluar)}</strong>
            </span>
            {perubahan !== null && (
              <span className={`font-semibold ${perubahan >= 0 ? 'text-emerald-700' : 'text-[#9A6B16]'}`}>
                {perubahan >= 0 ? '▲' : '▼'} {Math.abs(perubahan).toFixed(1).replace('.', ',')}%
                dari periode sebelumnya
              </span>
            )}
          </div>

          <div className="mt-6 border-t border-field-line pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-ink">{JUDUL_GRAFIK[mode]}</h3>
              <span className="text-xs text-ink-soft">{labelPeriode(mode, anchor)}</span>
            </div>
            <GrafikLabaRugi
              data={grafik}
              judul={JUDUL_GRAFIK[mode]}
              pesanKosong="Belum ada transaksi pemasukan maupun pengeluaran pada periode ini."
            />
          </div>
        </div>

        <div className="flex flex-col justify-center gap-6 border-t border-field-line bg-cream/50 p-6 lg:border-l lg:border-t-0 lg:p-8">
          <div>
            <p className="text-sm text-ink-soft">Okupansi kamar</p>
            <div className="mt-3">
              <Ring persen={okupansi} label={`${terisi} dari ${kamar.length} kamar terisi`} />
            </div>
          </div>
          <div className="border-t border-field-line pt-5">
            <p className="text-sm text-ink-soft">Kamar kosong</p>
            <p className="mt-1 font-display text-4xl font-extrabold text-ink tabular-nums">
              {tersedia}
            </p>
            <p className="text-[13px] text-ink-soft">siap disewakan</p>
          </div>
        </div>
      </section>

      <section className={panelCls}>
        <div className={panelHeadCls}>
          <h3 className={panelTitleCls}>
            Pemasukan sewa pada {mode === 'semua' ? 'semua waktu' : 'periode ini'}
          </h3>
          <Link
            to={`/dashboard/laporan${query}`}
            className="text-[13px] font-semibold text-kos-700 hover:underline"
          >
            Lihat laporan lengkap
          </Link>
        </div>
        {terbaru.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-ink-soft">
            Belum ada transaksi pemasukan pada periode ini.
          </p>
        ) : (
          <ul className="divide-y divide-field-line">
            {terbaru.map((t) => (
              <li key={t.id} className="flex items-center gap-4 px-6 py-3.5">
                <IkonKotak tone="emerald">
                  <CheckCircleIcon size={19} />
                </IkonKotak>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {t.nama_penghuni || t.penghuni?.nama_lengkap || '-'}
                  </p>
                  <p className="text-xs text-ink-soft capitalize">
                    {t.periode} • Kamar {t.nomor_kamar || '-'} • dibayar{' '}
                    {tglAngka(t.tanggal_bayar || t.tanggal_verifikasi || t.jatuh_tempo)}
                  </p>
                </div>
                <p className="text-sm font-bold text-ink tabular-nums">
                  {rupiah(Number(t.nominal || 0) + Number(t.denda || 0))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
