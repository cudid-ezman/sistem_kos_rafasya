import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { UserProfile } from "../types/auth";
import { BrandLockup, LogoMark } from "../components/brand/BrandLogo";
import LinkWhatsAppPengurus from "../components/common/LinkWhatsAppPengurus";
import { rupiah } from "../lib/format";
import {
  PROFIL_KOS,
  urlPetaBuka,
  urlPetaTanam,
  urlPetunjukArah,
  type FotoKos,
} from "../config/profilKos";

interface Props {
  /** Kosong saat halaman dibuka tanpa login (versi publik). */
  user?: UserProfile | null;
  /** Dipanggil saat pengguna melanjutkan, supaya halaman ini tidak muncul lagi di sesi yang sama. */
  onLanjut?: () => void;
}

const kapital = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());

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

  const tombolEmas =
    "inline-flex h-12 cursor-pointer items-center justify-center rounded-md bg-emas px-7 text-[15px] font-bold text-gerbang transition hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emas";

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
          WiFi kos dipasang di {PROFIL_KOS.jumlahAccessPoint} titik.
        </p>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gerbang pb-24 text-white sm:pb-0">
      {/* ───── Pembuka: foto asli kamar memenuhi layar ───── */}
      <header className="relative flex min-h-[100svh] flex-col overflow-hidden">
        {utama && <Foto foto={utama} prioritas className="absolute inset-0 h-full w-full saturate-[.65] brightness-[.7]" />}
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/35 to-gerbang"
          aria-hidden="true"
        />

        <nav className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-10">
          <BrandLockup tone="onDark" className="origin-left scale-[.8] sm:scale-100" />
          <div className="hidden items-center gap-6 text-sm font-semibold sm:flex">
            <a href="#lokasi" className={tautanGaris}>
              Lokasi
            </a>
            <button type="button" onClick={lanjut} className={`cursor-pointer ${tautanGaris}`}>
              {labelTombol}
            </button>
          </div>
        </nav>

        <div className="masuk-pelan relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 pb-16 text-center">
          <LogoMark size={44} onDark className="mb-6" />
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

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
            <button type="button" onClick={lanjut} className={tombolEmas}>
              {labelTombol}
            </button>
            <a href="#lokasi" className={`text-[15px] font-semibold ${tautanGaris}`}>
              Lihat lokasi
            </a>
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
        <section aria-labelledby="judul-kamar" className="bg-gerbang-soft py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="judul-kamar" className="text-3xl font-extrabold sm:text-4xl">
                Kamarnya
              </h2>
            </div>

            <div className="mt-8 grid gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              {utama && (
                <figure>
                  <Foto foto={utama} className="aspect-[16/10] w-full rounded-md saturate-[.8]" />
                  <figcaption className="mt-3 text-sm text-white/65">{utama.keterangan}</figcaption>
                </figure>
              )}
              <div className="flex flex-col justify-between gap-8">
                <div>
                  <h3 className="font-display text-lg font-bold text-emas">Isi kamar</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-white/85">
                    Tanpa fasilitas: kamar kosong, sudah dengan {tarif.termasuk}.
                  </p>
                  <p className="mt-2 text-[15px] leading-relaxed text-white/85">
                    Dengan fasilitas: ditambah {tarif.tambahan}.
                  </p>
                </div>
                {kedua && (
                  <figure>
                    <Foto foto={kedua} className="aspect-[4/3] w-full rounded-md object-[50%_70%] saturate-[.8]" />
                    <figcaption className="mt-3 text-sm text-white/65">{kedua.keterangan}</figcaption>
                  </figure>
                )}
              </div>
            </div>

            <p className="mt-10 text-[15px] text-white/80">
              Mau tanya kamar yang kosong atau lihat langsung?{" "}
              <LinkWhatsAppPengurus
                label="Chat pengurus di WhatsApp"
                pesan="Halo Pengurus Kos Putra Raffasya, saya ingin tanya soal kamar yang kosong."
                className={`font-semibold text-white ${tautanGaris}`}
              />
            </p>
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
          <button type="button" onClick={lanjut} className={`cursor-pointer font-semibold text-white ${tautanGaris}`}>
            {labelTombol}
          </button>
        </footer>
      </main>

      {/* Tombol lanjut tetap terlihat di ponsel */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-gerbang/95 p-3 backdrop-blur-md sm:hidden">
        <button type="button" onClick={lanjut} className={`${tombolEmas} w-full`}>
          {labelTombol}
        </button>
      </div>
    </div>
  );
}
