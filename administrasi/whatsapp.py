import json
import logging
import re
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from django.conf import settings
from django.db import close_old_connections
from .models import LogNotifikasiWA, Penghuni

logger = logging.getLogger(__name__)


def normalisasi_nomor_wa(nomor: str) -> str:
    digits = re.sub(r"\D", "", str(nomor or ""))
    if not digits:
        return ""
    if digits.startswith("0"):
        return "62" + digits[1:]
    if digits.startswith("8"):
        return "62" + digits
    return digits


def _rp(nominal) -> str:
    return f"Rp {int(round(float(nominal or 0))):,}".replace(",", ".")


def _tgl_id(tgl) -> str:
    if not tgl:
        return "-"
    if hasattr(tgl, "strftime"):
        return tgl.strftime("%d-%m-%Y")
    return str(tgl)


def _penerima_kamar(tagihan):
    """Kembalikan list penghuni aktif yang terkait dengan tagihan (1 atau 2 orang jika kamar berdua)."""
    if tagihan.kamar_id:
        qs = Penghuni.objects.select_related("user", "kamar").filter(
            kamar_id=tagihan.kamar_id, status_aktif=True
        )
        if qs.exists():
            return list(qs)
    if tagihan.penghuni_id:
        return [tagihan.penghuni]
    return []


def _sensor_pesan_log(jenis_event: str, pesan: str) -> str:
    if jenis_event == "reset_password_otp":
        return "[Pesan OTP dirahasiakan demi keamanan]"
    return re.sub(r"\b\d{6}\b", "******", pesan)


def _simpan_hasil_log(log_id: int | None, tujuan_role: str, nomor_wa: str, jenis_event: str, referensi_kode: str, pesan_log: str, status_kirim: str, respons_gateway: str) -> None:
    if log_id:
        updated = LogNotifikasiWA.objects.filter(pk=log_id).update(
            status_kirim=status_kirim,
            respons_gateway=respons_gateway,
        )
        if updated:
            return
    LogNotifikasiWA.objects.create(
        tujuan_role=tujuan_role,
        nomor_tujuan=nomor_wa,
        jenis_event=jenis_event,
        referensi_kode=referensi_kode,
        pesan=pesan_log,
        status_kirim=status_kirim,
        respons_gateway=respons_gateway,
    )


def _eksekusi_kirim(
    tujuan_role: str,
    nomor_wa: str,
    jenis_event: str,
    pesan: str,
    referensi_kode: str = "",
    log_id: int | None = None,
) -> bool:
    close_old_connections()
    url = getattr(settings, "WA_GATEWAY_URL", "").strip()
    token = getattr(settings, "WA_GATEWAY_TOKEN", "").strip()
    pesan_log = _sensor_pesan_log(jenis_event, pesan)

    if not token or not url:
        _simpan_hasil_log(
            log_id,
            tujuan_role,
            nomor_wa,
            jenis_event,
            referensi_kode,
            pesan_log,
            "simulasi",
            "WA_GATEWAY_TOKEN belum diisi di .env (mode simulasi - tidak terkirim ke WA).",
        )
        logger.info("[WA SIMULASI -> %s %s] (%s) %s", tujuan_role.upper(), nomor_wa, jenis_event, pesan_log)
        return False

    try:
        if "fonnte.com" in url.lower():
            payload = urllib.parse.urlencode({"target": nomor_wa, "message": pesan}).encode("utf-8")
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Authorization": token},
                method="POST",
            )
        else:
            # Kompatibel dengan WAHA (/api/sendText) & webhook JSON umum
            body = json.dumps({"chatId": f"{nomor_wa}@c.us", "phone": nomor_wa, "text": pesan, "message": pesan}).encode("utf-8")
            headers = {"Content-Type": "application/json", "Authorization": f"Bearer {token}", "X-Api-Key": token}
            req = urllib.request.Request(url, data=body, headers=headers, method="POST")

        with urllib.request.urlopen(req, timeout=15) as resp:
            resp_text = resp.read().decode("utf-8", errors="ignore")[:1000]
            status_kirim = "terkirim" if 200 <= resp.status < 300 else "gagal"
            try:
                parsed = json.loads(resp_text)
                if isinstance(parsed, dict) and parsed.get("status") is False:
                    status_kirim = "gagal"
            except Exception:
                pass
    except Exception as exc:
        resp_text = str(exc)[:1000]
        status_kirim = "gagal"
        logger.warning("Gagal mengirim WA ke %s: %s", nomor_wa, exc)

    _simpan_hasil_log(
        log_id,
        tujuan_role,
        nomor_wa,
        jenis_event,
        referensi_kode,
        pesan_log,
        status_kirim,
        resp_text,
    )
    return status_kirim == "terkirim"


