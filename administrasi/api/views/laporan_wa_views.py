from administrasi.models import PasswordResetOTP
from datetime import timedelta
from django.utils.timezone import now
from django.db import transaction
from django.db.models import Sum, Q, F
from django.contrib.auth.models import User
from rest_framework import generics, status, serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from django.conf import settings
from django.core.mail import send_mail
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework_simplejwt.views import TokenObtainPairView
from datetime import date
import calendar
import re
from administrasi.models import (
    ProfilUser, Kamar, Penghuni, Tagihan, BuktiPembayaran, Denda, KategoriKeluhan, Keluhan, RiwayatStatusKeluhan, Informasi
)
from ..serializers import (
    KamarSerializer, PenghuniSerializer, TagihanSerializer,
    BuktiPembayaranSerializer, KategoriKeluhanSerializer, KeluhanSerializer, 
    CustomTokenObtainPairSerializer, AkunStaffSerializer, InformasiSerializer
)
from ..permissions import IsPengurus, IsPemilik
from administrasi.whatsapp import (
    wa_bukti_diunggah,
    wa_verifikasi_pembayaran,
    wa_ajukan_perpanjangan,
    wa_respon_perpanjangan,
    wa_pengingat_tagihan_manual,
    wa_keluhan_baru,
    wa_keluhan_update_pengurus,
    wa_keluhan_respon_pemilik,
)
from administrasi.services import (
    BULAN_MAP,
    NAMA_BULAN_ID,
    _parse_bulan_tahun_periode,
    _tanggal_siklus_pada_bulan,
    _jatuh_tempo_siklus_masuk,
)
from administrasi.services import (
    NAMA_BULAN_ID,
    _parse_bulan_tahun_periode,
    _tanggal_siklus_pada_bulan,
    _jatuh_tempo_siklus_masuk,
    _norm_wa_lokal,
    _cari_user_dari_wa_atau_username,
    _ambil_nomor_wa_user,
    _sinkron_status_kamar,
    _label_penghuni_kamar,
    _pastikan_tagihan_kamar_aktif,
    _rapikan_nama_kategori,
)


@api_view(['GET'])
@permission_classes([IsPemilik])
# ============================================================================
# 7. LAPORAN KEUANGAN, KELOLA STAF, INFORMASI & TEMPLATE WA
# ============================================================================

def laporan_keuangan_api(request):
    tagihan_lunas = Tagihan.objects.filter(status='lunas').order_by('-id')
    total_pemasukan = (
        tagihan_lunas.aggregate(total=Sum(F('nominal') + F('denda')))['total'] or 0
    )

    # Tanggal pembayaran diambil dari bukti yang diterima (jika ada beberapa, yang terbaru dipakai)
    bukti_diterima = {}
    for b in BuktiPembayaran.objects.filter(tagihan__in=tagihan_lunas, status='diterima').order_by('id'):
        bukti_diterima[b.tagihan_id] = b

    transaksi = TagihanSerializer(tagihan_lunas, many=True).data
    for item in transaksi:
        b = bukti_diterima.get(item['id'])
        item['tanggal_bayar'] = b.tanggal_bayar if b else None
        item['tanggal_verifikasi'] = b.tanggal_verifikasi if b else None

    return Response({
        'total_pemasukan': total_pemasukan,
        'transaksi': transaksi
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def kontak_pengurus_api(request):
    from administrasi.whatsapp import normalisasi_nomor_wa
    raw = getattr(settings, 'WA_PENGURUS', '') or ''
    if not raw:
        env_file = settings.BASE_DIR / '.env'
        if env_file.exists():
            for line in env_file.read_text(encoding='utf-8').splitlines():
                line = line.strip()
                if line.startswith('WA_PENGURUS='):
                    raw = line.split('=', 1)[1].strip().strip('"').strip("'")
                    break
    wa = normalisasi_nomor_wa(raw)
    return Response({'wa_pengurus': wa})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def template_wa_list_api(request):
    from administrasi.models import DEFAULT_TEMPLATE_WA, TemplatePesanWA
    items = TemplatePesanWA.pastikan_default()
    data = []
    for item in items:
        meta = DEFAULT_TEMPLATE_WA.get(item.kode, {})
        data.append({
            'kode': item.kode,
            'judul': item.judul,
            'deskripsi': meta.get('deskripsi', ''),
            'variabel': meta.get('variabel', ''),
            'isi': item.isi,
            'isi_default': meta.get('isi', ''),
            'diperbarui_pada': item.diperbarui_pada,
        })
    return Response(data)


@api_view(['PUT', 'PATCH', 'POST'])
@permission_classes([IsAuthenticated])
def template_wa_detail_api(request, kode):
    from administrasi.models import DEFAULT_TEMPLATE_WA, TemplatePesanWA
    if kode not in DEFAULT_TEMPLATE_WA:
        return Response({'detail': 'Kode template tidak dikenali.'}, status=404)
    profil = ProfilUser.objects.filter(user=request.user).first()
    role_user = 'superadmin' if request.user.is_superuser else (profil.role if profil else '')
    if role_user not in ('pengurus', 'pemilik', 'superadmin'):
        return Response({'detail': 'Akses ditolak.'}, status=403)

    TemplatePesanWA.pastikan_default()
    obj = TemplatePesanWA.objects.get(kode=kode)
    meta = DEFAULT_TEMPLATE_WA[kode]

    if request.data.get('reset'):
        obj.judul = meta['judul']
        obj.isi = meta['isi']
        obj.save()
    else:
        isi_baru = str(request.data.get('isi', '')).strip()
        if not isi_baru:
            return Response({'detail': 'Isi template pesan tidak boleh kosong.'}, status=400)
        obj.isi = isi_baru
        obj.save()

    return Response({
        'kode': obj.kode,
        'judul': obj.judul,
        'deskripsi': meta.get('deskripsi', ''),
        'variabel': meta.get('variabel', ''),
        'isi': obj.isi,
        'isi_default': meta.get('isi', ''),
        'diperbarui_pada': obj.diperbarui_pada,
    })

