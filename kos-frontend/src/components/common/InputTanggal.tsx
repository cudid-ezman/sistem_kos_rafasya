import type { ChangeEvent } from "react";
import { CalendarIcon } from "../portal/icons";

interface Props {
  id?: string;
  /** Format ISO: YYYY-MM-DD (sama seperti <input type="date">). */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  /** Kelas untuk kotak yang terlihat (border, tinggi, padding, dst.). */
  className?: string;
}

/** YYYY-MM-DD -> DD/MM/YYYY. Tidak memakai Date supaya bebas dari geseran zona waktu. */
export function formatTanggalInput(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/**
 * Input tanggal dengan tampilan selalu HH/BB/TTTT, apa pun bahasa browser atau HP.
 * Di bawahnya tetap ada <input type="date"> asli (transparan), jadi pemilih tanggal
 * bawaan perangkat dan validasi min/max/required tetap bekerja.
 */
export default function InputTanggal({
  id,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  className = "",
}: Props) {
  const teks = formatTanggalInput(value);
  return (
    <div className="relative [&:focus-within>div]:border-kos-600 [&:focus-within>div]:ring-2 [&:focus-within>div]:ring-kos-600/20">
      <div
        className={`flex items-center justify-between gap-2 ${className} ${
          disabled ? "cursor-not-allowed bg-slate-100" : ""
        }`}
        aria-hidden="true"
      >
        <span className={teks ? "" : "text-slate-400"}>{teks || "HH/BB/TTTT"}</span>
        <CalendarIcon size={18} className="shrink-0 text-ink-soft" />
      </div>
      <input
        id={id}
        type="date"
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* sebagian browser menolak showPicker; pemilih tetap terbuka lewat ikon bawaan */
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
}
