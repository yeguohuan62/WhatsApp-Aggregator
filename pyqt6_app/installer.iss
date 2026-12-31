[Setup]
AppId={{B6D3E6D8-2B50-4C9E-9B7A-3D4A5D8C2E10}
AppName=卓子强 WhatsApp 聚合器
AppVersion=1.1.0
DefaultDirName={autopf}\ZhuoziqiangWhatsApp
DefaultGroupName=卓子强 WhatsApp 聚合器
OutputDir=installer
OutputBaseFilename=Zhuoziqiang-WhatsApp-Aggregator-Setup-1.1.0
Compression=lzma2
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64
SetupIconFile=..\build\icon.ico
UninstallDisplayIcon={app}\ZhuoziqiangWhatsApp.exe

[Files]
Source: "dist\ZhuoziqiangWhatsApp\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\卓子强 WhatsApp 聚合器"; Filename: "{app}\ZhuoziqiangWhatsApp.exe"
Name: "{autodesktop}\卓子强 WhatsApp 聚合器"; Filename: "{app}\ZhuoziqiangWhatsApp.exe"

[Run]
Filename: "{app}\ZhuoziqiangWhatsApp.exe"; Description: "启动卓子强 WhatsApp 聚合器"; Flags: nowait postinstall skipifsilent
