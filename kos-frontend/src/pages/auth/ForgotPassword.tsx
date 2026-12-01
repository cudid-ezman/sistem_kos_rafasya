import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthLayout from '../../components/auth/AuthLayout';
import Alert from '../../components/auth/Alert';
import Field from '../../components/auth/Field';
import SubmitButton from '../../components/auth/SubmitButton';
import { ArrowLeftIcon, SendIcon } from '../../components/auth/icons';
import { requestPasswordReset } from '../../services/authService';
import LinkWhatsAppPengurus from '../../components/common/LinkWhatsAppPengurus';

type Status = { kind: 'idle' } | { kind: 'error'; message: string };

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [noWa, setNoWa] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const waBersih = noWa.trim();
    setStatus({ kind: 'idle' });
    setIsLoading(true);
    try {
      await requestPasswordReset(waBersih);
      navigate('/atur-ulang-kata-sandi', {
        state: { noWa: waBersih, baruTerkirim: true },
      });
    } catch (err) {
      const hasResp = axios.isAxiosError(err) && !!err.response;
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setStatus({
        kind: 'error',
        message: hasResp
          ? (detail || 'Nomor WhatsApp tidak terdaftar')
          : 'Tidak dapat terhubung ke server. Pastikan backend menyala.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const hasError = status.kind === 'error';

  return (
    <AuthLayout showHelp={false}>
      <h2 className="text-2xl font-bold tracking-tight text-kos-950">Lupa Kata Sandi</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Masukkan nomor WhatsApp yang terdaftar pada akun Kost Raffasya Anda. Kami akan mengirimkan{' '}
        <span className="font-semibold text-ink">kode OTP 6 digit</span> ke WhatsApp Anda untuk mengatur ulang kata sandi.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        {hasError && (
          <Alert variant="error" onClose={() => setStatus({ kind: 'idle' })}>
            {status.message}
          </Alert>
        )}

        <Field
          label="Nomor WhatsApp Terdaftar"
          icon={<svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>}
          required
          type="text"
          inputMode="numeric"
          value={noWa}
          onChange={setNoWa}
          placeholder="081234567890"
          autoComplete="tel"
          invalid={hasError}
          hint={
            hasError && status.message === 'Nomor WhatsApp tidak terdaftar'
              ? 'Nomor WhatsApp tidak ditemukan dalam sistem Kost Putra Raffasya.'
              : 'Pastikan nomor WhatsApp aktif dan sesuai dengan yang didaftarkan pengurus kos.'
          }
          disabled={isLoading}
        />

        <SubmitButton
          loading={isLoading}
          loadingText="Mengirim Kode OTP ke WA..."
          disabled={!noWa.trim()}
          icon={<SendIcon size={16} />}
        >
          Kirim Kode OTP via WhatsApp
        </SubmitButton>
      </form>

      <div className="mt-5 text-center">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-kos-600 hover:text-kos-700 hover:underline"
        >
          <ArrowLeftIcon size={14} /> Kembali ke Masuk
        </Link>
      </div>
      <p className="mt-5 border-t border-slate-200 pt-5 text-center text-xs text-ink-soft">
        Butuh bantuan?{' '}
        <LinkWhatsAppPengurus pesan="Halo Pengurus Kos Putra Raffasya, saya lupa kata sandi akun dan membutuhkan bantuan." />
      </p>
    </AuthLayout>
  );
}
