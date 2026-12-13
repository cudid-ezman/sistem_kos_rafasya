from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import pre_save, post_save, post_delete
from django.dispatch import receiver

# Menggunakan User bawaan Django dan menambahkan Role
class ProfilUser(models.Model):
    ROLE_CHOICES = (
        ('penghuni', 'Penghuni'),
        ('pengurus', 'Pengurus'),
        ('pemilik', 'Pemilik'),
    )
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)

    def __str__(self):
        return f"{self.user.username} - {self.role}"

class Kamar(models.Model):
    TIPE_CHOICES = (('individu', 'Individu'), ('berdua', 'Berdua'))
    STATUS_CHOICES = (('tersedia', 'Tersedia'), ('terisi', 'Terisi'))

    nomor_kamar = models.CharField(max_length=10, unique=True)
    tipe = models.CharField(max_length=20, choices=TIPE_CHOICES, default='individu')
    harga_individu = models.FloatField(default=550000)
    harga_berdua = models.FloatField(default=800000)
    biaya_fasilitas = models.FloatField(default=0)
    harga_sewa = models.FloatField(default=550000)
    fasilitas = models.TextField(blank=True, default='')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='tersedia')

class Penghuni(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    kamar = models.ForeignKey(Kamar, on_delete=models.SET_NULL, null=True, blank=True)
    no_identitas = models.CharField(max_length=50)
    no_kontak = models.CharField(max_length=20)
    tanggal_masuk = models.DateField()
    status_aktif = models.BooleanField(default=True)

class Tagihan(models.Model):
    STATUS_CHOICES = (
        ('belum_dibayar', 'Belum Dibayar'),
        ('menunggu_verifikasi', 'Menunggu Verifikasi'),
        ('lunas', 'Lunas'),
        ('ditolak', 'Ditolak'),
        ('terlambat', 'Terlambat'),
    )
    penghuni = models.ForeignKey(Penghuni, on_delete=models.CASCADE)
    kamar = models.ForeignKey(Kamar, on_delete=models.SET_NULL, null=True, blank=True)
    nama_penghuni_snapshot = models.CharField(max_length=150, blank=True, default='')
    periode = models.CharField(max_length=50)
    nominal = models.FloatField()
    denda = models.FloatField(default=0)
    hari_terlambat = models.IntegerField(default=0)
    jatuh_tempo = models.DateField()
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='belum_dibayar')
    catatan = models.TextField(blank=True, null=True)
    STATUS_PERPANJANGAN_CHOICES = (
        ('tidak_ada', 'Tidak Ada'),
        ('menunggu', 'Menunggu'),
        ('disetujui', 'Disetujui'),
        ('ditolak', 'Ditolak'),
    )
    status_perpanjangan = models.CharField(
        max_length=20,
        choices=STATUS_PERPANJANGAN_CHOICES,
        default='tidak_ada',
    )
    tanggal_perpanjangan = models.DateField(blank=True, null=True)
    alasan_perpanjangan = models.TextField(blank=True, null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['penghuni', 'periode'],
                name='unique_penghuni_periode_tagihan',
            ),
        ]

    def hitung_denda_pada(self, tanggal_acuan=None):
        from django.utils.timezone import localdate
        tgl = tanggal_acuan or localdate()
        patokan = (
            self.tanggal_perpanjangan
            if self.status_perpanjangan == 'disetujui' and self.tanggal_perpanjangan
            else self.jatuh_tempo
        )
        if not patokan or tgl <= patokan:
            return 0, 0.0
        hari = (tgl - patokan).days
        return hari, float(hari * 10000)

class BuktiPembayaran(models.Model):
    tagihan = models.ForeignKey(Tagihan, on_delete=models.CASCADE)
    diunggah_oleh = models.ForeignKey(Penghuni, on_delete=models.SET_NULL, null=True, blank=True, related_name='bukti_diunggah')
    berkas = models.ImageField(upload_to='bukti_pembayaran/')
    tanggal_bayar = models.DateField()
    waktu_unggah = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=30, default='menunggu_verifikasi')
    catatan_penolakan = models.TextField(blank=True, null=True)
    tanggal_verifikasi = models.DateField(blank=True, null=True)
    verifikator = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

class Denda(models.Model):
    tagihan = models.ForeignKey(Tagihan, on_delete=models.CASCADE, related_name='riwayat_denda')
    jumlah_hari = models.IntegerField()
    nominal = models.FloatField()
    tanggal_hitung = models.DateField(auto_now=True)

