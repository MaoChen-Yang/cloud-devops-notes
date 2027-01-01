---
title: "Cua Driver 安裝與唯讀驗證：把桌面自動化限制在單一專案"
description: "在 Windows 安裝 Cua Driver 0.73.7，只接上單一專案使用，不連接其他 Agent、不設開機啟動，並以讀取螢幕尺寸和視窗清單確認連線正常"
date: 2026-12-14
updated: 2027-01-01
type: article
tags:
  - ai/llm-wiki
  - notes/workflow
draft: false
aliases:
  - "Cua Driver 安裝與唯讀驗證"
---

這段紀錄原本收在 [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]]，因為主題是桌面自動化工具，和建站、Git 沒有直接關係，所以獨立成一篇。

## 安裝範圍

僅安裝開源專案 `trycua/cua` 的 Cua Driver 本體（不裝 Cua Spaces App、不登入帳號、不設為全域或連接其他 Agent），以本專案專屬 MCP 接上 Antigravity，並以唯讀指令完成無害驗證。

## 安裝步驟

1. 讀取官方安裝腳本 `https://cua.ai/driver/install.ps1` 與 `trycua/cua` GitHub Releases，確認穩定版本為 **`cua-driver 0.73.7`**（`cua-driver-rs-v0.73.7`）。
2. 為避免預設安裝腳本自動連接 Claude Code / Codex / Cursor 或建立開機排程，下載官方腳本後以隔離參數執行：

```powershell
$env:CUA_DRIVER_NO_CONNECT = "1"
$env:CUA_DRIVER_NO_TEST = "1"
powershell -NoProfile -ExecutionPolicy Bypass `
  -File "<scratch>\cua-driver-install.ps1" `
  -NoConnect -NoAutoStart -NoTest

# 系統體檢；唯讀驗證則透過 cua-driver.exe mcp --direct
# 執行 initialize、get_screen_size、list_windows
cua-driver.exe doctor
```

3. 於本專案 `.agents/plugins/cua-driver/` 建立 `plugin.json` 與 `mcp_config.json`（使用 `args: ["mcp", "--direct"]`，僅限本專案隨開隨用，且**不納入公開 Git Repo**）。

## 驗證結果

*(註：此步驟於非互動終端驗證，且為避免在公開文章揭露個人桌面視窗細節，故貼上精簡後的實際驗證結果原文。)*

```text
==> verified cua-driver-rs-0.73.7-windows-x86_64.zip against SHA256SUMS
==> verified the Authenticode signatures of the staged executables
cua-driver 0.73.7

[ok  ] binary: cua-driver 0.73.7 (x86_64-windows)
[ok  ] interactive session: session 5 has an attached interactive desktop
[ok  ] UI Automation: CoCreateInstance(CUIAutomation) succeeded
[ok  ] EnumWindows visible: 15 windows

# MCP stdio 握手與唯讀工具實測（EXIT=0）：
serverInfo: { name: "cua-driver", version: "0.73.7" }
get_screen_size -> Main display: 1920x1200 pixels @ 1.5x
list_windows    -> Found 15 window(s) across 11 app(s); 14 on-screen

# 隔離確認：
AUTOSTART_TASK_EXISTS=False | SPACES_APP_EXISTS=False | GLOBAL_SKILL_EXISTS=False
```

## 白話整理

替本專案裝上可控的桌面自動化驅動（Cua Driver 0.73.7），同時嚴守安全邊界——只裝核心驅動、不註冊全域、不開背景常駐、不進公開 Repo，並用「讀螢幕解析度與視窗清單」這類完全不會動到任何檔案或帳號的唯讀呼叫確認連線正常。

---

## 相關閱讀

- [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]]
- [[llm-wiki|LLM Wiki 知識庫工作流]]
- [[index|首頁總目錄]]
