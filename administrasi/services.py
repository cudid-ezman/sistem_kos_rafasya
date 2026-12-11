from django.utils.dateparse import parse_date
import calendar
import re
from datetime import date, timedelta
from django.contrib.auth.models import User
from django.db.models import Q
from django.utils.timezone import localdate
from administrasi.models import Kamar, Penghuni, Tagihan, sinkron_status_kamar


BULAN_MAP = {
    'januari': 1, 'january': 1, 'jan': 1,
    'februari': 2, 'february': 2, 'feb': 2,
    'maret': 3, 'march': 3, 'mar': 3,
    'april': 4, 'apr': 4,
    'mei': 5, 'may': 5,
    'juni': 6, 'june': 6, 'jun': 6,
    'juli': 7, 'july': 7, 'jul': 7,
    'agustus': 8, 'august': 8, 'agu': 8, 'agt': 8, 'aug': 8,
    'september': 9, 'sep': 9, 'sept': 9,
    'oktober': 10, 'october': 10, 'okt': 10, 'oct': 10,
    'november': 11, 'nov': 11,
    'desember': 12, 'december': 12, 'des': 12, 'dec': 12,
}


NAMA_BULAN_ID = [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]


def _parse_bulan_tahun_periode(periode_str, tahun_default, bulan_sekarang=None):
    teks = (periode_str or '').strip().lower()
    # Format YYYY-MM atau YYYY/MM
    m_iso = re.match(r'^(\d{4})[-/](\d{1,2})$', teks)
    if m_iso:
        thn, bln = int(m_iso.group(1)), int(m_iso.group(2))
        return (thn, bln) if 1 <= bln <= 12 else None

    # Format angka bulan: "1 2026", "01/2026", "1"
    m_num = re.match(r'^(\d{1,2})(?:[\s/-]+(\d{4}))?$', teks)
    if m_num:
        bln = int(m_num.group(1))
        if not (1 <= bln <= 12):
            return None
        if m_num.group(2):
            thn = int(m_num.group(2))
        else:
            thn = tahun_default + 1 if (bulan_sekarang and bln < bulan_sekarang) else tahun_default
        return (thn, bln)

    # Format nama bulan: "Januari 2027", "Jan 2027", "Januari"
    m = re.search(r'([a-z]+)\s*(\d{4})?', teks)
    if not m:
        return None
    bulan = BULAN_MAP.get(m.group(1))
    if not bulan:
        return None
    if m.group(2):
        tahun = int(m.group(2))
    else:
        tahun = tahun_default + 1 if (bulan_sekarang and bulan < bulan_sekarang) else tahun_default
    return (tahun, bulan)


def _tanggal_siklus_pada_bulan(tanggal_masuk, tahun, bulan):
    hari_maks = calendar.monthrange(tahun, bulan)[1]
    return date(tahun, bulan, min(tanggal_masuk.day, hari_maks))


def _jatuh_tempo_siklus_masuk(tanggal_masuk, tanggal_acuan):
    """Menentukan tanggal jatuh tempo berdasarkan hari dari tanggal_masuk penghuni."""
    tahun = tanggal_acuan.year
    bulan = tanggal_acuan.month
    kandidat = _tanggal_siklus_pada_bulan(tanggal_masuk, tahun, bulan)

    if kandidat < tanggal_acuan - timedelta(days=7):
        if bulan == 12:
            tahun += 1
            bulan = 1
        else:
            bulan += 1
        kandidat = _tanggal_siklus_pada_bulan(tanggal_masuk, tahun, bulan)
    return kandidat


def _norm_wa_lokal(nomor: str) -> str:
    digits = re.sub(r'\D', '', str(nomor or ''))
    if not digits:
        return ''
    if digits.startswith('62'):
        return '0' + digits[2:]
    if digits.startswith('8'):
        return '0' + digits
    return digits


def _cari_user_dari_wa_atau_username(identitas: str):
    raw = (identitas or '').strip()
    if not raw:
        return None
    wa_lokal = _norm_wa_lokal(raw)
    digits = re.sub(r'\D', '', raw)
    kandidat = {raw}
    if wa_lokal:
        kandidat.add(wa_lokal)
        if wa_lokal.startswith('0'):
            kandidat.add('62' + wa_lokal[1:])
    if digits:
        kandidat.add(digits)
    u = User.objects.filter(username__in=list(kandidat)).first()
    if u:
        return u
    p = Penghuni.objects.select_related('user').filter(no_kontak__in=list(kandidat)).first()
    return p.user if p else None


def _ambil_nomor_wa_user(user) -> str:
    p = getattr(user, 'penghuni', None)
    if p and getattr(p, 'no_kontak', ''):
        return p.no_kontak.strip()
    digits = re.sub(r'\D', '', user.username or '')
    if len(digits) >= 9:
        return digits
    return ''


def _sinkron_status_kamar(kamar):
    sinkron_status_kamar(kamar)


