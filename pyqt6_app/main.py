"""卓子强 WhatsApp 聚合器 PyQt6 迁移版入口。"""
from __future__ import annotations
import sys, json
from pathlib import Path
from PyQt6.QtCore import Qt, QTimer
from PyQt6.QtWidgets import (
    QApplication, QFrame, QLabel, QMainWindow, QPushButton, QHBoxLayout,
    QListWidget, QListWidgetItem, QLineEdit, QPlainTextEdit, QVBoxLayout,
    QWidget, QInputDialog, QMessageBox, QDialog, QFormLayout, QDialogButtonBox,
)
from zq_whatsapp.core.profiles import AccountProfile, AccountProfileManager
from zq_whatsapp.core.database import AccountDatabase
from zq_whatsapp.core.proxy import ProxyConfig
from zq_whatsapp.core.proxy_test import test_proxy
from zq_whatsapp.core.contact_store import ContactStore
from zq_whatsapp.core.phone import parse_phone
from zq_whatsapp.core.account_process_manager import AccountProcessManager

try:
    from PyQt6.QtWebEngineWidgets import QWebEngineView
except ImportError:
    QWebEngineView = None

DARK_QSS = """
QMainWindow, QWidget { background:#0f171f; color:#e8f0f2; font-family:'Segoe UI'; }
QFrame#titleBar { background:#15232d; border-bottom:1px solid #263b47; }
QFrame#accountRail, QFrame#utilityRail, QFrame#utilityPanel { background:#121d25; border:1px solid #22343f; }
QPushButton { background:#1c2d38; color:#e8f0f2; border:1px solid #2e4654; border-radius:8px; padding:7px 11px; }
QPushButton:hover { background:#244150; border-color:#43d9b1; }
QPushButton:checked { background:#176d69; border-color:#43d9b1; color:#ffffff; }
QFrame#rightTools { background:transparent; border:0; }
QFrame#utilityPanel { border-radius:10px; padding:4px; }
QFrame#utilityRail { border-radius:10px; }
QFrame#utilityRail QPushButton { padding:2px; font-size:11px; }
QLabel#clientCard { background:#172832; border:1px solid #2d4654; border-radius:8px; padding:9px; }
QPushButton:checked { background:#176d69; border-color:#43d9b1; color:#ffffff; }
QListWidget { background:transparent; border:0; outline:0; }
QListWidget::item { padding:10px; border-radius:8px; }
QListWidget::item:selected { background:#1c4b4a; color:#ffffff; }
QLineEdit, QPlainTextEdit { background:#162630; border:1px solid #2d4654; border-radius:8px; padding:8px; color:#e8f0f2; }
QLabel#sectionTitle { color:#91a8b4; font-size:11px; font-weight:600; }
"""

