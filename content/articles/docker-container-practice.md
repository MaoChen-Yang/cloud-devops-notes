---
title: "Docker 容器實作：從映像檔到 Compose"
description: "整合 50 個容器實作動作與自動化交付練習：從拉取映像檔、容器生命週期與 Volume 資料保存，一路走到多階段 Dockerfile 瘦身、Compose 多服務內網溝通與 GitHub Actions 自動推送 Docker Hub。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - devops/docker
  - devops/ci-cd
  - notes/workflow
draft: false
aliases:
  - "Docker 容器實作：從映像檔到 Compose"
  - "Docker 容器實作"
---

這份筆記把兩段容器實作（基礎指令 40 個動作、進階 Dockerfile 與 Compose 10 個動作，加上串接 GitHub Actions 自動推上 Docker Hub）整理成一條連貫的學習路徑。

所有操作都在 GitHub Codespaces（練習倉庫 [MaoChen-Yang/docker-study-blog](https://github.com/MaoChen-Yang/docker-study-blog)）完成，從最基本的一行 `docker pull` 一路做到多服務編排與自動化交付。

> **截圖說明**：文中截圖為實測畫面，帳號與環境網址已裁切或遮蔽。

---

## 一、映像檔與容器生命週期（動作 01～11）

剛接觸 Docker 最容易搞混的兩個詞是 **映像檔（Image，打包好的唯讀範本）** 與 **容器（Container，照範本跑起來的獨立執行環境）**。

1. **確認環境與拉取映像檔**：執行 `docker version` 確認 Client 與 Server Engine 皆為 `29.9.2-2`，再用 `docker pull node:22-slim` 把官方精簡版 Node 22 環境下載到主機（磁碟空間 `329MB`，實際內容 `82.6MB`）。
2. **一次性執行與清理**：跑 `docker run node:22-slim node -v` 印出 `v22.24.0` 後容器隨即結束。這時 `docker ps` 看不到它，但 `docker ps -a` 會列出狀態為 `Exited (0)` 的殘留紀錄；用 `docker rm` 刪掉容器後，底層的 `node:22-slim` 映像檔依然完好留在主機上。
3. **常駐網路服務與連接埠映射**：啟動背景網頁伺服器：
   ```bash
   docker run -d --name web -p 8080:80 nginx
   ```
   - `-d`：背景執行（Detached），不霸佔終端機。
   - `--name web`：取一個好記的名稱，方便後續操作。
   - `-p 8080:80`：把主機的 `8080` 埠轉接到容器內的 `80` 埠，讓瀏覽器能連進去看到 `Welcome to nginx!`。
4. **暫停與恢復**：執行 `docker stop web` 後狀態變為 `Exited (0)`，再用 `docker start web` 就能原樣叫醒，原本的 `8080:80` 設定不必重打。

`docker images` 看到拉下來的 `node:22-slim`，接著啟動 nginx 並打開瀏覽器確認：

![[docker-images-node-slim.png|docker images 列出 node:22-slim，並以容器執行 node -v 顯示 v22.24.0。]]

![[docker-run-nginx-ps.png|docker run 啟動 nginx 並用 docker ps 確認 8080 對應 80 埠]]

![[docker-welcome-nginx.png|瀏覽器顯示 Welcome to nginx! 預設頁面]]

---

## 二、除錯與資料保存：logs、exec 與掛載（動作 12～18）

容器跑起來之後，日常維運最常做的兩件事是「看日誌排查」跟「確保資料不會跟著容器一起消失」。

- **看紀錄（`docker logs web`）**：可以直接看到瀏覽器送進來的請求（如 `GET /favicon.ico HTTP/1.1`）、`SIGQUIT` 優雅關閉與 `nginx/1.31.11` 重新啟動的紀錄。
- **進容器檢查（`docker exec -it web sh`）**：不同於 `docker run` 會開新容器，`exec` 是走進已經在跑的容器裡下指令。實測在容器內把 `/usr/share/nginx/html/index.html` 改寫成施工中頁面後，輸入 `exit` 只是離開互動終端機，容器仍在背景繼續運行。
- **容器可丟棄的驗證**：執行 `docker rm -f web` 再重新 `docker run` 一台新的 `web`，剛剛在容器裡改好的首頁立刻歸零。

### 用 Volume 掛載把資料留在主機
要讓資料跨容器存活，關鍵是用 `-v` 做 **掛載（Volume / Bind Mount，把主機資料夾直接接進容器目錄）**：

```bash
mkdir site
echo "<h1>Hello from site folder</h1>" > site/index.html
docker run --name web -p 8080:80 -v "$PWD/site":/usr/share/nginx/html nginx
```

掛載後，直接在編輯器修改主機上的 `site/index.html` 並存檔，不用重開容器、重整 `8080` 網頁就立刻看到最新文字；就算把容器停掉（該次啟動未加 `-d` 於前景執行，結束前景後容器轉為 `Exited (0)`），主機裡的 `site/index.html` 依然完整保留。

`docker logs web` 的輸出，以及改完 `site/index.html` 後重新整理看到的網頁：

![[docker-logs-web.png|docker logs web 顯示 nginx 停止與重新啟動的日誌]]

![[docker-bind-mount-page.png|掛載 site 資料夾後，網頁顯示更新過的文字 Hello again bruh]]

---

## 三、Dockerfile 與多階段建置瘦身（動作 19～27、41～44）

靠別人現成的映像檔不夠，要把自己的專案包成映像檔，就要寫 **Dockerfile（給 Docker 看的建置食譜）**。

### 1. 第一版建置與快取機制
照 Quartz 專案內建的 `Dockerfile` 建置 `study-blog:v1`（初次執行 `docker build -t study-blog:v1` 漏打結尾的 `.` 建置目錄參數而出現用法提示，補上 `.` 後順利完成），跑起 `blog` 容器即可在 `8080` 看到完整的 Quartz 部落格，且 `docker logs -f blog` 即時印出 `[200]` 請求。

不過這版把整套 Node 執行環境與所有套件通通打包在一起，體積高達 **`1.53GB`**（Content Size `371MB`）。修改文章重跑建置時，前面安裝套件的步驟全數命中 **`CACHED`（分層快取）**，只有複製文章那層需要重做——把少變動的相依清單放前面、常改的原始碼放後面，能大幅縮短重建時間。

### 2. `.dockerignore` 與多階段建置（Multi-stage Build）
正式上線其實只需要能提供靜態網頁，根本不需要帶著整套 Node 開發環境跑：

1. **加上 `.dockerignore`**：排除 `node_modules`、`public`、`.git`、`.quartz-cache`，送給 Docker 建置引擎的上下文瞬間從 **`436.39MB` 驟降到 `15.22kB`**。
2. **改寫兩階段 `Dockerfile.site`**：第一階段用 `node:22-slim` 編譯出靜態網站 `public/`，第二階段換成輕量的 `nginx:alpine`，只把編譯成品複製過去。
3. **排錯紀錄**：建置 `study-blog:v2` 時，`RUN npm ci` 因專案 `package.json` 與 `package-lock.json` 不同步而報錯 `EUSAGE`。比照原版改用 `RUN npm install` 後，38.5 秒完成建置。

瘦身對比非常明顯：

| 映像檔版本 | 建置方式 | 磁碟大小（Disk Usage） | 內容大小（Content Size） |
|---|---|---|---|
| `study-blog:v1` | 單階段保留 Node 與開發套件 | `1.53GB` | `371MB` |
| `study-blog:v2` | 多階段建置，最終僅留 `nginx:alpine` 與靜態檔 | **`105MB`** | **`29.4MB`** |

啟動 `study-blog:v2` 對應到 `8081` 埠，網站版面與內容完全一致，體積卻縮掉超過九成。

### 3. 從零手寫自訂 Nginx Dockerfile
後半段實作進一步從零撰寫 `web/default.conf`（讓不帶 `.html` 的文章網址自動補副檔名，並開一個回傳 `200 "ok"` 的 `/healthz` 健康檢查端點）與 `web/Dockerfile`：
- **單段 `cxcxc-web:v1`**：在建置期加入 `RUN nginx -t`，設定檔有語法錯誤就會在打包時提前攔截；同時驗證單靠 Nginx 只會把 `.md` 原文直接吐出來，不會自動轉成網頁。
- **兩階段 `cxcxc-web:v2`**：第一段 `FROM node:22-slim AS build` 跑 `npm install` 與 `npx quartz build`，第二段 `FROM nginx:alpine` 透過 `COPY --from=build` 只搬走 `public/` 並保留 `RUN nginx -t`。

  實測 `/healthz` 回傳 `ok`，且瀏覽器打開不帶 `.html` 的文章路徑排版正常。

`study-blog` 兩個版本的體積對比，以及 `cxcxc-web:v2` 啟動後的 `/healthz` 回應：

![[docker-image-size-v1-v2.png|docker images 顯示 study-blog v1 為 1.53GB、v2 為 105MB]]

![[docker-healthz-ok.png|啟動 cxcxc-web:v2 後 curl localhost:8080/healthz 回傳 ok]]

---

## 四、Docker Compose 與多容器內網溝通（動作 34～40、45～50）

當參數越積越多、甚至需要同時啟動多個服務時，手動敲 `docker run` 很容易出錯，這時改用 **Docker Compose（用一份 YAML 檔統一管理多個容器、網路與掛載的工具）**。

### 1. 寫作環境一行起停（`compose.yaml`）
把原本一長串參數整理進 `compose.yaml` 的 `writer` 服務（`build: .`、映射 `8080` 與熱重載埠 `3001`、掛載 `./content`）：
- `docker compose up -d`：自動建置映像檔、建專屬網路並啟動容器。
- 編輯 Markdown 存檔後，免重新建置，瀏覽器 `8080` 頁面立刻熱更新。
- `docker compose down`：一次移除容器與 Compose 建立的網路；不用的練習映像檔再以 `docker rmi nginx` 清除。

### 2. 多服務互通與 `localhost` 陷阱（`compose.cxcxc.yaml`）
另外撰寫獨立編排檔 `compose.cxcxc.yaml`，同時管理網站 `cxcxc-web` 與每 10 秒探測健康檢查的 `cxcxc-checker`（`curlimages/curl`），兩者接在同一條專屬網路 `cxcxc_default`。

實作中刻意踩了一次初學者最常碰到的 **`localhost` 陷阱**：
- **錯誤寫法**：讓 `cxcxc-checker` 呼叫 `http://localhost:8080/healthz`，查看 `logs cxcxc-checker` 連續印出 **`000`**。原因在於每個容器都有自己的網路空間，容器裡喊 `localhost` 只會連到自己，連不到隔壁容器也連不到主機。
- **正確寫法**：改用同網段內的服務名稱 `http://cxcxc-web/healthz`（由 Docker 內建 DNS 自動解析到目標容器的 80 埠）。重跑 `up -d` 時只重建了 `cxcxc-checker`，`cxcxc-web` 維持運行不中斷，十幾秒後日誌隨即印出 **`200`**。
- **故障偵測驗證**：依序執行 `stop cxcxc-web` → 觀察日誌 → `start cxcxc-web`，巡檢紀錄完整呈現 **`200 → 000 → 200`**。收尾執行 `docker compose -f compose.cxcxc.yaml down`，乾淨移除這組的兩個容器與 `cxcxc_default` 網路，也不會誤刪其他不相關的容器。

修正網址後日誌從 `000` 變成 `200`：

![[docker-checker-000-to-200.png|cxcxc-checker 日誌原本為 000，重跑 up -d 後變成 200。]]

`stop` 再 `start` 之後，日誌依序出現 `200 → 000 → 200`：

![[docker-checker-200-000-200.png|cxcxc-checker 日誌依序出現 200、000、200。]]

---

## 五、映像檔交付：從手動推送到 GitHub Actions 自動化（動作 28～33 + CI/CD）

把映像檔建好後，還需要交到別人手上能直接跑起來，流程分成「手動推送」與「CI/CD 自動交付」兩個階段。

### 1. 手動標記、推送與登出
- 透過 `docker login` 登入 Docker Hub 後，執行 `docker tag study-blog:v2 ymc0/study-blog:v2` 掛上帳號與倉庫前綴（兩者指向同一個 Image ID，不會多佔空間）。
- 執行 `docker push ymc0/study-blog:v2` 上傳分層至公開倉庫 [ymc0/study-blog](https://hub.docker.com/r/ymc0/study-blog)。
- 練習完立刻執行 `docker logout`，清掉雲端開發機上的登入憑證。

> **未附證據**：動作 32 是請同事用一行指令拉取並執行 `v2`，這一步沒有留下實測紀錄，因此不列為已驗證。後面 CI/CD 段落的拉取測試，是在自己的 Codespace 執行 `latest` 標籤，不能替代同事端的驗證。

### 2. 串接 GitHub Actions 自動建置並推送
為了讓每次推送程式碼到 `main` 都自動產出新版映像檔，在 Docker Hub 申請具備讀寫權限的專用 Access Token，存進 GitHub 倉庫的 Actions Secrets（`DOCKERHUB_USERNAME` 與 `DOCKERHUB_TOKEN`），絕不把憑證寫進程式碼。

接著建立 `.github/workflows/docker.yml`（過程中發現一開始資料夾誤建為單數 `.github/workflow`，修正成複數 `.github/workflows` 才讓 GitHub 辨識），分成兩個階段：
1. **`test`**：安裝相依套件並執行 `npx quartz build`，確認 `public/index.html` 產出正常。
2. **`build`（`needs: test`）**：啟用 Docker Buildx、登入 Docker Hub，照多階段 `Dockerfile.site` 建置並同時推送 `latest` 與 commit SHA 標籤，並配置 registry cache 供後續建置加速。

推送後 Actions 耗時 **1 分 5 秒**綠燈完成，Docker Hub 成功上架 `latest` 與 commit SHA 標籤（倉庫壓縮大小約 `28.7MB`）。最後回到 Codespace 執行 `docker pull ymc0/study-blog:latest` 並啟動容器對應 `8081` 驗證網頁，完整走通從程式碼提交、自動測試建置、映像檔上架到拉取執行的交付閉環。

GitHub Actions 綠燈、拉取 `latest` 映像檔，以及在 `8081` 啟動後看到的網頁：

![[docker-actions-green.png|GitHub Actions 的 Test and Push Docker Image 執行成功，耗時 1 分 5 秒]]

![[docker-pull-latest.png|docker pull ymc0/study-blog:latest 完成，docker images 列出映像檔]]

![[docker-run-latest-ps.png|以 8081 埠啟動拉取的映像檔，docker ps 顯示容器運行中]]

![[docker-page-8081.png|8081 埠開啟的部落格首頁，列出三篇文章]]

---

## 相關閱讀

- [[prometheus-monitoring-practice|Prometheus 監控實作：從指標收集到告警]]
- [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄（1-1～6-2）：從 Git 版控、CI/CD 到小組 PR 與衝突解決]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