def kirim_wa_async(
    tujuan_role: str,
    nomor_raw: str,
    jenis_event: str,
    pesan: str,
    referensi_kode: str = "",
    sync: bool = False,
    spawn_worker: bool = True,
) -> int | None:
    nomor_wa = normalisasi_nomor_wa(nomor_raw)
    if not nomor_wa:
        return None
    if referensi_kode and LogNotifikasiWA.objects.filter(
        nomor_tujuan=nomor_wa,
        referensi_kode=referensi_kode,
        status_kirim__in=["dijadwalkan", "simulasi", "terkirim"],
    ).exists():
        return None

    # OTP tidak disimpan mentah ke database; dikirim langsung secara sinkron
    if jenis_event == "reset_password_otp" or sync or ('test' in sys.argv and spawn_worker and sync):
        _eksekusi_kirim(tujuan_role, nomor_wa, jenis_event, pesan, referensi_kode)
        return None

    # Transactional Outbox persisten di database sebelum worker dijalankan
    pesan_log = _sensor_pesan_log(jenis_event, pesan)
    log_entry = LogNotifikasiWA.objects.create(
        tujuan_role=tujuan_role,
        nomor_tujuan=nomor_wa,
        jenis_event=jenis_event,
        referensi_kode=referensi_kode,
        pesan=pesan_log,
        status_kirim="dijadwalkan",
        respons_gateway="Menunggu pengiriman ke WhatsApp Gateway.",
    )

    if not spawn_worker:
        return log_entry.id

    if 'test' in sys.argv:
        _eksekusi_kirim(tujuan_role, nomor_wa, jenis_event, pesan, referensi_kode, log_id=log_entry.id)
    else:
        t = threading.Thread(
            target=_eksekusi_kirim,
            args=(tujuan_role, nomor_wa, jenis_event, pesan, referensi_kode, log_entry.id),
            daemon=False,
        )
        t.start()
    return log_entry.id


def proses_antrean_wa_tertunda(limit: int = 50) -> int:
    """Memproses ulang antrean outbox LogNotifikasiWA yang masih berstatus 'dijadwalkan'."""
    antrean = list(
        LogNotifikasiWA.objects.filter(status_kirim="dijadwalkan")
        .exclude(jenis_event="reset_password_otp")
        .order_by("waktu_kirim", "id")[:limit]
    )
    diproses = 0
    for item in antrean:
        _eksekusi_kirim(
            item.tujuan_role,
            item.nomor_tujuan,
            item.jenis_event,
            item.pesan,
            item.referensi_kode,
            log_id=item.id,
        )
        diproses += 1
    return diproses




def _render_template_db(kode: str, default_judul: str, default_isi: str, context: dict) -> str:
    from .models import DEFAULT_TEMPLATE_WA, TemplatePesanWA
    if kode in DEFAULT_TEMPLATE_WA:
        tpl = TemplatePesanWA.objects.filter(kode=kode).first()
        teks = (tpl.isi if tpl and tpl.isi.strip() else default_isi)
    else:
        teks = default_isi
    for k, v in context.items():
        teks = teks.replace("{" + k + "}", str(v if v is not None else ""))
    return teks

def _nomor_wa_staff_aktif(role: str, fallback_env_key: str) -> list[str]:
    """Ambil daftar nomor WA dari akun staff aktif di DB; fallback ke .env jika kosong."""
    from django.contrib.auth.models import User
    nomor_list: list[str] = []
    users = User.objects.filter(profiluser__role=role, is_active=True).order_by("id")
    for u in users:
        raw = (u.username or "").strip()
        if "@" in raw:
            continue
        norm = normalisasi_nomor_wa(raw)
        if len(norm) >= 9 and norm not in nomor_list:
            nomor_list.append(norm)
    if nomor_list:
        return nomor_list
    fallback = normalisasi_nomor_wa(getattr(settings, fallback_env_key, ""))
    return [fallback] if len(fallback) >= 9 else []