class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("卓子强 WhatsApp 聚合器")
        self.resize(1440, 900)
        self.setMinimumSize(1100, 680)
        self.setStyleSheet(DARK_QSS)
        data_root = Path.home() / ".zhuoziqiang-whatsapp"
        self.database = AccountDatabase(data_root / "accounts.sqlite3")
        self.contact_store = ContactStore(data_root / "contacts.sqlite3")
        if not self.database.list_accounts():
            self.database.save_account("account-1", "账号 1", "account-1")
            self.database.save_account("account-2", "账号 2", "account-2")
        self.profile_manager = AccountProfileManager(data_root / "accounts")
        self.process_manager = AccountProcessManager(Path(__file__).resolve().parent)
        self.accounts = [AccountProfile(row[0], row[1], row[2]) for row in self.database.list_accounts()]
        self.web_view = None
        self.current_account_row = -1
        self.active_contact_id = ""
        self.loading_note = False
        self._build_ui()

    def _build_ui(self):
        root = QWidget()
        outer = QVBoxLayout(root)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)
        outer.addWidget(self._title_bar())

        work = QHBoxLayout()
        work.setContentsMargins(10, 10, 10, 10)
        work.setSpacing(10)
        work.addWidget(self._account_rail(), 0)
        work.addWidget(self._chat_area(), 1)
        work.addWidget(self._right_tools(), 0)
        outer.addLayout(work, 1)
        self.setCentralWidget(root)

    def _title_bar(self):
        bar = QFrame(objectName="titleBar")
        bar.setFixedHeight(42)
        layout = QHBoxLayout(bar)
        layout.setContentsMargins(14, 0, 8, 0)
        title = QLabel("卓子强 WhatsApp 聚合器")
        title.setStyleSheet("font-size:14px;font-weight:650;")
        layout.addWidget(title)
        layout.addSpacing(18)
        for label in ("◉", "◌", "⌕", "♙", "⚙"):
            tool = QPushButton(label)
            tool.setToolTip("工具")
            tool.setFixedSize(32, 28)
            layout.addWidget(tool)
        layout.addStretch()
        for label, callback in (("—", self.showMinimized), ("□", self._toggle_maximize), ("×", self.close)):
            button = QPushButton(label)
            button.setFixedSize(38, 28)
            button.clicked.connect(callback)
            layout.addWidget(button)
        return bar

    def _toggle_maximize(self):
        self.showNormal() if self.isMaximized() else self.showMaximized()

    def _account_rail(self):
        rail = QFrame(objectName="accountRail")
        rail.setFixedWidth(220)
        layout = QVBoxLayout(rail)
        layout.addWidget(QLabel("账号", objectName="sectionTitle"))
        add = QPushButton("＋ 添加账号")
        add.clicked.connect(self._add_account)
        layout.addWidget(add)
        accounts = QListWidget()
        for account in self.accounts:
            item = QListWidgetItem(f"{account.display_name}  · 未登录", accounts)
            item.setData(Qt.ItemDataRole.UserRole, account.account_id)
        accounts.currentRowChanged.connect(self._select_account)
        self.account_list = accounts
        layout.addWidget(accounts, 1)
        remove = QPushButton("删除当前账号")
        remove.clicked.connect(self._remove_account)
        layout.addWidget(remove)
        layout.addWidget(QPushButton("⚙ 设置"))
        return rail

    def _add_account(self):
        name, ok = QInputDialog.getText(self, "添加账号", "账号名称")
        name = name.strip()
        if not ok or not name:
            return
        account_id = f"account-{len(self.accounts) + 1}"
        storage_name = account_id
        self.database.save_account(account_id, name, storage_name)
        self.accounts.append(AccountProfile(account_id, name, storage_name))
        self.account_list.addItem(f"{name}  · 未登录")

    def _remove_account(self):
        row = self.account_list.currentRow()
        if row < 0 or row >= len(self.accounts):
            return
        account = self.accounts[row]
        answer = QMessageBox.question(self, "删除账号", f"确定删除 {account.display_name}？")
        if answer != QMessageBox.StandardButton.Yes:
            return
        self.database.delete_account(account.account_id)
        self.accounts.pop(row)
        self.account_list.takeItem(row)

    def _chat_area(self):
        frame = QFrame()
        layout = QVBoxLayout(frame)
        layout.addWidget(QLabel("WhatsApp Web", objectName="sectionTitle"))
        if QWebEngineView is None:
            placeholder = QLabel("QtWebEngine 尚未安装\n安装 requirements.txt 后接入 WhatsApp Web")
            placeholder.setAlignment(Qt.AlignmentFlag.AlignCenter)
            layout.addWidget(placeholder, 1)
        else:
            self.web_view = QWebEngineView()
            self.web_view.loadStarted.connect(lambda: self._set_account_status(self.current_account_row, "加载中"))
            self.web_view.loadFinished.connect(lambda ok: self._set_account_status(self.current_account_row, "已打开" if ok else "连接失败"))
            self.web_view.setHtml("<body style='background:#101820;color:#b8c8d0;font:16px Segoe UI'><p>请选择账号开始加载 WhatsApp Web</p></body>")
            layout.addWidget(self.web_view, 1)
        composer = QLineEdit()
        composer.setPlaceholderText("输入消息…")
        layout.addWidget(composer)
        return frame

    def _select_account(self, row: int):
        if self.web_view is None or row < 0 or row >= len(self.accounts):
            return
        account = self.accounts[row]
        self.current_account_row = row
        self._set_account_status(row, "连接中")
        saved_proxy = self.database.load_proxy(account.account_id)
        proxy_url = saved_proxy[1] if saved_proxy and saved_proxy[0] else ""
        process = self.process_manager.start(account.account_id, self.profile_manager.root / account.storage_name, proxy_url)
        process.readyReadStandardOutput.connect(lambda row=row, p=process: self._process_output(row, p))
        process.errorOccurred.connect(lambda _error, row=row: self._set_account_status(row, "启动失败"))
        process.finished.connect(lambda _code, _status, row=row, account_id=account.account_id: self._process_finished(row, account_id))
        profile = self.profile_manager.get(account)
        self.web_view.setPage(profile.newPage())
        self.web_view.setUrl("https://web.whatsapp.com/")

    def _set_account_status(self, row: int, status: str):
        if not hasattr(self, "account_list") or row < 0 or row >= self.account_list.count():
            return
        item = self.account_list.item(row)
        account = self.accounts[row]
        item.setText(f"{account.display_name}  · {status}")

    def _process_output(self, row, process):
        message = bytes(process.readAllStandardOutput()).decode(errors="replace")
        if "ACCOUNT_READY" in message:
            self._set_account_status(row, "运行中")
        if "PAGE_LOADED" in message and " 1" in message:
            self._set_account_status(row, "页面已加载")
        for line in message.splitlines():
            if not line.startswith("ZQ_EVENT "):
                continue
            try:
                event = json.loads(line[9:])
            except json.JSONDecodeError:
                continue
            if event.get("type") == "message":
                account = self.accounts[row]
                contact_id = event.get("name") or "unknown"
                contact = self.contact_store.get(account.account_id, contact_id)
                self.client_name.setText(contact_id)
                self.client_phone.setText(f"电话：{contact.get('phone') if contact else '暂未读取'}")
                self.client_region.setText(f"地区：{contact.get('region') if contact else '暂未读取'}")
                self.client_time.setText(f"时区：{contact.get('timezone') if contact else '暂未读取'}")
                self.active_contact_id = contact_id
                self.loading_note = True
                self.note_widget.setPlainText(contact.get("note", "") if contact else "")
                self.loading_note = False
                if not contact:
                    self.contact_store.save(account.account_id, contact_id, event.get("name", ""), note="")
                self._set_account_status(row, "有新消息")
            elif event.get("type") == "contact" and event.get("phone"):
                account = self.accounts[row]
                contact_id = event.get("name") or self.active_contact_id or "unknown"
                existing = self.contact_store.get(account.account_id, contact_id) or {}
                try:
                    parsed_phone = parse_phone(event["phone"])
                except ValueError:
                    parsed_phone = {"number": event["phone"], "region": "", "zones": []}
                self.contact_store.save(account.account_id, contact_id,
                                        existing.get("name", contact_id), parsed_phone["number"],
                                        parsed_phone.get("region", ""),
                                        ",".join(parsed_phone.get("zones", [])),
                                        existing.get("note", ""))
                self.client_name.setText(contact_id)
                self.client_phone.setText(f"电话：{parsed_phone['number']}")
                self.client_region.setText(f"地区：{parsed_phone.get('region') or '暂未读取'}")
                self.client_time.setText(f"时区：{', '.join(parsed_phone.get('zones', [])) or '暂未读取'}")

    def _save_current_note(self):
        if self.loading_note or not self.active_contact_id or self.current_account_row < 0:
            return
        account = self.accounts[self.current_account_row]
        existing = self.contact_store.get(account.account_id, self.active_contact_id) or {}
        self.contact_store.save(account.account_id, self.active_contact_id,
                                existing.get("name", self.active_contact_id),
                                existing.get("phone", ""), existing.get("region", ""),
                                existing.get("timezone", ""), self.note_widget.toPlainText())

    def _process_finished(self, row, account_id):
        if not self.process_manager.should_restart(account_id):
            self._set_account_status(row, "已退出")
            return
        self._set_account_status(row, "正在重启")
        QTimer.singleShot(1200, lambda: self._select_account(row) if row == self.current_account_row else None)

    def _right_tools(self):
        container = QFrame(objectName="rightTools")
        container.setMinimumWidth(54)
        container.setMaximumWidth(370)
        layout = QHBoxLayout(container)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(6)
        panel = self._utility_rail()
        panel.setFixedWidth(300)
        panel.hide()
        self.utility_panel = panel
        layout.addWidget(panel)

        rail = QFrame(objectName="utilityRail")
        rail.setFixedWidth(54)
        rail_layout = QVBoxLayout(rail)
        rail_layout.setContentsMargins(5, 8, 5, 8)
        rail_layout.setSpacing(8)
        tools = [("客户", "客户资料"), ("译", "自动翻译"), ("记", "跟进备注"),
                 ("代", "独立代理"), ("活", "客户活动")]
        self.utility_buttons = []
        for short, title in tools:
            button = QPushButton(short)
            button.setToolTip(title)
            button.setCheckable(True)
            button.setFixedSize(44, 42)
            button.clicked.connect(lambda checked, b=button, t=title: self._toggle_tool_panel(b, t))
            rail_layout.addWidget(button)
            self.utility_buttons.append(button)
        rail_layout.addStretch(1)
        layout.addWidget(rail)
        return container

    def _toggle_tool_panel(self, button, title):
        opening = not self.utility_panel.isVisible() or getattr(self, "active_tool_button", None) is not button
        self.active_tool_button = button if opening else None
        if opening and hasattr(self, "utility_heading"):
            self.utility_heading.setText(title)
        for item in self.utility_buttons:
            item.setChecked(item is button and opening)
        self.utility_panel.setVisible(opening)
        if not opening:
            self.setMinimumWidth(1100)
        else:
            self.setMinimumWidth(1320)

    def _utility_rail(self):
        rail = QFrame(objectName="utilityPanel")
        layout = QVBoxLayout(rail)
        self.utility_heading = QLabel("客户资料", objectName="sectionTitle")
        layout.addWidget(self.utility_heading)
        self.client_name = QLabel("请选择聊天", objectName="clientCard")
        self.client_phone = QLabel("电话：暂未读取", objectName="clientCard")
        self.client_region = QLabel("地区：暂未读取")
        self.client_time = QLabel("当地时间：—")
        layout.addWidget(self.client_name)
        layout.addWidget(self.client_phone)
        layout.addWidget(self.client_region)
        layout.addWidget(self.client_time)
        layout.addWidget(QLabel("跟进备注", objectName="sectionTitle"))
        note = QPlainTextEdit()
        note.setPlaceholderText("记录客户需求或下次跟进计划…")
        self.note_widget = note
        note.textChanged.connect(self._save_current_note)
        layout.addWidget(note, 1)
        translation_title = QLabel("自动翻译", objectName="sectionTitle")
        layout.addWidget(translation_title)
        translation_status = QLabel("Google 翻译 · 自动显示\n等待聊天消息…", objectName="clientCard")
        translation_status.setWordWrap(True)
        layout.addWidget(translation_status)
        activity_title = QLabel("客户活动", objectName="sectionTitle")
        layout.addWidget(activity_title)
        activity = QLabel("在线状态：暂未公开\n待机状态：暂未读取\n网络变化：等待数据", objectName="clientCard")
        activity.setWordWrap(True)
        layout.addWidget(activity)
        proxy_button = QPushButton("独立代理设置")
        proxy_button.clicked.connect(self._edit_proxy)
        layout.addWidget(proxy_button)
        return rail

    def _edit_proxy(self):
        row = self.current_account_row
        if row < 0 or row >= len(self.accounts):
            QMessageBox.information(self, "独立代理", "请先选择账号")
            return
        account = self.accounts[row]
        saved = self.database.load_proxy(account.account_id)
        dialog = QDialog(self)
        dialog.setWindowTitle(f"独立代理 · {account.display_name}")
        form = QFormLayout(dialog)
        enabled = QLineEdit("启用" if saved and saved[0] else "停用")
        url = QLineEdit(saved[1] if saved else "")
        user = QLineEdit(saved[2] if saved else "")
        password = QLineEdit(saved[3] if saved else "")
        password.setEchoMode(QLineEdit.EchoMode.Password)
        form.addRow("状态（启用/停用）", enabled)
        form.addRow("代理地址", url)
        form.addRow("用户名", user)
        form.addRow("密码", password)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel)
        test_button = QPushButton("测试代理")
        test_button.clicked.connect(lambda: self._show_proxy_test(url.text()))
        buttons.accepted.connect(dialog.accept)
        buttons.rejected.connect(dialog.reject)
        form.addRow(buttons)
        form.addRow(test_button)
        if dialog.exec() != QDialog.DialogCode.Accepted:
            return
        try:
            config = ProxyConfig(enabled=enabled.text().strip().lower() in {"启用", "on", "true", "1"}, url=url.text(), username=user.text(), password=password.text())
            config.url = config.normalized_url()
            self.database.save_proxy(account.account_id, config)
            QMessageBox.information(self, "独立代理", "代理配置已保存，重新加载账号后生效")
        except ValueError as error:
            QMessageBox.warning(self, "代理配置无效", str(error))

    def _show_proxy_test(self, url):
        ok, latency, message = test_proxy(url)
        QMessageBox.information(self, "代理测试", f"{message}" + (f"\n延迟：{latency} ms" if latency is not None else ""))

    def closeEvent(self, event):
        self.process_manager.stop_all()
        super().closeEvent(event)


def main():
    app = QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec())

if __name__ == "__main__":
    main()
