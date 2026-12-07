interface MarkProps {
  size?: number;
  className?: string;
  /** Pakai hijau yang lebih terang agar terbaca di latar gelap (sidebar, panel login). */
  onDark?: boolean;
}

/**
 * Logo Kost Raffasya: huruf R yang membentuk atap rumah, dengan lengkung emas di bawahnya.
 * Dibuat ulang sebagai SVG dari logo resmi (tanpa latar), jadi tajam di ukuran berapa pun.
 */
export function LogoMark({ size = 48, className = '', onDark = false }: MarkProps) {
  const hijau = onDark ? '#46c46c' : '#2a9d4f';
  const hijauTitik = onDark ? '#5fd584' : '#25a653';
  return (
    <svg
      width={(size * 690) / 770}
      height={size}
      viewBox="40 40 690 770"
      aria-hidden="true"
      className={className}
    >
      <path
        fill={hijau}
        fillRule="evenodd"
        d="M55 785 L55 335 Q55 265 108 238 L328 88 Q378 56 428 88 L648 236 Q714 290 712 392 Q710 495 642 538 Q600 558 546 558 L706 792 Q383 530 55 785 Z M205 660 L205 372 L370 236 Q378 230 386 236 L548 365 Q568 385 560 405 Q554 420 536 420 L386 420 L386 665 Q300 690 205 660 Z"
      />
      <path
        fill={hijauTitik}
        d="M552 78 Q552 57 574 57 L664 57 Q686 57 686 78 L686 222 L560 132 Q552 126 552 112 Z"
      />
      <path fill="#efca45" d="M55 788 Q383 528 712 796 Q383 688 55 800 Z" />
    </svg>
  );
}

interface LockupProps {
  /** onDark: untuk latar gelap. onLight: untuk latar terang. */
  tone?: 'onDark' | 'onLight';
  className?: string;
}

/** Lockup horizontal: logo + "KOST" hijau + "RAFFASYA" tebal, mengikuti susunan logo resmi. */
export function BrandLockup({ tone = 'onLight', className = '' }: LockupProps) {
  const onDark = tone === 'onDark';
  return (
    <div className={`flex items-center gap-3.5 ${className}`}>
      <LogoMark size={52} onDark={onDark} />
      <div className="flex flex-col leading-none">
        <span
          className={`font-brand text-[13px] font-extrabold tracking-[0.32em] ${
            onDark ? 'text-kos-400' : 'text-kos-500'
          }`}
        >
          KOST
        </span>
        <span
          className={`mt-1 font-brand text-[30px] font-black tracking-tight ${
            onDark ? 'text-white' : 'text-gerbang'
          }`}
        >
          RAFFASYA
        </span>
      </div>
    </div>
  );
}

/** Nama merek untuk header/sidebar: "Raffasya" dengan huruf R hijau (emas di latar gelap). */
export function BrandName({ className = '', accent = 'text-kos-500' }: { className?: string; accent?: string }) {
  return (
    <span className={`font-brand font-extrabold tracking-tight ${className}`}>
      <span className={accent}>R</span>affasya
    </span>
  );
}
