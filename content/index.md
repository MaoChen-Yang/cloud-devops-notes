---
title: "茂辰的雲端與 DevOps 實作筆記"
description: "楊茂辰（Eric Yang）｜雲端／DevOps／網路資安工程師求職作品集與實作筆記。防災與 GIS 研究背景，專注把系統架起來、接上監控，出事時查得出原因。"
date: 2026-12-14
updated: 2027-01-02
type: moc
tags:
  - aws/architecture
  - devops/monitoring
  - devops/docker
  - devops/ci-cd
  - security/analysis
draft: false
aliases:
  - "茂辰的雲端與 DevOps 實作筆記"
  - "首頁總目錄"
  - "部落格首頁"
---

- **姓名**：楊茂辰（Eric Yang）
- **求職方向**：雲端／DevOps／網路資安工程師
- **定位**：防災與 GIS 研究背景，轉向雲端。會把系統架起來、接上監控，出事時查得出原因。
- **可到職時間**：2027-01-29 結訓後

<div class="hero-actions" role="group" aria-label="快速連結">
  <a class="hero-btn hero-btn-primary" href="https://github.com/MaoChen-Yang">GitHub</a>
  <a class="hero-btn" href="./articles/about-me">關於我</a>
</div>

---

## 精選作品

### 1. 土石流即時監測系統

![[debris-flow-console-demo.png|土石流即時監測系統值班監控台展示版截圖（使用虛構站點與合成影像，不代表真實地點狀況）]]