# === TEMPLATE EVENT NOTIFIKASI ===

def wa_bukti_diunggah(bukti):
    daftar_pengurus = _nomor_wa_staff_aktif("pengurus", "WA_PENGURUS")
    if not daftar_pengurus:
        return
    t = bukti.tagihan
    kamar = t.kamar.nomor_kamar if t.kamar else (t.penghuni.kamar.nomor_kamar if t.penghuni and t.penghuni.kamar else "-")
    pengaju = (
        (bukti.diunggah_oleh.user.first_name or bukti.diunggah_oleh.user.username)
        if bukti.diunggah_oleh and bukti.diunggah_oleh.user
        else (t.nama_penghuni_snapshot or "Penghuni")
    )
    total = float(t.nominal or 0) + float(t.denda or 0)
    pesan = (
        f"*[Kos Putra Raffasya]*\n"
        f"Bukti pembayaran baru diunggah:\n"
        f"• Kamar: {kamar} ({pengaju})\n"
        f"• Periode: {t.periode}\n"
        f"• Total Tagihan: {_rp(total)}\n"
        f"Silakan cek & verifikasi di panel pengurus."
    )
    for no_pengurus in daftar_pengurus:
        kirim_wa_async("pengurus", no_pengurus, "bukti_pembayaran_baru", pesan)


def wa_verifikasi_pembayaran(bukti, aksi: str, catatan: str = ""):
    t = bukti.tagihan
    kamar = t.kamar.nomor_kamar if t.kamar else "-"
    total = float(t.nominal or 0) + float(t.denda or 0)
    for p in _penerima_kamar(t):
        nama = p.user.first_name or p.user.username
        if aksi == "terima":
            from django.utils.timezone import localdate
            tgl_bayar = localdate().strftime("%d-%m-%Y")
            pesan = _render_template_db(
                "kuitansi",
                "Kuitansi Pembayaran Lunas",
                "*[Kos Putra Raffasya - KUITANSI LUNAS]*\nHalo *{nama}*, pembayaran sewa *Kamar {kamar}* periode *{periode}* sebesar *{total}* telah *DIVERIFIKASI & LUNAS* pada tanggal *{tanggal_bayar}*.\n\nTerima kasih telah melakukan pembayaran tepat waktu.",
                {"nama": nama, "kamar": kamar, "periode": t.periode, "nominal": _rp(t.nominal), "denda": _rp(t.denda), "total": _rp(total), "tanggal_bayar": tgl_bayar},
            )
            kirim_wa_async("penghuni", p.no_kontak, "pembayaran_lunas", pesan)
        else:
            alasan = f"\nCatatan: {catatan}" if catatan else ""
            pesan = _render_template_db(
                "pembayaran_ditolak",
                "Notifikasi Bukti Pembayaran Ditolak",
                "*[Kos Putra Raffasya]*\nHalo *{nama}*, bukti pembayaran *Kamar {kamar}* periode *{periode}* *DITOLAK* pengurus.{catatan}\nSilakan unggah ulang bukti pembayaran yang sesuai di portal penghuni.",
                {"nama": nama, "kamar": kamar, "periode": t.periode, "catatan": alasan},
            )
            kirim_wa_async("penghuni", p.no_kontak, "pembayaran_ditolak", pesan)


def wa_ajukan_perpanjangan(tagihan):
    daftar_pengurus = _nomor_wa_staff_aktif("pengurus", "WA_PENGURUS")
    if not daftar_pengurus:
        return
    kamar = tagihan.kamar.nomor_kamar if tagihan.kamar else "-"
    nama = tagihan.penghuni.user.first_name or tagihan.penghuni.user.username
    pesan = (
        f"*[Kos Putra Raffasya]*\n"
        f"Pengajuan perpanjangan jatuh tempo:\n"
        f"• Kamar: {kamar} ({nama})\n"
        f"• Periode: {tagihan.periode}\n"
        f"• Minta undur s/d: {_tgl_id(tagihan.tanggal_perpanjangan)}\n"
        f"• Alasan: {tagihan.alasan_perpanjangan}"
    )
    for no_pengurus in daftar_pengurus:
        kirim_wa_async("pengurus", no_pengurus, "ajukan_dispensasi", pesan)


