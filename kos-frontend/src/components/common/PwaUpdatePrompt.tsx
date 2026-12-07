import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  if (needRefresh) {
    return (
      <div
        role="status"
        className="fixed inset-x-3 bottom-20 z-[80] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-field-line bg-white px-4 py-3 shadow-2xl lg:bottom-5 print:hidden"
      >
        <p className="text-sm font-medium text-ink">Versi baru Kos Raffasya tersedia</p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="cursor-pointer rounded-xl bg-gerbang px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-hijau-tua"
          >
            Muat ulang
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Tutup pemberitahuan"
            className="cursor-pointer rounded-lg px-2 py-1.5 text-xs text-ink-soft hover:bg-slate-100"
          >
            Nanti
          </button>
        </div>
      </div>
    );
  }

  if (installPrompt && !dismissedInstall) {
    return (
      <div
        role="region"
        aria-label="Pasang aplikasi"
        className="fixed inset-x-3 bottom-20 z-[75] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-field-line bg-white px-4 py-3 shadow-xl lg:bottom-5 print:hidden"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">Pasang Kos Raffasya di HP</p>
          <p className="truncate text-xs text-ink-soft">Akses lebih cepat dari layar utama</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="cursor-pointer rounded-xl bg-kos-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-kos-700"
          >
            Pasang
          </button>
          <button
            type="button"
            onClick={() => setDismissedInstall(true)}
            aria-label="Tutup tawaran pasang"
            className="cursor-pointer rounded-lg px-2 py-1.5 text-xs text-ink-soft hover:bg-slate-100"
          >
            Tutup
          </button>
        </div>
      </div>
    );
  }

  return null;
}
