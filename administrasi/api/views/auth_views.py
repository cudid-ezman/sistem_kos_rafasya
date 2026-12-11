from administrasi.services import validasi_password_kuat
import re
import secrets
from datetime import timedelta

from django.contrib.auth.models import User
from django.db import transaction
from django.utils.timezone import now
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView

from administrasi.models import PasswordResetOTP, Penghuni, ProfilUser
from administrasi.services import (
    _ambil_nomor_wa_user,
    _cari_user_dari_wa_atau_username,
    _norm_wa_lokal,
)
from administrasi.whatsapp import _eksekusi_kirim
from ..serializers import AkunStaffSerializer, CustomTokenObtainPairSerializer


# ============================================================================
# 1. PROFIL PENGGUNA & DATA DIRI
# ============================================================================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def data_diri(request):
    user = request.user
    role = 'unknown'
    if hasattr(user, 'profiluser'):
        role = user.profiluser.role
    elif Penghuni.objects.filter(user=user).exists():
        role = 'penghuni'
    elif user.is_superuser:
        role = 'superadmin'

    kamar_data = None
    penghuni = Penghuni.objects.select_related('kamar').filter(user=user).first()
    if penghuni and penghuni.kamar:
        kamar_data = {
            'id': penghuni.kamar.id,
            'nomor_kamar': penghuni.kamar.nomor_kamar,
            'tipe': penghuni.kamar.tipe,
            'harga_sewa': penghuni.kamar.harga_sewa,
            'fasilitas': penghuni.kamar.fasilitas,
            'status': penghuni.kamar.status,
        }

    return Response({
        'id': user.id,
        'username': user.username,
        'nama_lengkap': user.first_name,
        'role': role,
        'kamar': kamar_data,
    })


class CustomLoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ganti_password_api(request):
    password_lama = request.data.get('password_lama', '')
    password_baru = request.data.get('password_baru', '')

    if not request.user.check_password(password_lama):
        return Response({'detail': 'Kata sandi saat ini salah.'}, status=status.HTTP_400_BAD_REQUEST)
    err_pw = validasi_password_kuat(password_baru, user=request.user)
    if err_pw:
        return Response({'detail': err_pw}, status=status.HTTP_400_BAD_REQUEST)

    request.user.set_password(password_baru)
    request.user.save()
    return Response({'detail': 'Kata sandi berhasil diperbarui.'}, status=status.HTTP_200_OK)


def _cek_rate_limit_otp(request, identitas: str) -> bool:
    from django.core.cache import cache

    ip_klien = (
        request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip()
        or request.META.get('REMOTE_ADDR', 'unknown')
    )
    kunci_ip = f"otp_rl_ip:{ip_klien}"
    identitas_bersih = re.sub(r'\W+', '', identitas.lower())
    kunci_id = f"otp_rl_id:{identitas_bersih}"
    for kunci, batas in ((kunci_ip, 5), (kunci_id, 3)):
        jumlah = cache.get(kunci, 0)
        if jumlah >= batas:
            return False
        cache.set(kunci, jumlah + 1, timeout=600)
    return True


def _cocokkan_otp(otp_obj, kode: str) -> bool:
    from django.contrib.auth.hashers import check_password

    tersimpan = otp_obj.kode or ''
    if '$' in tersimpan:
        return check_password(kode, tersimpan)
    return tersimpan == kode