def wa_respon_perpanjangan(tagihan, aksi: str):
    kamar = tagihan.kamar.nomor_kamar if tagihan.kamar else "-"
    for p in _penerima_kamar(tagihan):
        nama = p.user.first_name or p.user.username
        if aksi == "setujui":
            jt_baru = tagihan.tanggal_perpanjangan or tagihan.jatuh_tempo
            pesan = _render_template_db(
                "dispensasi_disetujui",
                "Persetujuan Perpanjangan Jatuh Tempo",
                "*[Kos Putra Raffasya]*\nHalo *{nama}*, pengajuan perpanjangan jatuh tempo *Kamar {kamar}* ({periode}) *DISETUJUI* hingga *{jatuh_tempo}*.",
                {"nama": nama, "kamar": kamar, "periode": tagihan.periode, "jatuh_tempo": _tgl_id(jt_baru)},
            )
            kirim_wa_async("penghuni", p.no_kontak, "dispensasi_disetujui", pesan)
        else:
            pesan = (
                f"*[Kos Putra Raffasya]*\n"
                f"Halo {nama}, pengajuan perpanjangan jatuh tempo *Kamar {kamar}* ({tagihan.periode}) *BELUM DAPAT DISETUJUI*. Jatuh tempo tetap *{_tgl_id(tagihan.jatuh_tempo)}*."
            )
            kirim_wa_async("penghuni", p.no_kontak, "dispensasi_ditolak", pesan)


def wa_keluhan_baru(keluhan):
    daftar_pengurus = _nomor_wa_staff_aktif("pengurus", "WA_PENGURUS")
    if not daftar_pengurus:
        return
    nama = keluhan.penghuni.user.first_name or keluhan.penghuni.user.username
    kamar = keluhan.penghuni.kamar.nomor_kamar if keluhan.penghuni.kamar else "-"
    kat = keluhan.kategori.nama if keluhan.kategori else "Umum"
    pesan = (
        f"*[Kos Putra Raffasya]*\n"
        f"Keluhan baru masuk:\n"
        f"• Kamar: {kamar} ({nama})\n"
        f"• Kategori: {kat}\n"
        f"• Kendala: {keluhan.deskripsi}"
    )
    for no_pengurus in daftar_pengurus:
        kirim_wa_async("pengurus", no_pengurus, "keluhan_baru", pesan)


def wa_keluhan_update_pengurus(keluhan, status_sebelumnya: str, eskalasi_sebelumnya: bool):
    nama = keluhan.penghuni.user.first_name or keluhan.penghuni.user.username
    kamar = keluhan.penghuni.kamar.nomor_kamar if keluhan.penghuni.kamar else "-"
    kat = keluhan.kategori.nama if keluhan.kategori else "Umum"

    # 1. Notifikasi ke penghuni jika status berubah ke diproses atau selesai
    if keluhan.status != status_sebelumnya and keluhan.status in ["diproses", "selesai"]:
        label = "SEDANG DIPROSES" if keluhan.status == "diproses" else "SELESAI DITANGANI"
        catatan = f"\nCatatan pengurus: {keluhan.catatan_tindak_lanjut}" if keluhan.catatan_tindak_lanjut else ""
        pesan_penghuni = (
            f"*[Kos Putra Raffasya]*\n"
            f"Halo {nama}, laporan keluhan *{kat}* (Kamar {kamar}) saat ini berstatus *{label}*.{catatan}"
        )
        kirim_wa_async("penghuni", keluhan.penghuni.no_kontak, f"keluhan_{keluhan.status}", pesan_penghuni)

    # 2. Notifikasi ke pemilik jika baru diteruskan ke pemilik
    daftar_pemilik = _nomor_wa_staff_aktif("pemilik", "WA_PEMILIK")
    if daftar_pemilik and keluhan.dieskalasi_pemilik and not eskalasi_sebelumnya and keluhan.status != "selesai":
        ajuan_txt = f"• Pengajuan Dana: *{_rp(keluhan.nominal_pengajuan)}*\n" if float(keluhan.nominal_pengajuan or 0) > 0 else "• Pengajuan Dana: Tidak mengajukan dana\n"
        cat_ajuan = f"• Rincian: {keluhan.catatan_pengajuan}\n" if keluhan.catatan_pengajuan else ""
        pesan_pemilik = (
            f"*[Kos Putra Raffasya]*\n"
            f"Pengurus meneruskan laporan kerusakan fasilitas:\n"
            f"• Kamar: {kamar} ({nama})\n"
            f"• Kategori: {kat}\n"
            f"• Deskripsi: {keluhan.deskripsi}\n"
            f"{ajuan_txt}{cat_ajuan}"
            f"Silakan tinjau & beri feedback di panel pemilik."
        )
        for no_pemilik in daftar_pemilik:
            kirim_wa_async("pemilik", no_pemilik, "eskalasi_keluhan_pemilik", pesan_pemilik)


