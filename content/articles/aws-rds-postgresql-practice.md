---
title: "Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本"
description: "在 AWS 雪梨區域（ap-southeast-2）完整跑完 Amazon RDS for PostgreSQL 18.7 共 8 大單元、13 個子單元實作：涵蓋 CloudFormation 建置、私有子網路與安全群組鏈、Secrets Manager、100 萬筆資料還原、IAM 免密碼登入、Database Insights 調校、鎖定排錯、PITR 災難還原、改名無縫切換、監控指標、唯讀複本與反序清場。"
date: 2026-12-31
updated: 2027-01-01
type: article
tags:
  - aws/rds
  - aws/architecture
  - database/postgresql
  - devops/monitoring
  - notes/workflow
draft: false
aliases:
  - "Amazon RDS 上雲實作"
  - "AWS RDS PostgreSQL 實作"
---

資料庫搬上雲端之後，真正棘手的往往不是按「建立資料庫」那一刻，而是接下來的日常問題：怎麼確保外人就算拿到端點網址也連不進來？密碼不寫死在程式裡該怎麼連線？線上突然變慢或卡死怎麼查？不小心誤刪整張表又怎麼救回來，而且救回來之後網站不用改連線設定？

這份紀錄整理在 **AWS 雪梨區域（`ap-southeast-2`）** 完整跑完 **8 大單元、13 個子單元** 的 Amazon RDS for PostgreSQL 18.7 實作過程（練習堆疊 `cxcxc-rds-lab`，全數完成並反序清理歸零）。

> **隱私與截圖說明**：文內不放任何 12 碼 AWS 帳號 ID、真實資源 ID、端點識別字串、私有 IP、練習密碼或外部回報連結，改以 `<rds-endpoint>`、`<app-sg-id>`、`<rds-resource-id>` 等通用佔位符表示；實作截圖也已裁切或遮蔽相關資訊。

---

## 一、整體架構與連線隔離

整套實驗環境由 CloudFormation（基礎設施即程式碼工具）一鍵建出專用網路 `cxcxc-rds-vpc` 與應用主機 `cxcxc-app-host`，再把託管式資料庫放進完全不對外開放的私有子網路群組（DB Subnet Group）：

```mermaid
flowchart LR
  Admin["維運者瀏覽器"] -->|"SSM Session Manager (免開 SSH 22)"| App["應用主機 cxcxc-app-host (t3.micro / AL2023)"]
  App -->|"來源：應用主機安全群組 → TCP 5432"| SG["資料庫安全群組 cxcxc-rds-sg"]
  SG --> Primary["RDS 主庫 cxcxc-reviews-db (PostgreSQL 18.7-R1)"]
  Primary -.->|"非同步複製 (約 0.2 秒)"| Replica["唯讀複本 cxcxc-reviews-db-replica"]
  App -.->|"讀取分流 (需自行指定端點)"| Replica
  App -->|"即時取密 / 簽發短效 Token"| Auth["Secrets Manager / IAM"]
  CloudShell["VPC 外部 CloudShell"] --x|"逾時 no response"| SG
```

### 關鍵資源設定
| 項目 | 設定內容 | 白話說明 |
|---|---|---|
| **前置環境（1-1）** | CloudFormation 堆疊 `cxcxc-rds-lab`（約 3 分半 `CREATE_COMPLETE`） | 自動建出 VPC、雙 AZ 私有子網路、應用主機 `cxcxc-app-host` 與 SSM 角色；登入後確認 `psql` 與 `pgbench` 皆為 PostgreSQL `18.7` |
| **安全群組鏈（1-2）** | `cxcxc-rds-sg` 僅允許來源 `<app-sg-id>` 存取 `TCP 5432` | 採用 **安全群組鏈（SG Chaining）**，不寫死 IP，只認應用主機的安全群組身分 |
| **子網路群組（1-2）** | `cxcxc-rds-subnets` 涵蓋 `private1`（2a）與 `private2`（2b） | 強制資料庫落在沒有公網出口的私有子網路，且橫跨兩個可用區域（AZ） |
| **資料庫規格（1-2）** | `cxcxc-reviews-db`、PostgreSQL `18.7-R1`、`db.t4g.micro`、gp3 `20 GiB` | 關閉「公開存取」、**取消勾選「啟用儲存自動擴展」** 避免壓測撐爆費用，初始庫 `reviews`，自動備份保留 `1` 天（供後續 PITR 使用） |

