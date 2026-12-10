import { useId } from "react";

// Atur di sini kalau masih perlu geser/zoom lagi
const GESER_KANAN = 1.8; // makin besar makin ke kanan
const ZOOM_KELUAR = 0.92; // makin kecil makin "ketarik" ke tengah (bahu makin aman dari potongan)

/**
 * Avatar penghuni yang melambai, semuanya di dalam lingkaran: karakter agak ke kiri,
 * lengan kanan terangkat dari bahu, lengan bawah dan telapak melambai dari siku.
 * Animasi ada di sini sendiri dan otomatis mati bila perangkat meminta gerak dikurangi.
 */
export default function AvatarMelambai({ size = 52, className = "" }: { size?: number; className?: string }) {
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
        <style>{`
          @keyframes lambai-dalam {
            0%, 52%, 100% { transform: rotate(0deg); }
            8% { transform: rotate(7deg); }
            18% { transform: rotate(-9deg); }
            28% { transform: rotate(7deg); }
            38% { transform: rotate(-8deg); }
            46% { transform: rotate(5deg); }
          }
          @media (prefers-reduced-motion: no-preference) {
            .tangan-lambai-dalam {
              transform-origin: 27.2px 35px;
              animation: lambai-dalam 2.6s ease-in-out infinite;
            }
          }
        `}</style>
      </defs>
      <g clipPath={`url(#${id}-bulat)`}>
        <rect width="40" height="40" fill="#dbf1e2" />

        {/* seluruh karakter + lengan dibungkus satu grup, lalu digeser kanan & di-zoom out
            dari titik tengah lingkaran (20,20) supaya bahu kiri nggak kepotong */}
        <g
          transform={`translate(${20 + GESER_KANAN} 20) scale(${ZOOM_KELUAR}) translate(-20 -20)`}
        >
          {/* karakter, digeser ke kiri supaya ada ruang untuk lengan */}
          <g transform="translate(-6.6 3.4) scale(.9)">
            <path d="M5 40c0-8.6 6.4-12 15-12s15 3.4 15 12Z" fill="#1f8a43" />
            <path d="M16.2 28.4c.9 2.2 2.1 3.2 3.8 3.2s2.9-1 3.8-3.2c-1.1-.4-2.4-.6-3.8-.6s-2.7.2-3.8.6Z" fill="#155a2d" />
            <rect x="17.4" y="22.6" width="5.2" height="6.6" rx="2.2" fill="#d99a73" />
            <circle cx="12.9" cy="18.2" r="1.6" fill="#e8ad84" />
            <circle cx="27.1" cy="18.2" r="1.6" fill="#e8ad84" />
            <ellipse cx="20" cy="17.2" rx="7.2" ry="8.2" fill="#f0b98f" />
            <path
              d="M12.5 16.2c-.9-6.2 3.2-9.2 8-9.2 4.9 0 8.4 2.9 7.1 9.2-.8-2.6-2.8-4-5.4-4.1-1.1 0-2.1.3-3.2.3-2.6 0-5.4.5-6.5 3.8Z"
              fill="#1b1d19"
            />
            <circle cx="17.2" cy="18.3" r="0.95" fill="#1b1d19" />
            <circle cx="22.8" cy="18.3" r="0.95" fill="#1b1d19" />
            <path d="M17.7 21.9q2.3 1.7 4.6 0" fill="none" stroke="#8a4b2d" strokeWidth="0.9" strokeLinecap="round" />
          </g>

          {/* lengan atas dari bahu ke siku */}
          <path d="M20.5 40 Q24.5 36.8 27.2 35" fill="none" stroke="#1f8a43" strokeWidth="7.4" strokeLinecap="round" />

          {/* lengan bawah dan telapak, berputar di siku */}
          <g className="tangan-lambai-dalam">
            <path d="M27.2 35 L27.7 30" stroke="#1f8a43" strokeWidth="6.6" strokeLinecap="round" />
            <path d="M27.6 31 L28.2 23.5" stroke="#f0b98f" strokeWidth="4" strokeLinecap="round" />
            <g transform="translate(-2.8 0)" fill="#f0b98f" stroke="#d99a73" strokeWidth="0.3" strokeLinejoin="round">
              <rect x="28.6" y="11.8" width="1.6" height="6.2" rx=".8" transform="rotate(-14 29.4 18)" />
              <rect x="30.4" y="10.6" width="1.6" height="7.4" rx=".8" transform="rotate(-4 31.2 18)" />
              <rect x="32.2" y="10.9" width="1.6" height="7.2" rx=".8" transform="rotate(5 33 18)" />
              <rect x="33.9" y="12.6" width="1.5" height="5.8" rx=".75" transform="rotate(14 34.6 18)" />
              <rect x="28.4" y="16.6" width="7.2" height="7" rx="3.2" />
              <rect x="26.3" y="17.6" width="1.9" height="4.8" rx=".95" transform="rotate(-38 27.2 20)" />
            </g>
          </g>
        </g>
      </g>
      <circle cx="20" cy="20" r="19.3" fill="none" stroke="#f3ecd8" strokeOpacity=".75" strokeWidth="1.4" />
    </svg>
  );
}