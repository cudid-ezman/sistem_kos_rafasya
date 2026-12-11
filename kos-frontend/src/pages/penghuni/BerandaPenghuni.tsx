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

/**
 * Foto contoh kamar di kartu "Kamarmu". Disembunyikan sendiri bila file fotonya tidak ada.
 * Foto tegak (potret) ditampilkan utuh di atas latar buram dirinya sendiri, supaya tidak terpotong
 * jadi dinding polos. Foto lebar tetap memenuhi kotak.
 */
function FotoKamar({ berfasilitas }: { berfasilitas: boolean }) {
  const [gagal, setGagal] = useState(false);
  const [tegak, setTegak] = useState(false);
  // Ada fasilitas: foto kamar berisi (kamar-individu). Tanpa fasilitas: foto kamar kosong.
  // Lorong hanya cadangan terakhir kalau kedua foto tidak ada.
  const foto = berfasilitas
    ? (PROFIL_KOS.foto?.[0] ?? PROFIL_KOS.latar)
    : (PROFIL_KOS.foto?.[1] ?? PROFIL_KOS.latar);
  if (!foto || gagal) return null;
  return (
    <div className="relative px-5 pb-4">
      <figure
        className={`relative overflow-hidden rounded-xl bg-kos-900 ring-1 ring-cream/15 ${
          tegak ? "h-48 sm:h-56 lg:h-52" : "h-32 sm:h-40 lg:h-36"
        }`}
      >
        {tegak && (
          <img
            src={foto.src}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-xl"
          />
        )}
        <img
          src={foto.src}
          alt={foto.alt}
          loading="lazy"
          decoding="async"
          onLoad={(e) =>
            setTegak(e.currentTarget.naturalHeight > e.currentTarget.naturalWidth)
          }
          onError={() => setGagal(true)}
          className={`absolute inset-0 h-full w-full ${
            tegak ? "object-contain" : "object-cover"
          }`}
        />
        {/* gradasi tipis supaya foto menyatu dengan kartu */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#061f10]/30 via-transparent to-[#061f10]/20"
          aria-hidden="true"
        />
      </figure>
    </div>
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

  // Total denda dari semua tagihan yang belum dibayar (Rp 10.000/hari, sesuai logika hitungDenda).
  const totalDenda = harusBayar.reduce((sum, t) => sum + hitungDenda(t).denda, 0);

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
          className="relative order-1 flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-[#14502b] via-[#0a2e18] to-[#061f10] text-cream shadow-[0_12px_32px_-12px_rgba(10,41,22,0.6)] lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1"
        >
          {/* Glow hijau di pojok kanan atas */}
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(52,168,83,0.35)_0%,transparent_70%)]"
            aria-hidden="true"
          />
          {/* Glow emas samar di kiri bawah */}
          <div
            className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(233,185,50,0.12)_0%,transparent_70%)]"
            aria-hidden="true"
          />
          {/* Garis emas di tepi atas */}
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emas/0 via-emas to-emas/0" />

          <div className="relative p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emas">
                  Kamarmu
                </p>
                <p className="mt-1 font-display text-5xl font-extrabold leading-none tracking-tight text-cream sm:text-6xl">
                  {kamar?.nomor ?? "-"}
                </p>
              </div>
              <div className="shrink-0 rounded-lg border border-cream/30 bg-cream/10 px-3 py-1.5 text-right backdrop-blur-sm">
                <p className="text-[11px] text-cream/80">
                  {kamar?.blok ? `Blok ${kamar.blok}` : "-"}
                </p>
                <p className="text-xs font-bold capitalize text-cream">
                  {kamar?.tipe ?? "-"}
                </p>
              </div>
            </div>

            <div className="mt-4 h-px bg-gradient-to-r from-cream/35 via-cream/10 to-transparent" />

            <div className="mt-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] text-cream/75">
                  Yang harus dibayar
                </p>
                <p className="font-display text-2xl font-extrabold leading-tight text-cream tabular-nums">
                  {rupiah(totalBayar)}
                </p>
                {totalDenda > 0 && (
                  <p className="mt-0.5 text-[11px] text-emas">
                    termasuk denda {rupiah(totalDenda)}
                  </p>
                )}
              </div>
              {terdekat ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${
                    telat > 0
                      ? "bg-emas text-gerbang"
                      : "bg-cream/15 text-cream ring-1 ring-cream/25"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      telat > 0 ? "bg-terracotta" : "bg-kos-400"
                    }`}
                  />
                  {telat > 0
                    ? `Telat ${telat} hari`
                    : `Bayar ${tglPendek(tenggatEfektif)}`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/15 px-3 py-1 text-[12px] font-bold text-cream ring-1 ring-cream/25">
                  <span className="h-1.5 w-1.5 rounded-full bg-kos-400" />
                  {diperiksa.length > 0 ? "Diperiksa" : "Lunas"}
                </span>
              )}
            </div>
          </div>

          <div className="relative pt-1">
            <FotoKamar berfasilitas={fasilitas.length > 0} />
          </div>

          {fasilitas.length > 0 && (
            <ul
              className="relative flex flex-wrap gap-1.5 px-5 pb-5"
              aria-label="Fasilitas kamar"
            >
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