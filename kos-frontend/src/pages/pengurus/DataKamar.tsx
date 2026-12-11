import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  kamarService,
  type CreateKamarPayload,
} from "../../services/kamarService";
import type { Kamar } from "../../types/kos";
import { rupiah } from "../../lib/format";
import { extractMessages } from "../../services/authService";
import DenahKamar from "./DenahKamar";
import PageHeader from "../../components/portal/PageHeader";
import StatusPill from "../../components/portal/StatusPill";
import { Skeleton } from "../../components/portal/Skeleton";
import { useToast } from "../../components/portal/toastContext";
import {
  btnGhost,
  btnOutline,
  btnPrimary,
} from "../../components/portal/buttons";
import {
  DoorIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "../../components/portal/icons";
import Modal from "../../components/admin/Modal";
import ConfirmDialog from "../../components/admin/ConfirmDialog";
import Pagination from "../../components/admin/Pagination";
import SearchInput from "../../components/admin/SearchInput";
import EmptyState from "../../components/admin/EmptyState";
import SegmentToggle from "../../components/admin/SegmentToggle";
import {
  inputCls,
  labelCls,
  tdCls,
  thCls,
} from "../../components/admin/styles";
import Spinner from '../../components/portal/Spinner';

const KOSONG: CreateKamarPayload = {
  nomor_kamar: "",
  tipe: "individu",
  harga_individu: 550000,
  harga_berdua: 800000,
  biaya_fasilitas: 0,
  fasilitas: "",
  status: "tersedia",
};
const PER_HALAMAN = 10;

export default function DataKamar() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "denah" ? "denah" : "daftar";

  const [kamarList, setKamarList] = useState<Kamar[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [filter, setFilter] = useState<"semua" | "terisi" | "tersedia">("semua");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingJumlahPenghuni, setEditingJumlahPenghuni] = useState<number>(0);
  const [form, setForm] = useState<CreateKamarPayload>(KOSONG);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hapus, setHapus] = useState<Kamar | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const fetchKamar = async () => {
    try {
      const res = await kamarService.getAllKamar();
      setKamarList(res.data);
    } catch (error) {
      console.error("Gagal mengambil data kamar", error);
      toast.error("Data kamar belum bisa dimuat.", { label: 'Coba lagi', onClick: () => void fetchKamar() });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchKamar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (params.get("tambah") === "1") {
      const nomorParam = (params.get("nomor") || "").trim().toUpperCase();
      setEditingId(null);
      setEditingJumlahPenghuni(0);
      setForm({ ...KOSONG, nomor_kamar: nomorParam });
      setFormOpen(true);
    }
  }, [params]);

  const ringkas = useMemo(
    () => ({
      total: kamarList.length,
      terisi: kamarList.filter((k) => k.status === "terisi").length,
      tersedia: kamarList.filter((k) => k.status === "tersedia").length,
    }),
    [kamarList],
  );

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase().replace(/\s+/g, " ");
    return kamarList.filter((k) => {
      // Terapkan filter status
      if (filter !== "semua" && k.status !== filter) return false;
      // Terapkan pencarian
      if (!q) return true;
      const nomor = k.nomor_kamar.toLowerCase();
      if (/^\d+$/.test(q)) {
        return nomor === q || nomor.endsWith(q.padStart(2, "0"));
      }
      return (
        nomor.includes(q) ||
        `kamar ${nomor}`.includes(q) ||
        (k.fasilitas || "").toLowerCase().includes(q) ||
        (k.status || "").toLowerCase().includes(q) ||
        (k.tipe || "").toLowerCase().includes(q)
      );
    });
  }, [kamarList, cari, filter]);

  const baris = tersaring.slice(
    (halaman - 1) * PER_HALAMAN,
    halaman * PER_HALAMAN,
  );

  const tutupForm = () => {
    setFormOpen(false);
    if (params.has("tambah") || params.has("nomor")) {
      const next = new URLSearchParams(params);
      next.delete("tambah");
      next.delete("nomor");
      setParams(next, { replace: true });
    }
  };

  const bukaTambah = () => {
    setEditingId(null);
    setEditingJumlahPenghuni(0);
    setForm(KOSONG);
    setFormOpen(true);
  };

  const bukaEdit = (k: Kamar) => {
    setEditingId(k.id);
    setEditingJumlahPenghuni(
      k.jumlah_penghuni ?? (k.status === "terisi" ? 1 : 0),
    );
    setForm({
      nomor_kamar: k.nomor_kamar,
      tipe: k.tipe,
      harga_individu: k.harga_individu ?? 550000,
      harga_berdua: k.harga_berdua ?? 800000,
      biaya_fasilitas: k.biaya_fasilitas ?? 0,
      fasilitas: k.fasilitas,
      status: k.status,
    });
    setFormOpen(true);
  };

  const simpan = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingId) {
        await kamarService.updateKamar(editingId, form);
        toast.success("Data kamar berhasil diperbarui.");
      } else {
        await kamarService.createKamar(form);
        toast.success("Kamar baru berhasil ditambahkan.");
      }
      tutupForm();
      await fetchKamar();
    } catch (error) {
      console.error("Gagal menyimpan data kamar", error);
      toast.error(
        extractMessages(error, "Gagal menyimpan kamar. Pastikan nomor kamar tidak duplikat.")[0],
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const konfirmasiHapus = async () => {
    if (!hapus) return;
    setMenghapus(true);
    try {
      await kamarService.deleteKamar(hapus.id);
      toast.success(`Kamar ${hapus.nomor_kamar} dihapus.`);
      setHapus(null);
      await fetchKamar();
    } catch (error) {
      console.error("Gagal menghapus kamar", error);
      toast.error(
        extractMessages(error, "Gagal menghapus kamar. Kamar yang masih dihuni tidak bisa dihapus.")[0],
      );
    } finally {
      setMenghapus(false);
    }
  };

  if (isLoading) {
    return (
      <div aria-busy="true">
        <Skeleton className="mb-3 h-4 w-40" />
        <Skeleton className="mb-6 h-9 w-72" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        crumbs={[
          { label: "Beranda", to: "/dashboard" },
          { label: "Kamar" },
        ]}
        title="Kamar"
        subtitle={
          tab === "denah"
            ? "Lihat status tiap kamar, penghuni, dan tagihan langsung di denah."
            : "Kelola tarif individu/berdua, tambahan biaya fasilitas, dan ketersediaan kamar."
        }
        action={
          <button type="button" onClick={bukaTambah} className={btnPrimary}>
            <PlusIcon size={17} /> Tambah Kamar
          </button>
        }
      />

      <SegmentToggle
        ariaLabel="Tampilan kamar"
        value={tab}
        onChange={(k) => {
          const next = new URLSearchParams(params);
          next.delete("tambah");
          next.delete("nomor");
          if (k === "denah") next.set("tab", "denah");
          else next.delete("tab");
          setParams(next, { replace: true });
        }}
        opsi={[
          { key: "daftar", label: "Daftar" },
          { key: "denah", label: "Denah" },
        ]}
      />

      {tab === "denah" ? (
        <DenahKamar
          refreshKey={kamarList.length}
          onTambahKamar={(nomor) => {
            setEditingId(null);
            setEditingJumlahPenghuni(0);
            setForm({ ...KOSONG, nomor_kamar: nomor });
            setFormOpen(true);
          }}
        />
      ) : (
        <>
          {/* Kartu ringkasan = filter interaktif */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            {(
              [
                { key: "semua", label: "Total Kamar", nilai: ringkas.total, warna: "text-ink" },
                { key: "terisi", label: "Terisi", nilai: ringkas.terisi, warna: "text-sky-600" },
                { key: "tersedia", label: "Tersedia", nilai: ringkas.tersedia, warna: "text-emerald-600" },
              ] as { key: "semua" | "terisi" | "tersedia"; label: string; nilai: number; warna: string }[]
            ).map(({ key, label, nilai, warna }) => {
              const aktif = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => {
                    setFilter((lama) => (lama === key ? "semua" : key));
                    setHalaman(1);
                  }}
                  className={`cursor-pointer rounded-2xl border bg-white px-4 py-3.5 text-left transition hover:bg-cream/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kos-600 ${
                    aktif ? "border-kos-600 ring-1 ring-kos-600" : "border-field-line"
                  }`}
                >
                  <p className="text-xs text-ink-soft">{label}</p>
                  <p className={`mt-0.5 text-2xl font-bold tabular-nums ${warna}`}>{nilai}</p>
                </button>
              );
            })}
          </div>

          <section className="overflow-hidden rounded-2xl border border-field-line bg-white">
            <div className="flex flex-col gap-3 border-b border-field-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-bold text-ink">Daftar Kamar</h2>
              <SearchInput
                value={cari}
                onChange={(v) => {
                  setCari(v);
                  setHalaman(1);
                }}
                placeholder="Cari kamar, fasilitas, atau status..."
              />
            </div>

            {tersaring.length === 0 ? (
              <EmptyState
                icon={<DoorIcon size={26} />}
                title={
                  kamarList.length === 0
                    ? "Belum ada data kamar"
                    : "Kamar tidak ditemukan"
                }
                text={
                  kamarList.length === 0
                    ? "Tambahkan kamar pertama untuk mulai mengelola kos."
                    : "Coba kata kunci lain."
                }
                action={
                  kamarList.length === 0 && (
                    <button
                      type="button"
                      onClick={bukaTambah}
                      className={btnPrimary}
                    >
                      <PlusIcon size={17} /> Tambah Kamar
                    </button>
                  )
                }
              />
            ) : (
              <div className="overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0">
                <table className="tabel-lekat w-full min-w-[720px]">
                  <thead className="bg-cream/50">
                    <tr>
                      <th className={thCls}>No. Kamar</th>
                      <th className={thCls}>Tipe Aktif</th>
                      <th className={thCls}>Tarif Dasar (1 / 2 Org)</th>
                      <th className={thCls}>Harga Aktif / Bulan</th>
                      <th className={thCls}>Fasilitas</th>
                      <th className={thCls}>Status</th>
                      <th className={`${thCls} text-right`}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-field-line">
                    {baris.map((k) => {
                      const jml =
                        k.jumlah_penghuni ?? (k.status === "terisi" ? 1 : 0);
                      return (
                        <tr
                          key={k.id}
                          className="transition hover:bg-cream/40"
                        >
                          <td data-label="No. Kamar" className={`${tdCls} font-bold`}>
                            {k.nomor_kamar}
                          </td>
                          <td data-label="Tipe" className={`${tdCls} whitespace-nowrap`}>
                            <span className="capitalize">{k.tipe}</span>
                            <span className="ml-1.5 inline-block whitespace-nowrap rounded-md bg-cream px-2 py-0.5 text-[11px] font-semibold text-gerbang">
                              {jml}/2 org
                            </span>
                          </td>
                          <td data-label="Tarif Dasar (1 / 2 Org)"
                            className={`${tdCls} text-xs text-ink-soft tabular-nums`}
                          >
                            <div>
                              1 org:{" "}
                              <span className="font-semibold text-ink">
                                {rupiah(k.harga_individu ?? 550000)}
                              </span>
                            </div>
                            <div>
                              2 org:{" "}
                              <span className="font-semibold text-ink">
                                {rupiah(k.harga_berdua ?? 800000)}
                              </span>
                            </div>
                          </td>
                          <td data-label="Harga / Bulan" className={`${tdCls} tabular-nums`}>
                            <div className="font-bold text-ink">
                              {rupiah(k.harga_sewa)}
                            </div>
                            {(k.biaya_fasilitas ?? 0) > 0 && (
                              <span className="text-[11px] font-medium text-kos-700">
                                + {rupiah(k.biaya_fasilitas)} fasilitas
                                {jml === 0 ? " (saat terisi)" : ""}
                              </span>
                            )}
                          </td>
                          <td data-label="Fasilitas"
                            className={`${tdCls} max-w-xs truncate text-ink-soft`}
                            title={k.fasilitas}
                          >
                            {k.fasilitas || "-"}
                          </td>
                          <td data-label="Status" className={tdCls}>
                            <StatusPill status={k.status} />
                          </td>
                          <td data-label="Aksi" className={`${tdCls} text-right`}>
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => bukaEdit(k)}
                                aria-label={`Edit kamar ${k.nomor_kamar}`}
                                className={`${btnGhost} h-9 w-9 !px-0`}
                              >
                                <PencilIcon size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setHapus(k)}
                                aria-label={`Hapus kamar ${k.nomor_kamar}`}
                                className={`${btnGhost} h-9 w-9 !px-0 hover:!bg-rose-50 hover:!text-rose-600`}
                              >
                                <TrashIcon size={17} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              total={tersaring.length}
              page={halaman}
              perPage={PER_HALAMAN}
              onChange={setHalaman}
            />
          </section>
        </>
      )}

      <Modal
        open={formOpen}
        onClose={tutupForm}
        title={
          editingId ? `Edit Kamar ${form.nomor_kamar}` : "Tambah Kamar Baru"
        }
        description="Tipe kamar (Individu/Berdua) & status otomatis menyesuaikan jumlah penghuni aktif (maks. 2 orang)."
      >
        <form onSubmit={simpan} className="space-y-4">
          <div>
            <label htmlFor="nomor" className={labelCls}>
              Nomor Kamar
            </label>
            <input
              id="nomor"
              required
              placeholder="Contoh: A01"
              value={form.nomor_kamar}
              onChange={(e) =>
                setForm({ ...form, nomor_kamar: e.target.value.toUpperCase() })
              }
              onBlur={() => {
                const m = form.nomor_kamar.trim().toUpperCase().match(/^([A-Z]+)\s*(\d+)$/);
                if (m) {
                  setForm({ ...form, nomor_kamar: `${m[1]}${String(Number(m[2])).padStart(2, "0")}` });
                }
              }}
              className={inputCls}
            />
            <p className="mt-1.5 text-xs text-ink-soft">
              Huruf di depan menentukan blok di denah (A12 → Blok A).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="harga-individu" className={labelCls}>
                Tarif Dasar Sendiri (Rp)
              </label>
              <input
                id="harga-individu"
                type="number"
                required
                min={0}
                value={form.harga_individu}
                onChange={(e) =>
                  setForm({ ...form, harga_individu: Number(e.target.value) })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="harga-berdua" className={labelCls}>
                Tarif Dasar Berdua (Rp)
              </label>
              <input
                id="harga-berdua"
                type="number"
                required
                min={0}
                value={form.harga_berdua}
                onChange={(e) =>
                  setForm({ ...form, harga_berdua: Number(e.target.value) })
                }
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="paket-fasilitas" className={labelCls}>
              Paket Fasilitas Kamar
            </label>
            <select
              id="paket-fasilitas"
              value={(form.biaya_fasilitas ?? 0) > 0 ? "fasilitas" : "standar"}
              onChange={(e) => {
                const pakaiFasilitas = e.target.value === "fasilitas";
                const tambahan = !pakaiFasilitas
                  ? 0
                  : editingJumlahPenghuni >= 2
                    ? 300000
                    : 150000;
                setForm({ ...form, biaya_fasilitas: tambahan });
              }}
              className={inputCls}
            >
              <option value="standar">
                Tanpa Fasilitas Tambahan (Sendiri Rp550.000 · Berdua Rp800.000)
              </option>
              <option value="fasilitas">
                Pakai Fasilitas Tambahan (Sendiri Rp700.000 · Berdua
                Rp1.100.000)
              </option>
            </select>
            <p className="mt-1.5 text-xs text-ink-soft">
              Tarif fasilitas otomatis menyesuaikan kapasitas kamar (+Rp150.000
              sendiri, +Rp300.000 berdua) saat kamar terisi penghuni.
            </p>
          </div>

          <div className="rounded-2xl border border-kos-200 bg-kos-50/70 px-4 py-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink-soft">
                Estimasi Harga Aktif ({editingJumlahPenghuni} penghuni):
              </span>
              <span className="text-sm font-bold text-kos-700 tabular-nums">
                {rupiah(
                  (editingJumlahPenghuni >= 2
                    ? Number(form.harga_berdua ?? 800000)
                    : Number(form.harga_individu ?? 550000)) +
                    (editingJumlahPenghuni === 0
                      ? 0
                      : (form.biaya_fasilitas ?? 0) > 0
                        ? editingJumlahPenghuni >= 2
                          ? 300000
                          : 150000
                        : 0),
                )}{" "}
                / bulan
              </span>
            </div>
          </div>
          <div>
            <label htmlFor="fasilitas" className={labelCls}>
              Keterangan Fasilitas
            </label>
            <textarea
              id="fasilitas"
              rows={2}
              placeholder="Kasur, lemari, kamar mandi dalam, AC, Wi-Fi..."
              value={form.fasilitas}
              onChange={(e) => setForm({ ...form, fasilitas: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="sticky -bottom-6 -mx-6 -mb-6 flex justify-end gap-3 border-t border-field-line bg-white px-6 py-4">
            <button
              type="button"
              onClick={tutupForm}
              className={btnOutline}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={btnPrimary}
            >
              {isSubmitting ? <><Spinner className="mr-1.5" />Menyimpan...</> : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!hapus}
        title="Hapus kamar?"
        message={`Kamar ${hapus?.nomor_kamar ?? ""} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={menghapus}
        onConfirm={konfirmasiHapus}
        onCancel={() => setHapus(null)}
      />
    </div>
  );
}