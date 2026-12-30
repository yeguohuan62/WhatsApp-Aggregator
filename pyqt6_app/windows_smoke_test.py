import os
os.environ.setdefault('QT_QPA_PLATFORM', 'offscreen')
from zq_whatsapp.core.proxy import ProxyConfig
from zq_whatsapp.core.phone import parse_phone
from zq_whatsapp.core.contact_store import ContactStore
assert ProxyConfig(url='127.0.0.1:1080').normalized_url() == 'http://127.0.0.1:1080'
assert parse_phone('+5491112345678')['number']
print('PyQt6 core smoke test passed')
