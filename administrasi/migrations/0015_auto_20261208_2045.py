from django.db import migrations, models
from django.db.models import Count


def hapus_duplikat_pengeluaran(apps, schema_editor):
    Pengeluaran = apps.get_model('administrasi', 'Pengeluaran')
    
    duplikat = Pengeluaran.objects.values('periode_bulan', 'kode_template').annotate(
        total=Count('id')
    ).filter(total__gt=1)
    
    for item in duplikat:
        records = Pengeluaran.objects.filter(
            periode_bulan=item['periode_bulan'],
            kode_template=item['kode_template']
        ).order_by('id')
        
        ids_hapus = [r.id for r in records[1:]]
        if ids_hapus:
            Pengeluaran.objects.filter(id__in=ids_hapus).delete()
            print(f"Hapus {len(ids_hapus)} pengeluaran duplikat: {item['periode_bulan']} / {item['kode_template']}")


def hapus_duplikat_tagihan(apps, schema_editor):
    Tagihan = apps.get_model('administrasi', 'Tagihan')
    
    duplikat = Tagihan.objects.values('penghuni', 'periode').annotate(
        total=Count('id')
    ).filter(total__gt=1)
    
    for item in duplikat:
        records = Tagihan.objects.filter(
            penghuni=item['penghuni'],
            periode=item['periode']
        ).order_by('id')
        
        ids_hapus = [r.id for r in records[1:]]
        if ids_hapus:
            Tagihan.objects.filter(id__in=ids_hapus).delete()
            print(f"Hapus {len(ids_hapus)} tagihan duplikat: penghuni {item['penghuni']} / periode {item['periode']}")


class Migration(migrations.Migration):

    dependencies = [
        ('administrasi', '0014_pemasukanlain_pengeluaran'),
    ]

    operations = [
        # 1. Hapus duplikat dulu
        migrations.RunPython(hapus_duplikat_pengeluaran),
        migrations.RunPython(hapus_duplikat_tagihan),
        
        # 2. Baru pasang constraint
        migrations.AddConstraint(
            model_name='pengeluaran',
            constraint=models.UniqueConstraint(
                fields=['periode_bulan', 'kode_template'],
                name='unique_periode_kode_pengeluaran'
            )
        ),
        migrations.AddConstraint(
            model_name='tagihan',
            constraint=models.UniqueConstraint(
                fields=['penghuni', 'periode'],
                name='unique_penghuni_periode_tagihan'
            )
        ),
    ]