# 卓子强 WhatsApp 聚合多开

<p align="center"><strong>Windows 多账号 WhatsApp 工作台</strong><br>在一个窗口管理多个独立 WhatsApp Web 账号，并集中处理翻译、客户资料、备注和代理配置。</p>

<p align="center"><a href="https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest"><strong>下载最新 Windows 版本</strong></a> · <a href="https://github.com/yeguohuan62/WhatsApp-Aggregator/releases">查看全部版本</a></p>

## 最新版本

请从 [最新 Releases 页面](https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest) 下载通过 Windows 构建测试的最新版本。当前主线版本采用 PyQt6 Windows 桌面架构。

## 产品介绍

卓子强 WhatsApp 聚合多开是一款面向 Windows 的多账号桌面工作台。它把多个 WhatsApp Web 会话放在同一个窗口中，同时保留每个账号独立的登录数据和运行环境。

右侧采用可展开工具栏。点击按钮后可以查看客户资料、自动翻译、跟进备注、客户活动和独立代理设置，收起后不会占用聊天区域。

## 主要功能

- 多个 WhatsApp Web 账号独立运行
- 每个账号独立会话数据和 Chromium 存储空间
- 账号级 HTTP、HTTPS、SOCKS5 代理配置和连接测试
- 自动翻译和翻译状态展示
- 联系人资料、电话、地区、时区和当地时间
- 客户跟进备注自动保存
- 客户在线活动、待机状态和网络变化记录入口
- 深色桌面界面和可展开右侧工具栏
- 应用锁和本地数据保存
- Windows GitHub Actions 自动测试和打包

## 下载和安装

1. 打开 [最新 Releases 页面](https://github.com/yeguohuan62/WhatsApp-Aggregator/releases/latest)。
2. 下载最新的 Windows 压缩包。
3. 解压后启动主程序。
4. 添加账号并使用手机扫描二维码登录。

## 翻译功能

软件优先使用在线翻译。离线翻译运行时可以独立安装，不会强制增加主程序的基础安装体积。

## 隐私和安全

- 不使用 wppconnect 或 whatsapp-web.js 等非官方注入库。
- 不绕过 WhatsApp 隐私机制读取隐藏联系人数据。
- 联系人号码只在联系人面板可见时读取，或由用户手动输入。
- 账号会话数据保存在本机独立目录。
- 代理配置按账号保存。

## 项目状态

当前项目以 Windows 桌面版本为主，持续完善多账号管理、翻译、客户资料、代理和界面交互。

## License

Private project.