class KategoriKeluhan(models.Model):
    nama = models.CharField(max_length=100)

class Keluhan(models.Model):
    STATUS_CHOICES = (('diterima', 'Diterima'), ('diproses', 'Diproses'), ('selesai', 'Selesai'))
    STATUS_PEMILIK_CHOICES = (
        ('tidak_diajukan', 'Tidak Diajukan'),
        ('menunggu', 'Menunggu Respon Pemilik'),
        ('dicairkan', 'Dana Dicairkan'),
        ('dicairkan_sebagian', 'Dicairkan Sebagian'),
        ('ditolak', 'Ditolak / Ditunda'),
    )
    penghuni = models.ForeignKey(Penghuni, on_delete=models.CASCADE)
    kategori = models.ForeignKey(KategoriKeluhan, on_delete=models.SET_NULL, null=True)
    deskripsi = models.TextField()
    foto = models.ImageField(upload_to='keluhan/', blank=True, null=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='diterima')
    catatan_tindak_lanjut = models.TextField(blank=True, null=True)
    dieskalasi_pemilik = models.BooleanField(default=False)
    nominal_pengajuan = models.FloatField(default=0)
    catatan_pengajuan = models.TextField(blank=True, null=True)
    status_pemilik = models.CharField(
        max_length=25,
        choices=STATUS_PEMILIK_CHOICES,
        default='tidak_diajukan',
    )
    nominal_pencairan = models.FloatField(default=0)
    catatan_pemilik = models.TextField(blank=True, null=True)
    tanggal_pencairan = models.DateTimeField(blank=True, null=True)
    tanggal_kirim = models.DateTimeField(auto_now_add=True)

class RiwayatStatusKeluhan(models.Model):
    keluhan = models.ForeignKey(Keluhan, on_delete=models.CASCADE)
    status = models.CharField(max_length=20)
    catatan = models.TextField(blank=True, null=True)
    waktu = models.DateTimeField(auto_now_add=True)

class Informasi(models.Model):
    kategori = models.CharField(max_length=100)
    ringkasan = models.CharField(max_length=255, blank=True, default='')
    isi = models.TextField(blank=True, default='')
    ikon = models.CharField(max_length=30, default='aturan-kos')
    tanggal_pembaruan = models.DateField(auto_now=True)

    def __str__(self):
        return self.kategori

