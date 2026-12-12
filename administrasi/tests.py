from datetime import timedelta
from django.contrib.auth.models import User
from django.utils.timezone import localdate
from rest_framework import status
from rest_framework.test import APITestCase

from administrasi.models import (
    BuktiPembayaran,
    Kamar,
    KategoriKeluhan,
    Keluhan,
    Penghuni,
    ProfilUser,
    RiwayatStatusKeluhan,
    Tagihan,
    TemplatePesanWA,
    sinkron_status_kamar,
)


class KosRaffasyaSecurityAndLogicTests(APITestCase):
    def setUp(self):
        self.user_pengurus = User.objects.create_user(
            username='08111111111', password='password123', first_name='Budi Pengurus'
        )
        ProfilUser.objects.create(user=self.user_pengurus, role='pengurus')

        self.user_pemilik = User.objects.create_user(
            username='08222222222', password='password123', first_name='Pak Pemilik'
        )
        ProfilUser.objects.create(user=self.user_pemilik, role='pemilik')

        self.user_penghuni = User.objects.create_user(
            username='08333333333', password='password123', first_name='Andi Penghuni'
        )
        ProfilUser.objects.create(user=self.user_penghuni, role='penghuni')

        self.kamar_a01 = Kamar.objects.create(
            nomor_kamar='A01', tipe='individu', harga_individu=550000, harga_berdua=800000, biaya_fasilitas=0
        )
        self.kamar_a02 = Kamar.objects.create(
            nomor_kamar='A02', tipe='individu', harga_individu=550000, harga_berdua=800000, biaya_fasilitas=150000
        )

        self.p1_andi = Penghuni.objects.create(
            user=self.user_penghuni,
            kamar=self.kamar_a01,
            no_identitas='1401010101010001',
            no_kontak='08333333333',
            tanggal_masuk=localdate() - timedelta(days=10),
            status_aktif=True,
        )

    def test_01_login_jwt_berhasil_dan_gagal(self):
        res_ok = self.client.post('/api/login/', {'username': '08333333333', 'password': 'password123'})
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertIn('access', res_ok.data)

        res_fail = self.client.post('/api/login/', {'username': '08333333333', 'password': 'salah'})
        self.assertEqual(res_fail.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_02_tarif_kamar_kosong_berfasilitas(self):
        sinkron_status_kamar(self.kamar_a02)
        self.kamar_a02.refresh_from_db()
        self.assertEqual(self.kamar_a02.status, 'tersedia')
        self.assertEqual(self.kamar_a02.harga_sewa, 700000)

    def test_03_sinkron_kamar_berdua_otomatis_saat_2_penghuni(self):
        user_dua = User.objects.create_user(username='08444444444', password='password123', first_name='Riko')
        ProfilUser.objects.create(user=user_dua, role='penghuni')
        Penghuni.objects.create(
            user=user_dua,
            kamar=self.kamar_a01,
            no_identitas='1401010101010002',
            no_kontak='08444444444',
            tanggal_masuk=localdate(),
            status_aktif=True,
        )
        self.kamar_a01.refresh_from_db()
        self.assertEqual(self.kamar_a01.tipe, 'berdua')
        self.assertEqual(self.kamar_a01.harga_sewa, 800000)

    def test_04_penghuni_tidak_bisa_tambah_kamar_dan_hanya_lihat_kamarnya(self):
        self.client.force_authenticate(user=self.user_penghuni)
        res_post = self.client.post('/api/kamar/', {'nomor_kamar': 'B99'})
        self.assertEqual(res_post.status_code, status.HTTP_403_FORBIDDEN)

        res_get = self.client.get('/api/kamar/')
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_get.data), 1)
        self.assertEqual(res_get.data[0]['nomor_kamar'], 'A01')

    def test_05_template_wa_khusus_pengurus_dan_render_variabel(self):
        self.client.force_authenticate(user=self.user_pemilik)
        res_pemilik = self.client.get('/api/template-wa/')
        self.assertEqual(res_pemilik.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.user_pengurus)
        res_pengurus = self.client.get('/api/template-wa/')
        self.assertEqual(res_pengurus.status_code, status.HTTP_200_OK)

        teks = TemplatePesanWA.render_pesan('sambutan', {'nama': 'Andi', 'kamar': 'A01'})
        self.assertIn('Andi', teks)
        self.assertIn('A01', teks)

    def test_06_data_internal_pemilik_tersembunyi_dari_penghuni(self):
        kat = KategoriKeluhan.objects.create(nama='Listrik')
        keluhan = Keluhan.objects.create(
            penghuni=self.p1_andi,
            kategori=kat,
            deskripsi='Lampu kamar mati',
            status='diproses',
            dieskalasi_pemilik=True,
            nominal_pengajuan=150000,
            nominal_pencairan=150000,
            status_pemilik='dicairkan',
        )
        RiwayatStatusKeluhan.objects.create(
            keluhan=keluhan, status='diproses', catatan='Teknisi akan datang sore ini.'
        )
        RiwayatStatusKeluhan.objects.create(
            keluhan=keluhan, status='diproses', catatan='[Internal Pemilik] Dana dicairkan Rp 150.000.'
        )

        self.client.force_authenticate(user=self.user_penghuni)
        res = self.client.get('/api/keluhan/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        item = res.data[0]
        self.assertNotIn('nominal_pengajuan', item)
        self.assertNotIn('nominal_pencairan', item)
        self.assertEqual(len(item['riwayat_status']), 1)
        self.assertNotIn('[Internal Pemilik]', item['riwayat_status'][0]['catatan'])

    def test_07_tagihan_dispensasi_dan_perhitungan_denda(self):
        jt = localdate()
        tagihan = Tagihan.objects.create(
            penghuni=self.p1_andi,
            kamar=self.kamar_a01,
            periode='Desember 2026',
            nominal=550000,
            jatuh_tempo=jt,
        )
        # Tanpa dispensasi: H+2 denda Rp 20.000
        hari, denda_awal = tagihan.hitung_denda_pada(jt + timedelta(days=2))
        self.assertEqual(hari, 2)
        self.assertEqual(denda_awal, 20000.0)

        # Penghuni ajukan perpanjangan +3 hari
        self.client.force_authenticate(user=self.user_penghuni)
        tgl_undur = (jt + timedelta(days=3)).isoformat()
        res_ajukan = self.client.post(
            f'/api/tagihan/{tagihan.id}/ajukan-perpanjangan/',
            {'tanggal_perpanjangan': tgl_undur, 'alasan_perpanjangan': 'Menunggu kiriman orang tua'},
        )
        self.assertEqual(res_ajukan.status_code, status.HTTP_200_OK)

        # Pengurus setujui perpanjangan
        self.client.force_authenticate(user=self.user_pengurus)
        res_respon = self.client.post(
            f'/api/tagihan/{tagihan.id}/respon-perpanjangan/',
            {'aksi': 'setujui'},
        )
        self.assertEqual(res_respon.status_code, status.HTTP_200_OK)
        tagihan.refresh_from_db()
        _, denda_setelah = tagihan.hitung_denda_pada(jt + timedelta(days=2))
        self.assertEqual(denda_setelah, 0.0)

    def test_08_akses_laporan_keuangan_khusus_pemilik(self):
        self.client.force_authenticate(user=self.user_penghuni)
        res_penghuni = self.client.get('/api/laporan-keuangan/')
        self.assertEqual(res_penghuni.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.user_pemilik)
        res_pemilik = self.client.get('/api/laporan-keuangan/')
        self.assertEqual(res_pemilik.status_code, status.HTTP_200_OK)


from datetime import date
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APITestCase
from administrasi.models import (
    Kamar, KategoriKeluhan, Keluhan, Pengeluaran, Penghuni, ProfilUser, Tagihan
)


class LaporanLabaRugiAPITests(APITestCase):
    def setUp(self):
        self.pemilik = User.objects.create_user(username='pemilik_test', password='Password123!')
        ProfilUser.objects.create(user=self.pemilik, role='pemilik')

        user_penghuni = User.objects.create_user(
            username='081234567890', password='Password123!', first_name='Budi Santoso'
        )
        ProfilUser.objects.create(user=user_penghuni, role='penghuni')
        self.kamar = Kamar.objects.create(nomor_kamar='A01', harga_individu=600000, harga_sewa=600000)
        self.p1 = Penghuni.objects.create(
            user=user_penghuni,
            kamar=self.kamar,
            no_identitas='123456',
            no_kontak='081234567890',
            tanggal_masuk=date(2026, 11, 1),
        )
        Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='Desember 2026',
            nominal=600000,
            denda=0,
            jatuh_tempo=date(2026, 12, 10),
            status='lunas',
        )
        t_lap = Tagihan.objects.filter(penghuni=self.p1, periode='Desember 2026').first()
        BuktiPembayaran.objects.create(
            tagihan=t_lap,
            diunggah_oleh=self.p1,
            berkas=SimpleUploadedFile('bukti_des.jpg', b'des-bytes', content_type='image/jpeg'),
            tanggal_bayar=date(2026, 12, 8),
            status='diterima',
        )
        kat = KategoriKeluhan.objects.create(nama='Kelistrikan')
        Keluhan.objects.create(
            penghuni=self.p1,
            kategori=kat,
            deskripsi='Lampu kamar mandi mati',
            dieskalasi_pemilik=True,
            nominal_pengajuan=75000,
            status_pemilik='dicairkan',
            nominal_pencairan=75000,
            tanggal_pencairan=timezone.now(),
        )
        self.client.force_authenticate(user=self.pemilik)

    def test_laporan_auto_template_keluhan_dan_laba_rugi(self):
        res = self.client.get('/api/laporan-keuangan/', {'bulan': '2026-12'})
        self.assertEqual(res.status_code, 200)
        data = res.json()

        # 3 templat rutin otomatis dibuat (Gaji 1.000.000 + WiFi 0 + Listrik 0) + 1 perbaikan keluhan (75.000)
        self.assertEqual(Pengeluaran.objects.filter(periode_bulan='2026-12', is_rutin=True).count(), 3)
        self.assertEqual(float(data['total_pemasukan']), 600000.0)
        self.assertEqual(float(data['total_pengeluaran']), 1075000.0)
        self.assertEqual(float(data['laba_rugi']), -475000.0)

        # Ubah nominal listrik & tambah pemasukan lain -> laba bersih berubah otomatis
        listrik = Pengeluaran.objects.get(periode_bulan='2026-12', kode_template='listrik')
        patch_res = self.client.patch(f'/api/pengeluaran/{listrik.id}/', {'nominal': 225000}, format='json')
        self.assertEqual(patch_res.status_code, 200)

        # Tambah tagihan lunas kedua dengan bukti diterima agar pemasukan naik murni dari pembayaran terverifikasi
        t_lap2 = Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='Januari 2027',
            nominal=1000000,
            denda=0,
            jatuh_tempo=date(2026, 12, 20),
            status='lunas',
        )
        BuktiPembayaran.objects.create(
            tagihan=t_lap2,
            diunggah_oleh=self.p1,
            berkas=SimpleUploadedFile('bukti_jan.jpg', b'jan-bytes', content_type='image/jpeg'),
            tanggal_bayar=date(2026, 12, 18),
            status='diterima',
        )

        res2 = self.client.get('/api/laporan-keuangan/', {'bulan': '2026-12'})
        data2 = res2.json()
        self.assertEqual(float(data2['total_pemasukan']), 1600000.0)
        self.assertEqual(float(data2['total_pengeluaran']), 1300000.0)
        self.assertEqual(float(data2['laba_rugi']), 300000.0)