CloudFormation 堆疊 `cxcxc-rds-lab` 建立完成，以及它的輸出：

![[rds-lab-stack-complete.png|cxcxc-rds-lab 堆疊狀態為 CREATE_COMPLETE]]

![[rds-lab-stack-outputs.png|cxcxc-rds-lab 輸出分頁，列出主機、角色、安全群組、私有子網路與 VPC]]

建立 `cxcxc-rds-sg` 與子網路群組時的填寫畫面：

![[rds-security-group-form.png|建立 cxcxc-rds-sg，傳入規則只允許應用主機安全群組連線 PostgreSQL]]

![[rds-subnet-group-form.png|建立子網路群組，選取兩個可用區域的 private1 與 private2 子網路]]

---

## 二、網路隔離驗證、Secrets Manager 與百萬筆還原（單元 1～2）

### 1. 內網可通、外網被擋雙向實測（1-2）
- **從 `cxcxc-app-host`（內網）**：透過免開 SSH 埠的 **SSM Session Manager** 連入主機，對 `<rds-endpoint>` 執行 `getent hosts` 解析出 VPC 私有內網 IP，執行 `pg_isready` 回傳 `accepting connections`。
- **從 AWS CloudShell（外網）**：在 VPC 外部執行 `pg_isready -h <rds-endpoint> -p 5432 -t 10`，10 秒逾時回傳 **`no response`**。就算有人取得完整資料庫端點網址，只要不在 VPC 內部且沒有掛對應安全群組，一樣完全連不到。

### 2. Secrets Manager 託管與零明文連線腳本（2-1）
建立資料庫時勾選由 **AWS Secrets Manager**（雲端密碼保險箱）託管主憑證，並確認已啟用 **每 7 天自動輪換**，全程不手動點開擷取明文密碼。

在應用主機建立 `~/db.sh`（僅 `497 bytes`），檔案裡只放主憑證 ARN 位置並用單引號包住（避免特殊符號觸發 shell 展開），載入時再由 EC2 IAM Role 即時向 Secrets Manager 取回密碼並強制 `PGSSLMODE=require`（TLS 加密連線）：

- 執行 `source ~/db.sh` 後以 `psql` 查詢 `current_user` 與 `version()`，回傳 `postgres` 與 `PostgreSQL 18.7`，終端機全程不出現明文密碼。

### 3. 100 萬筆評論還原上雲（2-2）
取得課程專案備份檔 `reviews.dump`（下載大小 `12.58 MiB`）後，執行還原並更新查詢統計：

```bash
time pg_restore --no-privileges -d reviews cxcxc-rds-lab/backup/reviews.dump
psql -c "ANALYZE reviews;" -c "SELECT count(*), max(id) FROM reviews;"
```

- 加上 **`--no-privileges`**（略過原環境帳號權限）避免跨環境還原報錯，耗時 **`8.252 秒`** 零錯誤完成。
- `count(*)` 與 `max(id)` 皆精準核對為 **`1,000,000`**，資料表總容量為 **`211 MB`**。

同一個端點，從內網主機與外部 CloudShell 連線的結果：

![[rds-inside-accepting.png|在應用主機執行 pg_isready，回傳 accepting connections]]

![[rds-outside-no-response.png|在 CloudShell 執行 pg_isready，回傳 no response]]

Secrets Manager 的輪換排程：

![[rds-secret-rotation.png|Secrets Manager 輪換狀態已啟用，排程為 7 天]]

還原後核對筆數與資料表大小：

![[rds-restore-million-rows.png|pg_restore 耗時 8.252 秒，查詢筆數為 1000000 筆，資料表大小 211 MB]]

---

## 三、最小權限與 IAM 資料庫免密碼驗證（單元 3）

### 1. 應用專用帳號只給必要權限（3-1）
應用程式不該直接拿最高權限 `postgres` 帳號跑業務。透過 `CREATE ROLE cxcxc_app LOGIN;` 與 `\password cxcxc_app` 互動式設定密碼（避免密碼殘留在指令歷史），進行授權前後實測：

| 測試階段 | 執行操作 | 實測結果 |
|---|---|---|
| **授權前** | `INSERT INTO reviews ...` | 遭擋：`ERROR: permission denied for table reviews` |
| **僅授 `SELECT, INSERT, UPDATE` 後** | `INSERT INTO reviews ...` | 成功新增 `id = 1000001`（狀態 `待審核`） |
| **授權後** | `DROP TABLE reviews;` | 遭擋：`ERROR: must be owner of table reviews` |

