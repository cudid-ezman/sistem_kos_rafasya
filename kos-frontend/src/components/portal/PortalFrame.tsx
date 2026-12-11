import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { BrandName, LogoMark } from "../brand/BrandLogo";
import { DoorIcon, LockIcon, LogoutIcon, type ReceiptIcon } from "./icons";
import { PROFIL_KOS } from "../../config/profilKos";
import AvatarMelambai from "./AvatarMelambai";

const kapital = (s: string) =>
  s.trim().toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export interface PortalNavItem {
  to: string;
  label: string;
  short: string;
  icon: typeof ReceiptIcon;
  badge?: number;
  end?: boolean;
}

interface Props {
  nav: PortalNavItem[];
  /** Tujuan saat logo ditekan. */
  homeTo: string;
  subtitle: string;
  nama: string;
  roleLabel: string;
  /** Keterangan singkat di kanan tab (mis. nomor kamar). */
  chip?: string;
  /** Lonceng notifikasi milik peran masing-masing. */
  bell: ReactNode;
  onUbahSandi: () => void;
  onLogout: () => void;
  children: ReactNode;
}

/**
 * Kerangka bersama portal penghuni, pengurus, dan pemilik.
 * Dirancang untuk layar ponsel: navigasi bawah mengambang di ponsel,
 * tab di bagian atas saat layar lebar.
 */
