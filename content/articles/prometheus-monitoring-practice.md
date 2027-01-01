---
title: "Prometheus 監控實作：從指標收集到告警"
description: "以 Nginx、nginx-prometheus-exporter 與 Prometheus 串起完整監控鏈路：設定內部狀態頁、5 秒定時抓取、PromQL 速率查詢、內建圖表觀察，以及斷線與流量暴增兩條告警規則的實測紀錄。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - devops/prometheus
  - devops/monitoring
  - devops/docker
  - notes/workflow
draft: false
aliases:
  - "Prometheus 監控實作：從指標收集到告警"
  - "Prometheus 監控實作"
---

網站容器顯示 `Up`，不代表訪客真的看得到頁面，更看不出當下有多少流量湧進來。

這份筆記記錄透過 GitHub Codespaces（練習倉庫 [MaoChen-Yang/cxcxc-monitoring-lab](https://github.com/MaoChen-Yang/cxcxc-monitoring-lab)）搭配 Docker Compose，從零把 **Nginx → Exporter → Prometheus → 告警規則** 整條監控鏈路串起來的 29 個實作步驟，以及操作時遇到的插曲與如實收尾狀況。

> **截圖說明**：文中截圖為實測畫面，帳號與環境資訊已裁切或遮蔽。

---

## 一、摸清練習網站與內部網路（動作 01～04）

動手加監控之前，必須弄清楚目標服務跑在哪條網路、開了哪個埠、設定檔怎麼進容器。檢視 `compose.yaml` 可以看到幾個關鍵設計：

- **專案名稱 `name: cxcxc`**：同份編排檔裡的服務都會接在同一條內部網路 `cxcxc_default`，彼此可以直接用服務名稱溝通。
- **鎖定基底版本**：使用 `nginx:1.30.9-alpine`，並把主機 `8080` 對應到容器 `80`。
- **設定檔唯讀掛載（`:ro`）**：`web/default.conf` 與 `web/html` 留在主機上掛進容器，修改 Nginx 設定時不用重新打包映像檔。

執行 `docker compose up -d` 啟動 `cxcxc-web`，再補上 `docker compose ps` 確認狀態為 `Up`、連接埠映射為 `8080->80/tcp`，最後透過瀏覽器實際打開 `8080` 確認頁面正常顯示。

啟動 `cxcxc-web` 並確認狀態，再打開 `8080` 網頁：

![[prometheus-compose-up-ps.png|docker compose up -d 後以 docker compose ps 確認 cxcxc-web 狀態為 Up]]

![[prometheus-web-8080.png|8080 埠開啟的 cxcxc-web 網頁]]

---

## 二、Nginx 內部狀態頁與 Exporter 翻譯（動作 05～10）

Prometheus 看不懂 Nginx 原生的純文字統計，中間需要一個「指標翻譯官」——**Exporter（資料匯出器）**。

### 1. 只開給內部看的狀態頁（`stub_status`）
在 `web/default.conf` 補上一個獨立監聽 `8081` 埠的區塊，啟用 Nginx 內建的 `stub_status` 模組，避免把系統統計暴露在公開的 `8080` 入口：

```nginx
server {
    listen 8081;
    location /stub_status {
        stub_status;
    }
}
```

在 `compose.yaml` 補上 `8081:8081` 後重新套用，打開 `8081/stub_status` 會看到 4 行原始數據（實測為 `Active connections: 2`，累計接受／處理／請求數 `7 7 7`）。

### 2. 加掛 `cxcxc-exporter`（無痛不中斷網站）
在 `compose.yaml` 新增 `cxcxc-exporter` 服務（映像檔 `nginx/nginx-prometheus-exporter:1.5.1`），指定 `SCRAPE_URI: http://cxcxc-web:8081/stub_status` 並開出 `9113` 埠。

執行 `docker compose up -d` 時，可以觀察到 Docker Compose 宣告式差異更新的好處：只拉取並啟動了新加入的 `cxcxc-exporter`，原本在跑的 `cxcxc-web` 維持 `Running (0.0s)`，網站服務完全沒有被重啟。

打開 `9113/metrics` 就能看到翻譯後的標準 Prometheus 格式，重點觀察兩個不同型別的指標：
- **`nginx_up`**（**Gauge 儀表型**，可上可下的即時狀態）：`1` 代表正常抓到，`0` 代表網站異常或無法連線。
- **`nginx_http_requests_total`**（**Counter 計數器型**，只增不減的累計值）：實測一開始為 `9`，切回 `8080` 重新整理幾次後再看 `9113/metrics`，數字上升到 `16`，`nginx_up` 維持 `1`。

`8081/stub_status` 的原始輸出：

![[prometheus-stub-status.png|stub_status 顯示目前連線數與累計請求數]]

`9113/metrics` 重新整理前後，`nginx_http_requests_total` 從 `9` 變成 `16`：

![[prometheus-metrics-before.png|nginx_http_requests_total 為 9，nginx_up 為 1。]]

![[prometheus-metrics-after.png|nginx_http_requests_total 上升到 16，nginx_up 維持 1。]]

---

## 三、讓 Prometheus 每 5 秒自動抓取（動作 11～14）

人工一直重整 `/metrics` 沒有意義，接下來交給 **Prometheus（時間序列監控系統，相當於自動抄表員）** 定時去拉資料（**Scrape，抓取**）。

在 `prometheus/prometheus.yml` 寫清楚抓取頻率與目標：

```yaml
global:
  scrape_interval: 5s
  evaluation_interval: 5s

scrape_configs:
  - job_name: cxcxc-web
    static_configs:
      - targets: ["cxcxc-exporter:9113"]
```

- `scrape_interval: 5s`：每 5 秒向 exporter 拉一次最新指標。
- `evaluation_interval: 5s`：每 5 秒檢查一次告警規則。
- `targets: ["cxcxc-exporter:9113"]`：走 `cxcxc_default` 內部網路，直接用服務名稱連線。

接著在根目錄 `compose.yaml` 加入 `cxcxc-prometheus`（`prom/prometheus:v3.5.0`，開 `9090:9090`），並把整個 `./prometheus` 目錄唯讀掛載到 `/etc/prometheus:ro`，這樣後面新增告警規則檔時不必再動 `compose.yaml`。

> **實作小插曲**：這一步編輯設定時一度誤開了 `solution/compose.yaml`，檢查路徑後隨即切回根目錄的 `compose.yaml` 完成設定，避免改錯檔案卻以為沒生效。

跑起三個服務後，打開 `9090` 進入 Prometheus 網頁的 **Status → Target health**，確認 `cxcxc-web` 顯示 **`1 / 1 up`**、State 為 **`UP`**（最近一次抓取耗時約 `1ms`）。

![[prometheus-target-health.png|Prometheus Target health 頁面顯示 cxcxc-web 1 / 1 up，State 為 UP]]

---

## 四、PromQL 查詢與內建圖表觀察（動作 15～19）

資料進來後，就能用 **PromQL（Prometheus 查詢語法）** 在 `Query` 頁面的 **Table（當下數值）** 與 **Graph（內建時間折線圖儀表介面）** 之間切換觀察：

1. **查網站存活**：輸入 `nginx_up`，回傳 `1`。
2. **查累計請求**：輸入 `nginx_http_requests_total`，回傳持續累加的整數（實測當下已累積到 `184`）。這種 Counter 像汽車總里程表，只會一直往上加，看不出此刻究竟忙不忙。
3. **換算每秒請求數（RPS）**：加上 1 分鐘範圍視窗 `[1m]` 與速率函式 `rate()`，寫成：
   ```promql
   rate(nginx_http_requests_total[1m])
   ```
   這一步把「總里程表」換成了「時速表」。

### 為什麼沒人逛站時，基準線是 `0.20` 而不是 `0`？
剛切到 `Table` 與 `Graph` 時，會看到一條平貼在 **`0.20`**（實測 `0.19999999999999998`）的基準線。原因其實很單純：Prometheus 每 5 秒透過 exporter 敲一次 Nginx 的 `/stub_status`（`1 ÷ 5 秒 = 0.2 次/秒`），這是正常的監控背景底噪。

把 `Graph` 的時間區間切到 `15m`，切去 `8080` 連續重新整理約 15～20 次再回來執行查詢，折線立刻從 `0.20` 往上跳到約 **`0.56`**，停手約 1 分鐘後又自然落回 `0.20`。

![[prometheus-rate-graph.png|rate 查詢的折線圖從 0.20 跳升到約 0.56 後回落]]

---

## 五、寫告警規則與兩輪故障演練（動作 20～29）

盯著圖表看還是太費神，把條件寫進 **Alerting Rules（告警規則）** 讓 Prometheus 每 5 秒自動巡檢，才算完成告警閉環。

### 1. 網站斷線告警：`CxcxcWebDown`（動作 20～24）
在 `prometheus/alert-rules.yml` 建立第一條規則：

```yaml
groups:
  - name: cxcxc-web
    rules:
      - alert: CxcxcWebDown
        expr: nginx_up == 0
        for: 30s
        labels:
          severity: critical
        annotations:
          summary: "cxcxc-web 網站無法連線"
          description: "nginx_up 連續 30 秒為 0，請立即檢查 cxcxc-web 容器狀態。"
```

這裡的 `for: 30s` 是防誤報緩衝：條件剛成立時只會先變黃燈 **`PENDING`** 開始倒數，連續滿 30 秒沒恢復才轉紅燈 **`FIRING`**；一旦服務救回來，下一次巡檢（5 秒內）就會自動退回綠燈 **`INACTIVE`**。

在 `prometheus.yml` 加上 `rule_files: ["alert-rules.yml"]` 並重啟 `cxcxc-prometheus` 後，實測整個狀態切換：
- 載入確認：`Alerts` 頁面顯示 `INACTIVE (1)`。
- 模擬故障：執行 `docker compose stop cxcxc-web`，約 10 秒進入 **`PENDING`**（`Active Since: 7.849s`、`Value: 0`），超過 30 秒正式升級 **`FIRING`**（`Active Since: 36.003s`）。
- 恢復驗證：執行 `docker compose start cxcxc-web`，約 5～10 秒後重整 `Alerts`，告警自動回到 **`INACTIVE (1)`**。

### 2. 流量暴增告警：`CxcxcTrafficSpike`（動作 25～29）
接著在同份規則檔追加第二條門檻告警，只要每秒請求數連續 30 秒大於 `5` 就觸發 `warning`：

```yaml
      - alert: CxcxcTrafficSpike
        expr: rate(nginx_http_requests_total[1m]) > 5
        for: 30s
        labels:
          severity: warning
        annotations:
          summary: "cxcxc-web 流量異常暴增"
          description: "每秒請求數連續 30 秒超過 5 次，請檢查是否有突發流量或異常請求。"
```

用迴圈製造高流量實測：

```bash
while true; do curl -s -o /dev/null localhost:8080; done
```

- `Graph` 曲線衝破百，最高達 **`109.09 RPS`**。
- `Alerts` 顯示 **`FIRING (1) / INACTIVE (1)`**：`CxcxcTrafficSpike` 亮紅燈（`Active Since: 43.382s`、`Value: 80.73`），而 `CxcxcWebDown` 依然維持綠燈 `INACTIVE`——兩條規則各自獨立判斷，一眼就能區分是「網站掛掉」還是「活著但被爆量打到」。

### 動作 28 的如實紀錄與收尾
停止 `curl` 壓測迴圈後，在 `Graph` 尾端已經看到 RPS 曲線開始往下回落。

不過當時**沒有再等滿 1 分鐘讓 `CxcxcTrafficSpike` 自動解除回到 `INACTIVE`，就直接執行 `docker compose down` 關閉並清除三個容器與 `cxcxc_default` 網路**。因此這條規則的自動解除畫面並未實際截圖驗證，這裡如實記錄，不補造未完成的結果。

`CxcxcWebDown` 依序經過 `PENDING`、`FIRING`，服務恢復後回到 `INACTIVE`：

![[prometheus-webdown-pending.png|CxcxcWebDown 告警狀態為 PENDING]]

![[prometheus-webdown-firing.png|CxcxcWebDown 告警狀態轉為 FIRING]]

![[prometheus-webdown-inactive.png|CxcxcWebDown 告警狀態回到 INACTIVE]]

`CxcxcTrafficSpike` 亮起 `FIRING`，以及流量衝到約 `109 RPS` 的曲線：

![[prometheus-spike-firing.png|CxcxcTrafficSpike 告警狀態為 FIRING，數值約 80.7。]]

![[prometheus-spike-graph.png|rate 曲線最高約 109，尾端開始回落]]

---

## 六、這趟實作帶走的核心觀念

- **職責切分清楚**：應用程式（Nginx）只管吐出輕量狀態頁，格式轉換交給 Exporter，抓取與告警交給 Prometheus，彼此靠 Docker Compose 內網溝通，替換或擴充都不會互相干擾。
- **看對指標型別**：即時狀態看 Gauge（`nginx_up`），累計量（Counter）一定要配 `rate(...[視窗])` 才能看出當下負載，也要理解固定抓取間隔帶來的背景底噪。
- **告警要能防抖動也要能區分症狀**：`for: 30s` 擋掉瞬間抖動，把「存活」跟「爆量」拆成獨立規則，半夜看到告警就能立刻判斷排查方向。

---

## 相關閱讀

- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]
- [[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
