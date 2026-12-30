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
            profile = QWebEngineProfile(account.storage_name)
            profile.setPersistentStoragePath(str(self.root / account.storage_name / "storage"))
            profile.setCachePath(str(self.root / account.storage_name / "cache"))
            self._profiles[account.account_id] = profile
        return self._profiles[account.account_id]
