import { useId } from "react";

// Atur di sini kalau masih perlu geser/zoom lagi
const GESER_KANAN = 1.8; // makin besar makin ke kanan
const ZOOM_KELUAR = 0.92; // makin kecil makin "ketarik" ke tengah

/**
 * Avatar cewek berjilbab yang melambai, gayanya sama dengan AvatarMelambai:
 * karakter agak ke kiri, lengan kanan terangkat dan telapak melambai dari siku.
 * Animasi mati otomatis bila perangkat meminta gerak dikurangi.
 */
export default function AvatarCewekMelambai({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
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
          @keyframes lambai-cewek {
            0%, 52%, 100% { transform: rotate(0deg); }
            8% { transform: rotate(7deg); }
            18% { transform: rotate(-9deg); }
            28% { transform: rotate(7deg); }
            38% { transform: rotate(-8deg); }
            46% { transform: rotate(5deg); }
          }
          @media (prefers-reduced-motion: no-preference) {
            .tangan-lambai-cewek {
              transform-origin: 27.2px 35px;
              animation: lambai-cewek 2.6s ease-in-out infinite;
            }
          }
        `}</style>
      </defs>
      <g clipPath={`url(#${id}-bulat)`}>
        <rect width="40" height="40" fill="#dbf1e2" />

        <g transform={`translate(${20 + GESER_KANAN} 20) scale(${ZOOM_KELUAR}) translate(-20 -20)`}>
          {/* karakter, digeser ke kiri supaya ada ruang untuk lengan */}
          <g transform="translate(-6.6 3.4) scale(.9)">
            {/* baju */}
            <path d="M5 40c0-8.6 6.4-12 15-12s15 3.4 15 12Z" fill="#1f8a43" />
            {/* jilbab: kain yang jatuh sampai bahu */}
            <path
              d="M9.6 19.5C9.2 11 13.6 5.4 20 5.4s10.8 5.6 10.4 14.1c-.2 4.4 1.8 7 4 9.4-3.2 2.4-7.6 3.6-14.4 3.6S8.8 31.3 5.6 28.9c2.2-2.4 4.2-5 4-9.4Z"
              fill="#f2cf5e"
            />
            {/* bayangan lipatan kain di bawah dagu */}
            <path
              d="M10.2 27.6c2.6 2.4 6 3.6 9.8 3.6s7.2-1.2 9.8-3.6c.9 1 1.8 1.9 2.7 2.7-3.2 2.2-7.4 3.2-12.5 3.2S10.7 32.5 7.5 30.3c.9-.8 1.8-1.7 2.7-2.7Z"
              fill="#d9ab36"
              opacity=".75"
            />
            {/* wajah */}
            <ellipse cx="20" cy="18.6" rx="5.9" ry="6.9" fill="#f0b98f" />
            {/* bingkai jilbab di dahi dan pipi */}
            <path
              d="M12.7 19c-.5-6.4 2.8-10.4 7.3-10.4s7.8 4 7.3 10.4c-.3-2.4-.9-3.9-1.6-4.8-1.4-1.5-3.2-2.3-5.7-2.3s-4.3.8-5.7 2.3c-.7.9-1.3 2.4-1.6 4.8Z"
              fill="#f2cf5e"
            />
            <path
              d="M14.3 14.2c1.4-1.5 3.2-2.3 5.7-2.3s4.3.8 5.7 2.3"
              fill="none"
              stroke="#d9ab36"
              strokeWidth=".7"
              strokeLinecap="round"
            />
            {/* wajah: mata, pipi, senyum */}
            <circle cx="17.5" cy="18.7" r="0.95" fill="#1b1d19" />
            <circle cx="22.5" cy="18.7" r="0.95" fill="#1b1d19" />
            <ellipse cx="15.9" cy="21" rx="1.3" ry=".8" fill="#e98f7a" opacity=".45" />
            <ellipse cx="24.1" cy="21" rx="1.3" ry=".8" fill="#e98f7a" opacity=".45" />
            <path d="M17.9 22.3q2.1 1.6 4.2 0" fill="none" stroke="#8a4b2d" strokeWidth=".9" strokeLinecap="round" />
          </g>

          {/* lengan atas dari bahu ke siku */}
          <path d="M20.5 40 Q24.5 36.8 27.2 35" fill="none" stroke="#1f8a43" strokeWidth="7.4" strokeLinecap="round" />

          {/* lengan bawah dan telapak, berputar di siku */}
          <g className="tangan-lambai-cewek">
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
