from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('administrasi', '0016_hardening_pengeluaran_dan_otp'),
    ]

    operations = [
        migrations.AlterField(
            model_name='lognotifikasiwa',
            name='status_kirim',
            field=models.CharField(
                choices=[
                    ('dijadwalkan', 'Dijadwalkan'),
                    ('simulasi', 'Simulasi (Token Belum Diisi)'),
                    ('terkirim', 'Terkirim'),
                    ('gagal', 'Gagal'),
                ],
                default='simulasi',
                max_length=20,
            ),
        ),
    ]