class Notifikasi(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    pesan = models.TextField()
    sudah_dibaca = models.BooleanField(default=False)
    waktu = models.DateTimeField(auto_now_add=True)

def sinkron_status_kamar(kamar):
    if not kamar:
        return
    if not Kamar.objects.filter(pk=kamar.pk).exists():
        return

    jumlah_aktif = Penghuni.objects.filter(kamar=kamar, status_aktif=True).count()
    pakai_fasilitas = (kamar.biaya_fasilitas or 0) > 0

    if jumlah_aktif == 0:
        kamar.status = 'tersedia'
        kamar.tipe = 'individu'
        kamar.biaya_fasilitas = 150000 if pakai_fasilitas else 0
        kamar.harga_sewa = kamar.harga_individu + kamar.biaya_fasilitas
    elif jumlah_aktif == 1:
        kamar.status = 'terisi'
        kamar.tipe = 'individu'
        kamar.biaya_fasilitas = 150000 if pakai_fasilitas else 0
        kamar.harga_sewa = kamar.harga_individu + kamar.biaya_fasilitas
    else:
        kamar.status = 'terisi'
        kamar.tipe = 'berdua'
        kamar.biaya_fasilitas = 300000 if pakai_fasilitas else 0
        kamar.harga_sewa = kamar.harga_berdua + kamar.biaya_fasilitas

    kamar.save(update_fields=['status', 'tipe', 'biaya_fasilitas', 'harga_sewa'])


@receiver(pre_save, sender=Penghuni)
def _simpan_kamar_lama_penghuni(sender, instance, **kwargs):
    if instance.pk:
        lama = Penghuni.objects.filter(pk=instance.pk).only('kamar').first()
        instance._kamar_lama = lama.kamar if lama else None
    else:
        instance._kamar_lama = None


@receiver(post_save, sender=Penghuni)
def _auto_sinkron_kamar_saat_simpan(sender, instance, **kwargs):
    kamar_lama = getattr(instance, '_kamar_lama', None)
    if kamar_lama and kamar_lama != instance.kamar:
        sinkron_status_kamar(kamar_lama)
    if instance.kamar:
        sinkron_status_kamar(instance.kamar)


@receiver(post_delete, sender=Penghuni)
def _auto_sinkron_kamar_saat_hapus(sender, instance, **kwargs):
    if instance.kamar_id:
        kamar = Kamar.objects.filter(pk=instance.kamar_id).first()
        if kamar:
            sinkron_status_kamar(kamar)


class LogNotifikasiWA(models.Model):
    STATUS_CHOICES = (
        ('dijadwalkan', 'Dijadwalkan'),
        ('memproses', 'Sedang Diproses'),
        ('simulasi', 'Simulasi (Token Belum Diisi)'),
        ('terkirim', 'Terkirim'),
        ('gagal', 'Gagal'),
    )
    tujuan_role = models.CharField(max_length=20)
    nomor_tujuan = models.CharField(max_length=30)
    jenis_event = models.CharField(max_length=50)
    referensi_kode = models.CharField(max_length=100, blank=True, default='', db_index=True)
    pesan = models.TextField()
    pesan_pengiriman = models.TextField(blank=True, default='')
    status_kirim = models.CharField(max_length=20, choices=STATUS_CHOICES, default='simulasi')
    jumlah_percobaan = models.PositiveSmallIntegerField(default=0)
    terakhir_dicoba = models.DateTimeField(null=True, blank=True)
    respons_gateway = models.TextField(blank=True, default='')
    waktu_kirim = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-waktu_kirim']

    def __str__(self):
        return f"[{self.status_kirim}] {self.tujuan_role} ({self.nomor_tujuan}) - {self.jenis_event}"


class PasswordResetOTP(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='password_reset_otps')
    kode = models.CharField(max_length=128)
    dibuat_pada = models.DateTimeField(auto_now_add=True)
    kedaluwarsa_pada = models.DateTimeField()
    percobaan_gagal = models.PositiveSmallIntegerField(default=0)
    sudah_dipakai = models.BooleanField(default=False)

    class Meta:
        ordering = ['-dibuat_pada']

    def __str__(self):
        return f"OTP {self.user.username} ({'dipakai' if self.sudah_dipakai else 'aktif'})"


DEFAULT_TEMPLATE_WA = {
    'sambutan': {
        'judul': 'Sambutan Penghuni Baru',
        'deskripsi': 'Dikirim melalui tombol WhatsApp setelah pengurus mendaftarkan akun penghuni baru.',
        'variabel': '{nama}, {kamar}, {jatuh_tempo}, {link_login}, {no_wa}, {password}',
        'isi': (
            "Halo *{nama}*, selamat datang di *Kost Putra Raffasya*!\n\n"
            "Akun portal penghuni Anda telah aktif untuk *Kamar {kamar}* (jatuh tempo setiap tanggal *{jatuh_tempo}*).\n\n"
            "Link Login: {link_login}\n"
            "Nomor WA Login: {no_wa}\n"
            "Kata Sandi Awal: {password}\n\n"
            "Tagihan bulan pertama Anda sudah diterbitkan otomatis dan dapat dilihat pada menu *Tagihan Saya*.\n"
            "Demi keamanan akun, mohon segera ubah kata sandi Anda secara mandiri melalui tombol *Ubah Sandi* setelah berhasil login."
        ),
    },
    'tagihan': {
        'judul': 'Pengingat & Rincian Tagihan',
        'deskripsi': 'Digunakan untuk pengingat tagihan jatuh tempo maupun pesan tagihan manual ke penghuni.',
        'variabel': '{nama}, {kamar}, {periode}, {nominal}, {denda}, {total}, {jatuh_tempo}, {link_login}',
        'isi': (
            "*[Kos Putra Raffasya]*\n"
            "Halo *{nama}*, berikut rincian tagihan sewa *Kamar {kamar}* periode *{periode}*:\n\n"
            "• Pokok Sewa: {nominal}\n"
            "• Denda Keterlambatan: {denda}\n"
            "• Total Tagihan: *{total}*\n"
            "• Jatuh Tempo: *{jatuh_tempo}*\n\n"
            "Silakan lakukan pembayaran dan unggah bukti transfer melalui portal penghuni: {link_login}"
        ),
    },
    'kuitansi': {
        'judul': 'Kuitansi Pembayaran Lunas',
        'deskripsi': 'Dikirim otomatis saat pengurus menyetujui bukti pembayaran penghuni.',
        'variabel': '{nama}, {kamar}, {periode}, {nominal}, {denda}, {total}, {tanggal_bayar}',
        'isi': (
            "*[Kos Putra Raffasya - KUITANSI LUNAS]*\n"
            "Halo *{nama}*, pembayaran sewa *Kamar {kamar}* periode *{periode}* sebesar *{total}* telah *DIVERIFIKASI & LUNAS* pada tanggal *{tanggal_bayar}*.\n\n"
            "Terima kasih telah melakukan pembayaran tepat waktu."
        ),
    },
}


class TemplatePesanWA(models.Model):
    KODE_CHOICES = (
        ('sambutan', 'Sambutan Penghuni Baru'),
        ('tagihan', 'Pengingat & Rincian Tagihan'),
        ('kuitansi', 'Kuitansi Pembayaran Lunas'),
    )
    kode = models.CharField(max_length=30, unique=True, choices=KODE_CHOICES)
    judul = models.CharField(max_length=100)
    isi = models.TextField()
    diperbarui_pada = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.judul} ({self.kode})"

    @classmethod
    def pastikan_default(cls):
        hasil = []
        for kode, meta in DEFAULT_TEMPLATE_WA.items():
            obj, _ = cls.objects.get_or_create(
                kode=kode,
                defaults={'judul': meta['judul'], 'isi': meta['isi']},
            )
            hasil.append(obj)
        return hasil

    @classmethod
    def render_pesan(cls, kode: str, konteks: dict) -> str:
        meta = DEFAULT_TEMPLATE_WA.get(kode, {'judul': kode, 'isi': ''})
        obj = cls.objects.filter(kode=kode).first()
        teks = obj.isi if obj and obj.isi.strip() else meta['isi']
        for k, v in konteks.items():
            teks = teks.replace('{' + str(k) + '}', str(v if v is not None else ''))
        return teks


