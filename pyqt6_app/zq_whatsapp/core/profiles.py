"""每个 WhatsApp 账号对应一个独立 QWebEngineProfile。"""
from dataclasses import dataclass
from pathlib import Path

try:
    from PyQt6.QtWebEngineCore import QWebEngineProfile
except ImportError:
    QWebEngineProfile = None

@dataclass(frozen=True)
class AccountProfile:
    account_id: str
    display_name: str
    storage_name: str


class AccountProfileManager:
    def __init__(self, root: str | Path):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self._profiles = {}

    def get(self, account: AccountProfile):
        if QWebEngineProfile is None:
            raise RuntimeError("PyQt6-WebEngine 未安装")
        if account.account_id not in self._profiles:
            account_root = self.root / account.storage_name
            storage_path = account_root / "storage"
            cache_path = account_root / "cache"
            storage_path.mkdir(parents=True, exist_ok=True)
            cache_path.mkdir(parents=True, exist_ok=True)
            # 使用默认构造函数，避免 QtWebEngine 在 Windows 上把账号名当作
            # Chromium Profile 名称解析时触发 [Errno 22] Invalid argument。
            # 持久化目录仍按账号隔离，因此不会合并会话数据。
            profile = QWebEngineProfile()
            profile.setPersistentStoragePath(str(storage_path))
            profile.setCachePath(str(cache_path))
            self._profiles[account.account_id] = profile
        return self._profiles[account.account_id]
