import re
from django.conf import settings
from django.db.models import DecimalField, F, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.timezone import localdate
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from administrasi.models import (
    BuktiPembayaran,
    DEFAULT_TEMPLATE_WA,
    Keluhan,
    PemasukanLain,
    Pengeluaran,
    ProfilUser,
    Tagihan,
    TemplatePesanWA,
)
from administrasi.whatsapp import normalisasi_nomor_wa
from ..permissions import IsPemilik, IsPengurus
from ..serializers import PemasukanLainSerializer, PengeluaranSerializer, TagihanSerializer


def _parse_bulan_param(bulan_str: str):
    m = re.match(r'^(\d{4})-(0[1-9]|1[0-2])$', (bulan_str or '').strip())
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


# ============================================================================
# 7. LAPORAN KEUANGAN (LABA RUGI), KONTAK PENGURUS & TEMPLATE WA
# ============================================================================
@api_view(['GET'])
@permission_classes([IsPemilik])
def laporan_keuangan_api(request):
    hari_ini = localdate()
    Pengeluaran.pastikan_template_bulan(hari_ini.year, hari_ini.month)

    bulan_param = _parse_bulan_param(request.query_params.get('bulan', ''))
    if bulan_param:
        Pengeluaran.pastikan_template_bulan(bulan_param[0], bulan_param[1])

    tagihan_lunas = Tagihan.objects.select_related('kamar', 'penghuni__user').filter(status='lunas').order_by('-id')
    total_sewa = float(
        tagihan_lunas.aggregate(
            total=Sum(
                Coalesce(F('nominal'), Value(0), output_field=DecimalField())
                + Coalesce(F('denda'), Value(0), output_field=DecimalField())
            )
        )['total']
        or 0
    )

    bukti_diterima = {}
    for b in BuktiPembayaran.objects.filter(tagihan__in=tagihan_lunas, status='diterima').order_by('id'):
        bukti_diterima[b.tagihan_id] = b

    transaksi = TagihanSerializer(tagihan_lunas, many=True).data
    for item in transaksi:
        b = bukti_diterima.get(item['id'])
        item['tanggal_bayar'] = b.tanggal_bayar if b else None
        item['tanggal_verifikasi'] = b.tanggal_verifikasi if b else None

    qs_pemasukan_lain = PemasukanLain.objects.all().order_by('-tanggal', '-id')
    pemasukan_lain = PemasukanLainSerializer(qs_pemasukan_lain, many=True).data
    total_pemasukan_lain = float(sum(float(x.nominal or 0) for x in qs_pemasukan_lain))

    qs_pengeluaran = Pengeluaran.objects.all().order_by('-tanggal', 'id')
    daftar_pengeluaran = list(PengeluaranSerializer(qs_pengeluaran, many=True).data)

    # Gabungkan pencairan dana perbaikan dari Keluhan secara otomatis (tanpa duplikasi input)
    keluhan_cair = (
        Keluhan.objects.select_related('kategori', 'penghuni__kamar', 'penghuni__user')
        .filter(
            status_pemilik__in=['dicairkan', 'dicairkan_sebagian'],
            nominal_pencairan__gt=0,
        )
        .order_by('-tanggal_pencairan', '-id')
    )
    for k in keluhan_cair:
        waktu_cair = k.tanggal_pencairan or k.tanggal_kirim
        tgl_cair = timezone.localtime(waktu_cair).date() if waktu_cair else hari_ini
        nomor_kmr = getattr(getattr(k.penghuni, 'kamar', None), 'nomor_kamar', None)
        nama_kat = getattr(k.kategori, 'nama', None) or 'Perbaikan'
        ringkas_desk = (k.deskripsi or '').strip()
        if len(ringkas_desk) > 70:
            ringkas_desk = ringkas_desk[:67] + '...'
        label_kamar = f" (Kamar {nomor_kmr})" if nomor_kmr else ""
        daftar_pengeluaran.append({
            'id': f"keluhan-{k.id}",
            'keluhan_id': k.id,
            'tanggal': tgl_cair.isoformat(),
            'periode_bulan': f"{tgl_cair.year:04d}-{tgl_cair.month:02d}",
            'kategori': 'perbaikan',
            'kode_template': '',
            'keterangan': f"Perbaikan {nama_kat}{label_kamar}: {ringkas_desk}",
            'nominal': float(k.nominal_pencairan or 0),
            'is_rutin': False,
            'sumber': 'keluhan',
            'readonly': True,
        })

    daftar_pengeluaran.sort(key=lambda x: (str(x.get('tanggal') or ''), str(x.get('id') or '')), reverse=True)

    total_pemasukan = total_sewa + total_pemasukan_lain
    total_pengeluaran = float(sum(float(x.get('nominal') or 0) for x in daftar_pengeluaran))
    laba_rugi = total_pemasukan - total_pengeluaran

    return Response({
        'total_pemasukan': total_pemasukan,
        'total_sewa': total_sewa,
        'total_pemasukan_lain': total_pemasukan_lain,
        'total_pengeluaran': total_pengeluaran,
        'laba_rugi': laba_rugi,
        'transaksi': transaksi,
        'pemasukan_lain': pemasukan_lain,
        'pengeluaran': daftar_pengeluaran,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsPemilik])
