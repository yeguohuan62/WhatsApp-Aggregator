"""卓子强 WhatsApp 聚合器 PyQt6 迁移版入口。"""
from __future__ import annotations
import sys, json
import shutil
from pathlib import Path
from PyQt6.QtCore import Qt, QTimer, pyqtSignal
from PyQt6.QtNetwork import QNetworkProxy
from PyQt6.QtWidgets import (
    QApplication, QFrame, QLabel, QMainWindow, QPushButton, QHBoxLayout,
    QListWidget, QListWidgetItem, QLineEdit, QPlainTextEdit, QVBoxLayout,
    QWidget, QInputDialog, QMessageBox, QDialog, QFormLayout, QDialogButtonBox,
)
from zq_whatsapp.core.profiles import AccountProfile, AccountProfileManager
from zq_whatsapp.core.database import AccountDatabase
from zq_whatsapp.core.proxy import ProxyConfig, ActiveProxyController
from zq_whatsapp.core.proxy_test import test_proxy
from zq_whatsapp.core.contact_store import ContactStore
from zq_whatsapp.core.phone import parse_phone
from zq_whatsapp.core.account_process_manager import AccountProcessManager

try:
    from PyQt6.QtWebEngineWidgets import QWebEngineView
    from PyQt6.QtWebEngineCore import QWebEnginePage
except ImportError:
    QWebEngineView = None
    QWebEnginePage = None

WEB_OBSERVER = r'''(() => {
  if (window.__zqObserverInstalled) return;
  window.__zqObserverInstalled = true;
  const emit = (type, data) => console.log("ZQ_EVENT " + JSON.stringify({type, ...data}));
  const translate = async (node, text) => {
    if (!text || node.querySelector('.zq-pyqt-translation')) return;
    try {
      const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=' + encodeURIComponent(text);
      const response = await fetch(url);
      const data = await response.json();
      const value = (data[0] || []).map(x => x[0] || '').join('').trim();
      if (!value || value === text) return;
      const box = document.createElement('div');
      box.className = 'zq-pyqt-translation';
      box.textContent = '中文 · Google：' + value;
      box.style.cssText = 'margin-top:5px;padding:4px 8px;border-left:2px solid #35d09a;color:#9bdcc5;font-size:12px;line-height:1.4;white-space:normal;overflow-wrap:anywhere';
      node.appendChild(box);
    } catch (error) { emit('translation_error', {message: error.message}); }
  };
  const read = () => {
    const header = document.querySelector('#main header');
    const name = header?.innerText?.split('\n')[0]?.trim() || '';
    const drawer = [...document.querySelectorAll('[data-testid*=contact-info],[data-testid*=drawer],[role=dialog]')].find(x => x.offsetParent !== null);
    const phone = (drawer?.innerText || '').match(/\+?[0-9][0-9\s().-]{7,}/)?.[0]?.trim() || '';
    if (phone) emit('contact', {name, phone});
    const headerText = header?.innerText || '';
    const online = /online|en línea|en linea|online ahora/i.test(headerText);
    emit('activity', {name, online, headerText: headerText.slice(0, 300)});
    document.querySelectorAll('#main .message-in,#main .message-out').forEach((node, index) => {
      const text = node.querySelector('.selectable-text')?.innerText?.trim();
      if (!text || node.dataset.zqSent) return;
      node.dataset.zqSent = '1';
      emit('message', {name, text, incoming: node.classList.contains('message-in'), key: node.getAttribute('data-id') || String(index)});
      emit('activity', {name, online: false, message: true});
      if (!/^[\u4e00-\u9fa5\s\d\p{P}]+$/u.test(text)) translate(node, text);
    });
  };
  new MutationObserver(read).observe(document.body, {subtree:true, childList:true, characterData:true});
  setInterval(read, 1500); read();
})()'''

