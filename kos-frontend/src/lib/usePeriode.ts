import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keISO, parseTanggal } from './format';
import { awalHari, MODE_VALID, periodeMemuatHariIni, type ModePeriode } from './periode';

/** Filter periode yang tersimpan di URL (?mode=minggu&tgl=2026-11-18; tanpa parameter = bulan ini) agar tetap ada saat refresh / pindah halaman. */
export function usePeriode() {
  const [params, setParams] = useSearchParams();
  const modeParam = params.get('mode');
  const tglParam = params.get('tgl');

  // Bawaan "Bulanan": angka satu bulan lebih mudah dibaca daripada akumulasi semua waktu.
  const mode: ModePeriode = MODE_VALID.includes(modeParam as ModePeriode) ? (modeParam as ModePeriode) : 'bulan';

  const anchor = useMemo(
    () => (tglParam && /^\d{4}-\d{2}-\d{2}$/.test(tglParam) ? parseTanggal(tglParam) : awalHari(new Date())),
    [tglParam]
  );

  const ubah = useCallback(
    (modeBaru: ModePeriode, anchorBaru: Date) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const bulanIni = modeBaru === 'bulan' && periodeMemuatHariIni('bulan', anchorBaru);
          if (bulanIni) {
            // Bulan berjalan = keadaan bawaan, tidak perlu ikut di URL.
            next.delete('mode');
            next.delete('tgl');
          } else if (modeBaru === 'semua') {
            next.set('mode', 'semua');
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

  const query =
    mode === 'semua'
      ? '?mode=semua'
      : mode === 'bulan' && !modeParam && !tglParam
        ? ''
        : `?mode=${mode}&tgl=${keISO(anchor)}`;

  return { mode, anchor, ubah, query };
}
