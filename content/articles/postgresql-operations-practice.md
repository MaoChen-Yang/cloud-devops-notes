---
title: "PostgreSQL 資料庫維運實作：容器持久化、最小權限、複合索引與無鎖建置"
description: "於 GitHub Codespaces 以 Docker Compose 啟動 PostgreSQL 18.7 與 pgAdmin 4，完成單元 1～4（動作 01～29）實作：涵蓋 .env 機密排除、具名資料卷持久化、交易回滾、最小權限阻擋刪表、百萬筆資料壓測調校（快約 1,610 倍）與 CONCURRENTLY 無停機建索引。"
date: 2026-12-31
updated: 2027-01-01
type: article
tags:
  - database/postgresql
  - devops/docker
  - notes/workflow
draft: false
aliases:
  - "PostgreSQL 資料庫維運實作"
  - "PostgreSQL 維運筆記"
---

資料庫在容器環境裡跑起來不難，但維運上真正關鍵的是幾個基本功：容器刪掉重開資料還在不在？密碼有沒有不小心進了 Git？網站帳號被濫用能不能擋住刪表？資料量長到 100 萬筆時查詢變慢，怎麼用數據證明索引真的有效、又怎麼在不中斷寫入的情況下把索引建起來？

這篇整理在 GitHub Codespaces（練習環境 `cxcxc-postgres-lab`，資料庫 `postgres:18.7`）完成的 **單元一至單元四（動作 01～29）** 實作紀錄。

> **進度與隱私說明**：本篇僅記錄目前已完成之單元一至單元四（動作 01～29）；後續單元五至單元七（動作 30～52）尚未完成，不預先推測或補造結果。文中範例密碼皆以 `<practice-password>` 取代，截圖為實測畫面，帳號與環境資訊已裁切或遮蔽。

---

## 一、容器啟動、機密隔離與連線交付（動作 01～08）

### 1. 固定版本、`.env` 隔離與健康檢查（1-1，動作 01～04）
以範本專案建立獨立練習倉庫並開啟 Codespaces，建立 `.env` 存放練習密碼：

```txt
POSTGRES_PASSWORD=<practice-password>
```

確認 `.gitignore` 已排除 `.env`，執行 `git status --short` 呈現**零輸出**，代表密碼不會誤進版控。接著套用 `compose.yaml`，重點設計有三項：
- **鎖定映像檔版本**：固定 `postgres:18.7`，避免未來重開拉到不同主版本。
- **具名資料卷（Named Volume）**：掛載 `db-data`，把資料保存在容器外部。
- **健康檢查（Healthcheck）**：搭配 `pg_isready` 檢查資料庫就緒狀態。

執行 `docker compose up -d` 與 `docker compose ps`，確認 `cxcxc-db` 狀態達 **`Up (healthy)`**。

### 2. 加上 pgAdmin 與跨容器 DNS 連線（2-1，動作 05～08）
在根目錄 `compose.yaml` 加入 `cxcxc-pgadmin`（主機埠 `8080` 設為 `Private` 保護），過程中曾誤改到 `solution/compose.yaml`，隨即用 `git checkout -- solution/compose.yaml` 乾淨還原並改回正確位置。

連上 pgAdmin 後，跨容器連線有一個常見新手地雷——**主機名稱（Host）要填 Compose 服務名稱 `cxcxc-db`，不能填 `localhost`**（`localhost` 會指向 pgAdmin 自己而失敗）。

執行第一個驗證查詢 `SELECT current_database(), current_user, version();`，回傳 `reviews`｜`postgres`｜`PostgreSQL 18.7`。

整理可交付團隊的連線資訊表：

| 連線項目 | 交付內容 |
|---|---|
| 主機（Host） | `cxcxc-db`（容器網路服務名稱，非 `localhost`） |
| 埠號（Port） | `5432` |
| 資料庫（Database） | `reviews` |
| 帳號（User） | 初期 `postgres`（後續切換為最小權限 `cxcxc_app`） |
| 密碼（Password） | 透過安全管道另行交付，不寫進公開文件 |

`docker compose ps` 顯示 `healthy`，pgAdmin 連上 `cxcxc-db` 後查詢版本：

![[postgres-compose-ps-healthy.png|docker compose ps 顯示 cxcxc-db 狀態為 healthy]]

![[postgres-pgadmin-connected.png|pgAdmin 連上 cxcxc-db 後的儀表板]]

![[postgres-select-version.png|查詢結果顯示資料庫 reviews、使用者 postgres 與 PostgreSQL 18.7。]]

---

## 二、資料持久化、交易反悔與最小權限（動作 09～18）

### 1. 建表約束、交易 `ROLLBACK` 與重建容器驗證（3-1，動作 09～14）
建立評論表 `reviews`，用約束條件（Constraints）把資料規則交給資料庫層把關（`GENERATED ALWAYS AS IDENTITY` 自動編號、`NOT NULL`、`DEFAULT`、`CHECK` 限制狀態只能是 `待審核`、`公開`、`隱藏`），新增 3 筆評論並以 `UPDATE ... WHERE id = 2 RETURNING ...` 精準更新單筆狀態。

接著演練兩個最讓人安心的機制：
- **交易反悔**：執行 `BEGIN;` 與 `DELETE FROM reviews;`（查詢當下暫為 `0` 筆），再下 `ROLLBACK;` 立刻救回全部 `3` 筆。
- **容器重建持久化**：直接執行 `docker compose rm -sf cxcxc-db` 砍掉資料庫容器再 `docker compose up -d` 重建，重新查詢確認 **`3` 筆評論與審核狀態完整保留**（因為資料放在 `db-data` 具名資料卷，而不是容器內層）。

