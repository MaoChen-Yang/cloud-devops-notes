# 站點更新紀錄（`wiki-log.md`）

依時間順記錄站點架構初始化、文章發佈與維護調整。

---

## 2026-12-14

- **[INIT]** 建立 Obsidian + Quartz v4 + GitHub Pages 部落格架構，補齊 `WIKI_SCHEMA.md`、`AGENTS.md`、`wiki-log.md`、`content/index.md` 與起步文章。
- **[PUBLISH]** 發佈 `content/articles/devops-blog-setup-and-git-walkthrough.md`（框架建置與 Git 上傳紀錄），附實作截圖於 `content/assets/`，並更新首頁目錄。
- **[PUBLISH]** 更新 `content/articles/devops-blog-setup-and-git-walkthrough.md`，補充 GitHub Pages 上線排錯（調整 `deploy.yml` 以 `node` 直接執行建置）與相關驗證紀錄。
- **[LINT]** 調整 `.github/workflows/deploy.yml` 觸發與權限設定，補齊文章截圖 `alt` 文字、雙向連結與頁尾 Repo 連結，通過 `wiki-lint.ps1` 檢查。

## 2026-12-16

- **[PUBLISH]** 在 `.github/workflows/deploy.yml` 加入 `test` 階段檢查文章 `title` 與 `date`，並透過分支與 PR 新增 `content/articles/about-me.md`。
- **[PUBLISH]** 發佈 `content/articles/hands-on-devops-course-1-1-to-6-2.md`（Git 版控、CI/CD 與小組衝突解決實作紀錄），更新首頁目錄並通過本機檢查。

## 2026-12-28

- **[PUBLISH]** 調整首頁結構與頁尾連結，新增 `content/articles/luanti-r5-monitoring-postmortem.md` 與 `content/articles/aws-classic-architecture-ten-chapters.md`，並在 `WIKI_SCHEMA.md` 補登 `aws/architecture`、`aws/cloudwatch`、`devops/monitoring` 標籤。
- **[LINT]** 更新首頁與兩篇 AWS／監控文章的標題與內容細節，依實作筆記補齊各章步驟與監控攻防時間軸，確認無敏感資訊外洩並通過 `wiki-lint.ps1` 與單元測試。
- **[LINT]** 整理 `.github/workflows/deploy.yml` 顯示名稱、更新 `README.md` 與 `wiki-log.md` 說明，並移除 `quartz.config.ts` 重複的 `pageTitleSuffix`。
- **[PUBLISH]** 新增 `content/articles/prometheus-monitoring-practice.md`（Prometheus 監控實作：從指標收集到告警）與 `content/articles/docker-container-practice.md`（Docker 容器實作：從映像檔到 Compose），同步更新 `content/index.md` 文章分類與技能介紹，並在 `WIKI_SCHEMA.md` 補登 `devops/docker`、`devops/prometheus` 標籤。
- **[PUBLISH]** 新增 `content/articles/kubernetes-cluster-setup.md`（Kubernetes 叢集建置紀錄：Vagrant 三節點環境）與 `content/articles/kubernetes-wordpress-deployment.md`（Kubernetes 資源物件實作：WordPress 與 MariaDB 部署），同步更新 `content/index.md` 的 Kubernetes 分類與技能介紹，並在 `WIKI_SCHEMA.md` 補登 `devops/kubernetes` 標籤。
- **[PUBLISH]** 新增 `content/articles/cisco-network-foundations.md`（Cisco 網路基礎實作：IOS、VLAN 與路由）與 `content/articles/cisco-nat-acl-ipsec-vpn-lab.md`（Cisco Lab 實作：NAT、ACL 與 IPSec VPN），範例參數全數改為通用範例，同步更新 `content/index.md` 的網路與資安分類及技能介紹，並在 `WIKI_SCHEMA.md` 補登 `network/cisco`、`security/network` 標籤。
- **[PUBLISH]** 新增 `content/articles/linux-server-vmware-practice.md`（Linux Server 與 VMware 虛擬化實作）、`content/articles/mysql-database-sql-practice.md`（MySQL 資料庫設計與 SQL 實作）與 `content/articles/kali-wireshark-security-practice.md`（Kali Linux 與 Wireshark 封包分析），所有範例與資料表皆改為通用設計且不含攻擊步驟或實際目標資訊，同步更新 `content/index.md` 並於 `WIKI_SCHEMA.md` 補登 `linux/server`、`virtualization/vmware`、`database/mysql`、`security/analysis` 標籤。
- **[PUBLISH]** 新增 `content/articles/trivy-prelaunch-security-scan.md`（Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描），整理 `trivy image`（66→0）、`trivy fs`（移除 `.env` 並更新 `.gitignore`）、`trivy config`（補 `HEALTHCHECK` 與 `.trivyignore` 紀錄 `DS-0002`）及三份報告交付流程，並註記 SBOM 屬後續未完成單元，同步更新 `content/index.md`。
- **[LINT]** 更新站點名稱為「茂辰的雲端與 DevOps 實作筆記」，將 `quartz.config.ts`、`quartz.layout.ts`、`README.md`、`content/index.md` 與各文章中的 GitHub／Pages 連結同步更新為 `MaoChen-Yang`、`maochen-yang.github.io` 與 `cloud-devops-notes`。

