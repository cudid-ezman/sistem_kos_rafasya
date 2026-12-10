import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { UserProfile } from "../types/auth";
import { BrandLockup } from "../components/brand/BrandLogo";
import { rupiah } from "../lib/format";
import {
  PROFIL_KOS,
  urlPetaBuka,
  urlPetaTanam,
  urlPetunjukArah,
  type FotoKos,
} from "../config/profilKos";

interface Props {
  user?: UserProfile | null;
  onLanjut?: () => void;
}

const kapital = (s: string) =>
  s.trim().toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

const kapital1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const rp = (n: number) => rupiah(n).replace(/ /g, "\u00A0");

const berandaPeran = (role: string) =>
  role === "penghuni" ? "/dashboard/beranda" : "/dashboard";

function Foto({ foto, className = "", prioritas = false }: { foto: FotoKos; className?: string; prioritas?: boolean }) {
  const [gagal, setGagal] = useState(false);
  if (gagal) return null;
  return (
    <img
      src={foto.src}
      alt={foto.alt}
      loading={prioritas ? "eager" : "lazy"}
      onError={() => setGagal(true)}
      className={`object-cover ${className}`}
    />
  );
}

const tautanGaris =
  "underline decoration-emas decoration-2 underline-offset-[6px] transition hover:text-emas";
const tautanTerang =
  "text-kos-700 underline decoration-emas decoration-2 underline-offset-[6px] transition hover:text-emas-tua";

