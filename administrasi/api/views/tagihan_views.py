from datetime import date, timedelta

from django.db import transaction
from django.db.models import Q
from django.utils.timezone import localdate
from rest_framework import generics, serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from administrasi.models import BuktiPembayaran, Denda, Kamar, Penghuni, Tagihan
from administrasi.services import (
    NAMA_BULAN_ID,
    _jatuh_tempo_siklus_masuk,
    _label_penghuni_kamar,
    _parse_bulan_tahun_periode,
    _tanggal_siklus_pada_bulan,
)
from administrasi.whatsapp import (
    wa_ajukan_perpanjangan,
    wa_bukti_diunggah,
    wa_pengingat_tagihan_manual,
    wa_respon_perpanjangan,
    wa_verifikasi_pembayaran,
)
from ..permissions import IsPengurus
from ..serializers import BuktiPembayaranSerializer, TagihanSerializer


class TagihanListCreateAPI(generics.ListCreateAPIView):
    serializer_class = TagihanSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsPengurus()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        if (hasattr(user, 'profiluser') and user.profiluser.role in ['pengurus', 'pemilik']) or user.is_superuser:
            return Tagihan.objects.all().order_by('-id')
        penghuni = Penghuni.objects.filter(user=user).first()
        if not penghuni:
            return Tagihan.objects.none()
        if penghuni.kamar:
            harga_berdua = penghuni.kamar.harga_berdua or 800000
            return Tagihan.objects.filter(
                Q(penghuni=penghuni) |
                Q(
                    penghuni__kamar=penghuni.kamar,
                    nominal__gte=harga_berdua,
                    jatuh_tempo__gte=penghuni.tanggal_masuk,
                )
            ).distinct().order_by('-id')
        return Tagihan.objects.filter(penghuni=penghuni).order_by('-id')


