import { useState } from "react";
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

export default function ProfilKos({ user = null, onLanjut }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const role = (user?.role || "").toLowerCase();
  const nama = user ? kapital((user.nama_lengkap || user.username || "").split(" ")[0] ?? "") : "";
  const [utama, kedua] = PROFIL_KOS.foto;
  const { tarif } = PROFIL_KOS;

  const dari = (location.state as { dari?: string } | null)?.dari;
  const tujuan = user
    ? dari && dari.startsWith("/dashboard")
      ? dari
      : berandaPeran(role)
    : "/";
  const labelTombol = user ? "Masuk ke beranda" : "Masuk ke akun";

  const lanjut = () => {
    onLanjut?.();
    navigate(tujuan, { replace: true });
  };

  const tombolEmasDasar =
    "h-12 cursor-pointer items-center justify-center rounded-md bg-emas px-7 text-[15px] font-bold text-gerbang transition hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas";
  const tombolEmas = `inline-flex ${tombolEmasDasar}`;

  const baris = [
    {
      no: "01",
      judul: "Tarif",
      isi: (
        <>
          <dl className="max-w-xl divide-y divide-white/15">
            {[
              { tipe: "Kamar individu", d: tarif.individu },
              { tipe: "Kamar berdua", d: tarif.berdua },
            ].map((r) => (
              <div key={r.tipe} className="py-4 first:pt-0">
                <dt className="font-display text-base font-bold text-white">{r.tipe}</dt>
                <dd className="mt-2 grid grid-cols-2 gap-4">
                  <span>
                    <span className="block text-[13px] text-white/60">Tanpa fasilitas</span>
                    <span className="font-display text-xl font-bold text-white sm:text-2xl">{rupiah(r.d.tanpaFasilitas)}</span>
                  </span>
                  <span>
                    <span className="block text-[13px] text-white/60">Dengan fasilitas</span>
                    <span className="font-display text-xl font-bold text-emas sm:text-2xl">{rupiah(r.d.fasilitas)}</span>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/70">
            Harga per bulan, semua tipe sudah termasuk {tarif.termasuk}. Kamar dengan fasilitas mendapat tambahan{" "}
            {tarif.tambahan}.
          </p>
        </>
      ),
    },
    {
      no: "02",
      judul: "Bayar",
      isi: (
        <p className="max-w-xl text-[15px] leading-relaxed text-white/80">
          Bayar lewat QRIS, lalu unggah bukti di aplikasi. Dianggap lunas setelah pengurus memeriksa bukti.
          Telat tanpa kabar kena denda {rupiah(PROFIL_KOS.dendaPerHari)} per hari. Kalau butuh waktu,
          ajukan perpanjangan dari halaman tagihan.
        </p>
      ),
    },
    {
      no: "03",
      judul: "Kalau ada masalah",
      isi: (
        <p className="max-w-xl text-[15px] leading-relaxed text-white/80">
          Air mati, listrik padam, WiFi lambat: lapor lewat menu Keluhan dan pantau sampai selesai.
        </p>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gerbang pb-24 text-white sm:pb-0">
      {/* Overlay hijau tua di seluruh halaman */}
      <div className="fixed inset-0 bg-hijau-tua/30 pointer-events-none z-0" />

      {/* Semua konten dibungkus div ini */}
      <div className="relative z-10">
        {/* ───── Pembuka: foto asli kamar memenuhi layar ───── */}
        <header className="relative flex min-h-[100svh] flex-col overflow-hidden">
          {utama && <Foto foto={utama} prioritas className="absolute inset-0 h-full w-full saturate-[.65] brightness-[.7]" />}
          <div
            className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/35 to-gerbang"
            aria-hidden="true"
          />

          <nav className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-10">
            <BrandLockup tone="onDark" className="origin-left scale-[.8] sm:scale-100" />
            <a href="#lokasi" className={`hidden text-sm font-semibold sm:inline-block ${tautanGaris}`}>
              Lokasi
            </a>
          </nav>

          <div className="masuk-pelan relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 pb-16 text-center">
            <h1 className="text-[2.5rem] font-extrabold leading-[1.05] sm:text-6xl">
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
            <p className="mt-5 max-w-md text-base leading-relaxed text-white/85 sm:text-lg">
              Kos putra di {PROFIL_KOS.wilayah}. Mulai {rupiah(tarif.individu.tanpaFasilitas)} per bulan, sudah termasuk{" "}
              {tarif.termasuk}.
            </p>

            <div className="mt-8">
              <button type="button" onClick={lanjut} className={tombolEmas}>
                {labelTombol}
              </button>
            </div>

            {role === "pemilik" && (
              <p className="mt-5 text-sm text-white/75">
                Mau cek uang masuk dan keluar?{" "}
                <Link
                  to="/dashboard/laporan"
                  onClick={onLanjut}
                  className="font-semibold text-white underline decoration-emas decoration-2 underline-offset-[5px]"
                >
                  Buka laporan keuangan
                </Link>
              </p>
            )}
            {role === "pengurus" && (
              <p className="mt-5 text-sm text-white/75">
                Mau langsung cek kamar?{" "}
                <Link
                  to="/dashboard/kamar?tab=denah"
                  onClick={onLanjut}
                  className="font-semibold text-white underline decoration-emas decoration-2 underline-offset-[5px]"
                >
                  Buka denah kamar
                </Link>
              </p>
            )}
          </div>
        </header>

        <main>
          {/* ───── Pernyataan + rincian bernomor ───── */}
          <section className="mx-auto max-w-6xl px-5 py-16 sm:px-10 sm:py-24">
            <p className="max-w-3xl font-display text-[1.7rem] font-bold leading-snug sm:text-4xl">
              Tinggal di sini, semua urusan bulanan beres dari ponsel: tagihan, bukti bayar, sampai keluhan.
            </p>

            <div className="mt-14 border-t border-white/15">
              {baris.map((b) => (
                <div
                  key={b.no}
                  className="grid gap-3 border-b border-white/15 py-8 sm:grid-cols-[72px_220px_1fr] sm:gap-6"
                >
                  <span className="font-display text-sm font-semibold text-emas">{b.no}</span>
                  <h2 className="font-display text-lg font-bold text-white">{b.judul}</h2>
                  <div>{b.isi}</div>
                </div>
              ))}
            </div>
          </section>

          {/* ───── Kamar ───── */}
          {/* ───── Kamar ───── */}
<section aria-labelledby="judul-kamar" className="py-16 sm:py-24">
  <div className="mx-auto max-w-6xl px-5 sm:px-10">
    <h2 id="judul-kamar" className="text-3xl font-extrabold sm:text-4xl">
      Kamarnya
    </h2>

    <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-2">
      {/* Foto 1: Dengan fasilitas */}
      {utama && (
        <figure>
          <Foto foto={utama} className="aspect-[4/3] w-full rounded-md saturate-[.8]" />
          <figcaption className="mt-4">
            <span className="inline-flex items-center gap-2 rounded-md bg-emas px-3 py-1 text-[13px] font-bold text-gerbang">
              Dengan fasilitas
            </span>
            <p className="mt-2 text-[15px] leading-relaxed text-white/85">
              Lemari, kasur, dan kipas dinding sudah terpasang.
            </p>
            <p className="mt-1 text-sm text-white/70 tabular-nums">
              Individu {rupiah(tarif.individu.fasilitas)} · Berdua {rupiah(tarif.berdua.fasilitas)}
            </p>
          </figcaption>
        </figure>
      )}

      {/* Foto 2: Tanpa fasilitas */}
      {kedua && (
        <figure>
          <Foto foto={kedua} className="aspect-[4/3] w-full rounded-md object-[50%_70%] saturate-[.8]" />
          <figcaption className="mt-4">
            <span className="inline-flex items-center gap-2 rounded-md border border-white/25 px-3 py-1 text-[13px] font-bold text-white/80">
              Tanpa fasilitas
            </span>
            <p className="mt-2 text-[15px] leading-relaxed text-white/85">
              Kamar kosong, lantai keramik putih.
            </p>
            <p className="mt-1 text-sm text-white/70 tabular-nums">
              Individu {rupiah(tarif.individu.tanpaFasilitas)} · Berdua {rupiah(tarif.berdua.tanpaFasilitas)}
            </p>
          </figcaption>
        </figure>
      )}
    </div>
  </div>
</section>

          {/* ───── Lokasi ───── */}
          <section id="lokasi" aria-labelledby="judul-lokasi" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-16 sm:px-10 sm:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="judul-lokasi" className="text-3xl font-extrabold sm:text-4xl">
                  Lokasi
                </h2>
                <p className="mt-2 text-[15px] text-white/75">{PROFIL_KOS.alamat || PROFIL_KOS.wilayah}</p>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold">
                <a href={urlPetunjukArah()} target="_blank" rel="noopener noreferrer" className={tautanGaris}>
                  Petunjuk arah
                </a>
                <a href={urlPetaBuka()} target="_blank" rel="noopener noreferrer" className={tautanGaris}>
                  Buka di Google Maps
                </a>
              </div>
            </div>

            <iframe
              title={`Peta lokasi ${PROFIL_KOS.nama}`}
              src={urlPetaTanam()}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="mt-8 block h-[340px] w-full rounded-md border border-white/15 sm:h-[420px]"
            />
          </section>

          <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/15 px-5 py-8 text-sm text-white/60 sm:px-10">
            <p>© 2026 {PROFIL_KOS.nama}</p>
          </footer>
        </main>

        {/* ───── Floating WhatsApp Button ───── */}
        <a
          href={`https://wa.me/${PROFIL_KOS.noWhatsAppPengurus}?text=${encodeURIComponent(
            "Halo Pengurus Kos Putra Raffasya, saya ingin tanya soal kamar yang kosong."
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-24 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-green-500 text-white shadow-lg transition hover:scale-110 hover:bg-green-600 sm:bottom-6"
          aria-label="Chat pengurus di WhatsApp"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>

        {/* ───── Bottom bar HP (mobile only) ───── */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-gerbang/95 p-3 backdrop-blur-md sm:hidden">
          <button type="button" onClick={lanjut} className={`${tombolEmas} w-full`}>
            {labelTombol}
          </button>
        </div>
      </div>
    </div>
  );
}