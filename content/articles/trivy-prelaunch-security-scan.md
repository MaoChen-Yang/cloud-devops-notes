---
title: "Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描"
description: "在 GitHub Codespaces 以 Trivy v0.77.0 對容器化網站執行 trivy image、trivy fs 與 trivy config 三層上線前掃描：將映像檔漏洞從 66 修至 0、移除誤進版控的 .env、補齊 HEALTHCHECK 與 .trivyignore 評估紀錄，並輸出三份正式報告檔交付。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - security/analysis
  - devops/docker
  - devops/ci-cd
  - notes/workflow
draft: false
aliases:
  - "Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描"
  - "Trivy 上線前資安檢查"
---

容器映像檔能順利跑起來、網頁也打得開，不代表可以直接上線——裡面可能藏著已停止支援的舊作業系統套件、誤進版控的機密檔，或是缺少健康檢查的 Dockerfile 設定。

這篇記錄在 GitHub Codespaces（練習環境 `cxcxc-security-lab`）透過開源資安掃描工具 **Trivy（`v0.77.0`）** 走完 18 個實作動作，完成映像檔、專案目錄與 Dockerfile 三層檢查與修復的過程。

> **範圍與截圖說明**：文中截圖為實測畫面，帳號、環境資訊與示範金鑰已裁切或遮蔽。另外，產出 **SBOM（Software Bill of Materials，軟體物料清單）** 屬於後續單元，目前尚未實作，因此不在本篇宣稱完成。

---

## 一、環境準備與釘選工具版本（動作 1～3）

資安掃描工具本身也有供應鏈被替換的風險，因此在 Codespaces 安裝 Trivy 時明確釘選官方版本 `v0.77.0`，裝完立刻執行 `trivy --version` 驗證：

```bash
curl -sfL \
  https://raw.githubusercontent.com/aquasecurity/trivy/v0.77.0/contrib/install.sh \
  | sudo sh -s -- -b /usr/local/bin v0.77.0
trivy --version
```

> **安裝小插曲**：把 `sudo` 放在 `curl` 前面或直接 `| sh` 都會因 `/usr/local/bin` 缺乏寫入權限而報 `Permission denied`，把 `sudo` 放到 `sh` 前面才順利安裝完成。

接著執行 `docker compose build`（兩段式建置耗時約 94.1 秒），先打包出準備上線的 `cxcxc-web` 映像檔（第一段建置靜態網頁，第二段放進 Nginx 基底映像）。

---

## 二、第一層：`trivy image` 把映像檔漏洞從 66 修到 0（動作 4～10）

### 1. 首次全身健檢與聚焦高風險
執行 `trivy image cxcxc-web`，第一次會自動下載漏洞資料庫（約 `149.55 MiB`）。掃描結果顯示第二段基底是已經停止支援（**EOL，End of Life**）的 `alpine 3.17.7`，總計檢出 **66 個漏洞**（LOW 28、MEDIUM 25、HIGH 11、CRITICAL 2）。

漏洞清單太長時，加上嚴重度篩選把重點縮到最緊急的項目：

```bash
trivy image --severity HIGH,CRITICAL cxcxc-web
```

清單縮減為 **13 個（HIGH 11、CRITICAL 2）**。看懂報告主要抓五個欄位：`Library`（出問題的系統套件）、`Vulnerability`（CVE 漏洞編號與 AVD 說明頁）、`Severity`（嚴重程度）、`Installed Version`（目前版本）與 `Fixed Version`（官方已釋出修補的版本，有值就代表可修）。

### 2. 兩步歸零：換基底映像 ＋ 建置期升級套件
追查 `web/Dockerfile` 發現，問題根源是第二段鎖死了過舊的 `nginx:1.24-alpine`：

1. **更新基底映像檔（66 → 9）**：將第二段改為固定版號 `FROM nginx:1.30.9-alpine` 並重新 `docker compose build`。

   重掃後基底切換為 `alpine 3.24.4`，**CRITICAL 歸零**，僅剩 `busybox` 等 **9 個 HIGH**，且 `Fixed Version` 顯示 Alpine 官方已有修補版（至 AVD 頁面與 Alpine 安全追蹤站核對確認，只是上游 Nginx 映像檔尚未重建）。
2. **補上系統套件升級（9 → 0）**：在 `web/Dockerfile` 加上 `RUN apk upgrade --no-cache`（`--no-cache` 避免殘留套件快取撐大映像檔），重建後再跑完整 `trivy image cxcxc-web`，系統層漏洞正式降至 **0**。
3. **功能回歸驗證**：執行 `docker compose up -d` 啟動網站，以 `curl http://127.0.0.1:8080/healthz` 確認回傳 `ok`，並從 `8080` 埠開啟瀏覽器確認首頁顯示正常。

最初的完整掃描共 66 個漏洞（包含所有嚴重等級）：

![[trivy-scan-66.png|trivy image 掃描結果共 66 個漏洞，其中 HIGH 11 個、CRITICAL 2 個]]

更換基底映像檔後，只篩選 HIGH 與 CRITICAL 剩 9 個：

![[trivy-rescan-9-high.png|trivy image 只看 HIGH 與 CRITICAL，剩 9 個 HIGH]]

補上套件升級後再跑完整掃描，結果為 0，網站的 `/healthz` 也正常回應：

