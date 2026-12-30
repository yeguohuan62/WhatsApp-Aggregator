"""管理独立账号子进程。"""
from __future__ import annotations
import sys
from pathlib import Path
from PyQt6.QtCore import QProcess

class AccountProcessManager:
    def __init__(self, root: str | Path):
        self.root = Path(root)
        self.processes: dict[str, QProcess] = {}
        self.stopping: set[str] = set()
        self.restart_count: dict[str, int] = {}

    def start(self, account_id: str, storage: str | Path, proxy: str = "") -> QProcess:
        self.stop(account_id)
        self.stopping.discard(account_id)
        process = QProcess()
        if getattr(sys, "frozen", False):
            program = str(Path(sys.executable).with_name("ZhuoziqiangAccountProcess.exe"))
            args = ["--account-id", account_id, "--storage", str(storage)]
        else:
            program = sys.executable
            args = ["-m", "account_process", "--account-id", account_id, "--storage", str(storage)]
        if proxy:
            args += ["--proxy", proxy]
        process.setWorkingDirectory(str(self.root))
        process.start(program, args)
        self.processes[account_id] = process
        return process

    def stop(self, account_id: str):
        process = self.processes.pop(account_id, None)
        if process is None:
            return
        self.stopping.add(account_id)
        process.terminate()
        if not process.waitForFinished(1500):
            process.kill()

    def should_restart(self, account_id: str) -> bool:
        if account_id in self.stopping:
            self.stopping.discard(account_id)
            return False
        count = self.restart_count.get(account_id, 0)
        if count >= 2:
            return False
        self.restart_count[account_id] = count + 1
        return True

    def reset_restart_count(self, account_id: str):
        self.restart_count[account_id] = 0

    def stop_all(self):
        for account_id in list(self.processes):
            self.stop(account_id)