def wa_keluhan_respon_pemilik(keluhan):
    daftar_pengurus = _nomor_wa_staff_aktif("pengurus", "WA_PENGURUS")
    if not daftar_pengurus:
        return
    kamar = keluhan.penghuni.kamar.nomor_kamar if keluhan.penghuni.kamar else "-"
    kat = keluhan.kategori.nama if keluhan.kategori else "Umum"
    cair = float(keluhan.nominal_pencairan or 0)
    status_label = {
        "dicairkan": f"DISETUJUI & DICAIRKAN ({_rp(cair)})" if cair > 0 else "DISETUJUI PEMILIK",
        "dicairkan_sebagian": f"DICAIRKAN SEBAGIAN ({_rp(cair)})",
        "ditolak": "DITOLAK / DITUNDA PEMILIK",
    }.get(keluhan.status_pemilik, keluhan.status_pemilik)
    catatan = f"\nCatatan pemilik: {keluhan.catatan_pemilik}" if keluhan.catatan_pemilik else ""
    pesan = (
        f"*[Kos Putra Raffasya]*\n"
        f"Respon pemilik untuk keluhan *Kamar {kamar}* ({kat}):\n"
        f"• Keputusan: *{status_label}*{catatan}"
    )
    for no_pengurus in daftar_pengurus:
        kirim_wa_async("pengurus", no_pengurus, "respon_keluhan_pemilik", pesan)


def wa_pengingat_tagihan_manual(tagihan) -> int:
    kamar = tagihan.kamar.nomor_kamar if tagihan.kamar else "-"
    pokok = float(tagihan.nominal or 0)
    denda = float(tagihan.denda or 0)
    if denda <= 0 and tagihan.status != "lunas":
        _, denda_berjalan = tagihan.hitung_denda_pada()
        denda = float(denda_berjalan or 0)
    total = pokok + denda
    jatuh_tempo_efektif = tagihan.tanggal_perpanjangan if (tagihan.status_perpanjangan == "disetujui" and tagihan.tanggal_perpanjangan) else tagihan.jatuh_tempo
    penerima = _penerima_kamar(tagihan)
    terkirim = 0
    for p in penerima:
        if not p.no_kontak:
            continue
        nama = p.user.first_name or p.user.username
        info_denda = f" (termasuk denda keterlambatan {_rp(denda)})" if denda > 0 else ""
        status_txt = " *TERLAMBAT*" if denda > 0 or tagihan.status == "terlambat" else ""
        from django.conf import settings as dj_settings
        link_login = getattr(dj_settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")
        pesan = _render_template_db(
            "tagihan",
            "Pengingat & Rincian Tagihan",
            "*[Kos Putra Raffasya]*\nHalo *{nama}*, berikut rincian tagihan sewa *Kamar {kamar}* periode *{periode}*:\n\n• Pokok Sewa: {nominal}\n• Denda Keterlambatan: {denda}\n• Total Tagihan: *{total}*\n• Jatuh Tempo: *{jatuh_tempo}*\n\nSilakan lakukan pembayaran dan unggah bukti transfer melalui portal penghuni: {link_login}",
            {
                "nama": nama,
                "kamar": kamar,
                "periode": tagihan.periode,
                "nominal": _rp(pokok),
                "denda": _rp(denda),
                "total": _rp(total),
                "jatuh_tempo": _tgl_id(jatuh_tempo_efektif),
                "link_login": link_login,
            },
        )
        kirim_wa_async("penghuni", p.no_kontak, "pengingat_tagihan_manual", pesan)
        terkirim += 1
    return terkirim
