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


class KategoriKeluhanListAPI(generics.ListCreateAPIView):
    queryset = KategoriKeluhan.objects.all().order_by('nama')
    serializer_class = KategoriKeluhanSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        nama = _rapikan_nama_kategori(request.data.get('nama') or '')
        if not nama:
            return Response({'detail': 'Nama kategori wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)
        kategori = KategoriKeluhan.objects.filter(nama__iexact=nama).first()
        if not kategori:
            kategori = KategoriKeluhan.objects.create(nama=nama)
        return Response(KategoriKeluhanSerializer(kategori).data, status=status.HTTP_201_CREATED)


class KategoriKeluhanDetailAPI(generics.RetrieveUpdateDestroyAPIView):
    queryset = KategoriKeluhan.objects.all()
    serializer_class = KategoriKeluhanSerializer
    permission_classes = [IsPengurus]

    def perform_update(self, serializer):
        nama = _rapikan_nama_kategori(self.request.data.get('nama') or serializer.instance.nama)
        if not nama:
            raise serializers.ValidationError({'nama': 'Nama kategori tidak boleh kosong.'})
        serializer.save(nama=nama)


class KeluhanListCreateAPI(generics.ListCreateAPIView):
    serializer_class = KeluhanSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        user = self.request.user
        role = user.profiluser.role.lower() if hasattr(user, 'profiluser') else ''
        if role == 'pemilik':
            return Keluhan.objects.filter(dieskalasi_pemilik=True).order_by('-tanggal_kirim')
        if role == 'pengurus' or user.is_superuser:
            return Keluhan.objects.all().order_by('-tanggal_kirim')
        penghuni = Penghuni.objects.filter(user=user).first()
        if not penghuni:
            return Keluhan.objects.none()
        if penghuni.kamar:
            return Keluhan.objects.filter(penghuni__kamar=penghuni.kamar).order_by('-tanggal_kirim')
        return Keluhan.objects.filter(penghuni=penghuni).order_by('-tanggal_kirim')

    def perform_create(self, serializer):
        penghuni = Penghuni.objects.get(user=self.request.user)
        kategori_custom = _rapikan_nama_kategori(serializer.validated_data.pop('kategori_custom', '') or '')
        kategori = serializer.validated_data.get('kategori')
        if kategori_custom:
            kategori = (
                KategoriKeluhan.objects.filter(nama__iexact=kategori_custom).first()
                or KategoriKeluhan.objects.create(nama=kategori_custom)
            )
        if not kategori:
            raise serializers.ValidationError({'kategori': 'Kategori keluhan wajib dipilih atau dibuat.'})
        keluhan = serializer.save(penghuni=penghuni, kategori=kategori)
        RiwayatStatusKeluhan.objects.create(
            keluhan=keluhan,
            status=keluhan.status,
            catatan='Keluhan dikirim oleh penghuni.'
        )
        wa_keluhan_baru(keluhan)


class KeluhanUpdateAPI(generics.UpdateAPIView):
    queryset = Keluhan.objects.all()
    serializer_class = KeluhanSerializer
    permission_classes = [IsPengurus]

    def perform_update(self, serializer):
        kategori_custom = _rapikan_nama_kategori(serializer.validated_data.pop('kategori_custom', '') or '')
        kategori = serializer.validated_data.get('kategori', serializer.instance.kategori)
        if kategori_custom:
            kategori = (
                KategoriKeluhan.objects.filter(nama__iexact=kategori_custom).first()
                or KategoriKeluhan.objects.create(nama=kategori_custom)
            )

        status_sebelumnya = serializer.instance.status
        eskalasi_sebelumnya = bool(serializer.instance.dieskalasi_pemilik)
        status_baru = serializer.validated_data.get('status', serializer.instance.status)
        catatan_baru = (serializer.validated_data.get('catatan_tindak_lanjut', serializer.instance.catatan_tindak_lanjut) or '').strip()

        sudah_direspon_pemilik = serializer.instance.status_pemilik in [
            'dicairkan',
            'dicairkan_sebagian',
            'ditolak',
        ]

        if status_baru == 'selesai' or sudah_direspon_pemilik:
            # Kunci histori eskalasi, nominal pengajuan, dan keputusan pemilik agar tidak hilang/ter-reset
            dieskalasi = serializer.instance.dieskalasi_pemilik
            nominal_ajuan = float(serializer.instance.nominal_pengajuan or 0)
            status_pemilik = serializer.instance.status_pemilik
            if status_baru == 'selesai' and (
                not catatan_baru or catatan_baru.lower() in ['sedang proses', 'sedang diproses', 'sudah diajukan']
            ):
                catatan_baru = 'Kendala telah selesai ditangani.'
        else:
            dieskalasi = serializer.validated_data.get('dieskalasi_pemilik', serializer.instance.dieskalasi_pemilik)
            nominal_ajuan = float(serializer.validated_data.get('nominal_pengajuan', serializer.instance.nominal_pengajuan) or 0)
            if nominal_ajuan < 0:
                nominal_ajuan = 0
            status_pemilik = serializer.instance.status_pemilik
            if dieskalasi:
                if status_pemilik == 'tidak_diajukan':
                    status_pemilik = 'menunggu'
            else:
                status_pemilik = 'tidak_diajukan'
                nominal_ajuan = 0

        keluhan = serializer.save(
            kategori=kategori,
            catatan_tindak_lanjut=catatan_baru,
            dieskalasi_pemilik=dieskalasi,
            nominal_pengajuan=nominal_ajuan,
            status_pemilik=status_pemilik,
        )

        wa_keluhan_update_pengurus(keluhan, status_sebelumnya, eskalasi_sebelumnya)

        # Catatan publik untuk penghuni (bersih dari info dana internal)
        RiwayatStatusKeluhan.objects.create(
            keluhan=keluhan,
            status=keluhan.status,
            catatan=catatan_baru or None,
        )

        # Catatan internal eskalasi pemilik (hanya saat belum selesai & baru/berubah eskalasi)
        if status_baru != 'selesai' and not sudah_direspon_pemilik and keluhan.dieskalasi_pemilik:
            info_ajuan = (
                f"[Internal Pemilik] Diteruskan ke Pemilik (pengajuan dana Rp {int(keluhan.nominal_pengajuan):,}).".replace(',', '.')
                if keluhan.nominal_pengajuan > 0
                else "[Internal Pemilik] Diteruskan ke Pemilik untuk ditinjau (tanpa pengajuan dana)."
            )
            RiwayatStatusKeluhan.objects.create(
                keluhan=keluhan,
                status=keluhan.status,
                catatan=info_ajuan,
            )


@api_view(['POST'])
@permission_classes([IsPemilik])
def respon_keluhan_pemilik_api(request, pk):
    try:
        keluhan = Keluhan.objects.get(pk=pk, dieskalasi_pemilik=True)
    except Keluhan.DoesNotExist:
        return Response({'detail': 'Keluhan eskalasi tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    status_pemilik = (request.data.get('status_pemilik') or '').strip()
    catatan_pemilik = (request.data.get('catatan_pemilik') or '').strip()
    try:
        nominal_pencairan = float(request.data.get('nominal_pencairan') or 0)
    except (TypeError, ValueError):
        return Response({'detail': 'Nominal pencairan tidak valid.'}, status=status.HTTP_400_BAD_REQUEST)

    if nominal_pencairan < 0:
        return Response({'detail': 'Nominal pencairan tidak boleh negatif.'}, status=status.HTTP_400_BAD_REQUEST)

    if status_pemilik not in ['dicairkan', 'dicairkan_sebagian', 'ditolak']:
        return Response({'detail': 'Status respon pemilik tidak valid.'}, status=status.HTTP_400_BAD_REQUEST)

    if status_pemilik == 'ditolak':
        nominal_pencairan = 0
    elif keluhan.nominal_pengajuan > 0 and nominal_pencairan > 0 and nominal_pencairan < keluhan.nominal_pengajuan:
        status_pemilik = 'dicairkan_sebagian'

    keluhan.status_pemilik = status_pemilik
    keluhan.nominal_pencairan = nominal_pencairan
    keluhan.catatan_pemilik = catatan_pemilik
    keluhan.tanggal_pencairan = now()
    keluhan.save(update_fields=['status_pemilik', 'nominal_pencairan', 'catatan_pemilik', 'tanggal_pencairan'])

    label_respon = {
        'dicairkan': f"Pemilik menyetujui & mencairkan dana Rp {int(nominal_pencairan):,}".replace(',', '.') if nominal_pencairan > 0 else "Pemilik menyetujui tindak lanjut keluhan",
        'dicairkan_sebagian': f"Pemilik mencairkan dana sebagian Rp {int(nominal_pencairan):,}".replace(',', '.'),
        'ditolak': "Pemilik menolak / menunda pengajuan keluhan",
    }[status_pemilik]
    detail_riwayat = f"[Internal Pemilik] {label_respon}{f' ({catatan_pemilik})' if catatan_pemilik else ''}."
    RiwayatStatusKeluhan.objects.create(
        keluhan=keluhan,
        status=keluhan.status,
        catatan=detail_riwayat,
    )

    wa_keluhan_respon_pemilik(keluhan)
    return Response(KeluhanSerializer(keluhan, context={'request': request}).data)


class InformasiListCreateAPI(generics.ListCreateAPIView):
    queryset = Informasi.objects.all().order_by('id')
    serializer_class = InformasiSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsPengurus()]
        return [IsAuthenticated()]


class InformasiDetailAPI(generics.RetrieveUpdateDestroyAPIView):
    queryset = Informasi.objects.all()
    serializer_class = InformasiSerializer

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [IsPengurus()]
        return [IsAuthenticated()]