def pengeluaran_list_create_api(request):
    if request.method == 'GET':
        bulan_param = _parse_bulan_param(request.query_params.get('bulan', ''))
        if bulan_param:
            Pengeluaran.pastikan_template_bulan(bulan_param[0], bulan_param[1])
            periode = f"{bulan_param[0]:04d}-{bulan_param[1]:02d}"
            qs = Pengeluaran.objects.filter(periode_bulan=periode).order_by('id')
        else:
            qs = Pengeluaran.objects.all().order_by('-tanggal', '-id')
        return Response(PengeluaranSerializer(qs, many=True).data)

    serializer = PengeluaranSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    tgl = serializer.validated_data['tanggal']
    obj = serializer.save(
        periode_bulan=f"{tgl.year:04d}-{tgl.month:02d}",
        kode_template='',
        is_rutin=False,
    )
    return Response(PengeluaranSerializer(obj).data, status=201)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsPemilik])
def pengeluaran_detail_api(request, pk):
    obj = Pengeluaran.objects.filter(pk=pk).first()
    if not obj:
        return Response({'detail': 'Data pengeluaran tidak ditemukan.'}, status=404)

    if request.method == 'DELETE':
        if obj.is_rutin:
            return Response(
                {'detail': 'Pos pengeluaran rutin bulanan tidak dapat dihapus; ubah nominalnya menjadi 0 jika tidak ada biaya.'},
                status=400,
            )
        obj.delete()
        return Response(status=204)

    data_update = {}
    if 'nominal' in request.data:
        data_update['nominal'] = request.data['nominal']
    if 'keterangan' in request.data:
        data_update['keterangan'] = request.data['keterangan']
    if 'kategori' in request.data and not obj.is_rutin:
        data_update['kategori'] = request.data['kategori']
    if 'tanggal' in request.data:
        data_update['tanggal'] = request.data['tanggal']

    serializer = PengeluaranSerializer(obj, data=data_update, partial=True)
    serializer.is_valid(raise_exception=True)
    updated = serializer.save()
    if 'tanggal' in data_update:
        tgl = updated.tanggal
        updated.periode_bulan = f"{tgl.year:04d}-{tgl.month:02d}"
        updated.save(update_fields=['periode_bulan'])
    return Response(PengeluaranSerializer(updated).data)


@api_view(['GET', 'POST'])
@permission_classes([IsPemilik])
def pemasukan_lain_list_create_api(request):
    if request.method == 'GET':
        qs = PemasukanLain.objects.all().order_by('-tanggal', '-id')
        return Response(PemasukanLainSerializer(qs, many=True).data)

    serializer = PemasukanLainSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    obj = serializer.save()
    return Response(PemasukanLainSerializer(obj).data, status=201)


@api_view(['DELETE'])
@permission_classes([IsPemilik])
def pemasukan_lain_detail_api(request, pk):
    obj = PemasukanLain.objects.filter(pk=pk).first()
    if not obj:
        return Response({'detail': 'Data pemasukan lain tidak ditemukan.'}, status=404)
    obj.delete()
    return Response(status=204)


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
