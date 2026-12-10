import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import api from "../services/api";
import type { LoginResponse, UserProfile } from "../types/auth";
import AuthLayout from "../components/auth/AuthLayout";
import Alert from "../components/auth/Alert";
import Field from "../components/auth/Field";
import SubmitButton from "../components/auth/SubmitButton";
import {
  ArrowRightIcon,
  LockIcon,
  MailIcon,
  InfoIcon,
} from "../components/auth/icons";

interface LoginProps {
  onLoginSuccess: (user: UserProfile) => void;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ title: string; message: string } | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const loginRes = await api.post<LoginResponse>("/login/", {
        username: identifier.trim(),
        password,
      });

      const profileRes = await api.get<UserProfile>("/me/", {
        headers: { Authorization: `Bearer ${loginRes.data.access}` },
      });

      localStorage.setItem("access_token", loginRes.data.access);
      localStorage.setItem("refresh_token", loginRes.data.refresh);
      onLoginSuccess(profileRes.data);
    } catch (err) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      if (axios.isAxiosError(err) && (err.response?.status === 401 || err.response?.status === 400)) {
        setError({
          title: "Gagal Masuk",
          message: "Nomor WhatsApp, username, atau kata sandi salah.",
        });
      } else {
        setError({
          title: "Gagal Masuk",
          message: "Tidak dapat terhubung. Periksa koneksi internetmu lalu coba lagi.",
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout showHelp={false}>
      <h2 className="text-2xl font-bold tracking-tight text-kos-950">
        Masuk ke Sistem
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Silakan masukkan nomor WhatsApp atau username beserta kata sandi Anda.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        {error && (
          <Alert
            variant="error"
            title={error.title}
            onClose={() => setError(null)}
          >
            {error.message}
          </Alert>
        )}

        <Field
          label="Nomor WhatsApp / Username"
          icon={<MailIcon />}
          value={identifier}
          onChange={setIdentifier}
          placeholder="Contoh: 081234567890"
          autoComplete="username"
          disabled={isLoading}
        />

        <div>
          <Field
            label="Kata sandi"
            type="password"
            icon={<LockIcon />}
            value={password}
            onChange={setPassword}
            placeholder="Masukkan kata sandi"
            autoComplete="current-password"
            invalid={!!error}
            disabled={isLoading}
          />
          <div className="mt-3 text-right">
            <Link
              to="/lupa-kata-sandi"
              className="text-[13px] font-semibold text-kos-600 hover:text-kos-700 hover:underline"
            >
              Lupa kata sandi?
            </Link>
          </div>
        </div>

        <SubmitButton
          loading={isLoading}
          tone={error ? "dark" : "primary"}
          loadingText="Memverifikasi..."
          disabled={!identifier.trim() || !password}
          icon={<ArrowRightIcon size={16} />}
        >
          {error ? "Coba Lagi" : "Masuk"}
        </SubmitButton>
      </form>

      <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-field-line bg-cream/50 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-soft">
        <InfoIcon size={16} className="mt-0.5 shrink-0" />
        <span>
          Akun dibuat oleh pengelola kos. Gunakan nomor WhatsApp &amp; kata sandi awal yang diberikan.
        </span>
      </div>

      <p className="mt-4 text-center text-sm text-ink-soft">
        Belum jadi penghuni?{" "}
        <Link to="/profil-kos" className="font-semibold text-kos-700 hover:underline">
          Lihat foto dan lokasi kos
        </Link>
      </p>
    </AuthLayout>
  );
}
