from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('administrasi', '0017_alter_lognotifikasiwa_status_kirim'),
    ]

    operations = [
        migrations.AddField(
            model_name='lognotifikasiwa',
            name='jumlah_percobaan',
            field=models.PositiveSmallIntegerField(default=0),
        ),
        migrations.AddField(
            model_name='lognotifikasiwa',
            name='pesan_pengiriman',
            field=models.TextField(blank=True, default=''),
        ),
        migrations.AddField(
            model_name='lognotifikasiwa',
            name='terakhir_dicoba',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='lognotifikasiwa',
            name='status_kirim',
            field=models.CharField(
                choices=[
                    ('dijadwalkan', 'Dijadwalkan'),
                    ('memproses', 'Sedang Diproses'),
                    ('simulasi', 'Simulasi (Token Belum Diisi)'),
                    ('terkirim', 'Terkirim'),
                    ('gagal', 'Gagal'),
                ],
                default='simulasi',
                max_length=20,
            ),
        ),
    ]
