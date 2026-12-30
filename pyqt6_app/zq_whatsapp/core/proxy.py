"""账号级代理配置与校验。"""
from dataclasses import dataclass
from urllib.parse import urlparse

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
