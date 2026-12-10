import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Kamar, Keluhan, PengeluaranItem, Tagihan, TransaksiLaporan } from '../../types/kos';
import { kamarService } from '../../services/kamarService';
import { keluhanService } from '../../services/keluhanService';
import { tagihanService } from '../../services/tagihanService';
import { hitungDenda, namaRapi, periodeSekarang, rupiah, statusTampil, tglAngka } from '../../lib/format';
import {
  buatGrafikLabaRugi,
  catatanSelisih,
  filterItemTanggal,
  filterPeriode,
  kodeBulanISO,
  persenPerubahan,
  tanggalTransaksi,
  totalNominal,
} from '../../lib/periode';
import { Hero, IkonKotak, heroBtn, panelCls, panelHeadCls, panelTitleCls } from '../../components/admin/DashboardParts';
import { Skeleton } from '../../components/portal/Skeleton';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  TrendingUpIcon,
  WalletIcon,
  WarningIcon,
} from '../../components/portal/icons';
import GagalMuat from '../../components/common/GagalMuat';
import GrafikLabaRugi from '../../components/admin/GrafikLabaRugi';
import FotoKosBeranda from '../../components/profil/FotoKosBeranda';

const kartuCls =
  'flex min-w-0 flex-col justify-between rounded-2xl border border-field-line bg-field p-4 sm:p-5 transition';

const BATAS_KOSONG_RINGKAS = 8;