### 2. 應用帳號最小權限實測（3-2，動作 15～18）
建立應用程式專用角色 `cxcxc_app`，只授予必要權限：

```sql
CREATE ROLE cxcxc_app LOGIN PASSWORD '<practice-password>';
GRANT SELECT, INSERT, UPDATE ON reviews TO cxcxc_app;
```

實測結果：
- 以 `cxcxc_app` 成功新增第 `4` 筆評論（`INSERT 0 1`）。
- 嘗試執行 `DROP TABLE reviews;` 立刻遭到阻擋，回傳 **`must be owner of table reviews`（SQL state: `42501`）**。

交易中刪除後剩 `0` 筆，`ROLLBACK` 之後回到 `3` 筆：

![[postgres-begin-delete-zero.png|BEGIN 後執行 DELETE，查詢筆數為 0 筆]]

![[postgres-rollback-three.png|執行 ROLLBACK 後查詢筆數回到 3 筆]]

刪掉容器重建後資料仍是 `3` 筆：

![[postgres-recreate-persist.png|移除並重建 cxcxc-db 容器後，查詢筆數仍為 3 筆]]

以 `cxcxc_app` 執行刪表時被擋下：

![[postgres-drop-blocked.png|DROP TABLE 被拒絕，顯示 must be owner of table reviews 與 SQL state 42501。]]

---

## 三、百萬筆資料壓測與索引調校（動作 19～24）

匯入 `1,000,000` 筆測試評論（耗時 `18.2s`），並執行 `ANALYZE`（`1.7s`）讓查詢規劃器掌握最新資料分布。

針對「依課程查最新 20 則公開評論」的查詢，比較建立複合索引 `reviews_course_created_idx ON reviews (course, created_at)`（建置耗時 `2.381s`）前後的表現（`pgbench` 10 連線、10 秒）：

| 測試項目 | 加索引前 | 加索引後 | 變化說明 |
|---|---|---|---|
| **單次 `EXPLAIN ANALYZE`** | `189.680 ms`（全表掃描，`24,146+` blocks） | **`0.094 ms`**（`Index Scan Backward`，僅讀 **`8`** blocks） | 讀取資料頁大幅減少 |
| **平均等待（`latency`）** | `1,563.490 ms` | **`0.971 ms`** | **快約 1,610 倍** |
| **每秒處理（`tps`）** | `6.40`（共 71 次） | **`10,303.16`**（共 102,803 次） | 吞吐量爆發成長 |

### 反例驗證：索引在，不等於一定會用到
接著測試模糊搜尋 `WHERE content LIKE '%架構圖%'`。因為條件開頭帶有萬用字元 `%`，一般 B-Tree 索引無法直接定位起點，執行計畫退回全表掃描（耗時 **`298.261 ms`**）。這也提醒：**加索引前要先確認查詢條件的寫法**。

依課程查詢的案例，建索引前後的 `EXPLAIN ANALYZE`：

![[postgres-explain-before.png|建索引前的執行計畫，讀取 14710 加 9436 個區塊，執行時間 189.680 ms]]

![[postgres-explain-after.png|建索引後改用 Index Scan Backward，讀取 1 加 7 個區塊]]

同一組查詢在 `pgbench` 的前後數據：

![[postgres-pgbench-before.png|建索引前 pgbench 結果，平均延遲 1563.490 ms、tps 6.395949。]]

![[postgres-pgbench-after.png|建索引後 pgbench 結果，平均延遲 0.971 ms、tps 10303.162718。]]

---

## 四、索引代價、`CONCURRENTLY` 無鎖建置與清理（動作 25～29）

索引不是免費的午餐，它會佔空間也會拖慢寫入。這段用實測數字看清取捨：

1. **空間與寫入代價**：`reviews` 資料表本體佔 **`189 MB`**，兩個索引佔 **`52 MB`**；測試多加 4 個索引後，寫入吞吐量由 `4,021.47 tps` 微降至 `3,914.90 tps`（測試完清除 `79,294` 筆壓測資料）。
2. **一般建索引 vs `CONCURRENTLY` 無停機建索引**：
   - 一般 `CREATE INDEX` 建置期間會鎖住寫入，讓 `cxcxc_app` 寫入等待長達 **`23.676 秒`**。
   - 改用 **`CREATE INDEX CONCURRENTLY`**（背景建置 `27.084 秒`），期間 `cxcxc_app` 寫入僅花 **`0.318 秒`**（**約快 74 倍**），避免線上網站卡死。
3. **清理沒人用的索引**：查詢 `pg_stat_user_indexes` 找出掃描次數極低的索引（4 個 `0` 次、1 個 `1` 次），安全移除這 5 個無用索引，替後續寫入減負。

一般建索引時寫入等了 23.676 秒，改用 `CONCURRENTLY` 後只花 0.318 秒：

![[postgres-insert-blocked.png|一般建索引期間 INSERT 花費 23 秒 676 毫秒]]

![[postgres-insert-concurrently.png|CONCURRENTLY 建索引期間 INSERT 花費 318 毫秒]]

清理前查詢各索引的掃描次數：

![[postgres-idx-scan.png|pg_stat_user_indexes 顯示 4 個索引掃描 0 次、1 個掃描 1 次]]

---

## 五、後續進度說明

本篇記錄至課程 **單元四（動作 29）**。後續單元五至單元七（動作 30～52）尚未執行，待完成實作後再續補紀錄；雲端託管式 PostgreSQL（Amazon RDS）的進階維運、IAM 免密碼驗證、PITR 時間點還原與唯讀複本實作，則整理在 [[aws-rds-postgresql-practice|Amazon RDS 上雲實作]]。

---

## 相關閱讀

- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]
- [[mysql-database-sql-practice|MySQL 資料庫設計與 SQL 實作]]
- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