### 2. IAM 短效憑證免密碼登入與記憶體代價（3-2）
進階做法是連靜態密碼都不存：在 RDS 修改設定啟用 **「密碼和 IAM 資料庫身份驗證」**（選擇「立即套用」，約 1～2 分鐘生效免重啟），並完成三步設定：
1. 在資料庫建立 `cxcxc_app_iam`（繼承 `cxcxc_app` 最小權限並授予 `rds_iam` 標記）。
2. 在應用主機的 IAM Role 加上內嵌政策 **`ConnectReviewsDb`**，只允許對指定 `<rds-resource-id>` 與 `cxcxc_app_iam` 執行 `rds-db:connect`。
3. 以 `aws rds generate-db-auth-token` 產生 **15 分鐘有效** 的短效憑證登入，同樣成功查回 `1,000,001` 筆資料且 `DROP TABLE` 照樣被擋。

這一步也意外量出一個很真實的資源代價——在小型機型 **`db.t4g.micro`** 上開啟 IAM 驗證後：

| 監控指標 | 開啟前基準 | 開啟後實測 | 實務觀察 |
|---|---|---|---|
| **`FreeableMemory`**（可用記憶體） | 約 `135.1 MB` | 約 `108 MB` | 可用記憶體明顯縮水 |
| **`SwapUsage`**（交換空間） | 約 `1.475 MB` | 飆升至 **`272.5 MB`** | 記憶體吃緊改用磁碟交換；正式環境啟用前應評估升級機型 |

`cxcxc_app` 可以新增資料，但刪表被擋下：

![[rds-drop-denied.png|INSERT 成功，DROP TABLE 回傳 must be owner of table reviews]]

IAM 內嵌政策只允許 `rds-db:connect`：

![[rds-iam-policy.png|IAM 政策編輯器內容，Action 為 rds-db:connect]]

啟用 IAM 驗證前後的可用記憶體，以及之後的交換空間：

![[rds-memory-before.png|啟用前 FreeableMemory 曲線，最低約 135.1 MB]]

![[rds-memory-after.png|啟用後 FreeableMemory 曲線，最低約 108 MB]]

![[rds-swap-after.png|SwapUsage 曲線從約 1.475 MB 上升到 272.5 MB]]

---

## 四、效能調校、無鎖建索引與鎖定等待排錯（單元 4）

### 1. Database Insights 定位慢查詢＋複合索引加速（4-1）
先用 `pgbench`（10 條連線、持續 120 秒）跑查最新 20 則評論的基準壓測。在 **Database Insights**（標準模式免費保留 7 天）裡可以看到平均作用中工作階段（AAS）衝破 max vCPU（2），主要瓶頸集中在 CPU 與 **`IO:DataFileRead`**（大量讀磁碟），熱門 SQL 第一名精準指向查最新 20 則評論的查詢。

確認目標後，加上 **`CONCURRENTLY`** 建立複合索引避免鎖住線上寫入（耗時 **`21.783 秒`**），再執行 `ANALYZE reviews` 更新統計，用同樣條件重跑 120 秒壓測：

| 指標 | 加索引前 | 加索引後 | 改善幅度 |
|---|---|---|---|
| **平均等待（`latency average`）** | `13,005.931 ms`（約 13 秒） | **`1.355 ms`** | **快約 9,598 倍** |
| **每秒處理量（`tps`）** | `0.77` 次/秒 | **`7,380.76` 次/秒** | **提升約 9,599 倍** |
| **120 秒總交易數** | `104` 筆 | **`866,833` 筆** | **增加 8,334 倍** |

沒花一毛錢升級機型，光靠找到瓶頸並補上對的索引，效能就差了將近一萬倍。

### 2. 交易未提交卡死：揪出源頭連線精準解鎖（4-2）
模擬常見事故：終端機 A 開啟 `BEGIN;` 更新 `id = 1` 卻故意不 `COMMIT`（進入 **`idle in transaction`** 閒置交易狀態），終端機 B 以 `cxcxc_app` 更新同一筆立刻陷入卡死等待。

- **看監控**：Database Insights 的 5 分鐘圖表馬上浮現 **`Lock:transactionid`**（AAS = 1），指出有連線卡在交易鎖，但不會直接告訴你是哪一條。
- **查系統視圖**：在終端機 C 查詢 `pg_stat_activity` 搭配 `pg_blocking_pids()`，直接列出等待者與阻擋源頭的配對。
- **精準處置**：執行 `pg_terminate_backend(<blocking-pid>)` 中斷那條沒結束的源頭連線（回傳 `t`），終端機 B **立刻解鎖完成 `UPDATE 1`**，不需要粗暴重啟整座資料庫，終端機 A 未提交的變更也自動回滾。