/** Kotak ikon kecil untuk kartu angka. hijau = baik, emas = perlu perhatian, bahaya = tertunggak. */
function IkonKartu({
  tone,
  children,
  className = 'mb-3',
}: {
  tone: 'hijau' | 'emas' | 'bahaya';
  children: ReactNode;
  className?: string;
}) {
  const warna = {
    hijau: 'bg-kos-100 text-kos-700',
    emas: 'bg-cream text-gerbang',
    bahaya: 'bg-terracotta/10 text-terracotta',
  }[tone];
  return (
    <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${warna} ${className}`}>
      {children}
    </span>
  );
}

function Panah({ naik, size = 14 }: { naik: boolean; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {naik ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M5 12l7 7 7-7" />}
    </svg>
  );
}

/** Chip kenaikan/penurunan dibanding periode yang sama bulan lalu. */
function ChipPerubahan({ persen }: { persen: number }) {
  const naik = persen >= 0;
  return (
    <p
      className={`mt-2.5 inline-flex flex-wrap items-center gap-x-1 self-start rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums ${
        naik ? 'bg-kos-100 text-kos-700' : 'bg-terracotta/10 text-terracotta'
      }`}
    >
      <Panah naik={naik} size={12} />
      {Math.abs(Math.round(persen))}%
      <span className="font-medium opacity-80">dari periode sama bulan lalu</span>
    </p>
  );
}

function Angka({
  ikon,
  label,
  nilai,
  hint,
  besar = false,
  warnaNilai = 'text-ink',
  chip,
}: {
  ikon: ReactNode;
  label: string;
  nilai: ReactNode;
  hint: string;
  besar?: boolean;
  warnaNilai?: string;
  chip?: ReactNode;
}) {
  return (
    <>
      {ikon}
      <p className="text-[13px] font-medium text-ink-soft">{label}</p>
      <p
        className={`mt-1.5 whitespace-nowrap font-display font-extrabold tracking-tight tabular-nums ${
          besar ? 'text-3xl sm:text-3xl' : 'text-xl sm:text-3xl'
        } ${warnaNilai}`}
      >
        {nilai}
      </p>
      <p className="mt-1 text-[13px] leading-snug text-ink-soft">{hint}</p>
      {chip}
    </>
  );
}

export default function BerandaPemilik({ nama }: { nama: string }) {
  const sekarang = useMemo(() => new Date(), []);
  const bulanAktif = useMemo(() => kodeBulanISO(sekarang), [sekarang]);
  const anchorLalu = useMemo(() => new Date(sekarang.getFullYear(), sekarang.getMonth() - 1, 1), [sekarang]);
  const bulanLalu = useMemo(() => kodeBulanISO(anchorLalu), [anchorLalu]);
  const [transaksi, setTransaksi] = useState<TransaksiLaporan[]>([]);
  const [pengeluaran, setPengeluaran] = useState<PengeluaranItem[]>([]);
  const [kamar, setKamar] = useState<Kamar[]>([]);
  const [tagihan, setTagihan] = useState<Tagihan[]>([]);
  const [keluhan, setKeluhan] = useState<Keluhan[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  const [transaksiLalu, setTransaksiLalu] = useState<TransaksiLaporan[]>([]);
  const [semuaKosong, setSemuaKosong] = useState(false);

  useEffect(() => {
    let batal = false;
    Promise.all([
      tagihanService.getLaporanKeuangan(bulanAktif),
      kamarService.getAllKamar(),
      tagihanService.getAll(),
      keluhanService.getAll(),
      // Pembanding bulan lalu bersifat tambahan: kalau gagal, beranda tetap tampil tanpa chip.
      tagihanService.getLaporanKeuangan(bulanLalu).catch(() => null),
    ])
      .then(([lap, km, tg, kl, lapLalu]) => {
        if (batal) return;
        setTransaksiLalu(lapLalu?.data.transaksi || []);
        setTransaksi(lap.data.transaksi || []);
        setPengeluaran(lap.data.pengeluaran || []);
        setKamar(km.data);
        setTagihan(tg.data);
        setKeluhan(kl.data);
      })
      .catch((e) => {
        console.error('Gagal memuat ringkasan pemilik', e);
        if (!batal) setGalat(true);
      })
      .finally(() => !batal && setLoading(false));
    return () => {
      batal = true;
    };
  }, [percobaan, bulanAktif, bulanLalu]);

  const masukBulanIni = useMemo(() => filterPeriode(transaksi, 'bulan', sekarang), [transaksi, sekarang]);
  const keluarBulanIni = useMemo(() => filterItemTanggal(pengeluaran, 'bulan', sekarang), [pengeluaran, sekarang]);
  const totalMasuk = useMemo(() => totalNominal(masukBulanIni), [masukBulanIni]);
  const totalKeluar = useMemo(
    () => keluarBulanIni.reduce((s, p) => s + Number(p.nominal || 0), 0),
    [keluarBulanIni]
  );
  const selisih = totalMasuk - totalKeluar;
  const defisit = selisih < 0;

  // Dibanding bulan lalu pada rentang tanggal yang sama (bukan seluruh bulan lalu), supaya adil di awal bulan.
  const masukLaluSamaPeriode = useMemo(() => {
    const hariIni = sekarang.getDate();
    return totalNominal(
      filterPeriode(transaksiLalu, 'bulan', anchorLalu).filter((t) => tanggalTransaksi(t).getDate() <= hariIni)
    );
  }, [transaksiLalu, anchorLalu, sekarang]);
  const perubahanMasuk = persenPerubahan(totalMasuk, masukLaluSamaPeriode);

  const grafik = useMemo(
    () => buatGrafikLabaRugi(transaksi, pengeluaran, 'bulan', sekarang),
    [transaksi, pengeluaran, sekarang]
  );
  const catatan = useMemo(
    () => catatanSelisih('bulan', sekarang, transaksi, pengeluaran),
    [transaksi, pengeluaran, sekarang]
  );

  const tunggakan = useMemo(() => {
    const telat = tagihan.filter((t) => statusTampil(t) === 'terlambat');
    const jumlah = telat.reduce((s, t) => s + Number(t.nominal || 0) + hitungDenda(t).denda, 0);
    return { jumlah, penghuni: telat.length };
  }, [tagihan]);

  const menungguRespons = useMemo(() => keluhan.filter((k) => k.status_pemilik === 'menunggu').length, [keluhan]);

  const terbaru = useMemo(
    () =>
      [...masukBulanIni]
        .sort((a, b) => tanggalTransaksi(b).getTime() - tanggalTransaksi(a).getTime() || b.id - a.id)
        .slice(0, 5),
    [masukBulanIni]
  );

  const terisi = kamar.filter((k) => k.status === 'terisi').length;
  const kosong = kamar.filter((k) => k.status === 'tersedia');
  const persenTerisi = kamar.length ? (terisi / kamar.length) * 100 : 0;
  const kosongTampil = semuaKosong ? kosong : kosong.slice(0, BATAS_KOSONG_RINGKAS);
  const kosongSisa = kosong.length - BATAS_KOSONG_RINGKAS;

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
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Hero nama={namaRapi(nama)} role="Pemilik" ringkasan={`Ringkasan ${periodeSekarang()}.`}>
        <Link to="/dashboard/laporan" className={heroBtn}>
          Laporan keuangan <ArrowRightIcon size={15} />
        </Link>
      </Hero>

      <FotoKosBeranda />

      <section aria-label="Angka utama bulan ini" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Link
          to="/dashboard/laporan"
          className={`${kartuCls} col-span-2 hover:border-kos-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 sm:col-span-1`}
        >
          <Angka
            besar
            ikon={
              <IkonKartu tone="hijau">
                <WalletIcon size={19} />
              </IkonKartu>
            }
            label="Pemasukan bulan ini"
            nilai={rupiah(totalMasuk)}
            hint={`${masukBulanIni.length} tagihan lunas`}
            chip={perubahanMasuk !== null ? <ChipPerubahan persen={perubahanMasuk} /> : undefined}
          />
        </Link>

        <div className={`${kartuCls} ${tunggakan.jumlah > 0 ? 'border-terracotta/30 bg-terracotta/[0.04]' : ''}`}>
          <Angka
            ikon={
              <IkonKartu tone={tunggakan.jumlah > 0 ? 'bahaya' : 'hijau'}>
                {tunggakan.jumlah > 0 ? <ClockIcon size={19} /> : <CheckCircleIcon size={19} />}
              </IkonKartu>
            }
            label="Tunggakan"
            nilai={rupiah(tunggakan.jumlah)}
            warnaNilai={tunggakan.jumlah > 0 ? 'text-terracotta' : 'text-ink'}
            hint={tunggakan.penghuni > 0 ? `${tunggakan.penghuni} penghuni terlambat` : 'Tidak ada yang terlambat'}
          />
        </div>

        <Link
          to="/dashboard/keluhan-pemilik"
          className={`${kartuCls} hover:border-kos-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 ${
            menungguRespons > 0 ? 'border-emas' : ''
          }`}
        >
          <Angka
            ikon={
              <IkonKartu tone={menungguRespons > 0 ? 'emas' : 'hijau'}>
                {menungguRespons > 0 ? <WarningIcon size={19} /> : <CheckCircleIcon size={19} />}
              </IkonKartu>
            }
            label="Keluhan menunggu respons"
            nilai={menungguRespons}
            warnaNilai={menungguRespons > 0 ? 'text-emas-tua' : 'text-ink'}
            hint={menungguRespons > 0 ? 'Perlu ditanggapi' : 'Semua sudah ditanggapi'}
          />
        </Link>
      </section>

      <section
        className={`${panelCls} ${defisit ? 'border-terracotta/25' : ''}`}
        aria-label="Selisih bulan ini"
      >
        <div className="px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-start gap-3">
              <IkonKartu tone={defisit ? 'bahaya' : 'hijau'} className="mt-0.5">
                <TrendingUpIcon size={19} className={defisit ? '-scale-y-100' : ''} />
              </IkonKartu>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-ink-soft">Selisih bulan ini (pemasukan dikurangi pengeluaran)</p>
                <p
                  className={`mt-1 flex items-center gap-1.5 whitespace-nowrap font-display text-2xl font-extrabold tabular-nums ${
                    defisit ? 'text-terracotta' : selisih > 0 ? 'text-kos-700' : 'text-ink'
                  }`}
                >
                  {selisih !== 0 && <Panah naik={!defisit} size={20} />}
                  {defisit ? `−${rupiah(Math.abs(selisih))}` : rupiah(selisih)}
                </p>
              </div>
            </div>
            <Link to="/dashboard/laporan" className="text-[13px] font-semibold text-kos-700 hover:underline">
              Lihat laporan lengkap
            </Link>
          </div>
          <p className="mt-2 text-[13px] text-ink-soft tabular-nums">
            Pemasukan {rupiah(totalMasuk)} · Pengeluaran {rupiah(totalKeluar)}
          </p>
          {catatan && <p className="mt-2 text-xs text-ink-soft">{catatan}</p>}
        </div>
        <div className="border-t border-field-line px-5 py-4 sm:px-6">
          <p className="mb-3 text-[13px] font-semibold text-ink">Arus kas per minggu</p>
          <GrafikLabaRugi
            data={grafik}
            judul="Arus kas bulan ini per minggu"
            pesanKosong="Belum ada arus kas bulan ini."
          />
        </div>
      </section>

      {kamar.length > 0 && (
        <section className={`${panelCls} px-5 py-4 sm:px-6`} aria-label="Hunian kamar">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display text-base font-bold text-ink">
              {terisi} dari {kamar.length} kamar terisi
            </p>
            <p className="text-[13px] text-ink-soft tabular-nums">{Math.round(persenTerisi)}%</p>
          </div>
          <div
            className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-cream"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={kamar.length}
            aria-valuenow={terisi}
            aria-label="Kamar terisi"
          >
            <div className="h-full rounded-full bg-kos-600" style={{ width: `${persenTerisi}%` }} />
          </div>

          {/* Peta kamar: satu kotak per kamar, hijau = terisi */}
          <div className="mt-3.5 flex flex-wrap gap-1" aria-hidden="true">
            {kamar.map((k) => (
              <span
                key={k.id}
                title={`Kamar ${k.nomor_kamar}: ${k.status === 'terisi' ? 'terisi' : 'kosong'}`}
                className={`h-3.5 w-3.5 rounded-[4px] ${
                  k.status === 'terisi' ? 'bg-kos-600' : 'border border-kos-600/30 bg-kos-100/60'
                }`}
              />
            ))}
          </div>
          <p className="mt-2 flex items-center gap-3 text-[12px] text-ink-soft" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-kos-600" /> Terisi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-kos-600/30 bg-kos-100/60" /> Kosong
            </span>
          </p>

          <p className="mt-3 text-[13px] text-ink-soft">
            {kosong.length === 0 ? (
              'Semua kamar terisi.'
            ) : (
              <>
                Kosong:{' '}
                {kosongTampil.map((k, i) => (
                  <span key={k.id}>
                    <strong className="font-bold text-ink">{k.nomor_kamar}</strong>
                    {i < kosongTampil.length - 1 ? ', ' : ''}
                  </span>
                ))}
                {kosongSisa > 0 && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={() => setSemuaKosong((v) => !v)}
                      aria-expanded={semuaKosong}
                      className="cursor-pointer font-semibold text-kos-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600"
                    >
                      {semuaKosong ? 'Ringkas' : `dan ${kosongSisa} lainnya`}
                    </button>
                  </>
                )}
              </>
            )}
          </p>
        </section>
      )}

      <section className={panelCls}>
        <div className={panelHeadCls}>
          <h3 className={panelTitleCls}>Pemasukan terbaru</h3>
          <Link to="/dashboard/laporan" className="text-[13px] font-semibold text-kos-700 hover:underline">
            Semua
          </Link>
        </div>
        {terbaru.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-ink-soft">Belum ada pemasukan bulan ini.</p>
        ) : (
          <ul className="divide-y divide-field-line">
            {terbaru.map((t) => (
              <li key={t.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                <IkonKotak tone="emerald">
                  <CheckCircleIcon size={19} />
                </IkonKotak>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {namaRapi(t.nama_penghuni || t.penghuni?.nama_lengkap) || '-'}
                  </p>
                  <p className="text-xs text-ink-soft capitalize">
                    Kamar {t.nomor_kamar || '-'} • dibayar{' '}
                    {tglAngka(t.tanggal_bayar || t.tanggal_verifikasi || t.jatuh_tempo)}
                  </p>
                </div>
                <p className="whitespace-nowrap text-sm font-bold text-ink tabular-nums">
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