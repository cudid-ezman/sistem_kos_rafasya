import { useState } from "react";
import { Link } from "react-router-dom";
import { PROFIL_KOS, type FotoKos } from "../../config/profilKos";

function KotakMini({ foto }: { foto: FotoKos }) {
  const [gagal, setGagal] = useState(false);
  if (gagal) return null;
  return (
    <li className="relative h-32 w-48 shrink-0 snap-start overflow-hidden rounded-2xl bg-slate-200 sm:h-40 sm:w-auto">
      <img
        src={foto.src}
        alt={foto.alt}
        loading="lazy"
        decoding="async"
        onError={() => setGagal(true)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-3 pb-2 pt-8 text-xs font-medium leading-tight text-white">
        <span className="line-clamp-1">{foto.keterangan}</span>
      </span>
    </li>
  );
}

/** Jajaran tiga foto kos yang ringkas (lorong, tampak depan, kamar) untuk di atas angka-angka Beranda. */
export default function FotoKosBeranda() {
  const daftar = [PROFIL_KOS.latar, PROFIL_KOS.suasana?.[0], PROFIL_KOS.foto?.[0]].filter(
    (f): f is FotoKos => Boolean(f)
  );
  if (daftar.length === 0) return null;
  return (
    <section aria-label="Foto kos">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-bold text-ink">Foto kos</h2>
        <Link to="/profil-kos" className="text-[13px] font-semibold text-kos-700 hover:underline">
          Lihat profil kos
        </Link>
      </div>
      <ul className="mt-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible">
        {daftar.map((f) => (
          <KotakMini key={f.src} foto={f} />
        ))}
      </ul>
    </section>
  );
}
