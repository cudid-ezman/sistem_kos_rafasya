import { lazy, Suspense, useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "./services/api";
import type { UserProfile } from "./types/auth";

// Komponen
import Login from "./pages/Login";
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
import DashboardLayout from "./layouts/DashboardLayout";
import PenghuniLayout from "./layouts/PenghuniLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import PwaUpdatePrompt from "./components/common/PwaUpdatePrompt";
const BerandaPenghuni = lazy(() => import("./pages/penghuni/BerandaPenghuni"));
const TagihanSaya = lazy(() => import("./pages/penghuni/TagihanSaya"));
const RincianTagihan = lazy(() => import("./pages/penghuni/RincianTagihan"));
const UploadBukti = lazy(() => import("./pages/penghuni/UploadBukti"));
const PusatInformasi = lazy(() => import("./pages/penghuni/PusatInformasi"));
const DetailInformasi = lazy(() => import("./pages/penghuni/DetailInformasi"));
const KeluhanSaya = lazy(() => import("./pages/penghuni/KeluhanSaya"));
const BuatKeluhan = lazy(() => import("./pages/penghuni/BuatKeluhan"));
const DetailKeluhan = lazy(() => import("./pages/penghuni/DetailKeluhan"));
const VerifikasiPembayaran = lazy(() => import("./pages/pengurus/VerifikasiPembayaran"));
const DataKamar = lazy(() => import("./pages/pengurus/DataKamar"));
const DataPenghuni = lazy(() => import("./pages/pengurus/DataPenghuni"));
const DataTagihan = lazy(() => import("./pages/pengurus/DataTagihan"));
const DaftarKeluhan = lazy(() => import("./pages/pengurus/DaftarKeluhan"));
const KelolaInformasi = lazy(() => import("./pages/pengurus/KelolaInformasi"));
const PengaturanTemplateWA = lazy(() => import("./pages/pengurus/PengaturanTemplateWA"));
const Beranda = lazy(() => import("./pages/Beranda"));
const ProfilKos = lazy(() => import("./pages/ProfilKos"));
const LaporanKeuangan = lazy(() => import("./pages/pemilik/LaporanKeuangan"));
const KeluhanPemilik = lazy(() => import("./pages/pemilik/KeluhanPemilik"));
const KelolaAkun = lazy(() => import("./pages/pemilik/KelolaAkun"));

// Halaman Profil Kos tampil sekali per sesi, sebelum pengguna masuk ke data apa pun.
const KUNCI_PROFIL = "kos:profil-dilihat";
const profilSudahDilihat = () => {
  try {
    return sessionStorage.getItem(KUNCI_PROFIL) === "1";
  } catch {
    return true; // penyimpanan diblokir: jangan paksa pengguna melihat halaman ini berulang
  }
};

function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profilDilihat, setProfilDilihat] = useState(profilSudahDilihat);
  const location = useLocation();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setIsCheckingAuth(false);
        return;
      }
      try {
        const res = await api.get<UserProfile>("/me/");
        setUser({ ...res.data, role: (res.data.role || "").toLowerCase() as UserProfile["role"] });
      } catch {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
      } finally {
        setIsCheckingAuth(false);
      }
    };
    verifySession();
  }, []);

  const handleLoginSuccess = (userData: UserProfile) => {
    const normalized = { ...userData, role: (userData.role || "").toLowerCase() as UserProfile["role"] };
    setUser(normalized);
    // Setiap login baru dimulai dari halaman Profil Kos
    try {
      sessionStorage.removeItem(KUNCI_PROFIL);
    } catch {
      /* abaikan */
    }
    setProfilDilihat(false);
    navigate("/selamat-datang", { replace: true });
  };

  const tandaiProfilDilihat = () => {
    try {
      sessionStorage.setItem(KUNCI_PROFIL, "1");
    } catch {
      /* abaikan */
    }
    setProfilDilihat(true);
  };

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    try {
      sessionStorage.removeItem(KUNCI_PROFIL);
    } catch {
      /* abaikan */
    }
    setProfilDilihat(false);
    setUser(null);
    navigate("/");
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-page text-ink-soft">
        Memuat sistem...
      </div>
    );
  }

  // Sesi yang dipulihkan (sudah login, buka ulang aplikasi) juga melewati Profil Kos dulu.
  // Alamat tujuan disimpan agar tautan langsung (mis. dari WhatsApp) tetap sampai ke halamannya.
  if (user && !profilDilihat && location.pathname.startsWith("/dashboard")) {
    return (
      <Navigate
        to="/selamat-datang"
        replace
        state={{ dari: location.pathname + location.search }}
      />
    );
  }

  return (
    <>
      <PwaUpdatePrompt />
      <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-sm text-ink-soft">Memuat halaman...</div>}>
      <Routes>
      {/* Route Publik */}
      <Route
        path="/"
        element={
          user ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Login onLoginSuccess={handleLoginSuccess} />
          )
        }
      />

      <Route
        path="/selamat-datang"
        element={
          user ? (
            <ProfilKos user={user} onLanjut={tandaiProfilDilihat} />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Versi publik: bisa dibuka calon penghuni tanpa akun */}
      <Route
        path="/profil-kos"
        element={<ProfilKos user={user} onLanjut={user ? tandaiProfilDilihat : undefined} />}
      />

      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/daftar" element={<Navigate to="/" replace />} />
      <Route
        path="/lupa-kata-sandi"
        element={
          user ? <Navigate to="/dashboard" replace /> : <ForgotPassword />
        }
      />
      <Route
        path="/atur-ulang-kata-sandi"
        element={<ResetPassword />}
      />
      <Route
        path="/atur-ulang-kata-sandi/*"
        element={<ResetPassword />}
      />

      {/* Portal Penghuni (layout & halaman khusus penghuni) */}
      <Route
        element={
          <ProtectedRoute user={user} allowedRoles={["penghuni", "Penghuni"]} />
        }
      >
        <Route
          element={<PenghuniLayout user={user!} onLogout={handleLogout} />}
        >
          <Route path="/dashboard/beranda" element={<BerandaPenghuni />} />
          <Route path="/dashboard/tagihan-saya" element={<TagihanSaya />} />
          <Route
            path="/dashboard/tagihan-saya/:id"
            element={<RincianTagihan />}
          />
          <Route
            path="/dashboard/tagihan-saya/:id/upload"
            element={<UploadBukti />}
          />
          <Route path="/dashboard/informasi" element={<PusatInformasi />} />
          <Route
            path="/dashboard/informasi/:slug"
            element={<DetailInformasi />}
          />
          <Route path="/dashboard/keluhan-saya" element={<KeluhanSaya />} />
          <Route
            path="/dashboard/keluhan-saya/baru"
            element={<BuatKeluhan />}
          />
          <Route
            path="/dashboard/keluhan-saya/:id"
            element={<DetailKeluhan />}
          />
        </Route>
      </Route>

      {/* Rute /dashboard berdasarkan role */}
      <Route
        path="/dashboard"
        element={
          !user ? (
            <Navigate to="/" replace />
          ) : (user.role || "").toLowerCase() === "penghuni" ? (
            <Navigate to="/dashboard/beranda" replace />
          ) : (
            <DashboardLayout user={user} onLogout={handleLogout} />
          )
        }
      >
        <Route index element={user ? <Beranda user={user} /> : null} />
      </Route>

      {/* Rute Khusus Pengurus */}
      <Route
        element={<ProtectedRoute user={user} allowedRoles={["pengurus"]} />}
      >
        <Route
          element={<DashboardLayout user={user!} onLogout={handleLogout} />}
        >
          <Route path="/dashboard/kamar" element={<DataKamar />} />
          <Route path="/dashboard/penghuni" element={<DataPenghuni />} />
          <Route
            path="/dashboard/verifikasi"
            element={<VerifikasiPembayaran />}
          />
          <Route path="/dashboard/tagihan" element={<DataTagihan />} />
          <Route path="/dashboard/keluhan" element={<DaftarKeluhan />} />
          <Route
            path="/dashboard/informasi-kelola"
            element={<KelolaInformasi />}
          />
          <Route
            path="/dashboard/pengaturan"
            element={<PengaturanTemplateWA />}
          />
        </Route>
      </Route>

      {/* Rute Khusus Pemilik */}
      <Route
        element={<ProtectedRoute user={user} allowedRoles={["pemilik"]} />}
      >
        <Route
          element={<DashboardLayout user={user!} onLogout={handleLogout} />}
        >
          <Route path="/dashboard/laporan" element={<LaporanKeuangan />} />
          <Route path="/dashboard/keluhan-pemilik" element={<KeluhanPemilik />} />
        </Route>
      </Route>
      <Route
        element={<ProtectedRoute user={user} allowedRoles={["pemilik", "superadmin"]} />}
      >
        <Route
          element={<DashboardLayout user={user!} onLogout={handleLogout} />}
        >
          <Route path="/dashboard/kelola-akun" element={<KelolaAkun />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </>
  );
}

export default App;
