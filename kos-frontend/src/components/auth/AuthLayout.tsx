import LinkWhatsAppPengurus from '../common/LinkWhatsAppPengurus';
import type { ReactNode } from 'react';
import { BrandLockup } from '../brand/BrandLogo';
import KosIllustration from './KosIllustration';

interface AuthLayoutProps {
  children: ReactNode;
  /** Lebar kartu form. Halaman daftar sedikit lebih lebar. */
  wide?: boolean;
  /** Tampilkan teks "Butuh bantuan?" di footer */
  showHelp?: boolean;
}

export default function AuthLayout({ children, wide = false, showHelp = true }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-page lg:flex-row">
      {/* Header ponsel: logo + ilustrasi kos */}
      <header className="overflow-hidden bg-hijau-tua px-6 pt-8 lg:hidden">
        <BrandLockup tone="onDark" className="justify-center" />
        <KosIllustration className="mx-auto mt-6 block w-full max-w-sm" />
      </header>

      {/* Panel kiri (desktop) */}
      <aside
        className="relative hidden overflow-hidden bg-hijau-tua text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[55%] lg:flex-col"
      >
        <span className="absolute bottom-4 left-3 top-8 w-[3px] rounded-full bg-kos-500" aria-hidden="true" />

        <div className="px-14 pt-10">
          <BrandLockup tone="onDark" />
        </div>

        <div className="mt-10 px-14">
          <h1 className="text-4xl font-extrabold leading-[1.15] tracking-tight">
            Sistem Manajemen &amp;
            <br />
            Administrasi Kos
          </h1>
          <p className="mt-5 max-w-sm text-[15px] text-white/80">
            Pantau kamar, penghuni, dan tagihan dalam satu tempat.
          </p>
        </div>

        <div className="flex min-h-0 flex-1 items-end px-10 pt-8">
          <KosIllustration className="h-full w-full" />
        </div>
      </aside>

      {/* Panel kanan (form) */}
      <main className="relative -mt-3 flex flex-1 flex-col items-center rounded-t-3xl bg-page px-4 py-8 lg:mt-0 lg:min-h-screen lg:rounded-none lg:py-6">
        <div className="flex w-full flex-1 items-center justify-center">
          <div
  className={`w-full rounded-2xl border border-field-line bg-white/70 backdrop-blur-md p-6 sm:p-8 shadow-[0_8px_32px_-8px_rgba(18,21,18,0.12)] ${
    wide ? 'max-w-[520px]' : 'max-w-[460px]'
  }`}
>
            {children}
          </div>
        </div>

        <footer className="mt-6 text-center text-xs text-ink-soft">
          {showHelp && (
            <p className="mb-1">
              Butuh bantuan?{' '}
              <LinkWhatsAppPengurus pesan="Halo Pengurus Kos Putra Raffasya, saya butuh bantuan untuk masuk ke sistem kos." />
            </p>
          )}
          <p>© 2026 Kost Putra Raffasya</p>
        </footer>
      </main>
    </div>
  );
}