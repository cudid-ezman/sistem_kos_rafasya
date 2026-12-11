import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import type { UserProfile } from "../types/auth";
import { tagihanService } from "../services/tagihanService";
import { keluhanService } from "../services/keluhanService";
import ToastProvider from "../components/portal/ToastProvider";
import UbahPasswordModal from "../components/portal/UbahPasswordModal";
import PortalFrame, { type PortalNavItem } from "../components/portal/PortalFrame";
import {
  ChartIcon,
  DoorIcon,
  InfoCircleIcon,
  LockIcon,
  LogoutIcon,
  MenuHomeIcon,
  MenuIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  SidebarToggleIcon,
  UsersIcon,
  WarningIcon,
  XIcon,
} from "../components/portal/icons";
import type { BuktiPembayaran, Keluhan, Tagihan } from "../types/kos";
import AdminNotificationBell from "../components/admin/AdminNotificationBell";
import { BrandName, LogoMark } from "../components/brand/BrandLogo";
import { namaRapi } from "../lib/format";
import AvatarCewekMelambai from "../components/portal/AvatarCewekMelambai";

// Pilihan sidebar (lebar / ringkas) diingat di perangkat ini.
const KUNCI_SIDEBAR = "kos:sidebar-ringkas";

interface Props {
  user: UserProfile;
  onLogout: () => void;
}

interface SubItem {
  to: string;
  label: string;
  /** Nilai parameter URL yang menandai submenu ini aktif; kosong berarti tanpa parameter. */
  nilai?: string;
  jumlah?: number;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof MenuHomeIcon;
  badge?: number;
  end?: boolean;
  anak?: SubItem[];
  /** Nama parameter URL yang membedakan submenu (mis. tab atau status). */
  anakParam?: string;
}

function GearNavIcon({ size = 19 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function LainnyaNavIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </svg>
  );
}

