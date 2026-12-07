"""
Mengisi 45 kamar sesuai denah: Blok A (13), B (14), C (14), D (4).
Aman dijalankan berulang: kamar yang sudah ada tidak diubah.

    python manage.py seed_kamar

Aturan tarif & fasilitas:
- Individu tanpa fasilitas : Rp 550.000
- Individu dengan fasilitas: Rp 700.000
- Berdua tanpa fasilitas   : Rp 800.000
- Berdua dengan fasilitas  : Rp 1.100.000
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from administrasi.models import Kamar

BLOK = {"A": 13, "B": 14, "C": 14, "D": 4}

TIPE_DEFAULT = "individu"
HARGA_DEFAULT = 550000
FASILITAS_DEFAULT = ""

# Pengecualian per kamar: nomor -> (tipe, harga, fasilitas)
KHUSUS = {
    "A12": ("berdua", 800000, ""),
}


class Command(BaseCommand):
    help = "Buat 45 kamar (Blok A 13, B 14, C 14, D 4) dengan status tersedia."

    @transaction.atomic
    def handle(self, *args, **options):
        dibuat = 0
        for blok, jumlah in BLOK.items():
            for n in range(1, jumlah + 1):
                nomor = f"{blok}{n:02d}"
                tipe, harga, fasilitas = KHUSUS.get(
                    nomor, (TIPE_DEFAULT, HARGA_DEFAULT, FASILITAS_DEFAULT)
                )
                _, baru = Kamar.objects.get_or_create(
                    nomor_kamar=nomor,
                    defaults={
                        "tipe": tipe,
                        "harga_sewa": harga,
                        "fasilitas": fasilitas,
                        "status": "tersedia",
                    },
                )
                dibuat += int(baru)

        total = Kamar.objects.count()
        tersedia = Kamar.objects.filter(status="tersedia").count()
        self.stdout.write(self.style.SUCCESS(f"Selesai: {dibuat} kamar baru dibuat."))
        self.stdout.write(f"  Total kamar  : {total}")
        self.stdout.write(f"  Tersedia     : {tersedia}")
        self.stdout.write(f"  Terisi       : {total - tersedia}")
