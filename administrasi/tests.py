from datetime import timedelta
from django.contrib.auth.models import User
from django.utils.timezone import localdate
from rest_framework import status
from rest_framework.test import APITestCase

from administrasi.models import (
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

        self.penghuni_andi = Penghuni.objects.create(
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
            penghuni=self.penghuni_andi,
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
            penghuni=self.penghuni_andi,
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