export default function PortalFrame({
  nav,
  homeTo,
  subtitle,
  nama,
  roleLabel,
  chip,
  bell,
  onUbahSandi,
  onLogout,
  children,
}: Props) {
  const [akunBuka, setAkunBuka] = useState(false);
  const [waTersembunyi, setWaTersembunyi] = useState(false);
  const location = useLocation();
  const namaLengkap = kapital(nama || "");
  const pesanWa =
    roleLabel === "Pemilik"
      ? `Halo Pengurus Kos Putra Raffasya, saya ${namaLengkap}, pemilik kos. Saya ingin bertanya.`
      : roleLabel === "Pengurus"
      ? `Halo, saya ${namaLengkap}, pengurus Kos Putra Raffasya.`
      : `Halo Pengurus Kos Putra Raffasya, saya ${namaLengkap}, penghuni kos. Saya ingin bertanya.`;
  const waHref = `https://wa.me/${PROFIL_KOS.noWhatsAppPengurus}?text=${encodeURIComponent(pesanWa)}`;
  // Pemilik mengerjakan banyak tombol aksi di pojok kanan bawah (mis. Tambah Pengeluaran),
  // jadi WhatsApp-nya ditaruh di menu akun, bukan melayang di atas konten.
  // Penghuni sudah punya tombol melayang, jadi menu akunnya tidak mengulang WhatsApp.
  const waMelayang = roleLabel === "Penghuni";
  // Tombol melayang hanya di halaman utama. Di halaman berisi form (Unggah bukti, Buat keluhan,
  // Rincian tagihan) ia menutupi isian, jadi di sana WhatsApp pindah ke menu akun.
  const jalur = location.pathname.replace(/\/+$/, "");
  const tampilWa =
    waMelayang &&
    [
      "/dashboard",
      "/dashboard/beranda",
      "/dashboard/tagihan-saya",
      "/dashboard/informasi",
      "/dashboard/keluhan-saya",
    ].includes(jalur);

  // Tombol WhatsApp menepi saat menggulir ke bawah supaya tidak menutupi angka,
  // muncul lagi saat menggulir ke atas.
  useEffect(() => {
    let terakhir = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - terakhir) < 8) return;
      setWaTersembunyi(y > terakhir && y > 120);
      terakhir = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!akunBuka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAkunBuka(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [akunBuka]);

  // Tentukan role avatar berdasarkan roleLabel
  const roleAvatar =
    roleLabel === "Pengurus"
      ? "pengurus"
      : roleLabel === "Pemilik"
      ? "pemilik"
      : "penghuni";

  return (
    <div className="min-h-screen bg-page print:min-h-0 print:bg-white">
      <a
        href="#konten"
        className="sr-only z-[70] rounded-lg bg-white px-3 py-2 text-sm font-semibold text-kos-700 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Lewati ke konten
      </a>

      <header className="sticky top-0 z-40 border-b border-field-line bg-page print:hidden">
        <div className="mx-auto w-full max-w-screen-2xl px-4 sm:px-6 lg:px-10">
          <div className="flex h-16 items-center justify-between">
            <Link
              to={homeTo}
              className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600"
            >
              <LogoMark size={40} className="shrink-0" />
              <span className="leading-tight">
                <BrandName className="block text-[19px] text-gerbang" />
                <span className="block text-xs text-ink-soft">{subtitle}</span>
              </span>
            </Link>

            <div className="flex items-center gap-1.5">
              {bell}
              <div className="relative z-50">
                <button
                  type="button"
                  onClick={() => setAkunBuka((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={akunBuka}
                  aria-label="Menu akun"
                  className="flex h-10 cursor-pointer items-center gap-2.5 rounded-lg pl-1 pr-2 transition hover:bg-cream/70 focus-visible:outline-2 focus-visible:outline-kos-600"
                >
                  {/* Semua role pakai AvatarMelambai */}
                  <AvatarMelambai role={roleAvatar} size={36} />
                  <span className="hidden max-w-[150px] truncate text-sm font-semibold text-ink md:block">
                    {nama}
                  </span>
                </button>

                {akunBuka && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setAkunBuka(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-12 z-50 w-64 rounded-xl border border-field-line bg-white p-2 shadow-xl motion-safe:animate-[pop-in_.16s_ease-out]"
                    >
                      <div className="px-3 pb-2.5 pt-2">
                        <p className="truncate text-sm font-semibold text-ink">{nama}</p>
                        <p className="text-xs text-ink-soft">{roleLabel}</p>
                      </div>
                      <div className="border-t border-field-line pt-1">
                        <Link
                          to="/selamat-datang"
                          state={{ dari: location.pathname + location.search }}
                          role="menuitem"
                          onClick={() => setAkunBuka(false)}
                          className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink transition hover:bg-cream/60"
                        >
                          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-ink-soft">
                            <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
                            <circle cx="12" cy="9.5" r="2.5" />
                          </svg>
                          Profil dan lokasi kos
                        </Link>
                        {!tampilWa && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            onClick={() => setAkunBuka(false)}
                            className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink transition hover:bg-cream/60"
                          >
                            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-ink-soft">
                              <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.4 8.4 0 1 1 21 11.5Z" />
                            </svg>
                            Chat pengurus (WhatsApp)
                          </a>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAkunBuka(false);
                            onUbahSandi();
                          }}
                          className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink transition hover:bg-cream/60"
                        >
                          <LockIcon size={17} className="text-ink-soft" /> Ubah kata sandi
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={onLogout}
                          className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium text-terracotta transition hover:bg-terracotta/10"
                        >
                          <LogoutIcon size={17} /> Keluar
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Tab navigasi untuk layar lebar */}
          <div className="hidden items-end justify-between lg:flex">
            <nav className="-mb-px flex gap-7" aria-label="Menu utama">
              {nav.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 ${
                      isActive
                        ? "border-kos-600 text-ink"
                        : "border-transparent text-ink-soft hover:text-ink"
                    }`
                  }
                >
                  <n.icon size={18} />
                  {n.label}
                  {!!n.badge && n.badge > 0 && (
                    <span className="rounded-md bg-emas px-1.5 py-px text-[11px] font-bold text-gerbang">
                      {n.badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
            {chip && (
              <p className="mb-2.5 flex items-center gap-2 rounded-lg bg-cream px-3 py-1.5 text-[13px] font-semibold text-gerbang">
                <DoorIcon size={16} />
                {chip}
              </p>
            )}
          </div>
        </div>
      </header>

      <main
        id="konten"
        className="mx-auto w-full max-w-screen-2xl px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8 print:max-w-none print:p-0"
      >
        {children}
      </main>

      {/* Penutup celah di bawah nav ponsel agar konten tidak mengintip */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-5 bg-page lg:hidden print:hidden" />

      {/* Navigasi bawah (ponsel) */}
      <nav
        aria-label="Menu utama"
        className="fixed inset-x-3 bottom-3 z-40 flex rounded-2xl border border-field-line bg-white p-1.5 shadow-[0_8px_24px_-8px_rgba(27,29,25,0.18)] lg:hidden print:hidden"
      >
        {nav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-kos-600 ${
                isActive ? "bg-kos-600 text-white" : "text-ink-soft"
              }`
            }
          >
            <n.icon size={20} />
            <span className="max-w-full truncate px-1">{n.short}</span>
            {!!n.badge && n.badge > 0 && (
              <span className="absolute right-[18%] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emas px-1 text-[10px] font-bold text-gerbang ring-2 ring-white">
                {n.badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* WhatsApp pengurus (penghuni): kecil, di atas navigasi bawah */}
      {tampilWa && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat pengurus di WhatsApp"
          className={`fixed bottom-[5.25rem] right-3 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-kos-600 text-white shadow-md ring-2 ring-white/90 transition duration-300 hover:bg-kos-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 motion-reduce:transition-none lg:bottom-6 lg:right-6 print:hidden ${
            waTersembunyi ? "translate-x-16 opacity-0" : "translate-x-0 opacity-100"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>
      )}
    </div>
  );
}