export default function ProfilKos({ user = null, onLanjut }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const role = (user?.role || "").toLowerCase();
  const nama = user ? kapital((user.nama_lengkap || user.username || "").split(" ")[0] ?? "") : "";
  const namaLengkap = user ? kapital(user.nama_lengkap || user.username || "") : "";
  const [utama, kedua] = PROFIL_KOS.foto;
  const { tarif } = PROFIL_KOS;

  const tombolHeroRef = useRef<HTMLDivElement>(null);
  const [barMuncul, setBarMuncul] = useState(false);
  useEffect(() => {
    const el = tombolHeroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setBarMuncul(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const dari = (location.state as { dari?: string } | null)?.dari;
  const tujuan = user
    ? dari && dari.startsWith("/dashboard")
      ? dari
      : berandaPeran(role)
    : "/";
  const labelTombol = user ? "Masuk ke beranda" : "Masuk ke akun";

  const tampilWa = role !== "pemilik" && role !== "pengurus";
  const pesanWa =
    role === "penghuni"
      ? `Halo Pengurus Kos Putra Raffasya, saya ${namaLengkap}, penghuni kos. Saya ingin bertanya.`
      : "Halo Pengurus Kos Putra Raffasya, saya ingin tanya soal kamar yang kosong.";

  const lanjut = () => {
    onLanjut?.();
    navigate(tujuan, { replace: true });
  };

  const tombolHero =
    "inline-flex h-14 w-full cursor-pointer items-center justify-center rounded-xl bg-emas px-8 text-[15px] font-bold text-gerbang transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gerbang";
  const tombolHijau =
    "flex h-12 w-full cursor-pointer items-center justify-center rounded-md bg-emas px-7 text-[15px] font-bold text-gerbang transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gerbang";
  const tombolHitam =
    "inline-flex h-11 items-center justify-center rounded-full bg-gerbang px-6 text-sm font-bold text-white transition hover:bg-kos-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gerbang";
  const pil =
    "inline-flex items-center gap-2 rounded-full border border-field-line bg-white px-3 py-1.5 text-xs font-semibold text-ink";
  const chipKaca =
    "inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs text-white backdrop-blur-md tabular-nums";
  const bayangFoto =
    "pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/60 to-transparent";

  const termasuk = kapital1(tarif.termasuk);

  const ringkas = [
    { label: "Tipe kamar", nilai: "Individu atau berdua" },
    { label: "Lokasi", nilai: PROFIL_KOS.wilayah },
    { label: "Mulai dari", nilai: `${rp(tarif.individu.tanpaFasilitas)} per bulan` },
    { label: "Sudah termasuk", nilai: termasuk },
  ];

  const baris = [
    {
      judul: "Bayar",
      isi: (
        <p className="text-[15px] leading-relaxed text-ink-soft">
          Bayar lewat QRIS, lalu unggah bukti di aplikasi. Dianggap lunas setelah pengurus memeriksa bukti.
          Telat tanpa kabar kena denda {rp(PROFIL_KOS.dendaPerHari)} per hari. Kalau butuh waktu,
          ajukan perpanjangan dari halaman tagihan.
        </p>
      ),
    },
    {
      judul: "Kalau ada masalah",
      isi: (
        <p className="text-[15px] leading-relaxed text-ink-soft">
          Air mati, listrik padam, WiFi lambat: lapor lewat menu Keluhan dan pantau sampai selesai.
        </p>
      ),
    },
  ];

  type Kartu = {
    foto: FotoKos;
    nama: string;
    ket: string;
    perabot: string;
    individu: number;
    berdua: number;
    posisi: string;
  };
  const kartu: Kartu[] = [];
  if (utama)
    kartu.push({
      foto: utama,
      nama: "Dengan fasilitas",
      ket: "Lemari, kasur, dan kipas dinding sudah terpasang.",
      perabot: "Lemari, kasur, kipas dinding",
      individu: tarif.individu.fasilitas,
      berdua: tarif.berdua.fasilitas,
      posisi: "",
    });
  if (kedua)
    kartu.push({
      foto: kedua,
      nama: "Tanpa fasilitas",
      ket: "Kamar kosong, lantai keramik putih.",
      perabot: "Kosong",
      individu: tarif.individu.tanpaFasilitas,
      berdua: tarif.berdua.tanpaFasilitas,
      posisi: "object-[50%_70%]",
    });

  const [depan, lorongC] = PROFIL_KOS.suasana;

  /* ───────── Carousel hero: 3 foto (lorong + 2 kamar) ───────── */
  const heroFoto = [
    { ...PROFIL_KOS.latar, label: "Lorong kamar", posisi: "object-[50%_60%]" },
    ...(utama ? [{ ...utama, label: "Kamar berfasilitas", posisi: "object-center" }] : []),
    ...(kedua ? [{ ...kedua, label: "Kamar kosong", posisi: "object-[50%_70%]" }] : []),
  ];
  const [fotoIdx, setFotoIdx] = useState(0);
  const [jeda, setJeda] = useState(false);
  const geserFoto = (dir: 1 | -1) =>
    setFotoIdx((i) => (i + dir + heroFoto.length) % heroFoto.length);

  useEffect(() => {
    if (jeda || heroFoto.length < 2) return;
    const t = window.setInterval(() => setFotoIdx((i) => (i + 1) % heroFoto.length), 5000);
    return () => window.clearInterval(t);
  }, [jeda, heroFoto.length]);

  const panah =
    "absolute top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas";

  return (
    <div className="min-h-screen bg-tulang pb-20 text-ink sm:pb-0">
      {/* ───── Pembuka: split screen — teks di latar terang (kiri), carousel foto (kanan) ───── */}
      <header className="flex min-h-[100svh] flex-col overflow-hidden bg-tulang text-ink">
        <nav className="flex items-center justify-between px-5 py-5 sm:px-10">
          <BrandLockup tone="onLight" className="origin-left scale-[.8] sm:scale-100" />
          <a href="#lokasi" className={`hidden text-sm font-semibold sm:inline-block ${tautanTerang}`}>
            Lokasi
          </a>
        </nav>

        <div className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-5 pb-10 sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-14">
          {/* Kolom kiri: teks + CTA */}
          <div className="masuk-pelan flex flex-col items-center text-center lg:items-start lg:text-left">
            <h1 className="text-[2.75rem] font-medium leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              {nama ? (
                <>
                  Halo, {nama}.
                  <br />
                  Ini {PROFIL_KOS.nama}.
                </>
              ) : (
                PROFIL_KOS.nama
              )}
            </h1>
            <span className="mt-5 block h-1 w-14 rounded-full bg-emas" aria-hidden="true" />

            <p className="mt-4 max-w-md text-base leading-relaxed text-ink-soft sm:text-lg">
              Kos putra di {PROFIL_KOS.wilayah}. Mulai {rp(tarif.individu.tanpaFasilitas)} per bulan, sudah termasuk{" "}
              {tarif.termasuk}.
            </p>

            {role === "pemilik" && (
              <p className="mt-6 text-sm text-ink-soft">
                Mau cek uang masuk dan keluar?{" "}
                <Link
                  to="/dashboard/laporan"
                  onClick={onLanjut}
                  className="font-semibold text-gerbang underline decoration-emas decoration-2 underline-offset-[5px]"
                >
                  Buka laporan keuangan
                </Link>
              </p>
            )}
            {role === "pengurus" && (
              <p className="mt-6 text-sm text-ink-soft">
                Mau langsung cek kamar?{" "}
                <Link
                  to="/dashboard/kamar?tab=denah"
                  onClick={onLanjut}
                  className="font-semibold text-gerbang underline decoration-emas decoration-2 underline-offset-[5px]"
                >
                  Buka denah kamar
                </Link>
              </p>
            )}

            <div ref={tombolHeroRef} className="mt-8 w-full max-w-sm">
              <button type="button" onClick={lanjut} className={tombolHero}>
                {labelTombol}
              </button>
            </div>
          </div>

          {/* Kolom kanan: carousel 3 foto */}
          <div
            className="group relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-kos-100 shadow-xl shadow-black/10 ring-1 ring-black/5 lg:aspect-auto lg:h-[72vh] lg:rounded-[2rem]"
            onMouseEnter={() => setJeda(true)}
            onMouseLeave={() => setJeda(false)}
          >
            {heroFoto.map((f, i) => (
              <Foto
                key={f.src}
                foto={f}
                prioritas={i === 0}
                className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${
                  i === fotoIdx ? "opacity-100" : "opacity-0"
                } ${f.posisi}`}
              />
            ))}

            {/* Tap seluruh foto = berikutnya */}
            {heroFoto.length > 1 && (
              <button
                type="button"
                onClick={() => geserFoto(1)}
                className="absolute inset-0 z-10 cursor-pointer"
                aria-label="Tampilkan foto berikutnya"
              />
            )}

            {/* Fade ke background terang (desktop) */}
            <div
              className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-tulang via-tulang/20 to-transparent lg:block"
              aria-hidden="true"
            />
            {/* Vignette bawah */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"
              aria-hidden="true"
            />

            {/* Chip lokasi */}
            <span className={`${chipKaca} absolute left-4 top-4 z-20`}>{PROFIL_KOS.wilayah}</span>

            {/* Panah kiri/kanan */}
            {heroFoto.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => geserFoto(-1)}
                  className={`${panah} left-3`}
                  aria-label="Foto sebelumnya"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-4 w-4">
                    <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => geserFoto(1)}
                  className={`${panah} right-3`}
                  aria-label="Foto berikutnya"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-4 w-4">
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </>
            )}

            {/* Caption + titik indikator */}
            <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-4">
              <p className="text-xs font-semibold text-white/90">{heroFoto[fotoIdx]?.label}</p>
              {heroFoto.length > 1 && (
                <div className="flex items-center gap-1.5">
                  {heroFoto.map((f, i) => (
                    <button
                      key={f.src}
                      type="button"
                      onClick={() => setFotoIdx(i)}
                      className={`h-1.5 rounded-full transition-all ${
                        i === fotoIdx ? "w-6 bg-emas" : "w-1.5 bg-white/50 hover:bg-white/80"
                      }`}
                      aria-label={`Ke foto ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main>
        {/* ───── Pernyataan + kartu stats melayang di perbatasan ───── */}
        <section className="relative rounded-t-[2.5rem] bg-white shadow-[0_-24px_48px_-24px_rgba(0,0,0,.12)] sm:rounded-t-[4rem]">
          {/* Kartu stats: naik (-mt) supaya duduk di atas batas hero→putih */}
          <div className="mx-auto -mt-7 max-w-6xl px-5 sm:-mt-9 sm:px-10">
            <div className="grid grid-cols-2 gap-y-5 rounded-3xl bg-white p-6 shadow-xl ring-1 ring-black/5 sm:grid-cols-4 sm:divide-x sm:divide-field-line sm:gap-y-0 sm:py-6">
              {ringkas.map((r) => (
                <div key={r.label} className="px-2 sm:px-6">
                  <p className="text-xs text-ink-soft">{r.label}</p>
                  <p className="mt-1 text-sm font-semibold leading-snug text-ink sm:text-[15px]">{r.nilai}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mx-auto max-w-6xl px-5 pb-10 pt-10 sm:px-10 sm:pb-16 sm:pt-14">
            <div className="flex flex-wrap gap-2">
              <span className={pil}>
                <span className="h-1.5 w-1.5 rounded-full bg-kos-600" aria-hidden="true" />
                Kos putra
              </span>
              <span className={pil}>{PROFIL_KOS.wilayah}</span>
            </div>
            <p className="mt-7 max-w-5xl font-display text-[1.75rem] font-medium leading-[1.15] tracking-tight text-ink sm:mt-10 sm:text-5xl lg:text-6xl">
              <span className="block">Tinggal di sini, semua urusan bulanan</span>
              <span className="block sm:pl-[14%]">beres dari ponsel: tagihan, bukti bayar, sampai keluhan.</span>
            </p>
          </div>
        </section>

        {/* ───── Cara kerja + kolase foto ───── */}
        <section aria-label="Bayar dan keluhan" className="bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-14 sm:px-10 sm:pb-24 lg:grid-cols-[minmax(0,340px)_1fr] lg:items-center lg:gap-16">
            <div>
              {baris.map((b) => (
                <div key={b.judul} className="border-t border-field-line py-5 first:border-t-0 first:pt-0">
                  <h2 className="font-display text-xl font-medium text-ink">{b.judul}</h2>
                  <div className="mt-2">{b.isi}</div>
                </div>
              ))}
              <a href="#kamar" className={`mt-3 ${tombolHitam}`}>
                Lihat kamar
              </a>
            </div>

            <div className="flex items-start gap-3 sm:gap-4">
              {depan && (
                <figure className="relative w-[46%] overflow-hidden rounded-2xl">
                  <Foto foto={depan} className="aspect-[3/4.3] w-full" />
                  <div className={bayangFoto} aria-hidden="true" />
                  <figcaption className="absolute bottom-3 right-3 text-xs font-semibold text-white">Tampak depan</figcaption>
                </figure>
              )}
              {lorongC && (
                <figure className="relative mt-[16%] w-[27%] overflow-hidden rounded-2xl">
                  <Foto foto={lorongC} className="aspect-[3/4] w-full object-[22%_50%]" />
                  <div className={bayangFoto} aria-hidden="true" />
                  <figcaption className="absolute bottom-2.5 right-2.5 text-xs font-semibold text-white">Blok C</figcaption>
                </figure>
              )}
              <figure className="relative mt-[5%] w-[27%] overflow-hidden rounded-2xl">
                <Foto foto={PROFIL_KOS.latar} className="aspect-[4/5] w-full object-[50%_50%]" />
                <div className={bayangFoto} aria-hidden="true" />
                <figcaption className="absolute bottom-2.5 right-2.5 text-xs font-semibold text-white">Lorong</figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* ───── Kamar ───── */}
        <section id="kamar" aria-labelledby="judul-kamar" className="scroll-mt-6 bg-tulang">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-10 sm:py-24">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-10">
              <h2 id="judul-kamar" className="text-[2.75rem] font-medium leading-none tracking-tight text-ink sm:text-7xl">
                Kamarnya
              </h2>
              <p className="max-w-xs text-[15px] leading-relaxed text-ink-soft">
                Harga per bulan, semua tipe sudah termasuk {tarif.termasuk}. Kamar dengan fasilitas mendapat tambahan{" "}
                {tarif.tambahan}.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:mt-12 sm:gap-6 md:grid-cols-2">
              {kartu.map((k) => (
                <article key={k.nama} className="rounded-3xl bg-white p-3 ring-1 ring-field-line">
                  <div className="px-2 pb-4 pt-2">
                    <h3 className="font-display text-xl font-medium text-ink">{k.nama}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">{k.ket}</p>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl">
                    <Foto foto={k.foto} className={`aspect-[4/3] w-full ${k.posisi}`} />
                    <div className={bayangFoto} aria-hidden="true" />
                    <div className="absolute inset-x-3 bottom-3 flex flex-wrap gap-2">
                      <span className={chipKaca}>
                        <span className="text-white/75">Individu</span>
                        <b className="font-bold">{rp(k.individu)}</b>
                      </span>
                      <span className={chipKaca}>
                        <span className="text-white/75">Berdua</span>
                        <b className="font-bold">{rp(k.berdua)}</b>
                      </span>
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-4 px-2 pb-2 text-sm">
                    <div>
                      <dt className="text-xs text-ink-soft">Perabot</dt>
                      <dd className="mt-0.5 font-semibold text-ink">{k.perabot}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-soft">Sudah termasuk</dt>
                      <dd className="mt-0.5 font-semibold text-ink">{termasuk}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ───── Lokasi ───── */}
        <section id="lokasi" aria-labelledby="judul-lokasi" className="scroll-mt-6 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-10 sm:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="judul-lokasi" className="text-[2.75rem] font-medium leading-none tracking-tight text-ink sm:text-7xl">
                  Lokasi
                </h2>
                <p className="mt-3 text-[15px] text-ink-soft">{PROFIL_KOS.alamat || PROFIL_KOS.wilayah}</p>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold">
                <a href={urlPetunjukArah()} target="_blank" rel="noopener noreferrer" className={tautanTerang}>
                  Petunjuk arah
                </a>
                <a href={urlPetaBuka()} target="_blank" rel="noopener noreferrer" className={tautanTerang}>
                  Buka di Google Maps
                </a>
              </div>
            </div>

            <iframe
              title={`Peta lokasi ${PROFIL_KOS.nama}`}
              src={urlPetaTanam()}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="mt-6 block h-[320px] w-full rounded-3xl border border-field-line sm:mt-10 sm:h-[460px]"
            />
          </div>
        </section>

        <footer className="border-t border-field-line bg-tulang">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-ink-soft sm:px-10">
            <p>© 2026 {PROFIL_KOS.nama}</p>
          </div>
        </footer>
      </main>

      {tampilWa && (
        <a
          href={`https://wa.me/${PROFIL_KOS.noWhatsAppPengurus}?text=${encodeURIComponent(pesanWa)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`fixed right-4 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-kos-600 text-white shadow-md ring-2 ring-white/90 transition-[bottom,background-color] duration-300 hover:bg-kos-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 motion-reduce:transition-none sm:bottom-6 sm:right-6 ${
            barMuncul ? "bottom-[5.5rem]" : "bottom-4"
          }`}
          aria-label="Chat pengurus di WhatsApp"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>
      )}

      {/* ───── Bar bawah HP ───── */}
      <div
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-field-line bg-white/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md transition-[transform,visibility] duration-300 motion-reduce:transition-none sm:hidden ${
          barMuncul ? "translate-y-0" : "invisible translate-y-full"
        }`}
      >
        <button type="button" onClick={lanjut} className={tombolHijau}>
          {labelTombol}
        </button>
      </div>
    </div>
  );
}