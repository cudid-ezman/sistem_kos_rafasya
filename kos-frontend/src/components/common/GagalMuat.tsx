import { btnPrimary } from '../portal/buttons';
import { WarningIcon } from '../portal/icons';

/** Kartu galat dengan tombol "Coba lagi", dipakai saat data halaman gagal dimuat. */
export default function GagalMuat({ judul, onCoba }: { judul: string; onCoba: () => void }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-field-line bg-field p-8 text-center" role="alert">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <WarningIcon size={26} />
      </div>
      <h2 className="text-lg font-bold text-ink">{judul}</h2>
      <p className="mt-1.5 text-sm text-ink-soft">Periksa koneksimu atau pastikan server menyala, lalu coba lagi.</p>
      <button type="button" onClick={onCoba} className={`${btnPrimary} mt-5`}>
        Coba lagi
      </button>
    </div>
  );
}