Database Insights 的熱門 SQL，排第一的就是查最新 20 則評論的查詢：

![[rds-top-sql.png|熱門 SQL 清單，第一名是依課程與狀態查詢 reviews 的 SELECT]]

加索引前後的 `pgbench` 結果：

![[rds-pgbench-before-after.png|加索引前平均延遲 13005.931 ms，加索引後降為 1.355 ms]]

交易卡住時的 `Lock:transactionid`，以及中斷源頭連線後完成的更新：

![[rds-lock-transactionid.png|資料庫負載圖持續出現 Lock:transactionid 等待]]

![[rds-update-unblocked.png|解鎖後 UPDATE 完成，更新 1 筆]]

---

## 五、時間點還原（PITR）與改名無縫切換（單元 5）

### 1. 模擬誤刪整張表，救回災難前那一刻（5-1）
為了驗證備份不是「有設就好」，刻意走完一次災難劇本：
1. 新增 3 筆評論，總筆數來到 **`1,000,004`**（記錄 UTC 完成時間）。
2. 等待約 3 分鐘後執行 `DROP TABLE reviews;`，模擬人員手滑誤刪。
3. 在 RDS 執行 **「還原至時間點（PITR）」**，將台灣時間（UTC+8）對準「新增後、誤刪前」的那個時間點，另建 **`cxcxc-reviews-db-restored`**（核對相同 VPC、私有子網路群組、公開存取「否」與 `cxcxc-rds-sg`）。
4. 驗收查詢確認 `count(*)` 完整回到 **`1,000,004`**，剛剛新增的 3 筆評論一筆不漏。

### 2. 還原庫的 3 個隱藏差異與無縫切換（5-2）
還原出來的新庫並不會自動和舊庫 100% 一樣，盤點組態後發現 3 項關鍵差異：

| 設定項目 | 原主庫 | 還原新庫 | 切換前必須處理的事 |
|---|---|---|---|
| **資源 ID** | 舊 `<rds-resource-id>` | **全新資源 ID** | 必須同步更新 IAM 政策 `ConnectReviewsDb` |
| **主密碼管理** | Secrets Manager 代管 | **不再由 Secrets Manager 代管** | 先設新主密碼並改寫 `~/db.sh` |
| **儲存自動擴展** | 已停用 | **預設重新啟用（上限 `1000 GiB`）** | 改名切換時務必取消勾選避免爆帳單 |

為了讓網站 **不必改寫資料庫連線端點**，採用「識別符互換」流程：
1. 替還原庫設新主密碼並更新 `~/db.sh`（`PGHOST` 維持原端點）。
2. 把舊庫改名為 **`cxcxc-reviews-db-old`** 讓出原名。
3. 把還原庫改名為 **`cxcxc-reviews-db`** 並關閉儲存自動擴展。
4. 驗證原端點：主密碼直接連上新庫查得 `1,000,004` 筆；此時 **IAM 免密碼登入故意出現 `PAM authentication failed`**——因為 `ConnectReviewsDb` 還指著舊資源 ID。
5. 更新 `ConnectReviewsDb` 裡的資源 ID 為新值，重測後免密碼登入恢復正常，最後刪除 `-old` 舊庫停止雙倍計費。

選擇還原時間點，以及還原後新庫的組態：

![[rds-pitr-time.png|還原至時間點畫面，自訂時間為 2026/12/30 17:00:30（UTC+8）]]

![[rds-restored-config.png|cxcxc-reviews-db-restored 組態頁，儲存自動擴展已啟用，上限 1000 GiB]]

IAM 政策還指著舊資源 ID 時登入失敗，更新後恢復正常：

![[rds-iam-denied.png|主密碼可查得 1000004 筆，IAM 登入回傳 PAM authentication failed]]

![[rds-iam-restored.png|更新政策後以 cxcxc_app_iam 登入，查得 1000004 筆]]

---

## 六、監控指標判讀與唯讀複本讀寫分離（單元 6～7）

### 1. 三種常見事故，分別會衝高哪個指標？（6-1）
RDS 預設監控解析度為 5 分鐘，很容易把短暫尖峰抹平；實作中先改成 **`1 分鐘` 解析度、檢視範圍 `1h`** 記錄平時基準（CPU `4.8%～6.5%`、連線 `0`、WriteIOPS `0.2～9.9`、剩餘空間 `18 GB`），再依序製造三種故障情境：

