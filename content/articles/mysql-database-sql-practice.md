---
title: "MySQL 資料庫設計與 SQL 實作"
description: "系統化整理關聯式資料庫正規化、主鍵與外來鍵約束、SQL 四大分類（DDL／DML／DQL／DCL）、JOIN 與分組統計、B-Tree 索引效能調校、交易 ACID 特性與邏輯備份觀念。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - database/mysql
  - notes/workflow
draft: false
aliases:
  - "MySQL 資料庫設計與 SQL 實作"
  - "MySQL 與 SQL 實作"
---

無論後端跑在傳統主機、Docker 容器還是 Kubernetes 叢集，只要系統有狀態資料，幾乎都離不開關聯式資料庫。這篇整理 MySQL 資料庫設計與 SQL 實作的核心觀念：從拆表正規化、鍵值約束、增刪改查、JOIN 與索引，一路到交易保護（ACID）與備份策略；下文所有資料表與 SQL 皆以自行設計的「雲端主機維運紀錄」情境作為示範。

> **截圖說明**：文中終端機畫面由測試環境的實際輸出排版而成，資料皆為測試資料。

---

## 一、關聯式資料庫設計與正規化

把所有欄位全塞進同一張大表雖然一開始寫起來快，但很快就會遇到三種維運災難：重複存太多相同資料（浪費空間）、改一個團隊名稱得改幾百筆（更新異常）、刪掉最後一台主機連帶把團隊資料也刪光（刪除異常）。

**正規化（Normalization）** 就是依規則把資料拆成職責清楚的多張表，再用關聯串起來：
- **第一正規化（1NF）**：每個欄位只放單一不可再切分的值（例如不要在單一欄位用逗號塞三個 IP）。
- **第二正規化（2NF）**：在複合主鍵下，非主鍵欄位必須完全相依於整個主鍵，而不是只相依於其中一半。
- **第三正規化（3NF）**：非主鍵欄位之間不能互相推導（例如表裡已經有 `team_id`，團隊聯絡人就該放在 `teams` 表，不該重複寫在主機表）。

### 常見欄位型別選型原則
- **整數**：`INT`、`BIGINT`（主鍵與計數）。
- **精確小數**：金額或費用上限一律用 `DECIMAL(10, 2)`，避免 `FLOAT`/`DOUBLE` 產生浮點誤差。
- **字串**：變動長度用 `VARCHAR(n)`，固定長度代碼用 `CHAR(n)`。
- **日期時間**：常用 `DATETIME` 或帶時區轉換特性的 `TIMESTAMP`。

---

## 二、資料表、主鍵（PK）與外來鍵（FK）

以下自行設計三張關聯表（`teams` 團隊、`hosts` 主機、`alerts` 告警紀錄），示範 **DDL（資料定義語言）** 怎麼用約束把資料品質守在資料庫層：

```sql
CREATE TABLE teams (
  team_id    INT AUTO_INCREMENT PRIMARY KEY,
  team_name  VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE hosts (
  host_id    INT AUTO_INCREMENT PRIMARY KEY,
  hostname   VARCHAR(80) NOT NULL UNIQUE,
  region     VARCHAR(30) NOT NULL,
  team_id    INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hosts_team
    FOREIGN KEY (team_id) REFERENCES teams(team_id)
);

CREATE TABLE alerts (
  alert_id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  host_id    INT NOT NULL,
  severity   VARCHAR(20) NOT NULL,
  message    VARCHAR(200) NOT NULL,
  raised_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_alerts_host
    FOREIGN KEY (host_id) REFERENCES hosts(host_id)
);
```

- **主鍵（Primary Key, PK）**：每張表用來唯一識別一筆資料的欄位，自動具備 `NOT NULL` 與 `UNIQUE`。
- **外來鍵（Foreign Key, FK）**：強迫子表的關聯值必須存在於父表（例如 `hosts.team_id` 一定要對應到存在的團隊），防止產生找不到歸屬的孤兒紀錄。

---

## 三、SQL 四大分類與日常查詢修改

實務上會把 SQL 語法歸納成四類，方便區分權限與影響範圍：
- **DDL（Data Definition Language）**：定義結構（`CREATE`、`ALTER`、`DROP`、`TRUNCATE`）。
- **DML（Data Manipulation Language）**：異動資料列（`INSERT`、`UPDATE`、`DELETE`）。執行 `UPDATE` 與 `DELETE` 前務必確認 `WHERE` 條件，最好先用同條件 `SELECT` 看過影響筆數。
- **DQL（Data Query Language）**：查詢分析（`SELECT`）。
- **DCL（Data Control Language）**：管理帳號與最小權限授權（`GRANT`、`REVOKE`）。

### 查詢、排序與 `NULL` 特性
- 判斷空值不能寫 `= NULL`，必須用 `IS NULL` 或 `IS NOT NULL`（例如查尚未解除的告警：`WHERE resolved_at IS NULL`）。
- 排序用 `ORDER BY ... DESC/ASC`（MySQL 預設 `ASC` 排序時 `NULL` 會排在最前面），搭配 `LIMIT` 與 `OFFSET` 做分頁。

---

