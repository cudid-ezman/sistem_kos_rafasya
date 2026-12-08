import { useId, useState } from 'react';
import { rupiah } from '../../lib/format';
import { batasAtasRapi, rpRingkas, type TitikGrafikLabaRugi } from '../../lib/periode';

interface Props {
  data: TitikGrafikLabaRugi[];
  judul: string;
  pesanKosong?: string;
  /** Catatan di bawah grafik, mis. "Data baru terkumpul sejak November". */
  catatan?: string | null;
}

const WARNA_PEMASUKAN = '#047857'; // hijau zamrud
const WARNA_PENGELUARAN = '#B7791F'; // emas tua, tanpa merah

type Titik = { x: number; y: number };

/**
 * Kurva halus antartitik dengan garis singgung datar di setiap titik (gaya "bump").
 * Kurvanya tidak pernah melewati nilai titik di sebelahnya, jadi tidak akan turun di bawah Rp 0.
 */
function kurvaHalus(p: Titik[]): string {
  if (p.length === 0) return '';
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 1; i < p.length; i += 1) {
    const xm = (p[i - 1].x + p[i].x) / 2;
    d += ` C${xm},${p[i - 1].y} ${xm},${p[i].y} ${p[i].x},${p[i].y}`;
  }
  return d;
}

/**
 * Diagram garis halus untuk pemasukan dan pengeluaran per periode (hari / minggu / bulan),
 * dengan area gradien di bawah garis pemasukan. Periode yang disorot (hover/klik) diberi
 * penanda bulat kosong dan nilainya muncul di ringkasan atas grafik.
 */
