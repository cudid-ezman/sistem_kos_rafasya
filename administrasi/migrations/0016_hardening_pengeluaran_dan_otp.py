from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('administrasi', '0015_auto_20261208_2045'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='pengeluaran',
            name='unique_periode_kode_pengeluaran',
        ),
        migrations.AddConstraint(
            model_name='pengeluaran',
            constraint=models.UniqueConstraint(
                condition=models.Q(('kode_template', ''), _negated=True),
                fields=('periode_bulan', 'kode_template'),
                name='unique_periode_kode_pengeluaran',
            ),
        ),
        migrations.AlterField(
            model_name='passwordresetotp',
            name='kode',
            field=models.CharField(max_length=128),
        ),
    ]
