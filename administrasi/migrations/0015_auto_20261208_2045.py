import logging
from django.db import migrations, models
from django.db.models import Count

logger = logging.getLogger(__name__)


def hapus_duplikat_pengeluaran(apps, schema_editor):
    Pengeluaran = apps.get_model('administrasi', 'Pengeluaran')

    duplikat = (
        Pengeluaran.objects.exclude(kode_template='')
        .values('periode_bulan', 'kode_template')
        .annotate(total=Count('id'))
        .filter(total__gt=1)
    )

    for item in duplikat:
        records = list(
            Pengeluaran.objects.filter(
                periode_bulan=item['periode_bulan'],
                kode_template=item['kode_template'],
            ).order_by('-nominal', 'id')
        )
        utama = records[0]
        ids_hapus = []
        for cadangan in records[1:]:
            if float(cadangan.nominal or 0) > 0 and float(cadangan.nominal or 0) != float(utama.nominal or 0):
                logger.warning(
                    "[Migrasi 0015] Pengeluaran duplikat berbeda nominal (%s vs %s) pada %s/%s (ID %s diarsipkan ke catatan utama).",
                    utama.nominal,
                    cadangan.nominal,
                    item['periode_bulan'],
                    item['kode_template'],
                    cadangan.id,
                )
            ids_hapus.append(cadangan.id)

        if ids_hapus:
            Pengeluaran.objects.filter(id__in=ids_hapus).delete()
            logger.info(
                "[Migrasi 0015] Membersihkan %s pengeluaran duplikat: %s / %s",
                len(ids_hapus),
                item['periode_bulan'],
                item['kode_template'],
            )


def hapus_duplikat_tagihan(apps, schema_editor):
    Tagihan = apps.get_model('administrasi', 'Tagihan')
    BuktiPembayaran = apps.get_model('administrasi', 'BuktiPembayaran')

    prioritas_status = {'lunas': 0, 'menunggu_verifikasi': 1, 'ditolak': 2, 'belum_dibayar': 3}

    duplikat = Tagihan.objects.values('penghuni', 'periode').annotate(
        total=Count('id')
    ).filter(total__gt=1)

    for item in duplikat:
        records = list(
            Tagihan.objects.filter(
                penghuni=item['penghuni'],
                periode=item['periode'],
            ).order_by('id')
        )
        # Prioritaskan tagihan yang sudah lunas atau memiliki bukti pembayaran
        records.sort(
            key=lambda t: (
                prioritas_status.get(t.status, 9),
                0 if BuktiPembayaran.objects.filter(tagihan_id=t.id).exists() else 1,
                t.id,
            )
        )
        utama = records[0]
        ids_hapus = []

        for cadangan in records[1:]:
            # Pindahkan bukti pembayaran yang melekat pada duplikat ke tagihan utama agar riwayat tidak ikut terhapus
            bukti_pindah = BuktiPembayaran.objects.filter(tagihan_id=cadangan.id).update(tagihan_id=utama.id)
            if bukti_pindah:
                logger.warning(
                    "[Migrasi 0015] Memindahkan %s bukti pembayaran dari tagihan duplikat ID %s ke tagihan utama ID %s.",
                    bukti_pindah,
                    cadangan.id,
                    utama.id,
                )
            ids_hapus.append(cadangan.id)

        if ids_hapus:
            Tagihan.objects.filter(id__in=ids_hapus).delete()
            logger.info(
                "[Migrasi 0015] Membersihkan %s tagihan duplikat untuk penghuni %s periode %s (mempertahankan ID %s).",
                len(ids_hapus),
                item['penghuni'],
                item['periode'],
                utama.id,
            )


class Migration(migrations.Migration):

    dependencies = [
        ('administrasi', '0014_pemasukanlain_pengeluaran'),
    ]

    operations = [
        migrations.RunPython(hapus_duplikat_pengeluaran, migrations.RunPython.noop),
        migrations.RunPython(hapus_duplikat_tagihan, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name='pengeluaran',
            constraint=models.UniqueConstraint(
                fields=['periode_bulan', 'kode_template'],
                name='unique_periode_kode_pengeluaran',
            ),
        ),
        migrations.AddConstraint(
            model_name='tagihan',
            constraint=models.UniqueConstraint(
                fields=['penghuni', 'periode'],
                name='unique_penghuni_periode_tagihan',
            ),
        ),
    ]
