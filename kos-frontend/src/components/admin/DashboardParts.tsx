import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Strip "atap" di atas panel.
 * - tenang (bawaan): strip hijau tipis polos untuk panel biasa.
 * - aksen: strip emas bermotif, khusus untuk hero/penanda utama atau kondisi
 *   yang perlu perhatian (mis. tagihan terlambat/ditolak).
 */
export function Atap({ className = '', tone = 'tenang' }: { className?: string; tone?: 'tenang' | 'aksen' }) {
  if (tone === 'aksen') {
    return (
      <div
        aria-hidden="true"
        className={`h-3.5 bg-emas ${className}`}
        style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgb(18 21 18 / .16) 0 2px, transparent 2px 12px)' }}
      />
    );
  }
  return <div aria-hidden="true" className={`h-1.5 bg-kos-600 ${className}`} />;
}

/** Panel dasar untuk blok konten di beranda. */
export const panelCls = 'overflow-hidden rounded-2xl border border-field-line bg-field';
export const panelHeadCls = 'flex items-center justify-between border-b border-field-line px-4 py-3 sm:px-6 sm:py-4';
export const panelTitleCls = 'font-display text-lg font-bold text-ink';

const TONE_CHIP = {
  emerald: 'bg-kos-100 text-kos-700',
  kos: 'bg-gerbang text-cream',
  sky: 'bg-cream text-gerbang',
  amber: 'bg-terracotta/10 text-terracotta',
  rose: 'bg-terracotta/10 text-terracotta',
} as const;

export type Tone = keyof typeof TONE_CHIP;

/** Kotak ikon kecil berwarna, dipakai di kartu statistik dan daftar. */
export function IkonKotak({ tone, children, className = 'h-10 w-10' }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-lg ${className} ${TONE_CHIP[tone]}`}>
      {children}
    </span>
  );
}

export function StatCard({
  to,
  label,
  value,
  hint,
  icon,
  tone,
}: {
  to: string;
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
  tone: Tone;
}) {
  return (
    <Link
      to={to}
      className="group flex min-w-0 flex-col gap-2 rounded-2xl border border-field-line bg-field p-3.5 transition sm:gap-4 sm:p-5 hover:border-kos-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600"
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <p className="text-[13px] font-medium leading-snug text-ink-soft sm:pt-2.5 sm:text-sm">{label}</p>
        <IkonKotak tone={tone} className="h-8 w-8 sm:h-10 sm:w-10">{icon}</IkonKotak>
      </div>
      <div className="min-w-0">
        <p className="font-display text-3xl font-extrabold leading-none tracking-tight text-ink tabular-nums sm:text-4xl">{value}</p>
        {hint && <p className="mt-1 break-words text-xs leading-snug text-ink-soft sm:text-[13px]">{hint}</p>}
      </div>
    </Link>
  );
}

export function Ring({ persen, label }: { persen: number; label: string }) {
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-16 w-16">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <path
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            fill="none"
            stroke="var(--color-cream)"
            strokeWidth="3"
          />
          <path
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            fill="none"
            stroke="var(--color-kos-600)"
            strokeWidth="3"
            strokeDasharray={`${persen}, 100`}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-sm font-bold text-kos-950">{Math.round(persen)}%</span>
        </div>
      </div>
      <div>
        <p className="text-xs text-ink-soft">{label}</p>
      </div>
    </div>
  );
}

/**
 * Hero meniru fasad kos: atap seng merah bata, dinding krem, lalu cat hijau di bagian bawah.
 * `bawah` mengisi bagian hijau (mis. deretan kamar); `children` adalah tombol aksi.
 */
export function Hero({
  nama,
  role,
  ringkasan,
  bawah,
  children,
}: {
  nama: string;
  role: string;
  ringkasan?: string;
  bawah?: ReactNode;
  children?: ReactNode;
}) {
  const tanggal = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <section className="overflow-hidden rounded-2xl border border-gerbang/15">
      <Atap tone="aksen" />
      <div className="bg-cream px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
        <p className="text-xs font-medium text-gerbang/65 sm:text-sm">{tanggal}</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-gerbang sm:text-3xl lg:text-4xl">Halo, {nama}</h2>
        <p className="mt-1 max-w-xl text-sm text-gerbang/75 sm:mt-1.5 sm:text-[15px]">
          {ringkasan ?? `Ini ringkasan untuk ${role.toLowerCase()} hari ini.`}
        </p>
      </div>
      {(bawah || children) && (
        <div className="bg-kos-700 px-4 py-4 text-white sm:px-6 sm:py-5 lg:px-8">
          {bawah}
          {children && <div className={`grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3 ${bawah ? 'mt-3 sm:mt-5' : ''}`}>{children}</div>}
        </div>
      )}
    </section>
  );
}

export const heroBtn =
  'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1.5 text-center text-[13px] font-semibold leading-tight sm:min-h-10 sm:gap-2 sm:px-4 sm:text-sm text-white transition hover:bg-white/25 border border-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

/**
 * Deretan kamar seperti pintu-pintu di bangunan: terisi berwarna krem, kosong hanya garis.
 * Di ponsel daftarnya diringkas jadi bilah okupansi dan bisa dibuka lewat tombol, supaya tidak memakan layar.
 */
export function DeretanKamar({ kamar }: { kamar: { id: number; nomor_kamar: string; status: string }[] }) {
  const [buka, setBuka] = useState(false);
  const terisi = kamar.filter((k) => k.status === 'terisi').length;
  const persen = kamar.length ? Math.round((terisi / kamar.length) * 100) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-display text-base font-bold sm:text-xl">
          {terisi} dari {kamar.length} kamar terisi
        </p>
        <p className="hidden items-center gap-4 text-[13px] text-white/80 sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] bg-cream" /> Terisi
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px] border border-white/70" /> Kosong
          </span>
        </p>
      </div>

      {/* Ponsel: bilah okupansi + tombol buka/tutup */}
      <div className="sm:hidden">
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
          <div className="h-full rounded-full bg-cream" style={{ width: `${persen}%` }} />
        </div>
        <button
          type="button"
          onClick={() => setBuka((v) => !v)}
          aria-expanded={buka}
          className="mt-2 cursor-pointer text-[13px] font-semibold text-white/90 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {buka ? 'Sembunyikan nomor kamar' : 'Lihat nomor kamar'}
        </button>
      </div>

      <ul
        className={`mt-3 flex-wrap gap-1.5 sm:flex ${buka ? 'flex max-h-40 overflow-y-auto sm:max-h-none sm:overflow-visible' : 'hidden'}`}
        aria-label="Status tiap kamar"
      >
        {kamar.map((k) => (
          <li
            key={k.id}
            title={`Kamar ${k.nomor_kamar}: ${k.status === 'terisi' ? 'terisi' : 'kosong'}`}
            className={`flex h-9 min-w-9 items-center justify-center rounded-md px-1.5 text-[13px] font-bold tabular-nums ${
              k.status === 'terisi' ? 'bg-cream text-gerbang' : 'border border-white/60 text-white'
            }`}
          >
            {k.nomor_kamar}
          </li>
        ))}
      </ul>
    </div>
  );
}
