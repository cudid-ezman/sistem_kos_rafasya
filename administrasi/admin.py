from django.contrib import admin
from .models import (
    BuktiPembayaran,
    Denda,
    Informasi,
    Kamar,
    KategoriKeluhan,
    Keluhan,
    LogNotifikasiWA,
    Notifikasi,
    PasswordResetOTP,
    Penghuni,
    ProfilUser,
    RiwayatStatusKeluhan,
    Tagihan,
    TemplatePesanWA,
)


@admin.register(ProfilUser)
class ProfilUserAdmin(admin.ModelAdmin):
    list_display = ('user', 'role')
    list_filter = ('role',)
    search_fields = ('user__username', 'user__first_name')


@admin.register(Kamar)
class KamarAdmin(admin.ModelAdmin):
    list_display = ('nomor_kamar', 'tipe', 'harga_sewa', 'fasilitas', 'status')
    list_filter = ('tipe', 'status')
    search_fields = ('nomor_kamar', 'fasilitas')


@admin.register(Penghuni)
class PenghuniAdmin(admin.ModelAdmin):
    list_display = ('user', 'kamar', 'no_kontak', 'tanggal_masuk', 'status_aktif')
    list_filter = ('status_aktif', 'kamar')
    search_fields = ('user__first_name', 'user__username', 'no_kontak', 'kamar__nomor_kamar')


@admin.register(Tagihan)
class TagihanAdmin(admin.ModelAdmin):
    list_display = ('periode', 'kamar', 'nama_penghuni_snapshot', 'nominal', 'denda', 'jatuh_tempo', 'status', 'status_perpanjangan')
    list_filter = ('status', 'status_perpanjangan', 'periode')
    search_fields = ('nama_penghuni_snapshot', 'kamar__nomor_kamar', 'periode')


@admin.register(BuktiPembayaran)
class BuktiPembayaranAdmin(admin.ModelAdmin):
    list_display = ('tagihan', 'tanggal_bayar', 'status', 'tanggal_verifikasi', 'verifikator')
    list_filter = ('status',)
    search_fields = ('tagihan__kamar__nomor_kamar', 'tagihan__nama_penghuni_snapshot')


@admin.register(Keluhan)
class KeluhanAdmin(admin.ModelAdmin):
    list_display = ('penghuni', 'kategori', 'status', 'dieskalasi_pemilik', 'status_pemilik', 'tanggal_kirim')
    list_filter = ('status', 'dieskalasi_pemilik', 'status_pemilik', 'kategori')
    search_fields = ('penghuni__user__first_name', 'penghuni__kamar__nomor_kamar', 'deskripsi')


admin.site.register(Denda)
admin.site.register(KategoriKeluhan)
admin.site.register(RiwayatStatusKeluhan)
admin.site.register(Informasi)
admin.site.register(Notifikasi)


@admin.register(TemplatePesanWA)
class TemplatePesanWAAdmin(admin.ModelAdmin):
    list_display = ('kode', 'judul', 'diperbarui_pada')
    search_fields = ('kode', 'judul', 'isi')
    readonly_fields = ('kode', 'diperbarui_pada')


@admin.register(LogNotifikasiWA)
class LogNotifikasiWAAdmin(admin.ModelAdmin):
    list_display = ('waktu_kirim', 'tujuan_role', 'nomor_tujuan', 'jenis_event', 'status_kirim')
    list_filter = ('status_kirim', 'tujuan_role', 'jenis_event')
    search_fields = ('nomor_tujuan', 'pesan', 'referensi_kode')
    readonly_fields = ('waktu_kirim',)


@admin.register(PasswordResetOTP)
class PasswordResetOTPAdmin(admin.ModelAdmin):
    list_display = ('user', 'dibuat_pada', 'kedaluwarsa_pada', 'percobaan_gagal', 'sudah_dipakai')
    list_filter = ('sudah_dipakai',)
    search_fields = ('user__username', 'user__first_name')
    readonly_fields = ('kode', 'dibuat_pada')