## 四、JOIN、分組統計與子查詢

拆表之後，查詢跨表資料靠 **JOIN（水平合併，依關聯鍵把兩張表並排接起來）**，與 **UNION（垂直合併，把欄位結構相同的兩份查詢結果上下疊在一起）** 用途完全不同：

- **`INNER JOIN`**：只回傳兩張表都對得上關聯鍵的紀錄。
- **`LEFT JOIN`**：保留左表全部資料，右表對不到的欄位補 `NULL`（常用來找出「還沒有任何告警的主機」）。

```sql
-- 統計各團隊尚未解除的告警數，只列出至少有 1 筆未解除告警的團隊
SELECT
  t.team_name,
  COUNT(a.alert_id) AS open_alerts
FROM teams AS t
LEFT JOIN hosts AS h
  ON h.team_id = t.team_id
LEFT JOIN alerts AS a
  ON a.host_id = h.host_id
 AND a.resolved_at IS NULL
GROUP BY t.team_id, t.team_name
HAVING COUNT(a.alert_id) >= 1
ORDER BY open_alerts DESC;
```

這裡有兩個常見細節：
1. `LEFT JOIN` 時針對右表的過濾條件（如 `a.resolved_at IS NULL`）寫在 `ON` 與寫在 `WHERE` 結果不同——寫在 `WHERE` 會把原本補 `NULL` 的左表列濾掉，讓 `LEFT JOIN` 退化成 `INNER JOIN`。
2. **`WHERE` 在分組前過濾原始資料列，`HAVING` 在 `GROUP BY` 之後過濾聚集函式（`COUNT`、`SUM`、`AVG`、`MAX`、`MIN`）算出的結果**。常用的複雜查詢也可以封裝成 **View（視表，虛擬查詢檢視）** 簡化存取與控管欄位權限。

---

## 五、索引（Index）與查詢效能調校

資料量長大到幾十萬筆以後，沒有索引的查詢會觸發 **Full Table Scan（全表掃描）**，逐列翻找非常耗時。**Index（索引，最常見為 B-Tree 結構）** 就像書本的目錄，讓資料庫快速定位目標頁數。

- **適合建索引的欄位**：高選擇性且常出現在 `WHERE`、`JOIN ON` 與 `ORDER BY` 的欄位（例如複合索引 `(host_id, raised_at)`）。
- **索引的代價**：每多一條索引，每次 `INSERT`／`UPDATE`／`DELETE` 都要同步維護索引樹，也會佔用額外磁碟空間，因此不是每個欄位都該加索引。
- **用 `EXPLAIN` 驗證**：在 `SELECT` 前面加上 `EXPLAIN` 檢視執行計畫，觀察 `type`（是否避開 `ALL` 全表掃描）、`key`（實際命中的索引）與預估掃描列數 `rows`。

---

## 六、交易管理（ACID）與備份觀念

當一個業務動作必須同時改動多張表（例如記錄事件並更新主機狀態），需要用 **Transaction（交易）** 把多條 SQL 包成不可分割的單位：

```sql
START TRANSACTION;

INSERT INTO alerts (host_id, severity, message)
VALUES (1, 'critical', 'CPU utilization above 80%');

UPDATE hosts
SET region = 'ap-southeast-2'
WHERE host_id = 1;

-- 全部無誤才正式寫入；任一步驟異常則執行 ROLLBACK 全部回復
COMMIT;
```

交易仰賴 **ACID** 四項特性確保資料正確：
- **Atomicity（原子性）**：整組操作要嘛全成功，要嘛全回復。
- **Consistency（一致性）**：交易前後都滿足主鍵、外來鍵與資料型別等約束。
- **Isolation（隔離性）**：多個連線同時讀寫時互不干擾，依隔離等級避免髒讀或不可重複讀。
- **Durability（持久性）**：一旦 `COMMIT`，就算主機斷電資料也能透過交易日誌保存下來。

### 備份與還原習慣
MySQL 常見的邏輯備份工具是 `mysqldump`，能將資料庫結構與資料匯出成可讀的 `.sql` 腳本（InnoDB 表格搭配 `--single-transaction` 可在不鎖表的情況下取得一致性快照）；正式環境還需結合定時排程、異地存放與定期演練還原，才能確認備份檔真的救得回來。

用前面的資料表放進 20 萬筆測試告警，在 MySQL 8.0 比較加索引前後的 `EXPLAIN`。`type` 從 `ALL` 變成 `range`，預估掃描列數從約 20 萬降到約 4 千：

![[mysql-explain-index.png|加索引前 EXPLAIN 為全表掃描，加索引後改用 idx_raised_at 範圍掃描]]

用 `mysqldump` 備份，還原到另一個資料庫後核對筆數：

![[mysql-dump-restore.png|mysqldump 完成後還原，兩個資料庫的 alerts 皆為 200000 筆]]

---

## 相關閱讀

- [[postgresql-operations-practice|PostgreSQL 資料庫維運實作：容器持久化、最小權限、複合索引與無鎖建置]]
- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]
- [[kubernetes-wordpress-deployment|Kubernetes 資源物件實作：WordPress 與 MariaDB 部署]]
- [[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
