# WhatsApp 聚合多开

<p align="center">
  <strong>Windows 桌面端 WhatsApp 多账号聚合管理工具</strong><br>
  在一个窗口中管理多个独立 WhatsApp Web 账号，支持账号隔离、独立代理、自动翻译与客户资料记录。
</p>

<p align="center">
  <a href="https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest"><img src="https://img.shields.io/github/v/release/yeguohuan62/WhatsApp-Aggregator?label=最新版本&style=for-the-badge" alt="最新版本"></a>
  <a href="https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest"><img src="https://img.shields.io/badge/Windows-立即下载-20c997?style=for-the-badge&logo=windows&logoColor=white" alt="立即下载"></a>
</p>

## 最新下载

<a href="https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest"><strong>下载最新 Windows 安装包 →</strong></a>

当前版本为 **Build 330**。主安装包约 **99 MiB**，离线翻译运行时采用独立安装方式，不再占用主安装包体积。

## 界面预览

![WhatsApp 聚合多开界面](https://raw.githubusercontent.com/yeguohuan62/WhatsApp-Aggregator/main/docs/whatsapp-aggregator-preview.webp)

## 主要功能

- 多个 WhatsApp Web 账号在同一窗口中独立运行
- 每个账号使用独立会话和独立 Chromium 分区
- 每个账号可单独配置 HTTP、HTTPS 或 SOCKS5 代理
- 深色桌面界面、自定义标题栏和账号快速切换
- Google 自动翻译，支持历史消息和自己发送的消息
- 可选离线翻译运行时，用户按需手动安装
- 联系人号码可从可见联系人面板读取，也支持手动输入解析
- 客户地区、时区、当地时间和跟进备注
- 应用锁和账号数据本地保存

## 安装

1. 点击上面的“下载最新 Windows 安装包”。
2. 运行安装程序并完成安装。
3. 启动后添加 WhatsApp 账号，使用手机扫码登录。

## 离线翻译

离线翻译不是主安装包的必需组件。安装软件后，可在应用内打开翻译设置，手动安装离线翻译运行时和模型。未安装时，软件仍可使用 Google 翻译。

## 安全与隐私

- 不使用 `wppconnect` 或 `whatsapp-web.js` 等非官方注入库
- 不绕过 WhatsApp 的隐私机制读取隐藏联系人数据
- 账号会话数据保存在本机
- 联系人号码仅在联系人信息面板可见时读取，或由用户手动输入

## 项目状态

本项目面向 Windows 桌面使用场景，持续完善界面、翻译、代理和账号管理体验。

## License

Private project.
