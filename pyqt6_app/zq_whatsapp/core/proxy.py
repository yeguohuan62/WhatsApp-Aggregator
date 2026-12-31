"""账号级代理配置与校验。"""
from dataclasses import dataclass
from urllib.parse import urlparse

try:
    from PyQt6.QtNetwork import QNetworkProxy
except ImportError:
    QNetworkProxy = None

@dataclass
class ProxyConfig:
    enabled: bool = False
    url: str = ""
    username: str = ""
    password: str = ""

    def normalized_url(self) -> str:
        value = self.url.strip()
        if not value:
            return ""
        parsed = urlparse(value if "://" in value else f"http://{value}")
        if parsed.scheme not in {"http", "https", "socks5"}:
            raise ValueError("代理协议必须是 HTTP、HTTPS 或 SOCKS5")
        if not parsed.hostname:
            raise ValueError("代理服务器地址不能为空")
        if parsed.port is None or not 1 <= parsed.port <= 65535:
            raise ValueError("代理端口必须在 1 到 65535 之间")
        return value if "://" in value else f"http://{value}"

class ActiveProxyController:
    """Applies one explicit proxy at a time and clears the previous one."""
    def __init__(self):
        self.active_account_id = None

    def apply(self, account_id: str, config: ProxyConfig | None):
        if QNetworkProxy is None:
            return
        if config and config.enabled and config.url:
            normalized = config.normalized_url()
            parsed = urlparse(normalized)
            proxy_type = QNetworkProxy.ProxyType.Socks5Proxy if parsed.scheme == "socks5" else QNetworkProxy.ProxyType.HttpProxy
            proxy = QNetworkProxy(proxy_type, parsed.hostname, parsed.port or 80, config.username, config.password)
            QNetworkProxy.setApplicationProxy(proxy)
        else:
            QNetworkProxy.setApplicationProxy(QNetworkProxy(QNetworkProxy.ProxyType.NoProxy))
        self.active_account_id = account_id