## 2026-12-30

- **[PUBLISH]** 更新 `content/articles/luanti-r5-monitoring-postmortem.md` 補充雙機聯測 `G4-A01` 結果（20/20 驗簽、13/13 握手、7 筆 CLI 逾時待改善）；新增 `content/articles/aws-vpc-explained-with-practice.md`（AWS VPC 白話解析與實戰整理）與純前端互動小遊戲 `quartz/static/vpc-packet-game.html`，並同步更新 `content/index.md`。

## 2026-12-31

- **[PUBLISH]** 依 Notion 新增筆記發佈三篇文章：`content/articles/aws-rds-postgresql-practice.md`（Amazon RDS for PostgreSQL 18.7 八單元 13 子單元完整實作）、`content/articles/postgresql-operations-practice.md`（PostgreSQL 18.7 容器化維運、壓測與無鎖建索引，註記單元 1～4 完成）與 `content/articles/aws-cloudformation-iac-practice.md`（CloudFormation `v1_s3_vpc.yaml` 單元一實作）；同步於 `WIKI_SCHEMA.md` 補登 `aws/rds`、`database/postgresql` 標籤，更新 `content/index.md` 與相關文章雙向連結，所有截圖維持 placeholder 且不含任何敏感資訊。

## 2027-01-01

- **[LINT]** 改善全站可讀性（階段 1）：調整 `quartz.config.ts` 深淺色票與 Shiki 語法主題（`github-light-high-contrast`／`github-dark-default`）並啟用 `TableOfContents({ collapseByDefault: true })`，於 `quartz.layout.ts` 的 `beforeBody` 加入條件式可收合目錄（排除首頁與無標題頁面），桌機右側欄目錄維持展開，並於 `quartz/styles/custom.scss` 補齊對比度、1200px 響應式目錄切換、中文 1.8 倍行距與約 40 字欄寬、程式碼區塊／表格留白與橫向捲動、手機版破版與長字換行修正；通過本機建置、`tsc --noEmit`、`wiki-lint.ps1`、單元測試及無頭瀏覽器六斷點／深淺色量測。
- **[LINT]** 內容修正（階段 2）：更正 `aws-rds-postgresql-practice` 的 `course-site-stack` 來源與 Mermaid 架構圖語法、首頁第二波告警的敘述範圍；更新 `about-me` 學習方向；為 `devops-blog-setup-and-git-walkthrough` 的 Node.js 22 與 Pages 未啟用狀態、`docker-container-practice` 的動作 32 補註；`aws-classic-architecture-ten-chapters`、`aws-vpc-explained-with-practice`、`mysql-database-sql-practice` 的 `updated` 對齊實際修改日 2026-12-31。
- **[INGEST]** 依 2026-12-31 攻防演練紀錄整理草稿 `content/articles/luanti-r5-monitoring-round-two.md`（R5 監控視角），維持 `draft: true`，待作者審查。
- **[PUBLISH]** 依作者審查意見修訂 `content/articles/luanti-r5-monitoring-round-two.md`（註明 AI 代跑巡檢、登入實測與對時說明），改為 `draft: false` 並加入 `content/index.md`。
- **[LINT]** 長文整理（階段 4）：將 Cua Driver 段落自 `devops-blog-setup-and-git-walkthrough` 獨立為 `content/articles/cua-driver-project-scoped-setup.md` 並加入首頁；移除本機路徑、將過長指令拆為多行，並為首頁與多篇文章的長段落換段。
- **[PUBLISH]** 補上第一批實作截圖（階段 5）：`docker-container-practice`、`postgresql-operations-practice`、`prometheus-monitoring-practice`、`trivy-prelaunch-security-scan` 共 18 個截圖位置、49 張圖，經作者逐張核准；圖片放在 `content/assets/`，帳號、環境網址與示範金鑰皆已裁切或遮蔽。
- **[PUBLISH]** 補上第六批實作截圖（階段 5）：`luanti-r5-monitoring-postmortem`、`luanti-r5-monitoring-round-two`、`mysql-database-sql-practice`；共 5 張圖，經作者核准。
- **[PUBLISH]** 補上第二批實作截圖（階段 5）：`aws-classic-architecture-ten-chapters`、`aws-cloudformation-iac-practice`、`aws-rds-postgresql-practice`、`aws-vpc-explained-with-practice` 共 12 個截圖位置、40 張圖，經作者核准；帳號與資源 ID、資料庫端點、IP 皆已裁切或遮蔽，十章總覽圖為重繪版。
- **[PUBLISH]** 補上第五批實作截圖（階段 5）：`kubernetes-cluster-setup`、`kubernetes-wordpress-deployment`；並依實際部署修正 WordPress 文章的 Service 類型與 NodePort，補充練習環境差異與 NFS 未掛載的排錯；共 10 張圖，經作者核准。
- **[PUBLISH]** 補上第三批實作截圖（階段 5）：`luanti-r5-monitoring-postmortem` 共 4 個截圖位置、10 張圖，經作者核准；帳號 ID、組員 Email、訂閱 ID 與玩家資訊皆已裁切或遮蔽。
- **[PUBLISH]** 補上第四批實作截圖（階段 5）：`cisco-nat-acl-ipsec-vpn-lab`、`cisco-network-foundations`、`kali-wireshark-security-practice`、`linux-server-vmware-practice`；移除無可用截圖的 vMotion 預留位置；共 13 張圖，經作者核准。
- **[PUBLISH]** 改版求職入口首頁 `content/index.md` 與 `content/articles/about-me.md`：補上姓名、求職方向、可到職時間、待補按鈕列、四項精選作品、技能與佐證表、其他作品與精簡版全站索引；更新原創 `quartz/static/og-image.png`（1200×630）與 `quartz/static/icon.png`（200×200）；在 `quartz.config.ts` 設定 `CrawlLinks({ prettyLinks: false })` 修正站內連結文字截斷；於 `quartz/styles/custom.scss` 新增按鈕列深淺色與手機版樣式。
- **[PUBLISH]** 在 `content/index.md` 精選作品第 1 項「土石流即時監測系統」補上展示版監控台截圖 `content/assets/debris-flow-console-demo.png`（標註虛構站點與合成影像），並依 repo 事實微調角色與結果描述；維持未修改 `quartz/` 與其他作品，通過 `scripts/wiki-lint.ps1` 與 Quartz 建置驗證。

## 2027-01-02

- **[PUBLISH]** 更新 `content/assets/debris-flow-console-demo.png`，改為新版監控台的展示版截圖（虛構站點與合成影像），文字與連結不變。
- **[PUBLISH]** 更新 `content/index.md` 精選作品第 1 項：新增土石流真實執行回放連結與影像牆截圖 `content/assets/debris-flow-real-replay.jpg`，並標示影像來源與授權。
