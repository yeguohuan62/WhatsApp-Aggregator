"""PyQt6 版本本地 SQLite 数据层。"""
from pathlib import Path
import sqlite3

class AccountDatabase:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.path) as db:
            db.execute("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, storage_name TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS proxies (account_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL, url TEXT NOT NULL, username TEXT NOT NULL, password TEXT NOT NULL)")

    def list_accounts(self):
        with sqlite3.connect(self.path) as db:
            return db.execute("SELECT id, name, storage_name FROM accounts ORDER BY rowid").fetchall()

    def save_account(self, account_id: str, name: str, storage_name: str):
        with sqlite3.connect(self.path) as db:
            db.execute("INSERT OR REPLACE INTO accounts(id,name,storage_name) VALUES(?,?,?)", (account_id, name, storage_name))

    def delete_account(self, account_id: str):
        with sqlite3.connect(self.path) as db:
            db.execute("DELETE FROM accounts WHERE id=?", (account_id,))
            db.execute("DELETE FROM proxies WHERE account_id=?", (account_id,))

    def save_proxy(self, account_id: str, config):
        with sqlite3.connect(self.path) as db:
            db.execute("INSERT OR REPLACE INTO proxies(account_id,enabled,url,username,password) VALUES(?,?,?,?,?)",
                       (account_id, int(config.enabled), config.url, config.username, config.password))

    def load_proxy(self, account_id: str):
        with sqlite3.connect(self.path) as db:
            return db.execute("SELECT enabled,url,username,password FROM proxies WHERE account_id=?", (account_id,)).fetchone()
