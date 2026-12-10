import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { informasiService } from "../../services/informasiService";
import type { InformasiItem, Tagihan } from "../../types/kos";
import {
  hariSelisih,
  hitungDenda,
  namaRapi,
  parseTanggal,
  rupiah,
  statusTampil,
  sudahTerbitH7,
  tglPendek,
  totalTagihan,
} from "../../lib/format";
import { usePortal } from "../../components/portal/portalContext";
import { Atap, panelCls } from "../../components/admin/DashboardParts";
import IkonKategori from "../../components/portal/IkonKategori";
import AvatarMelambai from "../../components/portal/AvatarMelambai";
import { PROFIL_KOS } from "../../config/profilKos";
import StatusPill from "../../components/portal/StatusPill";
import { PageSkeleton } from "../../components/portal/Skeleton";
import { btnOutline, btnPrimary } from "../../components/portal/buttons";
import {
  ArrowRightIcon,
  BookIcon,
  CheckCircleIcon,
  ClockIcon,
  InfoCircleIcon,
  PlusIcon,
  WifiIcon,
  WrenchIcon,
} from "../../components/portal/icons";

const PERLU_BAYAR = ["belum_dibayar", "ditolak", "terlambat"];

const IKON_INFO: Record<string, typeof BookIcon> = {
  "aturan-kos": BookIcon,
  "jadwal-gerbang": ClockIcon,
  wifi: WifiIcon,
  umum: InfoCircleIcon,
};