@api_view(['POST'])
@permission_classes([AllowAny])
def request_password_reset_api(request):
    import secrets
    from datetime import timedelta
    from django.contrib.auth.hashers import make_password
    from django.utils.timezone import now

    identitas = (request.data.get('no_wa') or '').strip()
    if not identitas:
        return Response({'detail': 'Nomor WhatsApp wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)

    if not _cek_rate_limit_otp(request, identitas):
        return Response(
            {'detail': 'Terlalu banyak permintaan OTP. Silakan tunggu 10 menit sebelum mencoba lagi.'},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    pesan_netral = 'Jika nomor WhatsApp terdaftar dan aktif, kode OTP 6 digit telah dikirim.'
    user = _cari_user_dari_wa_atau_username(identitas)
    if not user or not user.is_active:
        return Response({'detail': pesan_netral}, status=status.HTTP_200_OK)

    nomor_tujuan = _ambil_nomor_wa_user(user)
    if not nomor_tujuan:
        return Response({'detail': pesan_netral}, status=status.HTTP_200_OK)

    PasswordResetOTP.objects.filter(user=user, sudah_dipakai=False).update(sudah_dipakai=True)

    kode_otp = f"{secrets.randbelow(1000000):06d}"
    PasswordResetOTP.objects.create(
        user=user,
        kode=make_password(kode_otp),
        kedaluwarsa_pada=now() + timedelta(minutes=10),
    )

    nama_sapaan = user.first_name or user.username
    pesan_wa = (
        f"*[Kost Putra Raffasya]*\n"
        f"Halo *{nama_sapaan}*,\n\n"
        f"Kode verifikasi (OTP) untuk mengatur ulang kata sandi akun Anda adalah:\n\n"
        f"*{kode_otp}*\n\n"
        f"Kode berlaku selama *10 menit*. Demi keamanan akun, jangan bagikan kode ini kepada siapa pun.\n"
        f"Jika Anda tidak merasa meminta pengaturan ulang kata sandi, abaikan pesan ini."
    )

    from administrasi.whatsapp import _eksekusi_kirim
    profil_role = getattr(getattr(user, 'profiluser', None), 'role', 'penghuni')
    ok_wa = _eksekusi_kirim(profil_role, nomor_tujuan, 'reset_password_otp', pesan_wa, f"OTP-{user.id}")
    if not ok_wa:
        return Response(
            {'detail': 'Gagal mengirim kode OTP ke WhatsApp. Pastikan nomor aktif dan layanan WA terhubung.'},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    return Response({'detail': pesan_netral}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def verify_password_reset_otp_api(request):
    from django.utils.timezone import now

    identitas = (request.data.get('no_wa') or '').strip()
    kode = re.sub(r'\D', '', str(request.data.get('otp') or ''))

    if not identitas:
        return Response({'detail': 'Nomor WhatsApp wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)
    if len(kode) != 6:
        return Response({'detail': 'Masukkan 6 digit kode OTP yang dikirim ke WhatsApp.'}, status=status.HTTP_400_BAD_REQUEST)

    user = _cari_user_dari_wa_atau_username(identitas)
    if not user:
        return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

    otp_obj = PasswordResetOTP.objects.filter(user=user, sudah_dipakai=False).order_by('-dibuat_pada').first()
    if not otp_obj:
        return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

    if now() > otp_obj.kedaluwarsa_pada:
        otp_obj.sudah_dipakai = True
        otp_obj.save(update_fields=['sudah_dipakai'])
        return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

    if not _cocokkan_otp(otp_obj, kode):
        otp_obj.percobaan_gagal += 1
        if otp_obj.percobaan_gagal >= 5:
            otp_obj.sudah_dipakai = True
            otp_obj.save(update_fields=['percobaan_gagal', 'sudah_dipakai'])
            return Response({'detail': 'Terlalu banyak percobaan salah. Silakan minta kode OTP baru.'}, status=status.HTTP_400_BAD_REQUEST)
        otp_obj.save(update_fields=['percobaan_gagal'])
        return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

    return Response({'detail': 'Kode OTP terverifikasi.'}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def confirm_password_reset_api(request):
    from django.db import transaction
    from django.utils.timezone import now

    identitas = (request.data.get('no_wa') or '').strip()
    kode = re.sub(r'\D', '', str(request.data.get('otp') or ''))
    password = request.data.get('password', '')

    if not identitas:
        return Response({'detail': 'Nomor WhatsApp wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)
    if len(kode) != 6:
        return Response({'detail': 'Masukkan 6 digit kode OTP yang dikirim ke WhatsApp.'}, status=status.HTTP_400_BAD_REQUEST)

    user = _cari_user_dari_wa_atau_username(identitas)
    err_pw = validasi_password_kuat(password, user=user)
    if err_pw:
        return Response({'password': [err_pw], 'detail': err_pw}, status=status.HTTP_400_BAD_REQUEST)
    if not user:
        return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        user_locked = User.objects.select_for_update().get(pk=user.pk)
        otp_obj = (
            PasswordResetOTP.objects.select_for_update()
            .filter(user=user_locked, sudah_dipakai=False)
            .order_by('-dibuat_pada')
            .first()
        )
        if not otp_obj:
            return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

        if now() > otp_obj.kedaluwarsa_pada:
            otp_obj.sudah_dipakai = True
            otp_obj.save(update_fields=['sudah_dipakai'])
            return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

        if not _cocokkan_otp(otp_obj, kode):
            otp_obj.percobaan_gagal += 1
            if otp_obj.percobaan_gagal >= 5:
                otp_obj.sudah_dipakai = True
                otp_obj.save(update_fields=['percobaan_gagal', 'sudah_dipakai'])
                return Response({'detail': 'Terlalu banyak percobaan salah. Silakan minta kode OTP baru.'}, status=status.HTTP_400_BAD_REQUEST)
            otp_obj.save(update_fields=['percobaan_gagal'])
            return Response({'detail': 'Kode OTP tidak valid atau sudah kedaluwarsa.'}, status=status.HTTP_400_BAD_REQUEST)

        otp_obj.sudah_dipakai = True
        otp_obj.save(update_fields=['sudah_dipakai'])
        PasswordResetOTP.objects.filter(user=user_locked, sudah_dipakai=False).update(sudah_dipakai=True)

        user_locked.set_password(password)
        user_locked.save(update_fields=['password'])

    return Response({'detail': 'Kata sandi berhasil diperbarui.'}, status=status.HTTP_200_OK)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def kelola_akun_staff_api(request):
    user = request.user
    profil_role = getattr(getattr(user, 'profiluser', None), 'role', '')
    role_pembuat = profil_role if profil_role else ('superadmin' if user.is_superuser else '')

    if role_pembuat == 'superadmin':
        target_role = 'pemilik'
    elif role_pembuat == 'pemilik':
        target_role = 'pengurus'
    else:
        return Response({'detail': 'Anda tidak memiliki izin mengelola akun.'}, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':
        users = User.objects.filter(profiluser__role=target_role).order_by('-date_joined')
        return Response({
            'target_role': target_role,
            'akun': AkunStaffSerializer(users, many=True).data
        })

    # POST: Buat akun baru menggunakan Nomor WhatsApp
    nama = (request.data.get('nama_lengkap') or '').strip()
    no_wa_raw = (request.data.get('no_wa') or '').strip()
    no_wa = _norm_wa_lokal(no_wa_raw)
    password = request.data.get('password') or ''

    if not nama or not no_wa or not password:
        return Response({'detail': 'Nama lengkap, nomor WhatsApp, dan kata sandi awal wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)
    if len(no_wa) < 9:
        return Response({'detail': 'Nomor WhatsApp tidak valid (minimal 9 digit).'}, status=status.HTTP_400_BAD_REQUEST)
    err_pw = validasi_password_kuat(password, user=User(username=no_wa, first_name=nama))
    if err_pw:
        return Response({'detail': err_pw}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(username=no_wa).exists() or Penghuni.objects.filter(no_kontak=no_wa).exists():
        return Response({'detail': 'Nomor WhatsApp sudah digunakan oleh akun lain.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        akun_baru = User.objects.create_user(
            username=no_wa,
            email='',
            password=password,
            first_name=nama
        )
        ProfilUser.objects.create(user=akun_baru, role=target_role)

    return Response(AkunStaffSerializer(akun_baru).data, status=status.HTTP_201_CREATED)


@api_view(['PATCH', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def hapus_akun_staff_api(request, user_id):
    user = request.user
    profil_role = getattr(getattr(user, 'profiluser', None), 'role', '')
    role_pembuat = profil_role if profil_role else ('superadmin' if user.is_superuser else '')
    target_role = 'pemilik' if role_pembuat == 'superadmin' else ('pengurus' if role_pembuat == 'pemilik' else '')

    if not target_role:
        return Response({'detail': 'Akses ditolak.'}, status=status.HTTP_403_FORBIDDEN)

    target_user = User.objects.filter(id=user_id, profiluser__role=target_role).first()
    if not target_user:
        return Response({'detail': 'Akun tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        target_user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    nama = (request.data.get('nama_lengkap') or '').strip()
    no_wa_raw = (request.data.get('no_wa') or '').strip()
    no_wa = _norm_wa_lokal(no_wa_raw)
    password = request.data.get('password') or ''

    if not nama or not no_wa:
        return Response({'detail': 'Nama lengkap dan nomor WhatsApp wajib diisi.'}, status=status.HTTP_400_BAD_REQUEST)
    if len(no_wa) < 9:
        return Response({'detail': 'Nomor WhatsApp tidak valid (minimal 9 digit).'}, status=status.HTTP_400_BAD_REQUEST)
    if password and len(password) < 8:
        return Response({'detail': 'Kata sandi baru minimal 8 karakter.'}, status=status.HTTP_400_BAD_REQUEST)
    if (
        User.objects.filter(username=no_wa).exclude(id=target_user.id).exists()
        or Penghuni.objects.filter(no_kontak=no_wa).exclude(user_id=target_user.id).exists()
    ):
        return Response({'detail': 'Nomor WhatsApp sudah digunakan oleh akun lain.'}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        target_user.first_name = nama
        target_user.username = no_wa
        if '@' in (target_user.email or ''):
            target_user.email = ''
        if password:
            err_pw = validasi_password_kuat(password, user=target_user)
            if err_pw:
                return Response({'detail': err_pw}, status=status.HTTP_400_BAD_REQUEST)
            target_user.set_password(password)
        target_user.save()

    return Response(AkunStaffSerializer(target_user).data, status=status.HTTP_200_OK)