@api_view(['POST'])
@permission_classes([IsPengurus])
def generate_tagihan_bulanan(request):
    periode = (request.data.get('periode') or '').strip()
    if not periode:
        return Response({'detail': 'Periode wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)

    kamar_terisi = Kamar.objects.filter(penghuni__status_aktif=True).distinct().order_by('nomor_kamar')
    created_count = 0
    skipped_count = 0
    hari_ini = localdate()

    with transaction.atomic():
        for kamar in kamar_terisi:
            sudah_ada = Tagihan.objects.filter(
                penghuni__kamar=kamar,
                periode__iexact=periode
            ).exists()
            if sudah_ada:
                skipped_count += 1
                continue

            penghuni_utama = (
                Penghuni.objects.filter(kamar=kamar, status_aktif=True)
                .order_by('tanggal_masuk', 'id')
                .first()
            )
            if not penghuni_utama:
                continue

            nominal = kamar.harga_sewa
            tagihan_terakhir = (
                Tagihan.objects.filter(penghuni__kamar=kamar)
                .order_by('-jatuh_tempo', '-id')
                .first()
            )
            parsed_periode = _parse_bulan_tahun_periode(periode, hari_ini.year, hari_ini.month)
            if parsed_periode:
                jatuh_tempo = _tanggal_siklus_pada_bulan(
                    penghuni_utama.tanggal_masuk,
                    parsed_periode[0],
                    parsed_periode[1],
                )
            elif tagihan_terakhir:
                t_prev = tagihan_terakhir.jatuh_tempo
                thn_next = t_prev.year + (1 if t_prev.month == 12 else 0)
                bln_next = 1 if t_prev.month == 12 else t_prev.month + 1
                jatuh_tempo = _tanggal_siklus_pada_bulan(
                    penghuni_utama.tanggal_masuk, thn_next, bln_next
                )
            else:
                jatuh_tempo = _jatuh_tempo_siklus_masuk(penghuni_utama.tanggal_masuk, hari_ini)

            sudah_ada_bulan_ini = Tagihan.objects.filter(
                penghuni__kamar=kamar,
                jatuh_tempo__year=jatuh_tempo.year,
                jatuh_tempo__month=jatuh_tempo.month,
            ).exists()
            if sudah_ada_bulan_ini:
                skipped_count += 1
                continue

            if jatuh_tempo < penghuni_utama.tanggal_masuk or (
                tagihan_terakhir and jatuh_tempo <= tagihan_terakhir.jatuh_tempo
            ):
                skipped_count += 1
                continue

            periode_rapi = f"{NAMA_BULAN_ID[jatuh_tempo.month]} {jatuh_tempo.year}"
            Tagihan.objects.create(
                penghuni=penghuni_utama,
                kamar=kamar,
                nama_penghuni_snapshot=_label_penghuni_kamar(kamar, penghuni_utama, nominal),
                periode=periode_rapi,
                nominal=nominal,
                jatuh_tempo=jatuh_tempo,
                status='belum_dibayar',
                status_perpanjangan='tidak_ada'
            )
            created_count += 1

    pesan = f'{created_count} tagihan kamar berhasil dibuat untuk periode {periode}.'
    if skipped_count:
        pesan += f' ({skipped_count} kamar dilewati karena sudah memiliki tagihan periode ini.)'
    return Response({'detail': pesan})


class BuktiPembayaranListCreateAPI(generics.ListCreateAPIView):
    serializer_class = BuktiPembayaranSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        user = self.request.user
        if (hasattr(user, 'profiluser') and user.profiluser.role.lower() == 'pengurus') or user.is_superuser:
            return BuktiPembayaran.objects.all().order_by('-waktu_unggah')
        penghuni = Penghuni.objects.filter(user=user).first()
        if penghuni and penghuni.kamar:
            return BuktiPembayaran.objects.filter(
                Q(tagihan__penghuni__kamar=penghuni.kamar) | Q(diunggah_oleh__user=user)
            ).distinct().order_by('-waktu_unggah')
        return BuktiPembayaran.objects.filter(
            Q(tagihan__penghuni__user=user) | Q(diunggah_oleh__user=user)
        ).distinct().order_by('-waktu_unggah')

    def perform_create(self, serializer):
        tagihan = serializer.validated_data.get('tagihan')
        user = self.request.user
        is_pengurus = (hasattr(user, 'profiluser') and user.profiluser.role.lower() == 'pengurus') or user.is_superuser
        pengunggah = Penghuni.objects.filter(user=user).first()

        if not is_pengurus:
            if not pengunggah:
                raise serializers.ValidationError({'detail': 'Hanya penghuni yang dapat mengunggah bukti pembayaran.'})
            punya_akses = (tagihan.penghuni_id == pengunggah.id) or (
                pengunggah.kamar_id and (
                    tagihan.kamar_id == pengunggah.kamar_id
                    or (tagihan.penghuni and tagihan.penghuni.kamar_id == pengunggah.kamar_id)
                )
            )
            if not punya_akses:
                raise serializers.ValidationError({'detail': 'Anda tidak memiliki akses ke tagihan ini.'})

        tanggal_bayar = serializer.validated_data.get('tanggal_bayar')
        if tanggal_bayar and tanggal_bayar > localdate():
            raise serializers.ValidationError({'tanggal_bayar': 'Tanggal pembayaran tidak boleh melebihi hari ini.'})

        with transaction.atomic():
            tagihan_locked = Tagihan.objects.select_for_update().get(pk=tagihan.pk)
            if tagihan_locked.status == 'lunas':
                raise serializers.ValidationError({'detail': 'Tagihan ini sudah berstatus lunas.'})
            if tagihan_locked.status == 'menunggu_verifikasi' or BuktiPembayaran.objects.filter(
                tagihan=tagihan_locked, status__in=['menunggu_verifikasi', 'diterima']
            ).exists():
                raise serializers.ValidationError({'detail': 'Tagihan ini sudah memiliki bukti pembayaran yang menunggu verifikasi atau telah diterima.'})

            bukti = serializer.save(tagihan=tagihan_locked, status='menunggu_verifikasi', diunggah_oleh=pengunggah)
            hari_telat, nominal_denda = tagihan_locked.hitung_denda_pada(bukti.tanggal_bayar)
            tagihan_locked.hari_terlambat = hari_telat
            tagihan_locked.denda = nominal_denda
            tagihan_locked.status = 'menunggu_verifikasi'
            tagihan_locked.save(update_fields=['hari_terlambat', 'denda', 'status'])
            if nominal_denda > 0:
                Denda.objects.update_or_create(
                    tagihan=tagihan_locked,
                    defaults={'jumlah_hari': hari_telat, 'nominal': nominal_denda},
                )
            transaction.on_commit(lambda: wa_bukti_diunggah(bukti))


@api_view(['POST'])
@permission_classes([IsPengurus])
def proses_verifikasi_api(request, bukti_id):
    aksi = request.data.get('aksi')
    catatan = request.data.get('catatan_penolakan', '')

    if aksi not in ['terima', 'tolak']:
        return Response({'detail': 'Aksi tidak valid.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        bukti = BuktiPembayaran.objects.select_for_update().filter(id=bukti_id).first()
        if not bukti:
            return Response({'detail': 'Bukti pembayaran tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

        tagihan = Tagihan.objects.select_for_update().get(pk=bukti.tagihan_id)
        if bukti.status != 'menunggu_verifikasi':
            return Response(
                {'detail': 'Bukti pembayaran ini sudah diproses sebelumnya.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if tagihan.status == 'lunas':
            return Response(
                {'detail': 'Tagihan ini sudah berstatus lunas dan tidak dapat diubah.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if aksi == 'terima':
            bukti.status = 'diterima'
            hari_telat, nominal_denda = tagihan.hitung_denda_pada(bukti.tanggal_bayar)
            if (tagihan.denda or 0) > nominal_denda:
                hari_telat = int(tagihan.hari_terlambat or hari_telat)
                nominal_denda = float(tagihan.denda or 0)
            tagihan.hari_terlambat = hari_telat
            tagihan.denda = nominal_denda
            tagihan.status = 'lunas'
            if nominal_denda > 0:
                Denda.objects.update_or_create(
                    tagihan=tagihan,
                    defaults={'jumlah_hari': hari_telat, 'nominal': nominal_denda},
                )
        else:
            bukti.status = 'ditolak'
            bukti.catatan_penolakan = catatan
            hari_telat, nominal_denda = tagihan.hitung_denda_pada()
            tagihan.hari_terlambat = hari_telat
            tagihan.denda = nominal_denda
            tagihan.status = 'ditolak'

        bukti.tanggal_verifikasi = localdate()
        bukti.verifikator = request.user
        bukti.save()
        tagihan.save()

    wa_verifikasi_pembayaran(bukti, aksi, catatan)
    return Response({'detail': f'Pembayaran berhasil di-{aksi}.'})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ajukan_perpanjangan_api(request, pk):
    tagihan = Tagihan.objects.select_related('penghuni__kamar', 'penghuni__user').filter(pk=pk).first()
    if not tagihan:
        return Response({'detail': 'Tagihan tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    penghuni = Penghuni.objects.filter(user=request.user).first()
    if not penghuni:
        return Response({'detail': 'Hanya penghuni yang dapat mengajukan perpanjangan.'}, status=status.HTTP_403_FORBIDDEN)

    punya_akses = (tagihan.penghuni_id == penghuni.id) or (
        penghuni.kamar_id and tagihan.penghuni and tagihan.penghuni.kamar_id == penghuni.kamar_id
    )
    if not punya_akses:
        return Response({'detail': 'Anda tidak memiliki akses ke tagihan ini.'}, status=status.HTTP_403_FORBIDDEN)

    if tagihan.status in ['lunas', 'menunggu_verifikasi']:
        return Response({'detail': 'Tagihan yang sudah dibayar atau sedang diverifikasi tidak dapat diperpanjang.'}, status=status.HTTP_400_BAD_REQUEST)

    if tagihan.status_perpanjangan != 'tidak_ada':
        return Response({'detail': 'Pengajuan perpanjangan hanya dapat dilakukan 1 kali per tagihan.'}, status=status.HTTP_400_BAD_REQUEST)

    hari_ini = localdate()
    if hari_ini > tagihan.jatuh_tempo + timedelta(days=1):
        return Response(
            {'detail': 'Batas pengajuan perpanjangan sudah lewat (maksimal H+1 dari tanggal jatuh tempo).'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    batas_riwayat = hari_ini - timedelta(days=180)
    filter_riwayat = Q(penghuni=penghuni)
    if penghuni.kamar_id:
        filter_riwayat |= Q(penghuni__kamar_id=penghuni.kamar_id)
    jumlah_disetujui = Tagihan.objects.filter(
        filter_riwayat,
        status_perpanjangan='disetujui',
        jatuh_tempo__gte=batas_riwayat,
    ).count()
    if jumlah_disetujui >= 2:
        return Response(
            {'detail': 'Kuota dispensasi sudah mencapai batas maksimal (2 kali dalam 6 bulan terakhir).'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    tgl_str = str(request.data.get('tanggal_perpanjangan', '')).strip()
    alasan = str(request.data.get('alasan_perpanjangan', '')).strip()

    if not tgl_str:
        return Response({'detail': 'Tanggal perpanjangan wajib dipilih.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        tgl_baru = date.fromisoformat(tgl_str)
    except ValueError:
        return Response({'detail': 'Format tanggal tidak valid.'}, status=status.HTTP_400_BAD_REQUEST)

    min_tgl = tagihan.jatuh_tempo + timedelta(days=1)
    maks_tgl = tagihan.jatuh_tempo + timedelta(days=7)
    if tgl_baru < min_tgl or tgl_baru > maks_tgl:
        return Response(
            {'detail': f'Tanggal perpanjangan harus antara {min_tgl.isoformat()} sampai {maks_tgl.isoformat()} (maksimal 7 hari).'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if len(alasan) < 5:
        return Response({'detail': 'Tuliskan alasan pengunduran pembayaran minimal 5 karakter.'}, status=status.HTTP_400_BAD_REQUEST)

    tagihan.tanggal_perpanjangan = tgl_baru
    tagihan.alasan_perpanjangan = alasan
    tagihan.status_perpanjangan = 'menunggu'
    tagihan.save(update_fields=['tanggal_perpanjangan', 'alasan_perpanjangan', 'status_perpanjangan'])
    wa_ajukan_perpanjangan(tagihan)

    return Response(TagihanSerializer(tagihan).data)


@api_view(['POST'])
@permission_classes([IsPengurus])
def respon_perpanjangan_api(request, pk):
    tagihan = Tagihan.objects.filter(pk=pk).first()
    if not tagihan:
        return Response({'detail': 'Tagihan tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    if tagihan.status_perpanjangan != 'menunggu':
        return Response({'detail': 'Tidak ada pengajuan perpanjangan yang menunggu persetujuan pada tagihan ini.'}, status=status.HTTP_400_BAD_REQUEST)

    aksi = str(request.data.get('aksi', '')).strip().lower()
    if aksi not in ['setujui', 'tolak']:
        return Response({'detail': 'Aksi harus berupa "setujui" atau "tolak".'}, status=status.HTTP_400_BAD_REQUEST)

    tagihan.status_perpanjangan = 'disetujui' if aksi == 'setujui' else 'ditolak'
    tagihan.save(update_fields=['status_perpanjangan'])
    wa_respon_perpanjangan(tagihan, aksi)

    return Response(TagihanSerializer(tagihan).data)


@api_view(['POST'])
@permission_classes([IsPengurus])
def ingatkan_tagihan_api(request, pk):
    try:
        tagihan = Tagihan.objects.select_related('kamar', 'penghuni__user', 'penghuni__kamar').get(pk=pk)
    except Tagihan.DoesNotExist:
        return Response({'detail': 'Tagihan tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    if tagihan.status == 'lunas':
        return Response({'detail': 'Tagihan ini sudah berstatus lunas.'}, status=status.HTTP_400_BAD_REQUEST)

    jumlah = wa_pengingat_tagihan_manual(tagihan)
    if jumlah == 0:
        return Response(
            {'detail': 'Nomor WhatsApp penghuni pada kamar ini belum terdaftar.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    return Response({'detail': f'Pengingat WhatsApp berhasil dikirim ke {jumlah} penghuni kamar.'})
