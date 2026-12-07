from django.conf import settings
from django.db.models import DecimalField, F, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from administrasi.models import BuktiPembayaran, DEFAULT_TEMPLATE_WA, ProfilUser, Tagihan, TemplatePesanWA
from administrasi.whatsapp import normalisasi_nomor_wa
from ..permissions import IsPemilik, IsPengurus
from ..serializers import TagihanSerializer


# ============================================================================
# 7. LAPORAN KEUANGAN, KONTAK PENGURUS & TEMPLATE WA
# ============================================================================
@api_view(['GET'])
@permission_classes([IsPemilik])
def laporan_keuangan_api(request):
    tagihan_lunas = Tagihan.objects.select_related('kamar', 'penghuni__user').filter(status='lunas').order_by('-id')
    total_pemasukan = (
        tagihan_lunas.aggregate(
            total=Sum(
                Coalesce(F('nominal'), Value(0), output_field=DecimalField())
                + Coalesce(F('denda'), Value(0), output_field=DecimalField())
            )
        )['total']
        or 0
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
        'transaksi': transaksi,
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def kontak_pengurus_api(request):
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
@permission_classes([IsPengurus])
def template_wa_list_api(request):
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
@permission_classes([IsPengurus])
def template_wa_detail_api(request, kode):
    if kode not in DEFAULT_TEMPLATE_WA:
        return Response({'detail': 'Kode template tidak dikenali.'}, status=404)
    profil = ProfilUser.objects.filter(user=request.user).first()
    role_user = 'superadmin' if request.user.is_superuser else (profil.role if profil else '')
    if role_user not in ('pengurus', 'superadmin'):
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
        if isi_baru == '':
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