![[trivy-scan-zero.png|trivy image 完整掃描結果為 0 個漏洞]]

![[trivy-healthz-ok.png|docker compose up -d 後 curl healthz 回傳 ok]]

---

## 三、第二層：`trivy fs` 抓出不該進版控的 `.env`（動作 11～13）

`trivy image` 只看最終打包進容器的成果，建置期用的 `package-lock.json` 與留在專案資料夾裡的敏感設定檔不會出現在映像檔裡。改用 **檔案系統掃描（`trivy fs .`）** 才能一次檢查相依套件與機密外洩：

```bash
trivy fs .
```

實測結果：`package-lock.json` 相依套件漏洞為 **0**，但在專案根目錄的 `.env` 檔抓出 1 筆 `CRITICAL` 等級的示範用機密金鑰。處理流程包含兩步：
1. 執行 `rm .env` 移除檔案，並在 `.gitignore` 補上 `.env` 防止日後再次誤傳（過程中曾不小心寫到 `.gitattributes`，已透過 `git checkout -- .gitattributes` 還原並改回 `.gitignore`）。
2. 重跑 `trivy fs .` 確認套件與機密問題皆歸零。

> **關鍵資安提醒**：從工作區刪除 `.env` 只能修好後續版本，已經提交過的金鑰仍留在 Git 歷史紀錄裡；真實專案只要發生金鑰進版控，第一時間必須**作廢（Revoke）舊金鑰並重新簽發**。

`trivy fs .` 在 `.env` 檢出 1 筆機密（教材示範用的假資料，圖中已遮蔽）：

![[trivy-env-secret.png|trivy fs 在 .env 檢出 1 筆 CRITICAL 等級的 Stripe 金鑰]]

移除 `.env` 後重掃，不再檢出：

![[trivy-env-removed.png|移除 .env 後 trivy fs 不再檢出機密，git status 顯示異動檔案]]

---

## 四、第三層：`trivy config` 檢查 Dockerfile 與 `.trivyignore` 評估（動作 14～16）

映像檔沒漏洞、資料夾沒機密，還要檢查容器封裝寫法本身是否符合安全規範：

```bash
trivy config web/
```

掃描共執行 27 項測試，通過 25 項、失敗 2 項：
- **`DS-0026`（LOW）**：Dockerfile 缺少 `HEALTHCHECK` 健康檢查設定。
- **`DS-0002`（HIGH）**：容器預設以 `root` 身分執行，未指定非特權 `USER`。

### 1. 補上 `HEALTHCHECK` 並避開 Alpine IPv6 坑
在 `web/Dockerfile` 加入健康檢查指令：

```dockerfile
HEALTHCHECK CMD wget -qO- http://127.0.0.1/healthz || exit 1
```

這裡刻意寫 `127.0.0.1` 而不是 `localhost`，避免 Alpine 環境下優先解析成 IPv6（`::1`）卻連不上只聽 IPv4 的服務，導致容器狀態一直卡在 `starting`。重新建置啟動約 30 秒後，`docker compose ps` 狀態順利轉為 **`(healthy)`**。

### 2. 評估後暫緩 `DS-0002` 並寫入 `.trivyignore`
安全規則不是盲目硬改就好：評估若直接換用非 root 基底映像檔（`nginx-unprivileged:alpine`），反而會引入破百個漏洞（含 CRITICAL）。因此在專案根目錄建立 `.trivyignore`，寫明規則編號與暫緩理由：

```text
# 改用無 root 映像檔（nginx-unprivileged:alpine）漏洞反而超過百個，暫緩切換待上游收斂
DS-0002
```

重新執行 `trivy config web/`，設定誤配失敗數降至 **0**。

容器狀態顯示 `(healthy)`，建立 `.trivyignore` 後設定掃描歸零：

![[trivy-compose-healthy.png|docker compose ps 顯示 cxcxc-web 狀態為 healthy]]

![[trivy-config-zero.png|trivy config web/ 的 Misconfigurations 為 0。]]

---

## 五、輸出三層正式報告並提交交付（動作 17～18）

上線前覆核需要可供留存與查核的文字檔，而非只看終端機畫面。建立 `reports/` 目錄並用 `-o` 參數把三層重掃結果存成正式報告：

```bash
mkdir -p reports
trivy image -o reports/image.txt cxcxc-web
trivy fs -o reports/fs.txt .
trivy config -o reports/config.txt web/
```

確認產出 `reports/image.txt`（841 B）、`reports/fs.txt`（731 B）與 `reports/config.txt`（628 B）三份歸零報告後，連同修正好的 `web/Dockerfile`、`.gitignore`、`.trivyignore` 與移除 `.env` 的異動一併 `git commit`、`git push` 交付。

### 後續待補範圍
- **SBOM（軟體物料清單）產出與後續自動化檢核**：屬於後續單元，尚未完成實作，待實際演練後再另行補記。

`reports/` 的三份報告與提交紀錄：

![[trivy-reports-list.png|reports 資料夾內有 config.txt、fs.txt 與 image.txt 三份報告]]

![[trivy-git-commit.png|git commit 完成，包含刪除 .env 與新增 .trivyignore 及三份報告]]

---

## 相關閱讀

- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]
- [[prometheus-monitoring-practice|Prometheus 監控實作：從指標收集到告警]]
- [[kali-wireshark-security-practice|Kali Linux 與 Wireshark 封包分析]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
