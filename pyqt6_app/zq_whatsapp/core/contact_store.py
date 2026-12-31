"""客户资料与跟进备注本地存储。"""
import sqlite3
from pathlib import Path

class ContactStore:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.path) as db:
            db.execute("CREATE TABLE IF NOT EXISTS contacts (account_id TEXT, contact_id TEXT, name TEXT, phone TEXT, region TEXT, timezone TEXT, note TEXT, PRIMARY KEY(account_id,contact_id))")
            db.execute("CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT, contact_id TEXT, kind TEXT, detail TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")

    def save(self, account_id, contact_id, name, phone="", region="", timezone="", note=""):
        with sqlite3.connect(self.path) as db:
            db.execute("INSERT OR REPLACE INTO contacts VALUES(?,?,?,?,?,?,?)", (account_id, contact_id, name, phone, region, timezone, note))

    def get(self, account_id, contact_id):
        with sqlite3.connect(self.path) as db:
            row = db.execute("SELECT account_id,contact_id,name,phone,region,timezone,note FROM contacts WHERE account_id=? AND contact_id=?", (account_id, contact_id)).fetchone()
        return dict(zip(("account_id","contact_id","name","phone","region","timezone","note"), row)) if row else None

    def record_activity(self, account_id, contact_id, kind, detail=""):
        with sqlite3.connect(self.path) as db:
            db.execute("INSERT INTO activity(account_id,contact_id,kind,detail) VALUES(?,?,?,?)", (account_id, contact_id, kind, detail))

    def recent_activity(self, account_id, contact_id, limit=20):
        with sqlite3.connect(self.path) as db:
            rows = db.execute("SELECT kind,detail,created_at FROM activity WHERE account_id=? AND contact_id=? ORDER BY id DESC LIMIT ?", (account_id, contact_id, limit)).fetchall()
        return [{"kind": r[0], "detail": r[1], "created_at": r[2]} for r in rows]
