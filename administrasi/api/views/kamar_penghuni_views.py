from django.utils.dateparse import parse_date
from datetime import timedelta

from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Q
from django.utils.timezone import localdate, now
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from administrasi.models import Kamar, Penghuni, ProfilUser, Tagihan
from administrasi.services import (
    NAMA_BULAN_ID,
    _label_penghuni_kamar,
    _norm_wa_lokal,
    _pastikan_tagihan_kamar_aktif,
    _sinkron_status_kamar,
    _tanggal_siklus_pada_bulan,
    validasi_password_kuat,
)
from ..permissions import IsPengurus
from ..serializers import KamarSerializer, PenghuniSerializer


class KamarListCreateAPI(generics.ListCreateAPIView):
    queryset = Kamar.objects.all().order_by('nomor_kamar')
    serializer_class = KamarSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsPengurus()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        role = getattr(getattr(user, 'profiluser', None), 'role', '')
        if user.is_superuser or role in ('pengurus', 'pemilik'):
            return Kamar.objects.all().order_by('nomor_kamar')
        return Kamar.objects.filter(
            penghuni__user=user, penghuni__status_aktif=True
        ).distinct().order_by('nomor_kamar')

    def perform_create(self, serializer):
        kamar = serializer.save()
        _sinkron_status_kamar(kamar)


