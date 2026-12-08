import { useId } from "react";

/** Avatar ilustrasi cowok muda untuk penghuni kos putra. SVG sebaris, tanpa file gambar. */
export default function AvatarCowok({ size = 36, className = "" }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={`shrink-0 rounded-full ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`${id}-bulat`}>
          <circle cx="20" cy="20" r="20" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-bulat)`}>
        <rect width="40" height="40" fill="#dbf1e2" />
        {/* bahu dan kaus */}
        <path d="M5 40c0-8.6 6.4-12 15-12s15 3.4 15 12Z" fill="#1f8a43" />
        <path d="M16.2 28.4c.9 2.2 2.1 3.2 3.8 3.2s2.9-1 3.8-3.2c-1.1-.4-2.4-.6-3.8-.6s-2.7.2-3.8.6Z" fill="#155a2d" />
        {/* leher */}
        <rect x="17.4" y="22.6" width="5.2" height="6.6" rx="2.2" fill="#d99a73" />
        {/* telinga dan kepala */}
        <circle cx="12.9" cy="18.2" r="1.6" fill="#e8ad84" />
        <circle cx="27.1" cy="18.2" r="1.6" fill="#e8ad84" />
        <ellipse cx="20" cy="17.2" rx="7.2" ry="8.2" fill="#f0b98f" />
        {/* rambut pendek */}
        <path
          d="M12.5 16.2c-.9-6.2 3.2-9.2 8-9.2 4.9 0 8.4 2.9 7.1 9.2-.8-2.6-2.8-4-5.4-4.1-1.1 0-2.1.3-3.2.3-2.6 0-5.4.5-6.5 3.8Z"
          fill="#1b1d19"
        />
        {/* wajah */}
        <circle cx="17.2" cy="18.3" r="0.95" fill="#1b1d19" />
        <circle cx="22.8" cy="18.3" r="0.95" fill="#1b1d19" />
        <path d="M17.7 21.9q2.3 1.7 4.6 0" fill="none" stroke="#8a4b2d" strokeWidth="0.9" strokeLinecap="round" />
      </g>
    </svg>
  );
}
