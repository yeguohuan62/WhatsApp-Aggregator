# 卓子强 WhatsApp 聚合多开

Windows 桌面版 WhatsApp 多账号管理工具，基于 Electron。

## 获取安装包

请前往 [GitHub Releases](https://github.com/yeguohuan62/WhatsApp-Aggregator/releases) 下载最新 Windows 安装程序及对应的 SHA256 校验文件。

## 本地开发

要求：Windows、Node.js 22、Python 3.11。

```powershell
npm ci --omit=peer
npm run check
npm test
npm start
```

## 构建 Windows 安装程序

```powershell
npm run dist
```

安装程序输出到 `dist/`。离线翻译模型和 Python 运行时由 `scripts/bundle.py` 下载并打包，不要手动提交构建产物。

## 项目结构

- `src/` — Electron 主进程、界面、账号隔离、代理及翻译模块
- `test/` — 自动化测试
- `scripts/` — 离线运行时打包、安装前检查及本地翻译安装脚本
- `docs/` — 技术决策与 UI 设计文档
- `.github/workflows/` — Windows 构建、安全检查和发布流程

## 安全说明

- 不要提交 `.env`、代理凭据、WhatsApp 会话、Cookie 或本机账号数据。
- 不要提交 `node_modules/`、`dist/`、临时目录或下载的模型/运行时缓存。
- 生产账号会话应保留在本机独立 Electron 持久化分区中。
