import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keISO, parseTanggal } from './format';
import { awalHari, MODE_VALID, type ModePeriode } from './periode';

/** Filter periode yang tersimpan di URL (?mode=minggu&tgl=2026-11-18; tanpa parameter = semua) agar tetap ada saat refresh / pindah halaman. */
export function usePeriode() {
  const [params, setParams] = useSearchParams();
  const modeParam = params.get('mode');
  const tglParam = params.get('tgl');

  // Bawaan "Semua": pemilik melihat gambaran keseluruhan dulu, baru menyaring per minggu/bulan/tahun.
  const mode: ModePeriode = MODE_VALID.includes(modeParam as ModePeriode) ? (modeParam as ModePeriode) : 'semua';

  const anchor = useMemo(
    () => (tglParam && /^\d{4}-\d{2}-\d{2}$/.test(tglParam) ? parseTanggal(tglParam) : awalHari(new Date())),
    [tglParam]
  );

  const ubah = useCallback(
    (modeBaru: ModePeriode, anchorBaru: Date) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (modeBaru === 'semua') {
            // "Semua" = keadaan bawaan, tidak perlu ikut di URL.
            next.delete('mode');
            next.delete('tgl');
          } else {
            next.set('mode', modeBaru);
            next.set('tgl', keISO(anchorBaru));
          }
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const query = mode === 'semua' ? '' : `?mode=${mode}&tgl=${keISO(anchor)}`;

  return { mode, anchor, ubah, query };
}