class TagihanBuktiDanZonaWaktuTests(APITestCase):
    def setUp(self):
        self.pengurus = User.objects.create_user(
            username='08190000001', password='password123', first_name='Pengurus Uji'
        )
        ProfilUser.objects.create(user=self.pengurus, role='pengurus')

        self.p1_user = User.objects.create_user(
            username='08190000002', password='password123', first_name='Penghuni Uji'
        )
        ProfilUser.objects.create(user=self.p1_user, role='penghuni')

        self.kamar = Kamar.objects.create(
            nomor_kamar='B01', tipe='individu', harga_individu=600000, harga_berdua=850000, biaya_fasilitas=0
        )
        self.p1 = Penghuni.objects.create(
            user=self.p1_user,
            kamar=self.kamar,
            no_identitas='999888777',
            no_kontak='08190000002',
            tanggal_masuk=localdate() - timedelta(days=15),
        )
        self.tagihan = Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='Desember 2026',
            nominal=600000,
            jatuh_tempo=localdate() + timedelta(days=5),
            status='belum_dibayar',
        )

    def _gambar_dummy(self):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        buf = BytesIO()
        Image.new('RGB', (10, 10), color='green').save(buf, format='PNG')
        return SimpleUploadedFile('bukti.png', buf.getvalue(), content_type='image/png')

    def test_tolak_tanggal_bayar_masa_depan(self):
        self.client.force_authenticate(user=self.p1_user)
        besok = (localdate() + timedelta(days=1)).isoformat()
        res = self.client.post(
            '/api/bukti-pembayaran/',
            {'tagihan': self.tagihan.id, 'tanggal_bayar': besok, 'berkas': self._gambar_dummy()},
            format='multipart',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('tanggal_bayar', res.json())

    def test_satu_bukti_aktif_dan_lunas_tidak_bisa_dibatalkan_bukti_lain(self):
        self.client.force_authenticate(user=self.p1_user)
        hari_ini = localdate().isoformat()
        res1 = self.client.post(
            '/api/bukti-pembayaran/',
            {'tagihan': self.tagihan.id, 'tanggal_bayar': hari_ini, 'berkas': self._gambar_dummy()},
            format='multipart',
        )
        self.assertEqual(res1.status_code, 201)
        bukti1_id = res1.json()['id']

        # Unggahan kedua saat menunggu verifikasi harus ditolak
        res2 = self.client.post(
            '/api/bukti-pembayaran/',
            {'tagihan': self.tagihan.id, 'tanggal_bayar': hari_ini, 'berkas': self._gambar_dummy()},
            format='multipart',
        )
        self.assertEqual(res2.status_code, 400)

        # Simulasikan ada bukti kedua yang tersisa di DB sebelum pengetatan, lalu bukti pertama diterima
        bukti2 = BuktiPembayaran.objects.create(
            tagihan=self.tagihan,
            diunggah_oleh=self.p1,
            tanggal_bayar=localdate(),
            status='menunggu_verifikasi',
        )
        self.client.force_authenticate(user=self.pengurus)
        verif1 = self.client.post(f'/api/verifikasi/{bukti1_id}/', {'aksi': 'terima'}, format='json')
        self.assertEqual(verif1.status_code, 200)
        self.tagihan.refresh_from_db()
        self.assertEqual(self.tagihan.status, 'lunas')

        # Menolak bukti kedua setelah tagihan lunas harus gagal dan tagihan tetap lunas
        verif2 = self.client.post(
            f'/api/verifikasi/{bukti2.id}/',
            {'aksi': 'tolak', 'catatan_penolakan': 'Duplikat'},
            format='json',
        )
        self.assertEqual(verif2.status_code, 400)
        self.tagihan.refresh_from_db()
        self.assertEqual(self.tagihan.status, 'lunas')

    def test_batas_dispensasi_tengah_malam_jakarta(self):
        from datetime import datetime
        from unittest.mock import patch
        from zoneinfo import ZoneInfo

        tz_jkt = ZoneInfo('Asia/Jakarta')
        # Jatuh tempo kemarin (batas H+1 adalah hari ini sampai 23:59 WIB)
        self.tagihan.jatuh_tempo = localdate() - timedelta(days=1)
        self.tagihan.save(update_fields=['jatuh_tempo'])

        # Pada pukul 23:55 WIB di hari H+1 (UTC masih jam 16:55 hari yang sama), masih valid
        waktu_2355_wib = datetime.combine(localdate(), datetime.min.time(), tzinfo=tz_jkt).replace(hour=23, minute=55)
        self.client.force_authenticate(user=self.p1_user)
        with patch('django.utils.timezone.now', return_value=waktu_2355_wib):
            res_ok = self.client.post(
                f'/api/tagihan/{self.tagihan.id}/ajukan-perpanjangan/',
                {
                    'tanggal_perpanjangan': (self.tagihan.jatuh_tempo + timedelta(days=3)).isoformat(),
                    'alasan_perpanjangan': 'Menunggu kiriman orang tua besok pagi',
                },
                format='json',
            )
            self.assertEqual(res_ok.status_code, 200)


class KamarProteksiDanPasswordPolicyTests(APITestCase):
    def setUp(self):
        self.pemilik = User.objects.create_user(
            username='08191111111', password='PasswordKuat#99', first_name='Pak Pemilik'
        )
        ProfilUser.objects.create(user=self.pemilik, role='pemilik')

        self.pengurus = User.objects.create_user(
            username='08192222222', password='PasswordKuat#99', first_name='Bu Pengurus'
        )
        ProfilUser.objects.create(user=self.pengurus, role='pengurus')

        self.kamar_isi = Kamar.objects.create(
            nomor_kamar='C01', tipe='individu', harga_individu=600000, harga_berdua=850000, biaya_fasilitas=0
        )
        self.kamar_kosong = Kamar.objects.create(
            nomor_kamar='C02', tipe='individu', harga_individu=600000, harga_berdua=850000, biaya_fasilitas=0
        )
        self.user_penghuni = User.objects.create_user(
            username='08193333333', password='PasswordKuat#99', first_name='Rudi Penghuni'
        )
        ProfilUser.objects.create(user=self.user_penghuni, role='penghuni')
        self.p1 = Penghuni.objects.create(
            user=self.user_penghuni,
            kamar=self.kamar_isi,
            no_identitas='333444555',
            no_kontak='08193333333',
            tanggal_masuk=localdate(),
            status_aktif=True,
        )

    def test_tolak_hapus_kamar_berpenghuni_dan_izinkan_kamar_kosong_baru(self):
        self.client.force_authenticate(user=self.pengurus)
        res_isi = self.client.delete(f'/api/kamar/{self.kamar_isi.id}/')
        self.assertEqual(res_isi.status_code, 400)
        self.assertTrue(Kamar.objects.filter(id=self.kamar_isi.id).exists())

        res_kosong = self.client.delete(f'/api/kamar/{self.kamar_kosong.id}/')
        self.assertEqual(res_kosong.status_code, 204)
        self.assertFalse(Kamar.objects.filter(id=self.kamar_kosong.id).exists())

    def test_validasi_password_kuat_di_semua_endpoint(self):
        # 1. Buat akun staf dengan password numerik / umum harus ditolak
        self.client.force_authenticate(user=self.pemilik)
        for pw_lemah in ['12345678', 'password', '08194444444']:
            res = self.client.post(
                '/api/kelola-akun/',
                {'nama_lengkap': 'Staf Baru', 'no_wa': '08194444444', 'password': pw_lemah},
                format='json',
            )
            self.assertEqual(res.status_code, 400)

        # 2. Tambah penghuni dengan password umum harus ditolak
        self.client.force_authenticate(user=self.pengurus)
        res_p = self.client.post(
            '/api/penghuni/',
            {
                'nama_lengkap': 'Penghuni Baru',
                'no_kontak': '08195555555',
                'password': 'password123',
                'tanggal_masuk': localdate().isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_p.status_code, 400)

        # 3. Ganti password dengan password numerik harus ditolak, kombinasi kuat diterima
        self.client.force_authenticate(user=self.user_penghuni)
        res_gagal = self.client.post(
            '/api/ganti-password/',
            {'password_lama': 'PasswordKuat#99', 'password_baru': '12345678'},
            format='json',
        )
        self.assertEqual(res_gagal.status_code, 400)

        res_ok = self.client.post(
            '/api/ganti-password/',
            {'password_lama': 'PasswordKuat#99', 'password_baru': 'RaffasyaKos#2026'},
            format='json',
        )
        self.assertEqual(res_ok.status_code, 200)


# === TEST HARDENING BATCH 5 ===
from datetime import date, timedelta
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from administrasi.models import (
    BuktiPembayaran,
    Kamar,
    LogNotifikasiWA,
    PasswordResetOTP,
    Pengeluaran,
    Penghuni,
    ProfilUser,
    Tagihan,
)


class HardeningBatch5Tests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.pemilik = User.objects.create_user(username='pemilik_b5', password='PasswordKuat#2026')
        ProfilUser.objects.create(user=self.pemilik, role='pemilik')

        self.pengurus = User.objects.create_user(username='pengurus_b5', password='PasswordKuat#2026')
        ProfilUser.objects.create(user=self.pengurus, role='pengurus')

        self.kamar = Kamar.objects.create(
            nomor_kamar='C01',
            harga_sewa=700000,
            harga_berdua=900000,
        )
        self.u1 = User.objects.create_user(username='08123450001', password='PasswordKuat#2026', first_name='Penghuni Satu')
        ProfilUser.objects.create(user=self.u1, role='penghuni')
        self.p1 = Penghuni.objects.create(
            user=self.u1,
            kamar=self.kamar,
            no_identitas='3201010101010001',
            no_kontak='08123450001',
            tanggal_masuk=date(2026, 11, 1),
            status_aktif=True,
        )

        self.u2 = User.objects.create_user(username='08123450002', password='PasswordKuat#2026', first_name='Penghuni Dua')
        ProfilUser.objects.create(user=self.u2, role='penghuni')
        self.p2 = Penghuni.objects.create(
            user=self.u2,
            kamar=self.kamar,
            no_identitas='3201010101010002',
            no_kontak='08123450002',
            tanggal_masuk=date(2026, 11, 1),
            status_aktif=True,
        )

    def test_beberapa_pengeluaran_manual_dalam_satu_bulan(self):
        self.client.force_authenticate(user=self.pemilik)
        r1 = self.client.post(
            '/api/pengeluaran/',
            {'tanggal': '2026-12-05', 'kategori': 'perbaikan', 'keterangan': 'Beli keran air', 'nominal': 45000},
            format='json',
        )
        r2 = self.client.post(
            '/api/pengeluaran/',
            {'tanggal': '2026-12-12', 'kategori': 'lainnya', 'keterangan': 'Beli lampu teras', 'nominal': 35000},
            format='json',
        )
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 201)
        self.assertEqual(Pengeluaran.objects.filter(periode_bulan='2026-12', kode_template='').count(), 2)

    def test_laporan_pemasukan_hanya_bukti_diterima_dan_tanggal_aktual(self):
        # Tagihan lunas tanpa bukti diterima (tidak boleh dihitung)
        Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='November 2026',
            nominal=700000,
            jatuh_tempo=date(2026, 11, 25),
            status='lunas',
        )
        # Tagihan jatuh tempo November 2026 tapi dibayar aktual Desember 2026
        t_valid = Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='Desember 2026',
            nominal=900000,
            jatuh_tempo=date(2026, 11, 28),
            status='lunas',
        )
        BuktiPembayaran.objects.create(
            tagihan=t_valid,
            diunggah_oleh=self.p1,
            berkas=SimpleUploadedFile('bukti.jpg', b'fake-image-bytes', content_type='image/jpeg'),
            tanggal_bayar=date(2026, 12, 3),
            status='diterima',
        )

        self.client.force_authenticate(user=self.pemilik)
        res = self.client.get('/api/laporan-keuangan/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['total_pemasukan'], 900000.0)
        self.assertEqual(len(res.data['transaksi']), 1)
        self.assertEqual(res.data['transaksi'][0]['tanggal_bayar'], '2026-12-03')
        self.assertEqual(res.data['transaksi'][0]['periode_bayar'], '2026-12')

    def test_akses_bukti_antar_penghuni_sekamar_dibatasi(self):
        t_bersama = Tagihan.objects.create(
            penghuni=self.p1,
            kamar=self.kamar,
            periode='Desember 2026',
            nominal=900000,
            jatuh_tempo=date(2026, 12, 20),
            status='menunggu_verifikasi',
        )
        bukti_p1 = BuktiPembayaran.objects.create(
            tagihan=t_bersama,
            diunggah_oleh=self.p1,
            berkas=SimpleUploadedFile('bukti_p1.jpg', b'secret-receipt', content_type='image/jpeg'),
            tanggal_bayar=date(2026, 12, 10),
            status='menunggu_verifikasi',
        )

        # Penghuni 2 (sekamar) tidak boleh melihat bukti milik Penghuni 1
        self.client.force_authenticate(user=self.u2)
        res_p2 = self.client.get('/api/bukti-pembayaran/')
        self.assertEqual(res_p2.status_code, 200)
        self.assertEqual(len(res_p2.data), 0)

        # Penghuni 1 (pengunggah) dan Pengurus tetap bisa melihat
        self.client.force_authenticate(user=self.u1)
        res_p1 = self.client.get('/api/bukti-pembayaran/')
        self.assertEqual(len(res_p1.data), 1)
        self.assertEqual(res_p1.data[0]['id'], bukti_p1.id)

        self.client.force_authenticate(user=self.pengurus)
        res_staf = self.client.get('/api/bukti-pembayaran/')
        self.assertEqual(len(res_staf.data), 1)

    def test_otp_anti_enumeration_hash_log_aman_dan_rate_limit(self):
        # Nomor tidak terdaftar dan terdaftar harus mengembalikan respons netral identik (200)
        r_unknown = self.client.post('/api/password-reset/', {'no_wa': '08999999999'}, format='json')
        r_known = self.client.post('/api/password-reset/', {'no_wa': '08123450001'}, format='json')
        self.assertEqual(r_unknown.status_code, 200)
        self.assertEqual(r_known.status_code, 200)
        self.assertEqual(r_unknown.data['detail'], r_known.data['detail'])

        # OTP disimpan ter-hash & tidak tercatat plaintext di LogNotifikasiWA
        otp_obj = PasswordResetOTP.objects.filter(user=self.u1, sudah_dipakai=False).first()
        self.assertIsNotNone(otp_obj)
        self.assertNotEqual(len(otp_obj.kode), 6)
        self.assertIn('$', otp_obj.kode)

        log_otp = LogNotifikasiWA.objects.filter(jenis_event='reset_password_otp').first()
        self.assertIsNotNone(log_otp)
        self.assertEqual(log_otp.pesan, '[Pesan OTP dirahasiakan demi keamanan]')

        # Konsumsi OTP mengganti password dan menandai OTP sudah dipakai
        from django.contrib.auth.hashers import make_password
        otp_obj.kode = make_password('654321')
        otp_obj.save(update_fields=['kode'])

        r_conf = self.client.post(
            '/api/password-reset/confirm/',
            {'no_wa': '08123450001', 'otp': '654321', 'password': 'PasswordBaru#2026'},
            format='json',
        )
        self.assertEqual(r_conf.status_code, 200)
        self.u1.refresh_from_db()
        self.assertTrue(self.u1.check_password('PasswordBaru#2026'))
        otp_obj.refresh_from_db()
        self.assertTrue(otp_obj.sudah_dipakai)

        # Rate limit permintaan OTP berulang pada identitas yang sama
        for _ in range(3):
            self.client.post('/api/password-reset/', {'no_wa': '08123450002'}, format='json')
        r_rl = self.client.post('/api/password-reset/', {'no_wa': '08123450002'}, format='json')
        self.assertEqual(r_rl.status_code, 429)

    def test_settings_produksi_wajib_database_url_tanpa_fallback(self):
        import subprocess
        import sys
        env_uji = {
            'PATH': '/usr/bin:/bin',
            'DEBUG': 'False',
            'SECRET_KEY': 'kunci-produksi-sangat-panjang-dan-aman-untuk-pengujian-startup-2026',
            'ALLOWED_HOSTS': 'kos-raffasya.pythonanywhere.com',
            'DATABASE_URL': '',
        }
        import tempfile
        env_uji['PYTHONPATH'] = '/home/cudid/kos_rafasya'
        with tempfile.TemporaryDirectory() as tmp_dir:
            proc = subprocess.run(
                [sys.executable, '-c', 'import config.settings'],
                cwd=tmp_dir,
                env=env_uji,
                capture_output=True,
                text=True,
            )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn('DATABASE_URL wajib diatur', proc.stderr)

    def test_otp_rate_limit_fail_closed_saat_cache_error(self):
        from unittest.mock import patch
        from django.db import DatabaseError
        with patch('django.core.cache.cache.add', side_effect=DatabaseError('no such table: django_cache_table')):
            resp = self.client.post('/api/password-reset/', {'no_wa': '081234567890'}, format='json')
        self.assertEqual(resp.status_code, 429)

    def test_pengurus_tidak_bisa_mengubah_nominal_pencairan_atau_catatan_pemilik(self):
        from administrasi.models import KategoriKeluhan, Keluhan
        kat = KategoriKeluhan.objects.create(nama='Air')
        keluhan = Keluhan.objects.create(
            penghuni=self.p1,
            kategori=kat,
            deskripsi='Keran bocor',
            dieskalasi_pemilik=True,
            nominal_pengajuan=100000,
            status_pemilik='menunggu',
        )
        self.client.force_authenticate(user=self.pengurus)
        resp = self.client.patch(
            f'/api/keluhan/{keluhan.id}/',
            {'nominal_pencairan': 95000, 'catatan_pemilik': 'Palsu'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        keluhan.refresh_from_db()
        self.assertEqual(float(keluhan.nominal_pencairan), 0.0)
        self.assertIsNone(keluhan.catatan_pemilik)

        # Pastikan juga ditolak setelah keluhan direspons pemilik
        keluhan.status_pemilik = 'dicairkan'
        keluhan.nominal_pencairan = 100000
        keluhan.catatan_pemilik = 'ACC Pemilik'
        keluhan.save(update_fields=['status_pemilik', 'nominal_pencairan', 'catatan_pemilik'])
        resp_after = self.client.patch(
            f'/api/keluhan/{keluhan.id}/',
            {'nominal_pencairan': 50000, 'catatan_pemilik': 'Ubah Setelah ACC'},
            format='json',
        )
        self.assertEqual(resp_after.status_code, 400)
        keluhan.refresh_from_db()
        self.assertEqual(float(keluhan.nominal_pencairan), 100000.0)
        self.assertEqual(keluhan.catatan_pemilik, 'ACC Pemilik')

    def test_respon_pemilik_tidak_bisa_dikirim_berulang_kali(self):
        from administrasi.models import KategoriKeluhan, Keluhan
        kat = KategoriKeluhan.objects.create(nama='Listrik')
        keluhan = Keluhan.objects.create(
            penghuni=self.p1,
            kategori=kat,
            deskripsi='Saklar rusak',
            dieskalasi_pemilik=True,
            nominal_pengajuan=150000,
            status_pemilik='menunggu',
        )
        self.client.force_authenticate(user=self.pemilik)
        resp1 = self.client.post(
            f'/api/keluhan/{keluhan.id}/respon-pemilik/',
            {'status_pemilik': 'dicairkan', 'nominal_pencairan': 150000, 'catatan_pemilik': 'ACC'},
            format='json',
        )
        self.assertEqual(resp1.status_code, 200)

        resp2 = self.client.post(
            f'/api/keluhan/{keluhan.id}/respon-pemilik/',
            {'status_pemilik': 'ditolak', 'nominal_pencairan': 0, 'catatan_pemilik': 'Timpa'},
            format='json',
        )
        self.assertEqual(resp2.status_code, 400)
        keluhan.refresh_from_db()
        self.assertEqual(keluhan.status_pemilik, 'dicairkan')
        self.assertEqual(float(keluhan.nominal_pencairan), 150000.0)

    def test_patch_penghuni_tanggal_masuk_tidak_valid_mengembalikan_400(self):
        self.client.force_authenticate(user=self.pengurus)
        resp = self.client.patch(
            f'/api/penghuni/{self.p1.id}/',
            {'tanggal_masuk': 'tanggal-rusak-99'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_wa_outbox_persisten_dijadwalkan_dan_diproses_ulang(self):
        from django.core.management import call_command
        from administrasi.models import LogNotifikasiWA
        from administrasi.whatsapp import kirim_wa_async

        log_id = kirim_wa_async(
            'penghuni',
            '08123450001',
            'pengingat_tagihan_manual',
            'Halo, tagihan kamar C01 jatuh tempo.',
            referensi_kode='test-outbox-c01',
            spawn_worker=False,
        )
        self.assertIsNotNone(log_id)
        log = LogNotifikasiWA.objects.get(pk=log_id)
        self.assertEqual(log.status_kirim, 'dijadwalkan')

        # Duplikasi dengan referensi_kode sama saat masih dijadwalkan tidak membuat entri ganda
        dup_id = kirim_wa_async(
            'penghuni',
            '08123450001',
            'pengingat_tagihan_manual',
            'Halo, tagihan kamar C01 jatuh tempo.',
            referensi_kode='test-outbox-c01',
            spawn_worker=False,
        )
        self.assertIsNone(dup_id)

        # Jalankan command pemulihan antrean tertunda -> memperbarui entri yang sama (tidak duplikat)
        call_command('proses_antrean_wa')
        self.assertEqual(LogNotifikasiWA.objects.filter(referensi_kode='test-outbox-c01').count(), 1)
        log.refresh_from_db()
        self.assertIn(log.status_kirim, ['simulasi', 'terkirim', 'gagal'])

    def test_wa_outbox_klaim_atomik_isi_6_digit_dan_retry_gagal(self):
        from unittest.mock import patch
        from django.test import override_settings
        from administrasi.models import LogNotifikasiWA
        from administrasi.whatsapp import kirim_wa_async, _klaim_log_outbox, proses_antrean_wa_tertunda

        pesan_asli = 'Tagihan Kamar C01 sebesar Rp 750000 jatuh tempo besok.'
        log_id = kirim_wa_async(
            'penghuni',
            '08123450001',
            'pengingat_tagihan_manual',
            pesan_asli,
            referensi_kode='test-claim-6digit',
            spawn_worker=False,
        )
        log = LogNotifikasiWA.objects.get(pk=log_id)
        # Log tersensor menyimpan ******, sedangkan pesan_pengiriman menyimpan teks asli 750000
        self.assertIn('******', log.pesan)
        self.assertEqual(log.pesan_pengiriman, pesan_asli)

        # Klaim atomik hanya berhasil sekali; klaim kedua saat status 'memproses' ditolak
        klaim1 = _klaim_log_outbox(log_id, abaikan_jeda=True)
        klaim2 = _klaim_log_outbox(log_id, abaikan_jeda=True)
        self.assertIsNotNone(klaim1)
        self.assertIsNone(klaim2)

        # Kembalikan ke dijadwalkan untuk menguji retry otomatis saat gateway error lalu pulih
        LogNotifikasiWA.objects.filter(pk=log_id).update(status_kirim='dijadwalkan', jumlah_percobaan=0, terakhir_dicoba=None)

        with override_settings(WA_GATEWAY_URL='https://api.fonnte.com/send', WA_GATEWAY_TOKEN='dummy-token'):
            with patch('urllib.request.urlopen', side_effect=RuntimeError('Gateway timeout')):
                proses_antrean_wa_tertunda(abaikan_jeda=True)

            log.refresh_from_db()
            # Gagal ke-1 otomatis kembali dijadwalkan untuk retry dan pesan_pengiriman masih utuh
            self.assertEqual(log.status_kirim, 'dijadwalkan')
            self.assertEqual(log.jumlah_percobaan, 1)
            self.assertEqual(log.pesan_pengiriman, pesan_asli)

    def test_kirim_pengingat_wa_tidak_kirim_denda_0_hari_saat_perpanjangan_aktif(self):
        from datetime import timedelta
        from django.core.management import call_command
        from django.utils.timezone import localdate
        from administrasi.models import Kamar, Penghuni, Tagihan, LogNotifikasiWA

        hari_ini = localdate()
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user_uji, _ = User.objects.get_or_create(username='penghuni_perpanjangan_test', defaults={'first_name': 'Budi'})
        kamar = getattr(self, 'kamar', None) or Kamar.objects.first()
        if not kamar:
            field_kamar = {f.name: 750000 for f in Kamar._meta.fields if 'harga' in f.name or 'tarif' in f.name}
            kamar = Kamar.objects.create(nomor_kamar='Z99', **field_kamar)
        penghuni = Penghuni.objects.create(
            user=user_uji,
            kamar=kamar,
            no_kontak='081299998888',
            tanggal_masuk=hari_ini - timedelta(days=35),
        )
        tagihan = Tagihan.objects.create(
            kamar=kamar,
            penghuni=penghuni,
            periode='Desember 2026',
            nominal=750000,
            jatuh_tempo=hari_ini - timedelta(days=3),
            status='belum_dibayar',
            status_perpanjangan='disetujui',
            tanggal_perpanjangan=hari_ini + timedelta(days=2),
        )
        call_command('kirim_pengingat_wa')
        self.assertFalse(
            LogNotifikasiWA.objects.filter(
                referensi_kode=f'denda-{tagihan.id}-{hari_ini.isoformat()}'
            ).exists()
        )