class WhatsAppPage(QWebEnginePage if QWebEnginePage else object):
    event_received = pyqtSignal(str)
    def javaScriptConsoleMessage(self, level, message, line, source):
        if message.startswith('ZQ_EVENT '):
            self.event_received.emit(message[9:])
        super().javaScriptConsoleMessage(level, message, line, source)

DARK_QSS = """
QMainWindow, QWidget { background:#11151b; color:#e8edf2; font-family:'Segoe UI'; font-size:13px; }
QFrame#titleBar { background:#10151c; border-bottom:1px solid #252d38; }
QFrame#accountRail { background:#171d26; border:1px solid #28313d; border-radius:14px; }
QFrame#utilityRail, QFrame#utilityPanel { background:#171d26; border:1px solid #28313d; border-radius:14px; }
QPushButton { background:#222b37; color:#e8edf2; border:1px solid #344151; border-radius:9px; padding:8px 12px; }
QPushButton:hover { background:#2b3948; border-color:#3cae86; }
QPushButton:checked { background:#176b51; border-color:#35bd8a; color:#fff; }
QFrame#rightTools { background:transparent; border:0; }
QFrame#utilityPanel { padding:4px; }
QFrame#utilityRail QPushButton { padding:2px; font-size:15px; }
QLabel#brand { font-size:17px; font-weight:700; color:#f5f7fa; }
QLabel#subtitle { color:#8d9aaa; font-size:11px; }
QLabel#clientCard { background:#202a36; border:1px solid #303d4d; border-radius:10px; padding:10px; }
QLabel#welcomeTitle { font-size:26px; font-weight:700; color:#f5f7fa; }
QLabel#welcomeText { color:#9caaba; font-size:14px; }
QFrame#welcomeCard { background:#1a232e; border:1px solid #303d4d; border-radius:18px; }
QLabel#statNumber { color:#35bd8a; font-size:22px; font-weight:700; }
QLabel#statLabel { color:#9caaba; font-size:11px; }
QListWidget { background:transparent; border:0; outline:0; }
QListWidget::item { padding:9px 3px; border-radius:10px; margin:3px 0; min-height:38px; text-align:center; }
QListWidget::item:selected { background:#263b3a; color:#ffffff; border-left:3px solid #35bd8a; }
QLineEdit, QPlainTextEdit { background:#202a36; border:1px solid #303d4d; border-radius:9px; padding:9px; color:#e8edf2; selection-background-color:#176b51; }
QLineEdit:focus, QPlainTextEdit:focus { border-color:#35bd8a; }
QLabel#sectionTitle { color:#9caaba; font-size:11px; font-weight:700; letter-spacing:1px; }
QLabel#railTitle { color:#f5f7fa; font-size:12px; font-weight:700; }
QLabel#railHint { color:#8190a1; font-size:10px; }
QPushButton#primaryAction { background:#20a875; color:#ffffff; border:0; font-weight:700; padding:10px; }
QPushButton#primaryAction:hover { background:#2bc58b; }
QPushButton#toolButton { background:#1b2530; border:1px solid #2d3a48; border-radius:12px; color:#c9d4df; }
QPushButton#toolButton:hover, QPushButton#toolButton:checked { background:#1c4c3e; border-color:#35bd8a; color:white; }
QToolTip { background:#202a36; color:#f5f7fa; border:1px solid #3a4858; padding:5px; }
"""

