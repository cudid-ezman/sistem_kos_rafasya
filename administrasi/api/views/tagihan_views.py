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


class TagihanListCreateAPI(generics.ListCreateAPIView):
    serializer_class = TagihanSerializer
    permission_classes = [IsAuthenticated]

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
    hari_ini = now().date()

    with transaction.atomic():
        for kamar in kamar_terisi:
            # Cegah tagihan ganda untuk kamar & periode yang sama
            sudah_ada = Tagihan.objects.filter(
                penghuni__kamar=kamar,
                periode__iexact=periode
            ).exists()
            if sudah_ada:
                skipped_count += 1
                continue

            # Ambil penghuni utama (pertama masuk) sebagai perwakilan tagihan kamar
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

            # Cegah duplikat di bulan & tahun jatuh tempo yang sama (meski penulisan teks berbeda)
            sudah_ada_bulan_ini = Tagihan.objects.filter(
                penghuni__kamar=kamar,
                jatuh_tempo__year=jatuh_tempo.year,
                jatuh_tempo__month=jatuh_tempo.month,
            ).exists()
            if sudah_ada_bulan_ini:
                skipped_count += 1
                continue

            # Cegah tagihan dibuat untuk tanggal sebelum penghuni masuk atau sebelum/sama dengan tagihan terakhir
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
        with transaction.atomic():
            pengunggah = Penghuni.objects.filter(user=self.request.user).first()
            bukti = serializer.save(status='menunggu_verifikasi', diunggah_oleh=pengunggah)
            tagihan = bukti.tagihan
            hari_telat, nominal_denda = tagihan.hitung_denda_pada(bukti.tanggal_bayar)
            tagihan.hari_terlambat = hari_telat
            tagihan.denda = nominal_denda
            tagihan.status = 'menunggu_verifikasi'
            tagihan.save(update_fields=['hari_terlambat', 'denda', 'status'])
            if nominal_denda > 0:
                Denda.objects.update_or_create(
                    tagihan=tagihan,
                    defaults={'jumlah_hari': hari_telat, 'nominal': nominal_denda},
                )
            transaction.on_commit(lambda: wa_bukti_diunggah(bukti))


@api_view(['POST'])
@permission_classes([IsPengurus])
def proses_verifikasi_api(request, bukti_id):
    aksi = request.data.get('aksi') # 'terima' atau 'tolak'
    catatan = request.data.get('catatan_penolakan', '')

    try:
        bukti = BuktiPembayaran.objects.get(id=bukti_id)
    except BuktiPembayaran.DoesNotExist:
        return Response({'detail': 'Bukti pembayaran tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    with transaction.atomic():
        tagihan = bukti.tagihan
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
        elif aksi == 'tolak':
            bukti.status = 'ditolak'
            bukti.catatan_penolakan = catatan
            hari_telat, nominal_denda = tagihan.hitung_denda_pada()
            tagihan.hari_terlambat = hari_telat
            tagihan.denda = nominal_denda
            tagihan.status = 'ditolak'
        else:
            return Response({'detail': 'Aksi tidak valid.'}, status=status.HTTP_400_BAD_REQUEST)

        bukti.tanggal_verifikasi = now().date()
        bukti.verifikator = request.user
        bukti.save()
        tagihan.save()

    wa_verifikasi_pembayaran(bukti, aksi, catatan)
    return Response({'detail': f'Pembayaran berhasil di-{aksi}.'})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ajukan_perpanjangan_api(request, pk):
    from datetime import date, timedelta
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

    # Pagar 1: Maksimal 1x pengajuan per tagihan
    if tagihan.status_perpanjangan != 'tidak_ada':
        return Response({'detail': 'Pengajuan perpanjangan hanya dapat dilakukan 1 kali per tagihan.'}, status=status.HTTP_400_BAD_REQUEST)

    # Pagar 2: Wajib diajukan paling lambat H+1 dari jatuh tempo asli
    hari_ini = date.today()
    if hari_ini > tagihan.jatuh_tempo + timedelta(days=1):
        return Response(
            {'detail': 'Batas pengajuan perpanjangan sudah lewat (maksimal H+1 dari tanggal jatuh tempo).'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    # Pagar 3: Kuota maksimal 2x disetujui dalam 180 hari terakhir agar tidak disalahgunakan tiap bulan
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

    # Pagar 4: Rentang 1 s/d maksimal 7 hari setelah jatuh tempo asli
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
@permission_classes([IsAuthenticated])
def respon_perpanjangan_api(request, pk):
    user = request.user
    is_staff_kos = (hasattr(user, 'profiluser') and user.profiluser.role in ['pengurus', 'pemilik']) or user.is_superuser
    if not is_staff_kos:
        return Response({'detail': 'Hanya pengurus atau pemilik yang dapat memproses pengajuan ini.'}, status=status.HTTP_403_FORBIDDEN)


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