DEFAULT_TEMPLATE_PENGELUARAN = [
    {
        'kode': 'gaji_pengurus',
        'kategori': 'gaji_pengurus',
        'keterangan': 'Gaji Pengurus Kos',
        'nominal': 1000000.0,
    },
    {
        'kode': 'wifi',
        'kategori': 'wifi',
        'keterangan': 'Tagihan WiFi / Internet',
        'nominal': 0.0,
    },
    {
        'kode': 'listrik',
        'kategori': 'listrik',
        'keterangan': 'Tagihan Listrik',
        'nominal': 0.0,
    },
]


class Pengeluaran(models.Model):
    KATEGORI_CHOICES = (
        ('gaji_pengurus', 'Gaji Pengurus'),
        ('wifi', 'WiFi / Internet'),
        ('listrik', 'Listrik'),
        ('perbaikan', 'Perbaikan'),
        ('lainnya', 'Pengeluaran Lainnya'),
    )
    tanggal = models.DateField(db_index=True)
    periode_bulan = models.CharField(max_length=7, db_index=True)
    kategori = models.CharField(max_length=30, choices=KATEGORI_CHOICES, default='lainnya')
    kode_template = models.CharField(max_length=30, blank=True, default='', db_index=True)
    keterangan = models.CharField(max_length=255)
    nominal = models.FloatField(default=0)
    is_rutin = models.BooleanField(default=False)
    dibuat_pada = models.DateTimeField(auto_now_add=True)
    diperbarui_pada = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-tanggal', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['periode_bulan', 'kode_template'],
                condition=~models.Q(kode_template=''),
                name='unique_periode_kode_pengeluaran',
            ),
        ]

    def __str__(self):
        return f"{self.periode_bulan} - {self.keterangan} ({self.nominal})"

    @classmethod
    def pastikan_template_bulan(cls, tahun: int, bulan: int):
        from datetime import date
        periode = f"{tahun:04d}-{bulan:02d}"
        tgl_default = date(tahun, bulan, 1)
        hasil = []
        for item in DEFAULT_TEMPLATE_PENGELUARAN:
            obj, _ = cls.objects.get_or_create(
                periode_bulan=periode,
                kode_template=item['kode'],
                defaults={
                    'tanggal': tgl_default,
                    'kategori': item['kategori'],
                    'keterangan': item['keterangan'],
                    'nominal': item['nominal'],
                    'is_rutin': True,
                },
            )
            hasil.append(obj)
        return hasil


# Model cadangan (belum diaktifkan pada laporan laba-rugi; pemasukan hanya dihitung dari Tagihan lunas).
class PemasukanLain(models.Model):
    tanggal = models.DateField(db_index=True)
    keterangan = models.CharField(max_length=255)
    nominal = models.FloatField(default=0)
    dibuat_pada = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-tanggal', '-id']

    def __str__(self):
        return f"{self.tanggal} - {self.keterangan} ({self.nominal})"
