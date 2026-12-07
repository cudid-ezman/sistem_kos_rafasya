import { useState } from 'react';
import { rupiah } from '../../lib/format';
import { rpRingkas, type TitikGrafikLabaRugi } from '../../lib/periode';

interface Props {
  data: TitikGrafikLabaRugi[];
  judul: string;
  pesanKosong?: string;
}

const WARNA_PEMASUKAN = '#047857'; // Hijau zamrud
const WARNA_PENGELUARAN = '#9A6B16'; // Cokelat emas (tanpa merah)

function buatPathHalus(titik: { x: number; y: number }[]): string {
  if (titik.length === 0) return '';
  if (titik.length === 1) return `M ${titik[0].x} ${titik[0].y}`;
  let d = `M ${titik[0].x.toFixed(1)} ${titik[0].y.toFixed(1)}`;
  for (let i = 0; i < titik.length - 1; i++) {
    const p0 = titik[i];
    const p1 = titik[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export default function GrafikLabaRugi({
  data,
  judul,
  pesanKosong = 'Belum ada arus kas pada periode ini.',
}: Props) {
  const [aktifIdx, setAktifIdx] = useState<number | null>(null);

  const totalMasuk = data.reduce((s, d) => s + d.pemasukan, 0);
  const totalKeluar = data.reduce((s, d) => s + d.pengeluaran, 0);

  if (data.length === 0 || (totalMasuk === 0 && totalKeluar === 0)) {
    return <p className="py-10 text-center text-sm text-ink-soft">{pesanKosong}</p>;
  }

  const maks = Math.max(1, ...data.flatMap((d) => [d.pemasukan, d.pengeluaran]));
  const lebarPerTitik = 74;
  const padKiri = 48;
  const padKanan = 24;
  const padAtas = 22;
  const padBawah = 30;
  const tinggiPlot = 165;
  const lebarSvg = Math.max(420, padKiri + padKanan + Math.max(1, data.length - 1) * lebarPerTitik);
  const tinggiSvg = padAtas + tinggiPlot + padBawah;

  const posisiX = (i: number) =>
    data.length === 1
      ? lebarSvg / 2
      : padKiri + (i / (data.length - 1)) * (lebarSvg - padKiri - padKanan);

  const posisiY = (nilai: number) =>
    padAtas + tinggiPlot - (Math.max(0, nilai) / maks) * tinggiPlot;

  const titikMasuk = data.map((d, i) => ({ x: posisiX(i), y: posisiY(d.pemasukan) }));
  const titikKeluar = data.map((d, i) => ({ x: posisiX(i), y: posisiY(d.pengeluaran) }));

  const pathMasuk = buatPathHalus(titikMasuk);
  const pathKeluar = buatPathHalus(titikKeluar);
  const areaMasuk =
    titikMasuk.length > 1
      ? `${pathMasuk} L ${titikMasuk[titikMasuk.length - 1].x.toFixed(1)} ${(padAtas + tinggiPlot).toFixed(1)} L ${titikMasuk[0].x.toFixed(1)} ${(padAtas + tinggiPlot).toFixed(1)} Z`
      : '';

  const gridRatio = [0, 0.5, 1];
  const indeksTerpilih = aktifIdx !== null && data[aktifIdx] ? aktifIdx : data.length - 1;
  const titikSorot = data[indeksTerpilih];

  return (
    <figure
      aria-label={`${judul}. Pemasukan ${rupiah(totalMasuk)}, Pengeluaran ${rupiah(totalKeluar)}`}
      className="m-0 min-w-0 w-full"
    >
      {/* Legenda & Ringkasan Titik Aktif */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: WARNA_PEMASUKAN }}
            />
            Pemasukan
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: WARNA_PENGELUARAN }}
            />
            Pengeluaran
          </span>
        </div>

        {titikSorot && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-cream px-2.5 py-1 text-[11px] tabular-nums">
            <span className="font-bold text-ink">{titikSorot.sub}:</span>
            <span className="font-semibold text-emerald-700">
              +{rpRingkas(titikSorot.pemasukan)}
            </span>
            <span className="text-ink-soft">/</span>
            <span className="font-semibold text-amber-800">
              -{rpRingkas(titikSorot.pengeluaran)}
            </span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto overflow-y-hidden print:overflow-visible">
        <svg
          viewBox={`0 0 ${lebarSvg} ${tinggiSvg}`}
          className="h-56 w-full select-none"
          style={{ minWidth: Math.max(360, data.length * 58) }}
          role="img"
        >
          <defs>
            <linearGradient id="gradPemasukanKos" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={WARNA_PEMASUKAN} stopOpacity="0.18" />
              <stop offset="100%" stopColor={WARNA_PEMASUKAN} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Garis bantu horizontal & label sumbu Y */}
          {gridRatio.map((r) => {
            const y = padAtas + tinggiPlot - r * tinggiPlot;
            const nilaiGrid = maks * r;
            return (
              <g key={r}>
                <line
                  x1={padKiri}
                  x2={lebarSvg - padKanan}
                  y1={y}
                  y2={y}
                  stroke="#E5E7EB"
                  strokeDasharray={r === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padKiri - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] tabular-nums"
                >
                  {nilaiGrid === 0 ? '0' : rpRingkas(nilaiGrid)}
                </text>
              </g>
            );
          })}

          {/* Area gradien pemasukan */}
          {areaMasuk && <path d={areaMasuk} fill="url(#gradPemasukanKos)" />}

          {/* Garis Pengeluaran (Cokelat Emas) */}
          {data.length > 1 && (
            <path
              d={pathKeluar}
              fill="none"
              stroke={WARNA_PENGELUARAN}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}

          {/* Garis Pemasukan (Hijau) */}
          {data.length > 1 && (
            <path
              d={pathMasuk}
              fill="none"
              stroke={WARNA_PEMASUKAN}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}

          {/* Titik Data & Label Sumbu X */}
          {data.map((d, i) => {
            const x = posisiX(i);
            const yM = posisiY(d.pemasukan);
            const yK = posisiY(d.pengeluaran);
            const disorot = i === indeksTerpilih;

            return (
              <g
                key={`${d.sub}-${d.label}`}
                className="cursor-pointer"
                onMouseEnter={() => setAktifIdx(i)}
                onClick={() => setAktifIdx(i)}
              >
                <title>
                  {`${d.sub} — Pemasukan: ${rupiah(d.pemasukan)} | Pengeluaran: ${rupiah(d.pengeluaran)} | Laba/Rugi: ${rupiah(d.labaRugi)}`}
                </title>

                {/* Area tangkap sentuhan lebar */}
                <rect
                  x={x - lebarPerTitik / 2}
                  y={padAtas}
                  width={lebarPerTitik}
                  height={tinggiPlot + padBawah}
                  fill="transparent"
                />

                {disorot && (
                  <line
                    x1={x}
                    x2={x}
                    y1={padAtas}
                    y2={padAtas + tinggiPlot}
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                )}

                {/* Titik Pengeluaran */}
                <circle
                  cx={x}
                  cy={yK}
                  r={disorot ? 5.2 : 3.8}
                  fill="#FFFFFF"
                  stroke={WARNA_PENGELUARAN}
                  strokeWidth={disorot ? 2.8 : 2.2}
                />

                {/* Titik Pemasukan */}
                <circle
                  cx={x}
                  cy={yM}
                  r={disorot ? 5.6 : 4}
                  fill="#FFFFFF"
                  stroke={WARNA_PEMASUKAN}
                  strokeWidth={disorot ? 3 : 2.4}
                />

                <text
                  x={x}
                  y={padAtas + tinggiPlot + 19}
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
    </figure>
  );
}
