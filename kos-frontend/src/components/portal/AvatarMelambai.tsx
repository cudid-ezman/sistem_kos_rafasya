import AvatarCowok from "./AvatarCowok";

/**
 * Avatar penghuni yang menyapa: lengan kanan terangkat dari bahu, lalu lengan bawah dan tangannya
 * melambai dari siku, kemudian diam. Animasi "lambai" ada di index.css dan otomatis mati
 * bila perangkat meminta gerak dikurangi.
 */
export default function AvatarMelambai({ size = 52, className = "" }: { size?: number; className?: string }) {
  const lebarLengan = Math.round(size * 0.6);
  const tinggiLengan = Math.round(lebarLengan * (40 / 28));
  return (
    <span
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: size + lebarLengan * 0.55, height: size }}
      aria-hidden="true"
    >
      <AvatarCowok size={size} className="ring-2 ring-cream/70" />
      <svg
        viewBox="0 0 28 40"
        width={lebarLengan}
        height={tinggiLengan}
        className="absolute bottom-0 overflow-visible"
        style={{ left: size * 0.8 }}
      >
        {/* lengan atas dari bahu ke siku */}
        <path d="M1 37 L14 31" stroke="#1f8a43" strokeWidth="7" strokeLinecap="round" />
        {/* lengan bawah dan tangan, berputar di siku */}
        <g
          className="motion-safe:animate-[lambai_2.6s_ease-in-out_infinite]"
          style={{ transformOrigin: "14px 31px" }}
        >
          <path d="M14 31 L14 25" stroke="#1f8a43" strokeWidth="6.4" strokeLinecap="round" />
          <path d="M14 26 L14 19" stroke="#f0b98f" strokeWidth="5.2" strokeLinecap="round" />
          <g fill="#f0b98f" stroke="#d99a73" strokeWidth="0.5" strokeLinejoin="round">
            <rect x="10.4" y="7.6" width="1.9" height="7" rx="0.95" />
            <rect x="12.5" y="6.2" width="1.9" height="8" rx="0.95" />
            <rect x="14.6" y="6.6" width="1.9" height="7.6" rx="0.95" />
            <rect x="16.6" y="8.6" width="1.8" height="6" rx="0.9" />
            <rect x="9.6" y="12.6" width="8.8" height="7" rx="3.4" />
            <rect x="7.2" y="13.2" width="2.1" height="5" rx="1.05" transform="rotate(-30 8.2 15.7)" />
          </g>
        </g>
      </svg>
    </span>
  );
}