/** Foto contoh kamar di kartu "Kamarmu". Disembunyikan sendiri bila file fotonya tidak ada. */
function FotoKamar({ berfasilitas }: { berfasilitas: boolean }) {
  const [gagal, setGagal] = useState(false);
  // Kamar kosong hanya berupa dinding hijau, jadi untuk kamar tanpa fasilitas dipakai foto lorong.
  const foto = berfasilitas ? PROFIL_KOS.foto?.[0] : PROFIL_KOS.latar;
  if (!foto || gagal) return null;
  return (
    <figure className="relative h-32 overflow-hidden rounded-lg bg-kos-900 sm:h-40 lg:h-auto lg:min-h-48 lg:flex-1">
      <img
        src={foto.src}
        alt={foto.alt}
        loading="lazy"
        decoding="async"
        onError={() => setGagal(true)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 text-xs font-medium leading-tight text-white">
        <span className="line-clamp-1">{foto.keterangan}</span>
      </figcaption>
    </figure>
  );
}

function sapaan(jam: number) {
  if (jam < 11) return "Selamat pagi";
  if (jam < 15) return "Selamat siang";
  if (jam < 18) return "Selamat sore";
  return "Selamat malam";
}

export default function BerandaPenghuni() {
  const { user, kamar, tagihan, keluhan, loading } = usePortal();
  const [info, setInfo] = useState<InformasiItem[]>([]);

  useEffect(() => {
    let batal = false;
    informasiService
      .getAll()
      .then((res) => {
        if (!batal) setInfo(res.data);
      })
      .catch((err) => console.error("Gagal memuat informasi", err));
    return () => {
      batal = true;
    };
  }, []);

  const tagihanTerbit = useMemo(() => {
    const terlamaId = [...tagihan].sort((a, b) => a.id - b.id)[0]?.id;
    return tagihan.filter((t) =>
      sudahTerbitH7(t, tagihan.length === 1 && t.id === terlamaId),
    );
  }, [tagihan]);

  const ringkas = useMemo(() => {
    const harusBayar = tagihanTerbit.filter((t) => PERLU_BAYAR.includes(t.status));
    const terdekat: Tagihan | undefined = [...harusBayar].sort(
      (a, b) =>
        parseTanggal(a.jatuh_tempo).getTime() -
        parseTanggal(b.jatuh_tempo).getTime(),
    )[0];
    const diperiksa = tagihanTerbit.filter(
      (t) => t.status === "menunggu_verifikasi",
    );
    const terakhirLunas = [...tagihanTerbit]
      .filter((t) => t.status === "lunas")
      .sort((a, b) => b.id - a.id)[0];
    return { harusBayar, terdekat, diperiksa, terakhirLunas };
  }, [tagihanTerbit]);

  if (loading) return <PageSkeleton />;

  const nama = user.nama_lengkap || user.username;
  const namaDepan = namaRapi(nama).split(" ")[0];
  const { harusBayar, terdekat, diperiksa, terakhirLunas } = ringkas;
  const keluhanAktif = keluhan.filter((k) => k.status !== "selesai");
  const fasilitas = (user.kamar?.fasilitas ?? "")
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);

  const telat = terdekat ? hitungDenda(terdekat).hari : 0;
  const tenggatEfektif =
    terdekat?.status_perpanjangan === "disetujui" && terdekat.tanggal_perpanjangan
      ? terdekat.tanggal_perpanjangan
      : terdekat?.jatuh_tempo;
  const sisaHari = tenggatEfektif
    ? Math.max(0, hariSelisih(new Date(), parseTanggal(tenggatEfektif)))
    : 0;
  const terpakai = telat > 0 ? 100 : Math.min(100, Math.max(6, ((30 - sisaHari) / 30) * 100));
  const totalBayar = harusBayar.reduce((s, t) => s + totalTagihan(t), 0);

  return (
    <div>
      <header className="mb-5">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink lg:text-4xl">
          {sapaan(new Date().getHours())}
        </h1>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        {/* Tagihan */}
        <section
          aria-label="Tagihan"
          className={`${panelCls} order-2 lg:order-none lg:col-start-2 lg:row-start-1 lg:self-start`}
        >
          <Atap tone={telat > 0 ? "aksen" : "tenang"} />
          {terdekat ? (
            <div className="p-5 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div>
                  <p className="text-sm font-medium text-ink-soft">
                    {harusBayar.length > 1
                      ? `${harusBayar.length} tagihan perlu dibayar`
                      : "Tagihan yang perlu dibayar"}
                  </p>
                  <p className="mt-1 text-[2rem] font-extrabold leading-tight tracking-tight text-ink tabular-nums sm:text-4xl">
                    {rupiah(totalBayar)}
                  </p>
                </div>
                <StatusPill status={statusTampil(terdekat)} />
              </div>

              <div className="mt-5">
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-cream"
                  role="img"
                  aria-label={
                    telat > 0
                      ? `Terlambat ${telat} hari`
                      : `Sisa ${sisaHari} hari sampai jatuh tempo`
                  }
                >
                  <div
                    className={`h-full rounded-full ${telat > 0 ? "bg-emas" : "hatch bg-kos-500"}`}
                    style={{ width: `${terpakai}%` }}
                  />
                </div>
                <p className="mt-2 flex justify-between text-[13px] text-ink-soft">
                  <span>
                    Periode <span className="capitalize">{terdekat.periode}</span>
                  </span>
                  <span
                    className={`font-semibold ${telat > 0 ? "text-amber-800" : "text-kos-700"}`}
                  >
                    {telat > 0
                      ? `Terlambat ${telat} hari`
                      : sisaHari === 0
                        ? "Jatuh tempo hari ini"
                        : `${sisaHari} hari lagi, ${tglPendek(tenggatEfektif)}`}
                  </span>
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Link
                  to={`/dashboard/tagihan-saya/${terdekat.id}/upload`}
                  className={`${btnPrimary} flex-1`}
                >
                  Unggah bukti
                </Link>
                <Link
                  to={`/dashboard/tagihan-saya/${terdekat.id}`}
                  className={`${btnOutline} flex-1`}
                >
                  Lihat rincian
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-5 lg:p-6">
              <div className="flex items-center gap-3">
                <CheckCircleIcon size={40} className="shrink-0 text-kos-600" />
                <div>
                  <p className="text-xl font-extrabold text-ink">
                    {diperiksa.length > 0
                      ? "Pembayaran sedang diperiksa"
                      : "Semua tagihan beres"}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {diperiksa.length > 0
                      ? "Pengurus akan mengonfirmasi bukti yang kamu kirim."
                      : terakhirLunas
                        ? `Terakhir lunas untuk periode ${terakhirLunas.periode}.`
                        : "Belum ada tagihan yang perlu dibayar."}
                  </p>
                </div>
              </div>
              <Link
                to="/dashboard/tagihan-saya"
                className={`${btnOutline} mt-5 w-full`}
              >
                Lihat riwayat tagihan
              </Link>
            </div>
          )}
        </section>

        {/* Plat kamar */}
        <section
          aria-label="Kamar"
          className="order-1 flex flex-col overflow-hidden rounded-2xl border border-hijau-tua/30 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1"
        >
          <div className="flex flex-1 flex-col bg-hijau-tua p-3">
            <div className="flex flex-1 flex-col gap-4 rounded-lg border border-cream/30 p-4">
              <div className="flex items-center gap-3.5">
                <AvatarMelambai size={52} />
                                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold text-cream">
                    Halo, {namaDepan}
                  </p>
                  <p className="text-sm text-cream/70">Kamarmu</p>
                </div>
              </div>
              <div className="flex items-end justify-between gap-3">
                <p className="font-display text-5xl font-extrabold leading-none sm:text-6xl tracking-tight text-cream">
                  {kamar?.nomor ?? "-"}
                </p>
                <p className="pb-1 text-right text-sm leading-snug text-cream/80">
                  {kamar?.blok && <span className="block">Blok {kamar.blok}</span>}
                  {kamar?.tipe && <span className="block capitalize">{kamar.tipe}</span>}
                </p>
              </div>
              <FotoKamar berfasilitas={fasilitas.length > 0} />
              {fasilitas.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Fasilitas kamar">
                  {fasilitas.map((f, idx) => (
                    <li
                      key={`${f}-${idx}`}
                      className="rounded-md bg-cream px-2 py-1 text-xs font-semibold text-gerbang first-letter:uppercase"
                    >
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Informasi */}
        {info.length > 0 && (
          <section
            aria-label="Informasi kos"
            className={`${panelCls} order-4 lg:order-none lg:col-span-2 lg:row-start-3`}
          >
            <div className="flex items-center justify-between border-b border-field-line px-5 py-3.5">
              <h2 className="text-base font-bold text-ink">Yang perlu kamu tahu</h2>
              <Link
                to="/dashboard/informasi"
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-kos-700 hover:underline"
              >
                Semua info <ArrowRightIcon size={14} />
              </Link>
            </div>
            <ul className="divide-y divide-field-line">
              {info.slice(0, 3).map((i) => {
                const Ikon = IKON_INFO[i.ikon] ?? BookIcon;
                return (
                  <li key={i.id}>
                    <Link
                      to={`/dashboard/informasi/${i.id}`}
                      className="flex h-full gap-3 px-5 py-4 transition hover:bg-cream/40"
                    >
                      <Ikon size={20} className="mt-0.5 shrink-0 text-kos-700" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-ink">
                          {i.kategori}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-ink-soft">
                          {i.ringkasan || "Baca selengkapnya."}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {/* Keluhan */}
        <section
          aria-label="Keluhan"
          className={`${panelCls} order-3 lg:order-none lg:col-start-2 lg:row-start-2`}
        >
          <div className="flex items-center justify-between border-b border-field-line px-5 py-3.5">
            <h2 className="text-base font-bold text-ink">Keluhan</h2>
            <Link
              to="/dashboard/keluhan-saya"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-kos-700 hover:underline"
            >
              Semua <ArrowRightIcon size={14} />
            </Link>
          </div>
          {keluhanAktif.length > 0 ? (
            <ul className="divide-y divide-field-line">
              {keluhanAktif.slice(0, 3).map((k) => (
                <li key={k.id}>
                  <Link
                    to={`/dashboard/keluhan-saya/${k.id}`}
                    className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-cream/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream text-gerbang">
                      <IkonKategori nama={k.nama_kategori} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {k.nama_kategori || "Lainnya"}
                      </span>
                      <span className="block truncate text-xs text-ink-soft">
                        {k.deskripsi}
                      </span>
                    </span>
                    <StatusPill status={k.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-3.5 px-5 py-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cream text-gerbang">
                <WrenchIcon size={22} />
              </span>
              <div className="min-w-0">
                <p className="font-bold text-ink">Tidak ada keluhan berjalan</p>
                <p className="mt-0.5 text-sm text-ink-soft">
                  Ada yang rusak atau mengganggu? Kabari pengurus.
                </p>
              </div>
            </div>
          )}
          <div className="border-t border-field-line p-4">
            <Link to="/dashboard/keluhan-saya/baru" className={`${btnOutline} w-full`}>
              <PlusIcon size={17} /> Buat keluhan
            </Link>
          </div>
        </section>


      </div>
    </div>
  );
}