def _label_penghuni_kamar(kamar, fallback_penghuni=None, nominal=None):
    if not kamar:
        if fallback_penghuni and fallback_penghuni.user:
            return (fallback_penghuni.user.first_name or fallback_penghuni.user.username).strip()
        return "-"
    harga_berdua = getattr(kamar, 'harga_berdua', 800000) or 800000
    is_berdua = (nominal >= harga_berdua) if nominal is not None else (kamar.tipe == 'berdua')
    if is_berdua:
        penghuni_aktif = list(
            Penghuni.objects.filter(kamar=kamar, status_aktif=True)
            .select_related('user')
            .order_by('tanggal_masuk', 'id')
        )
        if len(penghuni_aktif) > 1:
            return " & ".join(
                (p.user.first_name or p.user.username).strip() for p in penghuni_aktif
            )
    if fallback_penghuni and fallback_penghuni.user:
        return (fallback_penghuni.user.first_name or fallback_penghuni.user.username).strip()
    penghuni_pertama = (
        Penghuni.objects.filter(kamar=kamar, status_aktif=True)
        .select_related('user')
        .order_by('tanggal_masuk', 'id')
        .first()
    )
    if penghuni_pertama and penghuni_pertama.user:
        return (penghuni_pertama.user.first_name or penghuni_pertama.user.username).strip()
    return "-"


def _pastikan_tagihan_kamar_aktif(kamar, penghuni_referensi=None):
    if not kamar:
        return
    penghuni_utama = (
        Penghuni.objects.filter(kamar=kamar, status_aktif=True)
        .order_by('tanggal_masuk', 'id')
        .first()
    ) or penghuni_referensi
    if not penghuni_utama:
        return

    hari_ini = localdate()
    tgl_masuk = penghuni_utama.tanggal_masuk
    if isinstance(tgl_masuk, str):
        tgl_masuk = parse_date(tgl_masuk) or hari_ini

    # Jika tanggal masuk berada di bulan/tahun mendatang (mis. 2027), terbitkan tagihan untuk periode tanggal masuk tersebut
    if (tgl_masuk.year, tgl_masuk.month) > (hari_ini.year, hari_ini.month):
        periode_target = f"{NAMA_BULAN_ID[tgl_masuk.month]} {tgl_masuk.year}"
        jatuh_tempo_target = tgl_masuk
    else:
        periode_target = f"{NAMA_BULAN_ID[hari_ini.month]} {hari_ini.year}"
        jatuh_tempo_target = _jatuh_tempo_siklus_masuk(tgl_masuk, hari_ini)

    tagihan_target = Tagihan.objects.filter(
        Q(kamar=kamar) | Q(penghuni__kamar=kamar),
        periode__iexact=periode_target,
    ).first()

    nominal = kamar.harga_sewa
    if not tagihan_target:
        Tagihan.objects.create(
            penghuni=penghuni_utama,
            kamar=kamar,
            nama_penghuni_snapshot=_label_penghuni_kamar(kamar, penghuni_utama, nominal),
            periode=periode_target,
            nominal=nominal,
            jatuh_tempo=jatuh_tempo_target,
            status='belum_dibayar'
        )
    elif tagihan_target.status in ['belum_dibayar', 'terlambat', 'ditolak']:
        tagihan_target.nominal = nominal
        tagihan_target.kamar = kamar
        tagihan_target.jatuh_tempo = jatuh_tempo_target
        tagihan_target.nama_penghuni_snapshot = _label_penghuni_kamar(kamar, penghuni_utama, nominal)
        tagihan_target.save(update_fields=['nominal', 'kamar', 'jatuh_tempo', 'nama_penghuni_snapshot'])
    elif tagihan_target.status == 'lunas' and penghuni_referensi and penghuni_referensi.pk != tagihan_target.penghuni_id:
        selisih = max(0, nominal - (tagihan_target.nominal or 0))
        if selisih > 0 and not Tagihan.objects.filter(penghuni=penghuni_referensi, kamar=kamar, periode__iexact=periode_target).exists():
            tgl_ref = penghuni_referensi.tanggal_masuk
            jt_ref = tgl_ref if (tgl_ref.year, tgl_ref.month) > (hari_ini.year, hari_ini.month) else _jatuh_tempo_siklus_masuk(tgl_ref, hari_ini)
            Tagihan.objects.create(
                penghuni=penghuni_referensi,
                kamar=kamar,
                nama_penghuni_snapshot=f"{(penghuni_referensi.user.first_name or penghuni_referensi.user.username).strip()} (Tambahan Berdua)",
                periode=periode_target,
                nominal=selisih,
                jatuh_tempo=jt_ref,
                status='belum_dibayar'
            )


def _rapikan_nama_kategori(raw: str) -> str:
    bersih = re.sub(r'\s+', ' ', (raw or '').strip())
    if not bersih:
        return ''
    return ' '.join(w if w.isupper() and len(w) <= 4 else w.capitalize() for w in bersih.split(' '))


def validasi_password_kuat(password: str, user=None):
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjangoValidationError

    if not password or len(password) < 8:
        return 'Kata sandi minimal 8 karakter.'
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        pesan_list = []
        for err in exc.error_list:
            code = getattr(err, 'code', '')
            if code == 'password_too_short':
                pesan_list.append('Kata sandi minimal 8 karakter.')
            elif code == 'password_too_common':
                pesan_list.append('Kata sandi terlalu umum dan mudah ditebak. Gunakan kombinasi huruf dan angka yang lebih unik.')
            elif code == 'password_entirely_numeric':
                pesan_list.append('Kata sandi tidak boleh hanya berisi angka. Campurkan dengan huruf.')
            elif code == 'password_too_similar':
                pesan_list.append('Kata sandi terlalu mirip dengan nama atau nomor WhatsApp akun Anda.')
            else:
                pesan_list.append(str(err.message))
        return pesan_list[0] if pesan_list else 'Kata sandi tidak memenuhi standar keamanan.'
    return None