class MainWindow"""

class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("卓子强 WhatsApp 聚合器")
        self.resize(1600, 960)
        self.setMinimumSize(1180, 720)
        self.setStyleSheet(DARK_QSS)
        data_root = Path.home() / ".zhuoziqiang-whatsapp"
        self.database = AccountDatabase(data_root / "accounts.sqlite3")
        self.contact_store = ContactStore(data_root / "contacts.sqlite3")
        if not self.database.list_accounts():
            self.database.save_account("account-1", "账号 1", "account-1")
            self.database.save_account("account-2", "账号 2", "account-2")
        self.profile_manager = AccountProfileManager(data_root / "accounts")
        self.process_manager = AccountProcessManager(Path(__file__).resolve().parent)
        self.proxy_controller = ActiveProxyController()
        self.accounts = [AccountProfile(row[0], row[1], row[2]) for row in self.database.list_accounts()]
        self.web_view = None
        self.current_account_row = -1
        self.active_contact_id = ""
        self.loading_note = False
        self.activity_log = []
        self._build_ui()

    def _build_ui(self):
        root = QWidget()
        outer = QVBoxLayout(root)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)
        outer.addWidget(self._title_bar())

        work = QHBoxLayout()
        work.setContentsMargins(8, 8, 8, 8)
        work.setSpacing(8)
        work.addWidget(self._account_rail(), 0)
        work.addWidget(self._chat_area(), 1)
        work.addWidget(self._right_tools(), 0)
        outer.addLayout(work, 1)
        self.setCentralWidget(root)

    def _title_bar(self):
        bar = QFrame(objectName="titleBar")
        bar.setFixedHeight(48)
        layout = QHBoxLayout(bar)
        layout.setContentsMargins(18, 0, 16, 0)
        layout.setSpacing(10)
        title = QLabel("WhatsApp Aggregator")
        title.setObjectName("brand")
        layout.addWidget(title)
        version = QLabel("V6.0")
        version.setStyleSheet("color:#35bd8a;font-size:11px;font-weight:700;")
        layout.addWidget(version)
        layout.addSpacing(14)
        subtitle = QLabel("多账号工作台  ·  独立会话")
        subtitle.setObjectName("subtitle")
        layout.addWidget(subtitle)
        layout.addStretch()
        status = QLabel("●  本地数据保护")
        status.setStyleSheet("color:#7eaa98;font-size:11px;")
        layout.addWidget(status)
        return bar

    def _toggle_maximize(self):
        self.showNormal() if self.isMaximized() else self.showMaximized()

    def _account_rail(self):
        rail = QFrame(objectName="accountRail")
        rail.setFixedWidth(82)
        layout = QVBoxLayout(rail)
        layout.setContentsMargins(7, 12, 7, 12)
        layout.setSpacing(8)

        brand = QLabel("ZQ")
        brand.setAlignment(Qt.AlignmentFlag.AlignCenter)
        brand.setFixedHeight(38)
        brand.setStyleSheet("background:#203a34;color:#54d5a2;border-radius:12px;font-size:14px;font-weight:800;")
        brand.setToolTip("卓子强 WhatsApp Aggregator")
        layout.addWidget(brand)

        add = QPushButton("+")
        add.setFixedSize(48, 42)
        add.setToolTip("添加 WhatsApp 账号")
        add.setObjectName("primaryAction")
        add.clicked.connect(self._add_account)
        layout.addWidget(add, alignment=Qt.AlignmentFlag.AlignHCenter)

        accounts = QListWidget()
        accounts.setSpacing(2)
        accounts.setToolTip("账号切换")
        for index, account in enumerate(self.accounts, start=1):
            short = account.display_name.strip()[:2] or f"A{index}"
            item = QListWidgetItem(short)
            item.setTextAlignment(Qt.AlignmentFlag.AlignCenter)
            item.setToolTip(f"{account.display_name} · 未登录")
            item.setData(Qt.ItemDataRole.UserRole, account.account_id)
            accounts.addItem(item)
        accounts.currentRowChanged.connect(self._select_account)
        self.account_list = accounts
        layout.addWidget(accounts, 1)

        remove = QPushButton("−")
        remove.setFixedSize(48, 40)
        remove.setToolTip("删除当前账号")
        remove.clicked.connect(self._remove_account)
        layout.addWidget(remove, alignment=Qt.AlignmentFlag.AlignHCenter)

        settings = QPushButton("⚙")
        settings.setObjectName("toolButton")
        settings.setFixedSize(48, 40)
        settings.setToolTip("工作台设置")
        layout.addWidget(settings, alignment=Qt.AlignmentFlag.AlignHCenter)
        return rail

    def _add_account(self):
        name, ok = QInputDialog.getText(self, "添加账号", "账号名称")
        name = name.strip()
        if not ok or not name:
            return
        index = 1
        existing_ids = {account.account_id for account in self.accounts}
        while f"account-{index}" in existing_ids:
            index += 1
        account_id = f"account-{index}"
        storage_name = account_id
        self.database.save_account(account_id, name, storage_name)
        self.accounts.append(AccountProfile(account_id, name, storage_name))
        item = QListWidgetItem(name.strip()[:2] or "WA")
        item.setTextAlignment(Qt.AlignmentFlag.AlignCenter)
        item.setToolTip(f"{name} · 未登录")
        item.setData(Qt.ItemDataRole.UserRole, account_id)
        self.account_list.addItem(item)

    def _remove_account(self):
        row = self.account_list.currentRow()
        if row < 0 or row >= len(self.accounts):
            return
        account = self.accounts[row]
        answer = QMessageBox.question(self, "删除账号", f"确定删除 {account.display_name}？")
        if answer != QMessageBox.StandardButton.Yes:
            return
        self.database.delete_account(account.account_id)
        shutil.rmtree(self.profile_manager.root / account.storage_name, ignore_errors=True)
        self.accounts.pop(row)
        self.account_list.takeItem(row)

    def _chat_area(self):
        frame = QFrame()
        layout = QVBoxLayout(frame)
        header = QHBoxLayout()
        header.addWidget(QLabel("会话中心", objectName="sectionTitle"))
        header.addStretch()
        header.addWidget(QLabel("WhatsApp Web", objectName="subtitle"))
        layout.addLayout(header)
        if QWebEngineView is None:
            placeholder = QLabel("QtWebEngine 尚未安装\n安装 requirements.txt 后接入 WhatsApp Web")
            placeholder.setAlignment(Qt.AlignmentFlag.AlignCenter)
            layout.addWidget(placeholder, 1)
        else:
            self.web_view = QWebEngineView()
            self.web_view.hide()
            self.web_view.loadStarted.connect(lambda: self._set_account_status(self.current_account_row, "加载中"))
            self.web_view.loadFinished.connect(lambda ok: self._network_activity(ok))
            self.web_view.setHtml("<body style='background:#0b171f;color:#b8c8d0;font:16px Segoe UI'><div style='padding:54px;max-width:760px'><div style='color:#5fe0b9;font-size:12px;letter-spacing:2px'>ZHUOZIQIANG WORKSPACE</div><h1 style='color:#effffc;font-size:34px;margin:14px 0'>你的 WhatsApp 工作台</h1><p style='font-size:17px'>集中管理账号、客户资料、翻译和跟进记录。</p><div style='display:flex;gap:14px;margin-top:34px'><div style='background:#102630;border:1px solid #285767;border-radius:14px;padding:18px;width:190px'><b style='color:#5fe0b9;font-size:24px'>01</b><br><span>选择账号</span><br><small>打开独立会话</small></div><div style='background:#102630;border:1px solid #285767;border-radius:14px;padding:18px;width:190px'><b style='color:#5fe0b9;font-size:24px'>02</b><br><span>连接 WhatsApp</span><br><small>每个账号独立运行</small></div><div style='background:#102630;border:1px solid #285767;border-radius:14px;padding:18px;width:190px'><b style='color:#5fe0b9;font-size:24px'>03</b><br><span>开始工作</span><br><small>翻译和客户记录同步</small></div></div></div></body>")
            welcome = QLabel("<div style='padding:58px'><div style='color:#5fe0b9;font-size:12px;letter-spacing:2px'>ZHUOZIQIANG WORKSPACE</div><h1 style='color:#effffc;font-size:34px'>你的 WhatsApp 工作台</h1><p style='font-size:17px;color:#b8c8d0'>集中管理账号、客户资料、翻译和跟进记录。</p><div style='margin-top:28px;color:#8fb0ba'>① 从左侧选择账号　② 登录 WhatsApp Web　③ 开始处理客户</div></div>")
            welcome.setObjectName("welcomePanel")
            welcome.setAlignment(Qt.AlignmentFlag.AlignTop | Qt.AlignmentFlag.AlignLeft)
            self.welcome_panel = welcome
            layout.addWidget(welcome, 1)
            layout.addWidget(self.web_view, 1)
        composer_row = QHBoxLayout()
        composer = QLineEdit()
        composer.setPlaceholderText("输入消息，或等待 WhatsApp Web 加载…")
        self.composer = composer
        send = QPushButton("发送")
        send.clicked.connect(self._send_message)
        composer.returnPressed.connect(self._send_message)
        composer_row.addWidget(composer, 1)
        composer_row.addWidget(send)
        layout.addLayout(composer_row)
        return frame

    def _network_activity(self, ok):
        self._set_account_status(self.current_account_row, "已打开" if ok else "连接失败")
        if self.current_account_row >= 0 and self.active_contact_id:
            account = self.accounts[self.current_account_row]
            self.contact_store.record_activity(account.account_id, self.active_contact_id, "network", "页面加载成功" if ok else "页面加载失败")

    def _send_message(self):
        text = self.composer.text().strip()
        if not text or self.web_view is None or self.web_view.page() is None:
            return
        script = """(text) => {
          const box = document.querySelector('#main footer [contenteditable=\"true\"], #main [contenteditable=\"true\"]');
          if (!box) return false;
          box.focus();
          document.execCommand('insertText', false, text);
          box.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText', data:text}));
          box.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', code:'Enter', bubbles:true}));
          return true;
        }"""
        self.web_view.page().runJavaScript(script, text)
        self.composer.clear()

    def _select_account(self, row: int):
        if self.web_view is None or row < 0 or row >= len(self.accounts):
            return
        account = self.accounts[row]
        self.current_account_row = row
        self._set_account_status(row, "连接中")
        saved_proxy = self.database.load_proxy(account.account_id)
        proxy_config = ProxyConfig(bool(saved_proxy[0]), saved_proxy[1], saved_proxy[2], saved_proxy[3]) if saved_proxy else None
        self.proxy_controller.apply(account.account_id, proxy_config)
        profile = self.profile_manager.get(account)
        page = WhatsAppPage(profile)
        page.event_received.connect(lambda payload, row=row: self._handle_web_event(row, payload))
        page.loadFinished.connect(lambda ok, p=page: p.runJavaScript(WEB_OBSERVER) if ok else None)
        self.web_view.setPage(page)
        self.welcome_panel.hide()
        self.web_view.show()
        self.web_view.setUrl("https://web.whatsapp.com/")

    def _handle_web_event(self, row, payload):
        try:
            event = json.loads(payload)
        except json.JSONDecodeError:
            return
        if row < 0 or row >= len(self.accounts):
            return
        account = self.accounts[row]
        contact_id = event.get("name") or self.active_contact_id or "unknown"
        if event.get("type") == "message":
            contact = self.contact_store.get(account.account_id, contact_id)
            self.active_contact_id = contact_id
            self.client_name.setText(contact_id)
            self.client_phone.setText(f"电话：{contact.get('phone') if contact else '暂未读取'}")
            self.client_region.setText(f"地区：{contact.get('region') if contact else '暂未读取'}")
            self.client_time.setText(f"时区：{contact.get('timezone') if contact else '暂未读取'}")
            self.loading_note = True
            self.note_widget.setPlainText(contact.get("note", "") if contact else "")
            self.loading_note = False
            if not contact:
                self.contact_store.save(account.account_id, contact_id, contact_id, note="")
            self._set_account_status(row, "有新消息")
            self.contact_store.record_activity(account.account_id, contact_id, "message", "消息活动")
        elif event.get("type") == "activity":
            online = bool(event.get("online"))
            kind = "online" if online else ("message" if event.get("message") else "presence")
            detail = "在线" if online else ("消息活动" if event.get("message") else "状态文本已更新")
            self.contact_store.record_activity(account.account_id, contact_id, kind, detail)
            if getattr(self, "activity_widget", None) is not None:
                recent = self.contact_store.recent_activity(account.account_id, contact_id, 4)
                lines = [f"在线状态：{'在线' if online else '未公开'}", "待机状态：根据最近消息推断", "活动记录："]
                lines.extend(f"{x['created_at']}  {x['detail']}" for x in recent)
                self.activity_widget.setText("\n".join(lines))
        elif event.get("type") == "contact" and event.get("phone"):
            existing = self.contact_store.get(account.account_id, contact_id) or {}
            try:
                parsed = parse_phone(event["phone"])
            except ValueError:
                return
            self.contact_store.save(account.account_id, contact_id, existing.get("name", contact_id), parsed["number"],
                                    parsed.get("region", ""), ",".join(parsed.get("zones", [])), existing.get("note", ""))
            self.client_phone.setText(f"电话：{parsed['number']}")
            self.client_region.setText(f"地区：{parsed.get('region') or '暂未读取'}")
            self.client_time.setText(f"时区：{', '.join(parsed.get('zones', [])) or '暂未读取'}")

    def _manual_parse_phone(self):
        if self.current_account_row < 0 or not self.active_contact_id:
            QMessageBox.information(self, "电话号码", "请先打开一个聊天")
            return
        try:
            parsed = parse_phone(self.phone_input.text().strip())
        except (ValueError, Exception) as error:
            QMessageBox.warning(self, "电话号码无效", str(error))
            return
        account = self.accounts[self.current_account_row]
        existing = self.contact_store.get(account.account_id, self.active_contact_id) or {}
        self.contact_store.save(account.account_id, self.active_contact_id, existing.get("name", self.active_contact_id),
                                parsed["number"], parsed.get("region", ""), ",".join(parsed.get("zones", [])), existing.get("note", ""))
        self.client_phone.setText(f"电话：{parsed['number']}")
        self.client_region.setText(f"地区：{parsed.get('region') or '暂未读取'}")
        self.client_time.setText(f"时区：{', '.join(parsed.get('zones', [])) or '暂未读取'}")

    def _set_account_status(self, row: int, status: str):
        if not hasattr(self, "account_list") or row < 0 or row >= self.account_list.count():
            return
        item = self.account_list.item(row)
        account = self.accounts[row]
        item.setText((account.display_name.strip()[:2] or "WA"))
        item.setToolTip(f"{account.display_name} · {status}")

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
        panel.setFixedWidth(320)
        panel.hide()
        self.utility_panel = panel
        layout.addWidget(panel)

        rail = QFrame(objectName="utilityRail")
        rail.setFixedWidth(52)
        rail_layout = QVBoxLayout(rail)
        rail_layout.setContentsMargins(5, 8, 5, 8)
        rail_layout.setSpacing(8)
        tools = [("▣", "客户资料"), ("文", "自动翻译"), ("✎", "跟进备注"),
                 ("⇄", "独立代理"), ("◔", "客户活动")]
        self.utility_buttons = []
        for short, title in tools:
            button = QPushButton(short)
            button.setObjectName("toolButton")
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
            self.setMinimumWidth(1180)
        else:
            self.setMinimumWidth(1500)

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
        phone_row = QHBoxLayout()
        self.phone_input = QLineEdit()
        self.phone_input.setPlaceholderText("手动输入国际号码，例如 +54...")
        parse_button = QPushButton("解析")
        parse_button.clicked.connect(self._manual_parse_phone)
        phone_row.addWidget(self.phone_input, 1)
        phone_row.addWidget(parse_button)
        layout.addLayout(phone_row)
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
        self.activity_widget = activity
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
        super().closeEvent(event)


def main():
    app = QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec())

if __name__ == "__main__":
    main()