export default function DashboardLayout({ user, onLogout }: Props) {
  const location = useLocation();
  const role = (user.role || "").toLowerCase();
  const isSuperadmin = role === "superadmin";
  const isPemilik = role === "pemilik";
  const isPenghuni = role === "penghuni";

  const [drawer, setDrawer] = useState(false);
  const [ubahPwOpen, setUbahPwOpen] = useState(false);
  const [akunBuka, setAkunBuka] = useState(false);
  const [lainnyaBuka, setLainnyaBuka] = useState(false);
  const [ringkas, setRingkas] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KUNCI_SIDEBAR) === "1";
    } catch {
      return false; // penyimpanan diblokir: mulai dari sidebar lebar
    }
  });
  const [tagihanList, setTagihanList] = useState<Tagihan[]>([]);
  const [buktiList, setBuktiList] = useState<BuktiPembayaran[]>([]);
  const [keluhanList, setKeluhanList] = useState<Keluhan[]>([]);

  const antrean = buktiList.filter(
    (x) => x.status === "menunggu_verifikasi",
  ).length;
  const keluhanAktif = keluhanList.filter((x) => x.status !== "selesai").length;

  // Data notifikasi & badge menu (pengurus & pemilik): diperbarui setiap pindah halaman atau aksi respon
  useEffect(() => {
    if (isSuperadmin || isPenghuni) return;
    let batal = false;
    const muatBadge = () => {
      Promise.all([
        tagihanService.getAll(),
        tagihanService.getBuktiPembayaran(),
        keluhanService.getAll(),
      ])
        .then(([t, b, k]) => {
          if (batal) return;
          setTagihanList(t.data);
          setBuktiList(b.data);
          setKeluhanList(k.data);
        })
        .catch(() => {
          /* notifikasi & badge opsional, abaikan jika gagal */
        });
    };
    muatBadge();
    window.addEventListener("kos:refresh-badge", muatBadge);
    return () => {
      batal = true;
      window.removeEventListener("kos:refresh-badge", muatBadge);
    };
  }, [location.pathname, isSuperadmin, isPenghuni]);

  useEffect(() => {
    try {
      localStorage.setItem(KUNCI_SIDEBAR, ringkas ? "1" : "0");
    } catch {
      /* abaikan */
    }
  }, [ringkas]);

  useEffect(() => {
    if (!drawer && !akunBuka && !lainnyaBuka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawer(false);
        setAkunBuka(false);
        setLainnyaBuka(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer, akunBuka, lainnyaBuka]);

  // Penghuni memakai portalnya sendiri
  if (isPenghuni) return <Navigate to="/dashboard/beranda" replace />;

  const nama = namaRapi(user.nama_lengkap || user.username);

  /* ───────── Pemilik: kerangka ponsel yang sama dengan penghuni ───────── */
  if (isPemilik) {
    const menungguPemilik =
      keluhanList.filter((k) => k.status_pemilik === "menunggu").length ||
      undefined;
    const navPemilik: PortalNavItem[] = [
      {
        to: "/dashboard",
        label: "Beranda",
        short: "Beranda",
        icon: MenuHomeIcon,
        end: true,
      },
      {
        to: "/dashboard/laporan",
        label: "Laporan keuangan",
        short: "Laporan",
        icon: ChartIcon,
      },
      {
        to: "/dashboard/keluhan-pemilik",
        label: "Keluhan",
        short: "Keluhan",
        icon: WarningIcon,
        badge: menungguPemilik,
      },
      {
        to: "/dashboard/kelola-akun",
        label: "Kelola akun",
        short: "Akun",
        icon: UsersIcon,
      },
    ];
    return (
      <ToastProvider>
        <PortalFrame
          nav={navPemilik}
          homeTo="/dashboard"
          subtitle="Portal pemilik"
          nama={nama}
          roleLabel="Pemilik"
          bell={
            <AdminNotificationBell
              user={user}
              tagihan={tagihanList}
              bukti={buktiList}
              keluhan={keluhanList}
            />
          }
          onUbahSandi={() => setUbahPwOpen(true)}
          onLogout={onLogout}
        >
          <Outlet />
        </PortalFrame>
        <UbahPasswordModal
          open={ubahPwOpen}
          onClose={() => setUbahPwOpen(false)}
        />
      </ToastProvider>
    );
  }

  /* ───────── Pengurus & superadmin: sidebar untuk layar laptop ───────── */
  const grup: { judul: string; items: NavItem[] }[] = isSuperadmin
    ? [
        {
          judul: "Administrasi sistem",
          items: [
            { to: "/dashboard", label: "Beranda", icon: MenuHomeIcon, end: true },
            {
              to: "/dashboard/kelola-akun",
              label: "Kelola akun pemilik",
              icon: UsersIcon,
            },
          ],
        },
      ]
    : [
        {
          judul: "Ringkasan",
          items: [
            { to: "/dashboard", label: "Beranda", icon: MenuHomeIcon, end: true },
          ],
        },
        {
          judul: "Manajemen",
          items: [
            {
              to: "/dashboard/kamar",
              label: "Kamar",
              icon: DoorIcon,
              anakParam: "tab",
              anak: [
                { to: "/dashboard/kamar", label: "Daftar kamar" },
                { to: "/dashboard/kamar?tab=denah", label: "Denah kamar", nilai: "denah" },
              ],
            },
            { to: "/dashboard/penghuni", label: "Penghuni", icon: UsersIcon },
            { to: "/dashboard/tagihan", label: "Tagihan", icon: ReceiptIcon },
            {
              to: "/dashboard/verifikasi",
              label: "Verifikasi bayar",
              icon: ShieldCheckIcon,
              badge: antrean,
            },
            {
              to: "/dashboard/keluhan",
              label: "Keluhan",
              icon: WarningIcon,
              badge: keluhanAktif,
            },
            {
              to: "/dashboard/informasi-kelola",
              label: "Pusat informasi",
              icon: InfoCircleIcon,
            },
            {
              to: "/dashboard/pengaturan",
              label: "Pengaturan",
              icon: GearNavIcon,
            },
          ],
        },
      ];

  const roleLabel = isSuperadmin ? "Superadmin" : "Pengurus";
  const paramUrl = new URLSearchParams(location.search);

  const barisCls = (aktif: boolean, ringkasMode = false) =>
    `relative flex items-center rounded-lg text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400 ${
      ringkasMode ? "h-10 justify-center" : "gap-3 px-3 py-2"
    } ${
      aktif
        ? "bg-kos-600 text-white"
        : "text-white/70 hover:bg-white/10 hover:text-white"
    }`;

  const renderMenu = (ariaLabel: string, ringkasMode = false) => (
    <nav
      className={`sidebar-scroll flex min-h-0 flex-1 flex-col overflow-y-auto ${
        ringkasMode ? "gap-3 overflow-x-hidden" : "-mr-2 gap-4 pr-2"
      }`}
      aria-label={ariaLabel}
    >
      {grup.map((g, gi) => (
        <div key={g.judul}>
          {ringkasMode ? (
            gi > 0 && (
              <div aria-hidden="true" className="mx-2 mb-3 border-t border-white/10" />
            )
          ) : (
            <p className="mb-1 whitespace-nowrap px-3 text-xs font-medium text-white/45">
              {g.judul}
            </p>
          )}
          <div className="flex flex-col gap-0.5">
            {g.items.map((n) => {
              const badge = !!n.badge && n.badge > 0 ? n.badge : 0;
              if (ringkasMode) {
                // Mode ikon: submenu disembunyikan, ikon induk membuka submenu pertamanya.
                return (
                  <NavLink
                    key={n.to}
                    to={n.anak ? n.anak[0].to : n.to}
                    end={n.end}
                    title={n.label}
                    className={({ isActive }) => barisCls(isActive, true)}
                  >
                    <n.icon size={20} />
                    <span className="sr-only">{n.label}</span>
                    {badge > 0 && (
                      <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cream px-1 text-[10px] font-bold text-gerbang ring-2 ring-hijau-tua">
                        {badge}
                      </span>
                    )}
                  </NavLink>
                );
              }
              if (n.anak) {
                const dalamBagian = location.pathname.startsWith(n.to);
                return (
                  <div key={n.to}>
                    <Link
                      to={n.anak[0].to}
                      onClick={() => setDrawer(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400 ${
                        dalamBagian
                          ? "text-white"
                          : "text-white/70 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <n.icon size={19} />
                      <span className="flex-1 whitespace-nowrap">{n.label}</span>
                      {!dalamBagian && badge > 0 && (
                        <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-bold text-gerbang">
                          {badge}
                        </span>
                      )}
                    </Link>
                    {dalamBagian && (
                      <div className="ml-[21px] mt-0.5 flex flex-col gap-0.5 border-l border-white/15 pl-3">
                        {n.anak.map((a) => {
                          const aktif =
                            location.pathname === n.to &&
                            (paramUrl.get(n.anakParam ?? "") ?? "") === (a.nilai ?? "");
                          return (
                            <Link
                              key={a.to}
                              to={a.to}
                              onClick={() => setDrawer(false)}
                              aria-current={aktif ? "page" : undefined}
                              className={`flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400 ${
                                aktif
                                  ? "bg-kos-600 text-white"
                                  : "text-white/65 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              {a.label}
                              {a.jumlah !== undefined && (
                                <span className={`text-xs tabular-nums ${aktif ? "text-white/80" : "text-white/45"}`}>
                                  {a.jumlah}
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  onClick={() => setDrawer(false)}
                  className={({ isActive }) => barisCls(isActive)}
                >
                  {({ isActive }) => (
                    <>
                      <n.icon size={19} />
                      <span className="flex-1 whitespace-nowrap">{n.label}</span>
                      {badge > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            isActive
                              ? "bg-white/25 text-white"
                              : "bg-cream text-gerbang"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const renderMerek = (ringkasMode = false) => (
    <Link
      to="/dashboard"
      onClick={() => setDrawer(false)}
      title={ringkasMode ? `Beranda · Panel ${roleLabel}` : undefined}
      className={`flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400 ${
        ringkasMode ? "justify-center p-1" : "gap-3 px-3 py-1"
      }`}
    >
      <LogoMark size={ringkasMode ? 36 : 42} onDark className="shrink-0" />
      {ringkasMode ? (
        <span className="sr-only">Beranda, Panel {roleLabel}</span>
      ) : (
        <span className="whitespace-nowrap leading-tight">
          <BrandName className="block text-[19px] text-white" accent="text-kos-400" />
          <span className="block text-xs text-white/55">Panel {roleLabel}</span>
        </span>
      )}
    </Link>
  );

  const tombolRingkas = (
    <button
      type="button"
      onClick={() => {
        setAkunBuka(false);
        setRingkas((v) => !v);
      }}
      aria-label={ringkas ? "Lebarkan sidebar" : "Ciutkan sidebar"}
      aria-expanded={!ringkas}
      title={ringkas ? "Lebarkan sidebar" : "Ciutkan sidebar"}
      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400"
    >
      <SidebarToggleIcon size={20} />
    </button>
  );

  const renderAkun = (ringkasMode = false) => (
    <div className="relative mt-3 border-t border-white/10 pt-3">
      {akunBuka && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setAkunBuka(false)}
            aria-hidden="true"
          />
          <div
            role="menu"
            className={`absolute z-20 rounded-xl border border-white/10 bg-gerbang p-1.5 shadow-2xl ${
              ringkasMode
                ? "bottom-0 left-full ml-3 w-56"
                : "inset-x-0 bottom-full mb-2"
            }`}
          >
            <Link
              to="/selamat-datang"
              state={{ dari: location.pathname + location.search }}
              role="menuitem"
              onClick={() => {
                setAkunBuka(false);
                setDrawer(false);
              }}
              className="flex h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-white/85 transition hover:bg-white/10"
            >
              Profil dan lokasi kos
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAkunBuka(false);
                setUbahPwOpen(true);
              }}
              className="flex h-10 w-full cursor-pointer items-center rounded-lg px-3 text-sm font-medium text-white/85 transition hover:bg-white/10"
            >
              Ubah sandi
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onLogout}
              className="flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-atap-terang transition hover:bg-white/10"
            >
              <LogoutIcon size={16} />
              Keluar
            </button>
          </div>
        </>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={akunBuka}
        onClick={() => setAkunBuka((v) => !v)}
        title={ringkasMode ? `${nama} · ${roleLabel}` : undefined}
        aria-label={ringkasMode ? `Menu akun ${nama}` : undefined}
        className={`flex w-full cursor-pointer items-center rounded-lg text-left transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-400 ${
          ringkasMode ? "justify-center py-1.5" : "gap-3 px-2 py-2"
        }`}
      >
        <AvatarCewekMelambai size={36} />
        {!ringkasMode && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold text-white">
                {nama}
              </span>
              <span className="block text-xs text-white/55">{roleLabel}</span>
            </span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`shrink-0 text-white/55 transition-transform motion-reduce:transition-none ${akunBuka ? 'rotate-180' : ''}`}
              aria-hidden="true"
            >
              <path d="m6 15 6-6 6 6" />
            </svg>
          </>
        )}
      </button>
    </div>
  );

  /* ───────── Navigasi bawah pengurus (ponsel) ───────── */
  const isPengurus = !isSuperadmin;
  const navBawah = [
    { to: "/dashboard", label: "Beranda", icon: MenuHomeIcon, end: true, badge: 0 },
    // Antrean verifikasi ada di dalam Tagihan, jadi badge-nya ikut di sini.
    { to: "/dashboard/tagihan", label: "Tagihan", icon: ReceiptIcon, end: false, badge: antrean },
    { to: "/dashboard/penghuni", label: "Penghuni", icon: UsersIcon, end: false, badge: 0 },
    { to: "/dashboard/keluhan", label: "Keluhan", icon: WarningIcon, end: false, badge: keluhanAktif },
  ];
  const itemLainnya = [
    {
      to: "/dashboard/kamar",
      label: "Kamar",
      icon: DoorIcon,
      aktif: location.pathname.startsWith("/dashboard/kamar"),
    },
    {
      to: "/dashboard/informasi-kelola",
      label: "Pusat informasi",
      icon: InfoCircleIcon,
      aktif: location.pathname.startsWith("/dashboard/informasi-kelola"),
    },
    {
      to: "/dashboard/pengaturan",
      label: "Pengaturan",
      icon: GearNavIcon,
      aktif: location.pathname.startsWith("/dashboard/pengaturan"),
    },
  ];
  const lainnyaAktif = itemLainnya.some((i) => i.aktif);

  return (
    <ToastProvider>
      <div
        className={`min-h-screen w-full bg-page lg:grid lg:transition-[grid-template-columns] lg:duration-200 motion-reduce:transition-none print:block ${
          ringkas
            ? "lg:grid-cols-[72px_minmax(0,1fr)]"
            : "lg:grid-cols-[264px_minmax(0,1fr)]"
        }`}
      >
        <a
          href="#konten"
          className="sr-only z-[90] rounded-lg bg-white px-3 py-2 text-sm font-semibold text-kos-700 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Lewati ke konten
        </a>

        <aside
          className={`sticky top-0 z-30 hidden h-screen flex-col bg-hijau-tua lg:flex print:hidden ${
            ringkas ? "p-3" : "p-4"
          }`}
        >
          {ringkas ? (
            <div className="mb-4 mt-1 flex flex-col items-center gap-3">
              {renderMerek(true)}
              {tombolRingkas}
            </div>
          ) : (
            <div className="mb-5 mt-1 flex items-center justify-between gap-1">
              {renderMerek(false)}
              {tombolRingkas}
            </div>
          )}
          {renderMenu("Menu utama", ringkas)}
          {renderAkun(ringkas)}
        </aside>

        <div className="min-w-0 w-full">
          <header className="sticky top-0 z-40 border-b border-field-line bg-page print:hidden">
            <div className="flex h-16 items-center justify-between px-4 lg:px-8">
              <div className="flex items-center gap-3">
                {isSuperadmin && (
                  <button
                    type="button"
                    onClick={() => setDrawer(true)}
                    aria-label="Buka menu"
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink hover:bg-cream/60 lg:hidden"
                  >
                    <MenuIcon />
                  </button>
                )}
                <LogoMark size={34} className="shrink-0 lg:hidden" />
                <span className="flex items-baseline gap-1.5 lg:hidden">
                  <BrandName className="text-[18px] text-gerbang" />
                  <span className="text-sm font-medium text-ink-soft">
                    · {roleLabel}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <AdminNotificationBell
                  user={user}
                  tagihan={tagihanList}
                  bukti={buktiList}
                  keluhan={keluhanList}
                />
                {isPengurus && (
                  <div className="relative z-50 lg:hidden">
                    <button
                      type="button"
                      onClick={() => setAkunBuka((v) => !v)}
                      aria-haspopup="menu"
                      aria-expanded={akunBuka}
                      aria-label="Menu akun"
                      className="flex h-10 cursor-pointer items-center rounded-lg px-1 transition hover:bg-cream/70 focus-visible:outline-2 focus-visible:outline-kos-600"
                    >
                      <AvatarCewekMelambai size={36} />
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
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setAkunBuka(false);
                                setUbahPwOpen(true);
                              }}
                              className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink transition hover:bg-cream/60"
                            >
                              <LockIcon size={17} className="text-ink-soft" /> Ubah sandi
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
                )}
              </div>
            </div>
          </header>

          <main
            id="konten"
            className={`mx-auto max-w-[1240px] px-4 pt-6 lg:px-8 lg:pb-12 lg:pt-8 print:p-0 ${
              isPengurus ? "pb-32" : "pb-12"
            }`}
          >
            <Outlet />
          </main>
        </div>

        {/* Drawer (layar kecil, hanya superadmin) */}
        {drawer && isSuperadmin && (
          <div
            className="fixed inset-0 z-[70] lg:hidden print:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div
              className="absolute inset-0 bg-gerbang/60 backdrop-blur-sm"
              onClick={() => setDrawer(false)}
            />
            <div className="fixed inset-y-0 left-0 flex h-dvh max-h-dvh w-[284px] flex-col bg-hijau-tua p-4 shadow-2xl motion-safe:animate-[pop-in_.18s_ease-out]">
              <div className="mb-4 flex items-center justify-between">
                {renderMerek()}
                <button
                  type="button"
                  onClick={() => setDrawer(false)}
                  aria-label="Tutup menu"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white/70 hover:bg-white/10"
                >
                  <XIcon size={18} />
                </button>
              </div>
              {renderMenu("Menu utama ponsel")}
              {renderAkun()}
            </div>
          </div>
        )}

        {/* Navigasi bawah pengurus (ponsel) */}
        {isPengurus && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-5 bg-page lg:hidden print:hidden"
            />
            <nav
              aria-label="Menu utama"
              className="fixed inset-x-3 bottom-3 z-40 flex rounded-2xl border border-field-line bg-white p-1.5 shadow-[0_8px_24px_-8px_rgba(27,29,25,0.18)] lg:hidden print:hidden"
            >
              {navBawah.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  onClick={() => setLainnyaBuka(false)}
                  className={({ isActive }) =>
                    `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-kos-600 ${
                      isActive || (n.to === "/dashboard/tagihan" && location.pathname.startsWith("/dashboard/verifikasi"))
                        ? "bg-kos-600 text-white"
                        : "text-ink-soft"
                    }`
                  }
                >
                  <n.icon size={20} />
                  <span className="max-w-full truncate px-1">{n.label}</span>
                  {n.badge > 0 && (
                    <span className="absolute right-[18%] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emas px-1 text-[10px] font-bold text-gerbang ring-2 ring-white">
                      {n.badge}
                    </span>
                  )}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={() => setLainnyaBuka((v) => !v)}
                aria-haspopup="dialog"
                aria-expanded={lainnyaBuka}
                className={`relative flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-kos-600 ${
                  lainnyaAktif || lainnyaBuka ? "bg-kos-600 text-white" : "text-ink-soft"
                }`}
              >
                <LainnyaNavIcon size={20} />
                <span className="max-w-full truncate px-1">Lainnya</span>
              </button>
            </nav>

            {lainnyaBuka && (
              <div
                className="fixed inset-0 z-[70] lg:hidden print:hidden"
                role="dialog"
                aria-modal="true"
                aria-label="Menu lainnya"
              >
                <div
                  className="absolute inset-0 bg-gerbang/50 backdrop-blur-sm"
                  onClick={() => setLainnyaBuka(false)}
                />
                <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl motion-safe:animate-[pop-in_.18s_ease-out]">
                  <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-field-line" />
                  <p className="px-2 pb-2 text-xs font-semibold text-ink-soft">Menu lainnya</p>
                  <div className="grid grid-cols-3 gap-2">
                    {itemLainnya.map((i) => (
                      <Link
                        key={i.to}
                        to={i.to}
                        onClick={() => setLainnyaBuka(false)}
                        aria-current={i.aktif ? "page" : undefined}
                        className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-3.5 text-center text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-kos-600 ${
                          i.aktif ? "bg-kos-600 text-white" : "bg-cream/60 text-ink hover:bg-cream"
                        }`}
                      >
                        <i.icon size={22} />
                        {i.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <UbahPasswordModal
          open={ubahPwOpen}
          onClose={() => setUbahPwOpen(false)}
        />
      </div>
    </ToastProvider>
  );
}