class KamarDetailAPI(generics.RetrieveUpdateDestroyAPIView):
    queryset = Kamar.objects.all()
    serializer_class = KamarSerializer
    permission_classes = [IsPengurus]

    def perform_update(self, serializer):
        kamar = serializer.save()
        _sinkron_status_kamar(kamar)

    def destroy(self, request, *args, **kwargs):
        kamar = self.get_object()
        if Penghuni.objects.filter(kamar=kamar, status_aktif=True).exists():
            return Response(
                {'detail': 'Kamar tidak dapat dihapus karena masih ditempati penghuni aktif.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Tagihan.objects.filter(kamar=kamar).exclude(status='lunas').exists():
            return Response(
                {'detail': 'Kamar tidak dapat dihapus karena masih memiliki tagihan yang belum lunas.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class PenghuniListCreateAPI(generics.ListCreateAPIView):
    queryset = Penghuni.objects.all().order_by('-id')
    serializer_class = PenghuniSerializer
    permission_classes = [IsPengurus]

    def create(self, request, *args, **kwargs):
        nama = ' '.join((request.data.get('nama_lengkap') or '').split())
        password = request.data.get('password') or ''
        no_identitas = (request.data.get('no_identitas') or '').strip()
        no_kontak_raw = (request.data.get('no_kontak') or request.data.get('no_wa') or '').strip()
        no_kontak = _norm_wa_lokal(no_kontak_raw)
        kamar_id = request.data.get('kamar')
        tanggal_masuk = request.data.get('tanggal_masuk')

        if not nama or not no_kontak or not password:
            return Response(
                {'detail': 'Nama lengkap, nomor WhatsApp, dan kata sandi awal wajib diisi.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if len(no_kontak) < 9:
            return Response(
                {'detail': 'Nomor WhatsApp tidak valid (minimal 9 digit).'},
                status=status.HTTP_400_BAD_REQUEST
            )
        calon_user = User(username=no_kontak, first_name=nama)
        err_pw = validasi_password_kuat(password, user=calon_user)
        if err_pw:
            return Response({'detail': err_pw}, status=status.HTTP_400_BAD_REQUEST)
        penghuni_aktif_sama = Penghuni.objects.filter(no_kontak=no_kontak, status_aktif=True).first()
        if penghuni_aktif_sama:
            return Response(
                {'detail': f'Nomor WhatsApp sudah terdaftar sebagai penghuni aktif ({penghuni_aktif_sama.user.first_name or no_kontak}).'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user_lama = User.objects.filter(username=no_kontak).first()
        if user_lama:
            profil_lama = getattr(user_lama, 'profiluser', None)
            if profil_lama and profil_lama.role in ('pengurus', 'pemilik'):
                return Response(
                    {'detail': 'Nomor WhatsApp sudah terdaftar sebagai akun pengurus/pemilik.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        qs_nama_sama = User.objects.filter(first_name__iexact=nama)
        if user_lama:
            qs_nama_sama = qs_nama_sama.exclude(pk=user_lama.pk)
        if qs_nama_sama.exists():
            return Response(
                {'detail': f'Nama "{nama}" sudah terdaftar. Tambahkan inisial atau nama belakang agar unik untuk login.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            try:
                kamar = Kamar.objects.get(id=kamar_id)
            except (Kamar.DoesNotExist, ValueError, TypeError):
                return Response({'detail': 'Kamar yang dipilih tidak valid atau tidak ditemukan.'}, status=status.HTTP_400_BAD_REQUEST)
            if Penghuni.objects.filter(kamar=kamar, status_aktif=True).count() >= 2:
                return Response({'detail': 'Kamar ini sudah terisi penuh (maksimal 2 orang).'}, status=status.HTTP_400_BAD_REQUEST)

            penghuni_nonaktif = Penghuni.objects.select_related('user').filter(no_kontak=no_kontak, status_aktif=False).first()
            if penghuni_nonaktif or user_lama:
                user_target = penghuni_nonaktif.user if penghuni_nonaktif else user_lama
                user_target.username = no_kontak
                user_target.first_name = nama
                user_target.is_active = True
                user_target.set_password(password)
                user_target.save(update_fields=['username', 'first_name', 'is_active', 'password'])
                ProfilUser.objects.get_or_create(user=user_target, defaults={'role': 'penghuni'})

                if penghuni_nonaktif:
                    penghuni_nonaktif.kamar = kamar
                    penghuni_nonaktif.no_identitas = no_identitas or penghuni_nonaktif.no_identitas or '-'
                    penghuni_nonaktif.no_kontak = no_kontak
                    penghuni_nonaktif.tanggal_masuk = tanggal_masuk
                    penghuni_nonaktif.status_aktif = True
                    penghuni_nonaktif.save()
                    penghuni = penghuni_nonaktif
                else:
                    penghuni = Penghuni.objects.create(
                        user=user_target,
                        kamar=kamar,
                        no_identitas=no_identitas or '-',
                        no_kontak=no_kontak,
                        tanggal_masuk=tanggal_masuk,
                        status_aktif=True
                    )
            else:
                user_baru = User.objects.create_user(
                    username=no_kontak,
                    email='',
                    password=password,
                    first_name=nama
                )
                ProfilUser.objects.create(user=user_baru, role='penghuni')
                penghuni = Penghuni.objects.create(
                    user=user_baru,
                    kamar=kamar,
                    no_identitas=no_identitas or '-',
                    no_kontak=no_kontak,
                    tanggal_masuk=tanggal_masuk
                )

            _sinkron_status_kamar(kamar)
            _pastikan_tagihan_kamar_aktif(kamar, penghuni)

        serializer = self.get_serializer(penghuni)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class PenghuniDetailAPI(generics.RetrieveUpdateAPIView):
    queryset = Penghuni.objects.select_related('user', 'kamar').all()
    serializer_class = PenghuniSerializer
    permission_classes = [IsPengurus]

    def patch(self, request, *args, **kwargs):
        penghuni = self.get_object()
        user = penghuni.user
        kamar_lama = penghuni.kamar

        nama = request.data.get('nama_lengkap')
        no_identitas = request.data.get('no_identitas')
        no_kontak = request.data.get('no_kontak')
        tanggal_masuk = request.data.get('tanggal_masuk')
        aksi = request.data.get('aksi')  # opsional: 'checkout' | 'aktifkan'

        with transaction.atomic():
            # 1. Validasi & update nomor WhatsApp login jika diubah
            if no_kontak is not None:
                wa_bersih = _norm_wa_lokal(no_kontak)
                if not wa_bersih or len(wa_bersih) < 9:
                    return Response({'detail': 'Nomor WhatsApp wajib diisi (minimal 9 digit).'}, status=status.HTTP_400_BAD_REQUEST)
                if User.objects.filter(username=wa_bersih).exclude(pk=user.pk).exists() or Penghuni.objects.filter(no_kontak=wa_bersih).exclude(pk=penghuni.pk).exists():
                    return Response({'detail': 'Nomor WhatsApp sudah digunakan oleh akun lain.'}, status=status.HTTP_400_BAD_REQUEST)
                user.username = wa_bersih
                no_kontak = wa_bersih

            if nama is not None:
                nama_bersih = ' '.join(nama.split())
                if not nama_bersih:
                    return Response({'detail': 'Nama lengkap tidak boleh kosong.'}, status=status.HTTP_400_BAD_REQUEST)
                if User.objects.filter(first_name__iexact=nama_bersih).exclude(pk=user.pk).exists():
                    return Response(
                        {'detail': f'Nama "{nama_bersih}" sudah digunakan akun lain. Tambahkan inisial atau nama belakang agar unik.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                user.first_name = nama_bersih

            # 2. Proses Checkout / Aktifkan kembali / Pindah Kamar
            if aksi == 'checkout':
                penghuni.status_aktif = False
                penghuni.kamar = None
                user.is_active = False
            else:
                if aksi == 'aktifkan':
                    penghuni.status_aktif = True
                    user.is_active = True

                if 'kamar' in request.data:
                    kamar_baru_id = request.data.get('kamar')
                    if kamar_baru_id:
                        try:
                            kamar_baru = Kamar.objects.get(pk=kamar_baru_id)
                        except Kamar.DoesNotExist:
                            return Response({'detail': 'Kamar tujuan tidak ditemukan.'}, status=status.HTTP_404_NOT_FOUND)

                        if kamar_lama != kamar_baru and Penghuni.objects.filter(kamar=kamar_baru, status_aktif=True).count() >= 2:
                            return Response({'detail': 'Kamar tujuan sudah terisi penuh (maksimal 2 orang).'}, status=status.HTTP_400_BAD_REQUEST)

                        # Aturan pindah kamar (Fasilitas vs Non-Fasilitas, atau Berdua -> Sendiri) — skema bayar di muka (prepaid)
                        if kamar_lama and kamar_lama != kamar_baru:
                            lama_fasilitas = (kamar_lama.biaya_fasilitas or 0) > 0
                            baru_fasilitas = (kamar_baru.biaya_fasilitas or 0) > 0
                            penghuni_lama_aktif = Penghuni.objects.filter(kamar=kamar_lama, status_aktif=True).count()
                            penghuni_baru_aktif = Penghuni.objects.filter(kamar=kamar_baru, status_aktif=True).count()
                            pindah_berdua_ke_sendiri = (penghuni_lama_aktif >= 2 and penghuni_baru_aktif == 0)

                            if lama_fasilitas != baru_fasilitas or pindah_berdua_ke_sendiri:
                                hari_ini = localdate()
                                filter_tagihan_kamar = (
                                    Q(penghuni=penghuni, kamar=kamar_lama)
                                    | Q(penghuni=penghuni, kamar__isnull=True)
                                    | Q(kamar=kamar_lama)
                                )
                                batas_pindah = None

                                # 1. Cek tagihan LUNAS terakhir: pembayaran di muka memberi hak huni 1 bulan penuh ke depan
                                tagihan_lunas_terakhir = (
                                    Tagihan.objects.filter(filter_tagihan_kamar, status='lunas')
                                    .order_by('-jatuh_tempo', '-id')
                                    .first()
                                )
                                if tagihan_lunas_terakhir:
                                    jt = tagihan_lunas_terakhir.jatuh_tempo
                                    thn_akhir = jt.year + (1 if jt.month == 12 else 0)
                                    bln_akhir = 1 if jt.month == 12 else jt.month + 1
                                    akhir_masa_inap = _tanggal_siklus_pada_bulan(
                                        penghuni.tanggal_masuk or jt, thn_akhir, bln_akhir
                                    )
                                    if akhir_masa_inap > hari_ini:
                                        batas_pindah = akhir_masa_inap

                                # 2. Cek tagihan aktif belum lunas yang sudah terbit (H-7 sebelum jatuh tempo) dan jatuh temponya masih di depan
                                tagihan_mendatang = (
                                    Tagihan.objects.filter(
                                        filter_tagihan_kamar,
                                        jatuh_tempo__gt=hari_ini,
                                        jatuh_tempo__lte=hari_ini + timedelta(days=7),
                                    )
                                    .exclude(status='lunas')
                                    .order_by('-jatuh_tempo', '-id')
                                    .first()
                                )
                                if tagihan_mendatang and (
                                    batas_pindah is None or tagihan_mendatang.jatuh_tempo > batas_pindah
                                ):
                                    batas_pindah = tagihan_mendatang.jatuh_tempo

                                if batas_pindah:
                                    tgl_jt = batas_pindah.strftime('%d-%m-%Y')
                                    if lama_fasilitas != baru_fasilitas:
                                        asal_txt = 'Fasilitas' if lama_fasilitas else 'Non-Fasilitas'
                                        tujuan_txt = 'Fasilitas' if baru_fasilitas else 'Non-Fasilitas'
                                        alasan = f'Perpindahan silang dari kamar {asal_txt} ke {tujuan_txt}'
                                    else:
                                        alasan = 'Perpindahan dari kamar Berdua ke kamar Sendiri'
                                    return Response(
                                        {
                                            'detail': (
                                                f'{alasan} tidak dapat dilakukan karena masa sewa aktif hingga {tgl_jt}. '
                                                f'Perpindahan baru diizinkan pada atau setelah {tgl_jt}.'
                                            )
                                        },
                                        status=status.HTTP_400_BAD_REQUEST,
                                    )

                        penghuni.kamar = kamar_baru
                    elif penghuni.status_aktif:
                        return Response({'detail': 'Penghuni aktif harus menempati kamar.'}, status=status.HTTP_400_BAD_REQUEST)

            if no_identitas is not None:
                penghuni.no_identitas = no_identitas.strip() or '-'
            if no_kontak is not None:
                penghuni.no_kontak = no_kontak.strip()
            if tanggal_masuk is not None:
                parsed_tgl = parse_date(str(tanggal_masuk).strip()) if not hasattr(tanggal_masuk, 'year') else tanggal_masuk
                if not parsed_tgl:
                    return Response(
                        {'detail': 'Format tanggal masuk tidak valid. Gunakan format YYYY-MM-DD.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                penghuni.tanggal_masuk = parsed_tgl

            user.save()
            penghuni.save()

            # 3. Sinkronkan status kamar lama & kamar baru
            _sinkron_status_kamar(kamar_lama)
            if penghuni.kamar and penghuni.kamar != kamar_lama:
                _sinkron_status_kamar(penghuni.kamar)

            # 3b. Jika tanggal_masuk diubah pada kamar yang sama, bersihkan tagihan belum lunas yang jatuh temponya sebelum tanggal_masuk baru dan terbitkan tagihan periode yang sesuai
            if tanggal_masuk is not None and penghuni.status_aktif and penghuni.kamar and kamar_lama == penghuni.kamar:
                penghuni_utama_kamar = (
                    Penghuni.objects.filter(kamar=penghuni.kamar, status_aktif=True)
                    .order_by('tanggal_masuk', 'id')
                    .first()
                ) or penghuni
                Tagihan.objects.filter(
                    Q(kamar=penghuni.kamar) | Q(kamar__isnull=True, penghuni__kamar=penghuni.kamar),
                    status__in=['belum_dibayar', 'ditolak', 'terlambat'],
                    jatuh_tempo__lt=penghuni_utama_kamar.tanggal_masuk,
                ).delete()
                _pastikan_tagihan_kamar_aktif(penghuni.kamar, penghuni_utama_kamar)

            # 4. Penanganan tagihan saat pindah kamar / checkout:
            pindah_kamar = bool(kamar_lama and penghuni.kamar and kamar_lama != penghuni.kamar)
            keluar_kamar_lama = bool(kamar_lama and kamar_lama != penghuni.kamar)
            if keluar_kamar_lama:
                penghuni_sisa = (
                    Penghuni.objects.filter(kamar=kamar_lama, status_aktif=True)
                    .order_by('tanggal_masuk', 'id')
                    .first()
                )
                hari_ini = localdate()
                periode_ini = f"{NAMA_BULAN_ID[hari_ini.month]} {hari_ini.year}"

                if penghuni_sisa:
                    # Kamar lama masih dihuni 1 orang tersisa: perbarui tagihan belum lunas menjadi tarif & nama 1 orang
                    tagihan_sisa_aktif = Tagihan.objects.filter(
                        Q(kamar=kamar_lama) | Q(kamar__isnull=True, penghuni__kamar=kamar_lama) | Q(kamar=kamar_lama, penghuni=penghuni),
                        status__in=['belum_dibayar', 'ditolak', 'terlambat'],
                    )
                    for t in tagihan_sisa_aktif:
                        t.kamar = kamar_lama
                        t.penghuni = penghuni_sisa
                        t.nama_penghuni_snapshot = _label_penghuni_kamar(kamar_lama, penghuni_sisa, kamar_lama.harga_sewa)
                        t.nominal = kamar_lama.harga_sewa
                        t.save(update_fields=['kamar', 'penghuni', 'nama_penghuni_snapshot', 'nominal'])
                elif pindah_kamar:
                    # Kamar lama kosong total: gabungkan jika kamar tujuan sudah punya tagihan di periode sama, atau pindahkan jika belum ada
                    tagihan_lama_aktif = Tagihan.objects.filter(
                        Q(kamar=kamar_lama) | Q(kamar__isnull=True, penghuni=penghuni),
                        status__in=['belum_dibayar', 'ditolak', 'terlambat'],
                    )
                    penghuni_utama_baru = (
                        Penghuni.objects.filter(kamar=penghuni.kamar, status_aktif=True)
                        .order_by('tanggal_masuk', 'id')
                        .first()
                    ) or penghuni
                    for t in tagihan_lama_aktif:
                        tagihan_tujuan_ada = Tagihan.objects.filter(
                            Q(kamar=penghuni.kamar) | Q(kamar__isnull=True, penghuni__kamar=penghuni.kamar),
                            periode__iexact=t.periode,
                        ).exclude(pk=t.pk).first()

                        if tagihan_tujuan_ada:
                            if tagihan_tujuan_ada.status in ['belum_dibayar', 'ditolak', 'terlambat']:
                                tagihan_tujuan_ada.kamar = penghuni.kamar
                                tagihan_tujuan_ada.penghuni = penghuni_utama_baru
                                tagihan_tujuan_ada.nama_penghuni_snapshot = _label_penghuni_kamar(
                                    penghuni.kamar, penghuni_utama_baru, penghuni.kamar.harga_sewa
                                )
                                tagihan_tujuan_ada.nominal = penghuni.kamar.harga_sewa
                                tagihan_tujuan_ada.save(
                                    update_fields=['kamar', 'penghuni', 'nama_penghuni_snapshot', 'nominal']
                                )
                                t.delete()
                            elif tagihan_tujuan_ada.status == 'lunas':
                                selisih = max(0, (penghuni.kamar.harga_sewa or 0) - (tagihan_tujuan_ada.nominal or 0))
                                if selisih > 0:
                                    t.kamar = penghuni.kamar
                                    t.penghuni = penghuni
                                    t.nama_penghuni_snapshot = f"{(penghuni.user.first_name or penghuni.user.username).strip()} (Tambahan Berdua)"
                                    t.nominal = selisih
                                    t.save(update_fields=['kamar', 'penghuni', 'nama_penghuni_snapshot', 'nominal'])
                                else:
                                    t.delete()
                            else:
                                t.delete()
                        else:
                            t.kamar = penghuni.kamar
                            t.penghuni = penghuni_utama_baru
                            t.nama_penghuni_snapshot = _label_penghuni_kamar(
                                penghuni.kamar, penghuni_utama_baru, penghuni.kamar.harga_sewa
                            )
                            t.nominal = penghuni.kamar.harga_sewa
                            t.save(update_fields=['kamar', 'penghuni', 'nama_penghuni_snapshot', 'nominal'])

                else:
                    # Penghuni checkout dan kamar lama menjadi kosong: hapus tagihan belum lunas milik penghuni tersebut
                    Tagihan.objects.filter(
                        Q(kamar=kamar_lama) | Q(kamar__isnull=True, penghuni=penghuni),
                        penghuni=penghuni,
                        status__in=['belum_dibayar', 'ditolak', 'terlambat'],
                    ).delete()
                # Pastikan seluruh tagihan belum lunas di kamar tujuan ikut tersinkron (misal berubah dari 1 orang -> 2 orang)
                if penghuni.status_aktif and penghuni.kamar:
                    penghuni_utama_tujuan = (
                        Penghuni.objects.filter(kamar=penghuni.kamar, status_aktif=True)
                        .order_by('tanggal_masuk', 'id')
                        .first()
                    ) or penghuni
                    for t_tujuan in Tagihan.objects.filter(
                        kamar=penghuni.kamar,
                        status__in=['belum_dibayar', 'ditolak', 'terlambat'],
                    ):
                        t_tujuan.penghuni = penghuni_utama_tujuan
                        t_tujuan.nominal = penghuni.kamar.harga_sewa
                        t_tujuan.nama_penghuni_snapshot = _label_penghuni_kamar(
                            penghuni.kamar, penghuni_utama_tujuan, penghuni.kamar.harga_sewa
                        )
                        t_tujuan.save(update_fields=['penghuni', 'nominal', 'nama_penghuni_snapshot'])

                if pindah_kamar:
                    sudah_lunas_berjalan = Tagihan.objects.filter(
                        Q(penghuni=penghuni) | Q(kamar=kamar_lama) | Q(kamar=penghuni.kamar),
                        periode__iexact=periode_ini,
                        status='lunas',
                    ).exists()
                    if penghuni.status_aktif and penghuni.kamar and not sudah_lunas_berjalan:
                        _pastikan_tagihan_kamar_aktif(penghuni.kamar, penghuni)
            elif penghuni.status_aktif and penghuni.kamar:
                _pastikan_tagihan_kamar_aktif(penghuni.kamar, penghuni)

        serializer = self.get_serializer(penghuni)
        return Response(serializer.data, status=status.HTTP_200_OK)

