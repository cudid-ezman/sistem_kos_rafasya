from django.core.management.base import BaseCommand
from administrasi.whatsapp import proses_antrean_wa_tertunda


class Command(BaseCommand):
    help = 'Memproses antrean outbox WhatsApp yang masih berstatus dijadwalkan.'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=50, help='Jumlah maksimum pesan yang diproses per siklus.')

    def handle(self, *args, **options):
        jumlah = proses_antrean_wa_tertunda(limit=options['limit'])
        self.stdout.write(self.style.SUCCESS(f'{jumlah} antrean WhatsApp selesai diproses.'))
