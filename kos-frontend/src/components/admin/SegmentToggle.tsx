interface Opsi<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface Props<T extends string> {
  opsi: Opsi<T>[];
  value: T;
  onChange: (key: T) => void;
  ariaLabel: string;
}

/** Toggle dua/tiga pilihan selebar layar di ponsel. Dipakai untuk berpindah tampilan dalam satu menu. */
export default function SegmentToggle<T extends string>({ opsi, value, onChange, ariaLabel }: Props<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="mb-5 flex w-full gap-1 rounded-xl border border-field-line bg-white p-1 sm:inline-flex sm:w-auto"
    >
      {opsi.map((o) => {
        const aktif = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="tab"
            aria-selected={aktif}
            onClick={() => onChange(o.key)}
            className={`inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 sm:flex-none ${
              aktif ? "bg-kos-600 text-white" : "text-ink-soft hover:bg-cream/60 hover:text-ink"
            }`}
          >
            {o.label}
            {o.count !== undefined && o.count > 0 && (
              <span
                className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                  aktif ? "bg-emas text-gerbang" : "bg-field-line text-ink-soft"
                }`}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
