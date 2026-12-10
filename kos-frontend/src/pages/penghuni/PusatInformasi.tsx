import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { informasiService } from "../../services/informasiService";
import type { InformasiItem } from "../../types/kos";
import { rupiah, tglPendek } from "../../lib/format";
import { PROFIL_KOS } from "../../config/profilKos";
import PageHeader from "../../components/portal/PageHeader";
import { btnPrimary } from "../../components/portal/buttons";
import { PageSkeleton } from "../../components/portal/Skeleton";
import {
  ArrowRightIcon,
  BookIcon,
  ClockIcon,
  InfoCircleIcon,
  QrIcon,
  ReceiptIcon,
  WarningIcon,
  WifiIcon,
} from "../../components/portal/icons";

const IKON: Record<string, typeof BookIcon> = {
  "aturan-kos": BookIcon,
  "jadwal-gerbang": ClockIcon,
  wifi: WifiIcon,
  umum: InfoCircleIcon,
};

/** Info dasar dari config. Tampil selama pengurus belum menambahkan informasi sendiri. */
function infoBawaan() {
  const { tarif, dendaPerHari } = PROFIL_KOS;
  return [
    {
      judul: "Tarif kamar",
      Ikon: ReceiptIcon,
      baris: [
        `Individu ${rupiah(tarif.individu.tanpaFasilitas)}, dengan fasilitas ${rupiah(tarif.individu.fasilitas)}.`,
        `Berdua ${rupiah(tarif.berdua.tanpaFasilitas)}, dengan fasilitas ${rupiah(tarif.berdua.fasilitas)}.`,
        `Sudah termasuk ${tarif.termasuk}. Fasilitas tambahan: ${tarif.tambahan}.`,
      ],
    },
    {
      judul: "Denda keterlambatan",
      Ikon: WarningIcon,
      baris: [`Denda ${rupiah(dendaPerHari)} untuk setiap hari pembayaran terlambat.`],
    },
    {
      judul: "Cara bayar",
      Ikon: QrIcon,
      baris: [
        "Bayar lewat QRIS, lalu unggah bukti di halaman Tagihan.",
        "Pengurus memeriksa bukti maksimal 1x24 jam.",
      ],
    },
  ];
}

export default function PusatInformasi() {
  const [daftar, setDaftar] = useState<InformasiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);

  useEffect(() => {
    let batal = false;
    setLoading(true);
    setGalat(false);
    informasiService
      .getAll()
      .then((res) => {
        if (!batal) setDaftar(res.data);
      })
      .catch((err) => {
        console.error("Gagal memuat pusat informasi", err);
        if (!batal) setGalat(true);
      })
      .finally(() => {
        if (!batal) setLoading(false);
      });
    return () => {
      batal = true;
    };
  }, [percobaan]);

  if (loading) return <PageSkeleton />;

  if (galat) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-2xl border border-field-line bg-field p-8 text-center">
        <h2 className="text-lg font-bold text-ink">Informasi belum bisa dimuat</h2>
        <p className="mt-1 text-sm text-ink-soft">Periksa koneksi internetmu lalu coba lagi.</p>
        <button type="button" onClick={() => setPercobaan((n) => n + 1)} className={`${btnPrimary} mt-5`}>
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Beranda", to: "/dashboard" }, { label: "Pusat informasi" }]}
        title="Pusat informasi"
        subtitle={daftar.length > 0 ? "Pilih salah satu kategori untuk membaca informasi terbaru." : undefined}
      />

      {daftar.length === 0 ? (
        <div>
          <div className="flex items-center gap-3.5 rounded-2xl border border-field-line bg-field p-4 sm:p-5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cream text-gerbang">
              <InfoCircleIcon size={24} />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-ink">Belum ada informasi dari pengurus</p>
              <p className="mt-0.5 text-sm text-ink-soft">
                Sementara itu, ini info dasar kos yang perlu kamu tahu.
              </p>
            </div>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {infoBawaan().map(({ judul, Ikon, baris }) => (
                <li key={judul} className="flex gap-3.5 rounded-2xl border border-field-line bg-field p-4 sm:p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream text-gerbang">
                    <Ikon size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-ink">{judul}</span>
                    {baris.map((b) => (
                      <span key={b} className="mt-1 block text-[13px] leading-relaxed text-ink-soft">
                        {b}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <ul className="divide-y divide-field-line overflow-hidden rounded-2xl border border-field-line bg-field">
          {daftar.map((info) => {
            const Ikon = IKON[info.ikon] ?? BookIcon;
            return (
              <li key={info.id}>
                <Link
                  to={`/dashboard/informasi/${info.id}`}
                  className="group flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-cream/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kos-600 sm:px-5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cream text-gerbang transition group-hover:bg-kos-600 group-hover:text-white">
                    <Ikon size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold leading-snug text-ink">{info.kategori}</span>
                    <span className="mt-0.5 line-clamp-1 block text-[13px] text-ink-soft">
                      {info.ringkasan || "Baca selengkapnya."}
                    </span>
                    {info.tanggal_pembaruan && (
                      <span className="mt-0.5 block text-xs text-ink-soft/80">
                        Diperbarui {tglPendek(info.tanggal_pembaruan)}
                      </span>
                    )}
                  </span>
                  <ArrowRightIcon
                    size={18}
                    className="shrink-0 text-ink-soft transition group-hover:translate-x-0.5 group-hover:text-kos-700"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}