- **情境**：值班人員無法同時盯上百支 CCTV。
- **角色**：把 CCTV 抓圖、YOLO11-seg 影像判釋與 FastAPI 監控台串起來，以 Docker Compose 部署網頁與 Prometheus，並用 GitHub Actions 自動測試與建置映像檔。
- **結果**：監控台把紅燈與異常站點排在最前面，斷網時可改用內建離線地圖；另有 6 項監控指標與 5 條告警規則。公開 Demo 使用虛構站點與合成影像；另有一段真實執行回放，是 2027-01-02 對 63 個公開測站實際判釋 10 分鐘的紀錄，期間全為綠燈。
- **連結**：[原始碼（GitHub）](https://github.com/MaoChen-Yang/debris-flow-monitoring)｜[線上 Demo（虛構資料）](https://maochen-yang.github.io/debris-flow-monitoring/)｜[真實執行回放](https://maochen-yang.github.io/debris-flow-monitoring/web_gis/console.html?replay=1)

![[debris-flow-real-replay.jpg|真實執行回放的影像牆：公開測站的錄影畫面與 AI 判釋結果，非即時、非官方警報]]

*真實執行回放截圖，非即時、非官方警報。影像來源：農業部農村發展及水土保持署「土石流觀測站影像」，依[政府資料開放授權條款](https://data.gov.tw/license)使用，[來源與處理說明](https://maochen-yang.github.io/debris-flow-monitoring/web_gis/replay/source.html)。*

### 2. Luanti 第二次攻防復盤

- **情境**：7 人團隊在 AWS 維運遊戲伺服器，2026-12-31 演練由其他三組輪流進攻。
- **角色**：R5，負責監控、判讀與通報。
- **結果**：21 支告警中 11 支觸發、共 61 次，收工時全部回到 `OK`；8 次停機有 5 次是 R5 的紀錄最早，都在動手後 1 秒內（以紀錄時間計）；賽後查出一支「該響卻沒響」的告警，原因是缺少 Metric Filter。
- **連結**：[[luanti-r5-monitoring-round-two|第二次守伺服器：告警響了 61 次，我學會看懂哪一聲最快]]｜延伸閱讀：[[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]

### 3. Amazon RDS for PostgreSQL（課程實驗環境）

- **情境**：慢查詢、交易鎖定、誤刪資料。
- **角色**：個人實作。
- **結果**：補複合索引後平均延遲 `13,005.931 ms → 1.355 ms`（`pgbench`、10 條連線、120 秒）；用 `pg_blocking_pids()` 找出並中斷鎖定源頭；時間點還原找回誤刪資料，筆數回到 `1,000,004`。
- **連結**：[[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]

### 4. Trivy 上線前資安檢查（課程實驗環境）

- **情境**：容器映像檔能啟動不代表安全，仍可能藏有舊套件漏洞、誤進版控的機密與 Dockerfile 風險設定。
- **角色**：個人實作三層掃描（`trivy image`、`trivy fs`、`trivy config`）與修復。
- **結果**：映像檔漏洞 `66 → 9 → 0`；移除誤傳的 `.env`；對暫緩的規則（`DS-0002`）寫下評估理由。SBOM 尚未實作。
- **連結**：[[trivy-prelaunch-security-scan|Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描]]

---

## 技能與佐證

| 技能領域 | 實際做過的事 | 佐證文章 |
|---|---|---|
| AWS | 搭過 VPC、EC2、S3、IAM Role、CloudTrail、RDS 與唯讀複本；CloudFormation 只完成單元一 | [[aws-classic-architecture-ten-chapters\|經典架構十章]]、[[aws-vpc-explained-with-practice\|VPC 拆解]]、[[aws-rds-postgresql-practice\|RDS 實作]]、[[aws-cloudformation-iac-practice\|CloudFormation 單元一]] |
| 監控 | CloudWatch Agent／儀表板／SNS 告警、EventBridge、S3 事件與 Prometheus 指標告警 | [[luanti-r5-monitoring-round-two\|Luanti 第二次復盤]]、[[luanti-r5-monitoring-postmortem\|第一次復盤]]、[[prometheus-monitoring-practice\|Prometheus 實作]] |
| CI/CD 與 Git | 分支、PR、解衝突，以及 GitHub Actions 自動測試、建置與發佈 Pages／映像檔 | [[hands-on-devops-course-1-1-to-6-2\|DevOps 1-1～6-2]]、[[devops-blog-setup-and-git-walkthrough\|部落格建站與 Git]] |
| 容器與 Kubernetes | Dockerfile 多階段建置瘦身、Compose 串多服務；Vagrant 三節點 K8s 與 WordPress 部署 | [[docker-container-practice\|Docker 與 Compose]]、[[kubernetes-cluster-setup\|K8s 叢集建置]]、[[kubernetes-wordpress-deployment\|K8s WordPress 部署]] |
| 資安 | Trivy 三層掃描（SBOM 尚未實作）、誤傳 `.env` 補救、Wireshark 封包判讀 | [[trivy-prelaunch-security-scan\|Trivy 三層掃描]]、[[kali-wireshark-security-practice\|Kali 與 Wireshark]] |
| 網路 | Cisco IOS、VLAN、Trunk、單臂路由、靜態／OSPFv2 路由、NAT 與 Site-to-Site IPSec VPN | [[cisco-network-foundations\|Cisco 網路基礎]]、[[cisco-nat-acl-ipsec-vpn-lab\|NAT、ACL 與 IPSec VPN]] |
| Linux 與虛擬化 | pfSense 防火牆、Ubuntu 網路服務（DHCP、DNS、Nginx、fail2ban）與 vSphere 巢狀虛擬化 | [[linux-server-vmware-practice\|Linux Server 與 VMware]] |
| 資料庫 | MySQL 正規化與索引調校、RDS PostgreSQL 實作；容器 PostgreSQL 完成單元一至四 | [[mysql-database-sql-practice\|MySQL 與 SQL]]、[[postgresql-operations-practice\|PostgreSQL 單元一至四]]、[[aws-rds-postgresql-practice\|RDS 實作]] |

---

## 其他作品

- **VPC 封包闖關互動小遊戲**：純前端 5 關拖曳練習，拆解子網路、路由表、IGW、NAT 與安全群組；[線上試玩](./static/vpc-packet-game.html)｜[[aws-vpc-explained-with-practice|搭配文章]]
- **本網站（`cloud-devops-notes`）**：以 Obsidian 寫稿、Quartz v4 建置並透過 GitHub Actions 發佈至 Pages；[原始碼](https://github.com/MaoChen-Yang/cloud-devops-notes)｜[線上站點](https://maochen-yang.github.io/cloud-devops-notes/)｜[[devops-blog-setup-and-git-walkthrough|建站紀錄]]
- **study-blog**：手打學習紀錄練習倉庫；[GitHub](https://github.com/MaoChen-Yang/study-blog)｜[線上站點](https://maochen-yang.github.io/study-blog/)
- **docker-study-blog**：Docker 練習倉庫；[GitHub](https://github.com/MaoChen-Yang/docker-study-blog)

---

## 全部文章

### 監控與維運實戰
- [[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]] — 7 人 AWS 遊戲伺服器互攻與 R5 監控建置復盤。
- [[luanti-r5-monitoring-round-two|第二次守伺服器：告警響了 61 次，我學會看懂哪一聲最快]] — 12/31 演練的通知速度差、漏響告警與防火牆斷線紀錄。
- [[prometheus-monitoring-practice|Prometheus 監控實作：從指標收集到告警]] — Nginx、Exporter、PromQL 與告警規則 29 步紀錄。

### AWS 雲端實作
- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]] — 8 大單元私有隔離、IAM 驗證、調校、PITR 與複本。
- [[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC]] — YAML 範本建立 10 項 S3／VPC 資源（單元一）。
- [[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]] — 白話拆解 VPC 六元件並附互動闖關遊戲。
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]] — 雪梨區域十章 47 個動作與反序清場。

### Kubernetes 叢集與部署
- [[kubernetes-cluster-setup|Kubernetes 叢集建置紀錄：Vagrant 三節點環境]] — 三節點 Rocky Linux 9 叢集與網路排錯。
- [[kubernetes-wordpress-deployment|Kubernetes 資源物件實作：WordPress 與 MariaDB 部署]] — NFS 儲存、ConfigMap、Secret 與 YAML 還原。

### 網路與資安實作
- [[trivy-prelaunch-security-scan|Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描]] — 三層掃描修復漏洞、移除 `.env` 與報告交付（SBOM 未實作）。
- [[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]] — IOS 管理、VLAN、Trunk、單臂路由與 OSPFv2。
- [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]] — NAT、Extended ACL、SSH 與 Site-to-Site VPN。
- [[kali-wireshark-security-practice|Kali Linux 與 Wireshark 封包分析]] — 授權環境掃描、封包判讀與分層防護。

### Linux 伺服器、虛擬化與資料庫
- [[postgresql-operations-practice|PostgreSQL 資料庫維運實作：容器持久化、最小權限、複合索引與無鎖建置]] — 容器化持久化、權限與百萬筆索引調校（單元一至四）。
- [[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]] — Ubuntu 網路服務與 vSphere 巢狀虛擬化實作。
- [[mysql-database-sql-practice|MySQL 資料庫設計與 SQL 實作]] — 正規化、SQL 查詢、索引、交易與備份。

### 容器、Git 與 CI/CD 練習
- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]] — 多階段瘦身、Compose 內網與映像檔自動推送。
- [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄（1-1～6-2）：從 Git 版控、CI/CD 到小組 PR 與衝突解決]] — 104 個動作涵蓋 Git、YAML 排錯與解衝突。
- [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]] — 本站建置與 GitHub Pages 部署排錯。
- [[cua-driver-project-scoped-setup|Cua Driver 安裝與唯讀驗證：把桌面自動化限制在單一專案]] — 單一專案範圍安裝與唯讀連線驗證。

### 關於我與筆記方法
- [[about-me|關於我：楊茂辰（Eric Yang）]] — 背景、訓練、證照與求職方向。
- [[welcome-to-llm-wiki|開始使用 Obsidian + LLM Wiki + Quartz 部落格]] — 寫作、本機檢查與發佈流程。
- [[llm-wiki|LLM Wiki 知識庫工作流]] — 收錄、發佈、查詢與健檢四步驟。
