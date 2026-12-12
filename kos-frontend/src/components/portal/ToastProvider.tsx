import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastApi, type ToastAksi } from './toastContext';
import { CheckCircleIcon, WarningIcon, XIcon } from './icons';

interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  message: string;
  aksi?: ToastAksi;
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const itemsRef = useRef<ToastItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((cur) => cur.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const aktif = timers.current;
    return () => aktif.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const push = useCallback(
    (kind: ToastItem['kind'], message: string, aksi?: ToastAksi) => {
      const durasi = aksi ? 9000 : 4500;
      // Pesan yang sama tidak ditumpuk: toast yang sudah tampil dipakai ulang dan timernya diulang.
      const ada = itemsRef.current.find((t) => t.kind === kind && t.message === message);
      const id = ada ? ada.id : nextId.current++;
      if (ada) {
        window.clearTimeout(timers.current.get(id));
        setItems((cur) => cur.map((t) => (t.id === id ? { ...t, aksi } : t)));
      } else {
        const item = { id, kind, message, aksi };
        itemsRef.current = [...itemsRef.current, item];
        setItems((cur) => [...cur, item]);
      }
      timers.current.set(id, window.setTimeout(() => dismiss(id), durasi));
    },
    [dismiss]
  );

  const api = useMemo<ToastApi>(
    () => ({ success: (m) => push('success', m), error: (m, a) => push('error', m, a) }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-24 z-[60] flex flex-col items-center gap-2 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:items-end"
        aria-live="polite"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-field px-4 py-3 text-sm motion-safe:animate-[toast-in_.25s_ease-out] ${
              t.kind === 'error' ? 'border-rose-200' : 'border-emerald-200'
            }`}
          >
            <span className={`mt-0.5 shrink-0 ${t.kind === 'error' ? 'text-rose-600' : 'text-emerald-600'}`}>
              {t.kind === 'error' ? <WarningIcon size={18} /> : <CheckCircleIcon size={18} />}
            </span>
            <p className="flex-1 leading-snug text-ink">{t.message}</p>
            {t.aksi && (
              <button
                type="button"
                onClick={() => {
                  const aksi = t.aksi;
                  dismiss(t.id);
                  aksi?.onClick();
                }}
                className="shrink-0 cursor-pointer text-xs font-bold text-kos-700 hover:underline"
              >
                {t.aksi.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Tutup"
              className="shrink-0 cursor-pointer text-slate-400 hover:text-slate-600"
            >
              <XIcon size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
