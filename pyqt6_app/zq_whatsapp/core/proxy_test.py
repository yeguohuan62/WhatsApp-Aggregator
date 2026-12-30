"""代理连通性测试。"""
import socket
from urllib.parse import urlparse

def test_proxy(url: str, timeout: float = 5.0) -> tuple[bool, int | None, str]:
    parsed = urlparse(url if "://" in url else "http://" + url)
    if not parsed.hostname or not parsed.port:
        return False, None, "代理地址或端口无效"
    started = __import__("time").monotonic()
    try:
        with socket.create_connection((parsed.hostname, parsed.port), timeout=timeout):
            latency = round((__import__("time").monotonic() - started) * 1000)
            return True, latency, "代理端口可连接"
    except OSError as error:
        return False, None, str(error)