export default function GrafikLabaRugi({
  data,
  judul,
  pesanKosong = 'Belum ada arus kas pada periode ini.',
  catatan,
}: Props) {
  const [aktifIdx, setAktifIdx] = useState<number | null>(null);
  const idGradien = useId().replace(/:/g, '');

  const totalMasuk = data.reduce((s, d) => s + d.pemasukan, 0);
  const totalKeluar = data.reduce((s, d) => s + d.pengeluaran, 0);

  if (data.length === 0 || (totalMasuk === 0 && totalKeluar === 0)) {
    return <p className="py-10 text-center text-sm text-ink-soft">{pesanKosong}</p>;
  }

  const atas = batasAtasRapi(Math.max(...data.flatMap((d) => [d.pemasukan, d.pengeluaran])));
  const tinggiPlot = 170;
  const padAtas = 12;
  const padBawah = 30;
  const padKiri = 48; // cukup untuk "510 rb" / "1,5 jt"
  const padKanan = 16;
  // Sedikit periode -> dilebarkan supaya kurva tidak menyempit; banyak periode -> 64 per titik.
  const lebarGrup = Math.max(64, Math.floor(300 / data.length));
  const lebarSvg = padKiri + padKanan + data.length * lebarGrup;
  const tinggiSvg = padAtas + tinggiPlot + padBawah;

  const yDasar = padAtas + tinggiPlot;
  const xTitik = (i: number) => padKiri + i * lebarGrup + lebarGrup / 2;
  const yTitik = (nilai: number) => yDasar - (Math.max(0, nilai) / atas) * tinggiPlot;

  const titikMasuk: Titik[] = data.map((d, i) => ({ x: xTitik(i), y: yTitik(d.pemasukan) }));
  const titikKeluar: Titik[] = data.map((d, i) => ({ x: xTitik(i), y: yTitik(d.pengeluaran) }));

  const garisMasuk = kurvaHalus(titikMasuk);
  const garisKeluar = kurvaHalus(titikKeluar);
  const areaMasuk = `${garisMasuk} L${titikMasuk[titikMasuk.length - 1].x},${yDasar} L${titikMasuk[0].x},${yDasar} Z`;

  // Periode yang disorot: pilihan pengguna, kalau belum ada maka periode terakhir yang berisi data.
  let terakhirBerisi = data.length - 1;
  while (terakhirBerisi > 0 && data[terakhirBerisi].pemasukan === 0 && data[terakhirBerisi].pengeluaran === 0) {
    terakhirBerisi -= 1;
  }
  const idx = aktifIdx !== null && data[aktifIdx] ? aktifIdx : terakhirBerisi;
  const sorot = data[idx];

  const ticks = [0, 0.5, 1];

  return (
    <figure
      aria-label={`${judul}. Pemasukan ${rupiah(totalMasuk)}, pengeluaran ${rupiah(totalKeluar)}`}
      className="m-0 w-full min-w-0"
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold text-ink">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: WARNA_PEMASUKAN }} />
          Pemasukan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: WARNA_PENGELUARAN }} />
          Pengeluaran
        </span>
      </div>

      {sorot && (
        <p className="mb-3 rounded-lg bg-cream px-3 py-2 text-[13px] text-ink tabular-nums" aria-live="polite">
          <span className="font-bold">{sorot.sub}</span>
          <span className="mx-1.5 text-ink-soft">·</span>
          Pemasukan <strong className="text-emerald-700">{rupiah(sorot.pemasukan)}</strong>
          <span className="mx-1.5 text-ink-soft">·</span>
          Pengeluaran <strong className="text-amber-800">{rupiah(sorot.pengeluaran)}</strong>
        </p>
      )}

      <div className="overflow-x-auto overflow-y-hidden print:overflow-visible">
        <svg
          viewBox={`0 0 ${lebarSvg} ${tinggiSvg}`}
          className="h-56 w-full select-none"
          style={{ minWidth: Math.min(lebarSvg, 300 + Math.max(0, data.length - 5) * 40) }}
          role="img"
          aria-label={judul}
        >
          <defs>
            <linearGradient id={`grad-${idGradien}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={WARNA_PEMASUKAN} stopOpacity="0.22" />
              <stop offset="100%" stopColor={WARNA_PEMASUKAN} stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((r) => {
            const y = yDasar - r * tinggiPlot;
            return (
              <g key={r}>
                <line
                  x1={padKiri}
                  x2={lebarSvg - padKanan}
                  y1={y}
                  y2={y}
                  stroke="#E5E7EB"
                  strokeDasharray={r === 0 ? undefined : '4 4'}
                />
                <text x={padKiri - 8} y={y + 3.5} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                  {rpRingkas(atas * r)}
                </text>
              </g>
            );
          })}

          {/* Area gradien di bawah garis pemasukan */}
          <path d={areaMasuk} fill={`url(#grad-${idGradien})`} />

          {/* Garis */}
          <path d={garisKeluar} fill="none" stroke={WARNA_PENGELUARAN} strokeWidth="2.5" strokeLinecap="round" />
          <path d={garisMasuk} fill="none" stroke={WARNA_PEMASUKAN} strokeWidth="2.5" strokeLinecap="round" />

          {/* Penanda titik: kecil dan solid, bulat kosong untuk periode yang disorot */}
          {data.map((d, i) => {
            const disorot = i === idx;
            return (
              <g key={`titik-${d.sub}-${d.label}`}>
                <circle
                  cx={xTitik(i)}
                  cy={yTitik(d.pengeluaran)}
                  r={disorot ? 4.5 : 3}
                  fill={disorot ? '#fff' : WARNA_PENGELUARAN}
                  stroke={WARNA_PENGELUARAN}
                  strokeWidth={disorot ? 2.5 : 0}
                />
                <circle
                  cx={xTitik(i)}
                  cy={yTitik(d.pemasukan)}
                  r={disorot ? 4.5 : 3}
                  fill={disorot ? '#fff' : WARNA_PEMASUKAN}
                  stroke={WARNA_PEMASUKAN}
                  strokeWidth={disorot ? 2.5 : 0}
                />
              </g>
            );
          })}

          {/* Label sumbu X + area sentuh per periode */}
          {data.map((d, i) => {
            const disorot = i === idx;
            return (
              <g
                key={`${d.sub}-${d.label}`}
                className="cursor-pointer"
                onMouseEnter={() => setAktifIdx(i)}
                onClick={() => setAktifIdx(i)}
              >
                <title>{`${d.sub}: pemasukan ${rupiah(d.pemasukan)}, pengeluaran ${rupiah(d.pengeluaran)}`}</title>
                <rect
                  x={xTitik(i) - lebarGrup / 2}
                  y={padAtas}
                  width={lebarGrup}
                  height={tinggiPlot + padBawah}
                  fill="transparent"
                />
                <text
                  x={xTitik(i)}
                  y={yDasar + 19}
                  textAnchor="middle"
                  className={`text-[11px] ${disorot ? 'fill-slate-900 font-bold' : 'fill-slate-500'}`}
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {catatan && <p className="mt-2 text-xs text-ink-soft">{catatan}</p>}
    </figure>
  );
}