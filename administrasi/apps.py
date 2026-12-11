import logging
import os
import sys
import threading
import time
from django.apps import AppConfig

logger = logging.getLogger(__name__)
_LAST_OUTBOX_SWEEP = 0.0
_SWEEP_LOCK = threading.Lock()


def jalankan_pemulihan_outbox_berkala():
    """Jalankan pemulihan outbox WA maksimal 1x setiap 3 menit saat worker aktif."""
    global _LAST_OUTBOX_SWEEP
    if 'test' in sys.argv:
        return
    sekarang = time.monotonic()
    if sekarang - _LAST_OUTBOX_SWEEP < 180:
        return
    if not _SWEEP_LOCK.acquire(blocking=False):
        return
    try:
        if time.monotonic() - _LAST_OUTBOX_SWEEP < 180:
            return
        _LAST_OUTBOX_SWEEP = time.monotonic()

        def _worker():
            try:
                from administrasi.whatsapp import proses_antrean_wa_tertunda
                proses_antrean_wa_tertunda(limit=25)
            except Exception:
                logger.exception("Gagal memproses pemulihan antrean outbox WhatsApp.")

        threading.Thread(target=_worker, daemon=False).start()
    finally:
        _SWEEP_LOCK.release()


class OutboxRecoveryMiddleware:
    """Memicu pemeriksaan outbox WA tertunda secara berkala (maksimal 1x per 3 menit)."""
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith('/api/'):
            jalankan_pemulihan_outbox_berkala()
        return self.get_response(request)


class AdministrasiConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'administrasi'

    def ready(self):
        perintah_skip = {
            'makemigrations', 'migrate', 'collectstatic', 'check',
            'shell', 'test', 'createcachetable', 'proses_antrean_wa',
        }
        if any(cmd in sys.argv for cmd in perintah_skip):
            return
        if os.environ.get('RUN_MAIN') == 'false':
            return
        jalankan_pemulihan_outbox_berkala()