| 模擬情境 | 實測關鍵指標變化 | 維運判讀重點 |
|---|---|---|
| **熱門開賣**（10 連線持續查 4 分鐘） | `CPUUtilization` 飆至 **`95.21%`** | 排查熱門 SQL 與索引，再評估是否擴容 |
| **忘關連線**（50 條閒置連線） | `DatabaseConnections` 衝至 **`50`**，但 CPU 僅 `5%～8%` | **只看 CPU 會誤判沒事**；`db.t4g.micro` 連線上限為 `78` |
| **大量匯出**（寫入 1,500 萬筆暫存大表） | `WriteIOPS` 達 **`682.18/s`**、`WriteThroughput` **`55.02 MB/s`**，剩餘空間急降至 **`14.09 GB`** | 空間歸零資料庫會無法寫入，須提早告警 |
| **刪除大表後**（`DROP` 掉 `2,830 MB` 暫存表） | 剩餘空間僅回升至約 **`17.1 GB`** | 寫入過程留下的 **交易日誌（WAL）** 仍暫佔空間，不能等快滿才清 |

### 2. 唯讀複本驗證讀寫分離（7-1）
在主庫底下建立 **唯讀複本 `cxcxc-reviews-db-replica`**（維持 `db.t4g.micro`，取消 Enhanced Monitoring），驗證三個關鍵行為：
- **只能讀不能寫**：對複本執行 `SELECT count(*)` 正常回傳 `1,000,004`；執行 `INSERT` 立即遭拒（`cannot execute INSERT in a read-only transaction`），確保寫入統一收口到主庫。
- **非同步複製延遲**：在主庫新增一筆資料後立即去複本查 `now() - created_at`，實測僅 **`0.208 秒`** 即可讀到；但在空閒無新寫入時，`ReplicaLag` 指標呈現鋸齒狀起伏屬正常現象（有新寫入即回落）。
- **讀流量分流壓測**：將 `pgbench`（10 連線 30 秒）指向複本端點，複本獨立處理 **`208,931` 筆查詢（`7,047.93 tps`、平均延遲 `1.419 ms`、零失敗）**。重點提醒：**RDS 不會自動幫忙做讀寫分流**，應用程式必須自己把查詢導向複本端點、寫入導向主庫端點。

熱門開賣情境的 CPU 尖峰（拍攝當下為 `94.92%`）：

![[rds-cpu-spike.png|CPUUtilization 曲線從約 5% 衝到 94.92%]]

忘關連線時連線數衝到 `50`，CPU 已經回落；圖中也看得到前一個情境 `95.21%` 的尖峰：

![[rds-connections-vs-cpu.png|CPUUtilization 與 DatabaseConnections 並列，連線數衝到 50 時 CPU 仍低]]

大量匯出時的寫入量：

![[rds-write-spike.png|WriteThroughput 達 55.02M、WriteIOPS 達 682.18 的尖峰]]

唯讀複本的 `ReplicaLag`：

![[rds-replica-lag.png|ReplicaLag 曲線在建立初期衝高，之後呈鋸齒狀起伏]]

---

## 七、反序清理與費用歸零（單元 8）

練習完畢照相依順序從外而內收尾，確保所有計費項目歸零且不誤刪其他練習的堆疊：
1. 刪除唯讀複本 `cxcxc-reviews-db-replica`。
2. 刪除主庫 `cxcxc-reviews-db`（保留最終手動快照 `cxcxc-reviews-db-snapshot`，取消自動備份）。
3. 移除手動新增的 IAM 內嵌政策 `ConnectReviewsDb`、RDS 子網路群組 `cxcxc-rds-subnets` 與安全群組 `cxcxc-rds-sg`。
4. 刪除 CloudFormation 堆疊 `cxcxc-rds-lab`（保留 [[aws-cloudformation-iac-practice|CloudFormation 單元一]] 建立的 `course-site-stack` 不動）。
5. 刪除練習用最終手動快照與 S3 暫存範本物件（`7.2 KB`）。
6. 核對歸零：**RDS 資料庫 `0` 座、手動快照 `0` 份**。

---

## 相關閱讀

- [[postgresql-operations-practice|PostgreSQL 資料庫維運實作：容器持久化、最小權限、複合索引與無鎖建置]]
- [[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC]]
- [[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]]
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
