---
title: "茂辰的雲端與 DevOps 實作筆記"
description: "楊茂辰（Eric Yang）｜系統／網路維運、MIS、雲端技術支援求職作品集與實作筆記。防災與 GIS 研究背景，轉向系統與雲端維運，專注把系統架起來、接上監控，出事時查得出原因。"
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
- **求職方向**：系統／網路維運、MIS、雲端技術支援
- **定位**：防災與 GIS 研究背景，轉向系統與雲端維運。會把系統架起來、接上監控，出事時查得出原因。
- **可到職時間**：2027-01-29 結訓後

<div class="hero-actions" role="group" aria-label="快速連結">
  <a class="hero-btn hero-btn-primary" href="https://github.com/MaoChen-Yang">GitHub</a>
  <a class="hero-btn" href="./articles/about-me">關於我</a>
</div>

---

## 精選作品

### 1. Luanti 維運演練（監控與通報）

- **情境**：7 人團隊在 AWS 維運遊戲伺服器，2026-12-31 演練由其他三組輪流進攻。
- **角色**：R5，負責 CloudWatch 監控、判讀與通報。
- **結果**：21 支告警中 11 支觸發、共 61 次，收工時全部回到 `OK`；8 次停機有 5 次是 R5 的紀錄最早，都在動手後 1 秒內（以紀錄時間計）；賽後查出一支「該響卻沒響」的告警，原因是缺少 Metric Filter。
- **連結**：[[luanti-r5-monitoring-round-two|第二次守伺服器：告警響了 61 次，我學會看懂哪一聲最快]]｜延伸閱讀：[[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]

### 2. Linux 服務、pfSense 防火牆與 VMware vSphere／Windows AD（課程實作環境）

![[pfsense-lan-rules.png|pfSense LAN 防火牆規則，封鎖群組規則排在預設放行規則之前]]

- **情境**：從零建置地端企業常見的網路服務與多主機虛擬化資料中心，理解公有雲託管服務底層的運作邏輯。
- **角色**：個人於雙網段與巢狀虛擬化 Lab 完成建置與驗證。
- **結果**：以 pfSense 處理 WAN／LAN 邊界防護、Port Forwarding 與規則封鎖，搭配 Ubuntu 24.04 LTS 架設 DHCP（`isc-dhcp-server`）、DNS（BIND9 正反解）、Nginx 反向代理、`fail2ban` 主機防禦、XigmaNAS 與 LibreNMS 監控；另於 VMware vSphere 巢狀 Lab 環境架設 Windows Server（AD DS／DC／DNS）、兩台 ESXi 與 vCenter，透過 iSCSI 掛載共用 VMFS Datastore，親手操作 Compute／Storage vMotion 不停機遷移，以及 vSphere HA（主機斷電後於健康節點自動重啟 VM）與 FT（透過 FT Logging 同步影子 VM 無縫接管）。
- **連結**：[[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]]

### 3. Cisco 網路 Lab（VLAN／OSPF／NAT／ACL／IPSec，Packet Tracer）

- **情境**：模擬企業跨部門內網分段、對外位址轉譯、存取控管與跨據點加密連線。
- **角色**：個人在 Cisco Packet Tracer Lab 完成路由器與交換器組態與連通驗證。
- **結果**：實作 802.1Q Trunk、單臂路由（Inter-VLAN Routing）、靜態與 OSPFv2 動態路由、Dynamic NAT／PAT／Static NAT、Extended ACL、VTY SSH 強化，以及 Site-to-Site IPSec VPN（含 NAT 豁免共存設計），並透過 `show` 指令與跨網段測試確認運作正常。
- **連結**：[[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]]｜基礎篇：[[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]]

### 4. AWS VPC 與 Amazon RDS for PostgreSQL（課程實驗環境）

- **情境**：建置私有網路隔離架構，並針對資料庫慢查詢、交易鎖定與誤刪資料進行排查與災難還原。
- **角色**：個人實作 VPC 網路隔離、IAM 驗證與 RDS 維運演練。
- **結果**：完成私有子網路、路由表、NAT Gateway 與安全群組鏈隔離；在 RDS 補上複合索引後平均延遲 `13,005.931 ms → 1.355 ms`（`pgbench`、10 條連線、120 秒）；以 `pg_blocking_pids()` 找出並中斷鎖定源頭；透過時間點還原（PITR）找回誤刪資料，筆數回到 `1,000,004`，並驗證唯讀複本。
- **連結**：[[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]｜[[aws-vpc-explained-with-practice|看懂 AWS VPC]]｜[[aws-classic-architecture-ten-chapters|經典架構十章]]

---

## 研究背景

### 土石流即時監測系統（碩士論文延伸）

![[debris-flow-real-replay.jpg|真實執行回放的影像牆：公開測站的錄影畫面與 AI 判釋結果，非即時、非官方警報]]

*真實執行回放截圖，非即時、非官方警報。影像來源：農業部農村發展及水土保持署「土石流觀測站影像」，依[政府資料開放授權條款](https://data.gov.tw/license)使用，[來源與處理說明](https://maochen-yang.github.io/debris-flow-monitoring/web_gis/replay/source.html)。*

碩士論文延伸作品，將全台土石流觀測站 CCTV 抓圖、YOLO11-seg 影像判釋與 FastAPI 值班監控台串連，以 Docker Compose 部署網頁服務與 Prometheus（6 項指標、5 條告警規則），並透過 GitHub Actions 執行自動測試與映像檔建置。監控台會將紅燈與異常站點置頂，斷網時可切換內建離線地圖；線上提供虛構資料展示版，以及 2027-01-02 對 63 個公開測站實測 10 分鐘的真實執行回放（期間全為綠燈，非即時、非官方警報）。

- **連結**：[原始碼（GitHub）](https://github.com/MaoChen-Yang/debris-flow-monitoring)｜[線上 Demo（虛構資料）](https://maochen-yang.github.io/debris-flow-monitoring/)｜[真實執行回放](https://maochen-yang.github.io/debris-flow-monitoring/web_gis/console.html?replay=1)

---

## 技能與佐證

| 技能領域 | 實際做過的事 | 佐證文章 |
|---|---|---|
| Linux 與虛擬化 | pfSense 防火牆、Ubuntu 網路服務（DHCP、DNS、Nginx、fail2ban、XigmaNAS、LibreNMS）；VMware vSphere 巢狀 Lab（Windows Server AD／DC／DNS、vSwitch、iSCSI 共享儲存，親手操作 vMotion、HA 與 FT） | [[linux-server-vmware-practice\|Linux Server 與 VMware]] |
| 網路與防火牆 | Cisco Packet Tracer Lab（IOS、VLAN、Trunk、單臂路由、靜態／OSPFv2 路由、NAT、Extended ACL、SSH 與 Site-to-Site IPSec VPN）；pfSense 邊界規則與 Port Forwarding | [[cisco-network-foundations\|Cisco 網路基礎]]、[[cisco-nat-acl-ipsec-vpn-lab\|NAT、ACL 與 IPSec VPN]]、[[linux-server-vmware-practice\|pfSense 防火牆]] |
| 監控與維運 | CloudWatch Agent／儀表板／SNS 告警、EventBridge、S3 事件（AWS 演練），以及 Prometheus 指標與告警規則（無 Alertmanager） | [[luanti-r5-monitoring-round-two\|Luanti 第二次復盤]]、[[luanti-r5-monitoring-postmortem\|第一次復盤]]、[[prometheus-monitoring-practice\|Prometheus 實作]] |
| AWS | 搭過 VPC、EC2、S3、IAM Role、CloudTrail、RDS 與唯讀複本；CloudFormation 只完成單元一 | [[aws-classic-architecture-ten-chapters\|經典架構十章]]、[[aws-vpc-explained-with-practice\|VPC 拆解]]、[[aws-rds-postgresql-practice\|RDS 實作]]、[[aws-cloudformation-iac-practice\|CloudFormation 單元一]] |
| 容器與 CI/CD | Dockerfile 多階段建置瘦身、Compose 串多服務、Vagrant 三節點 K8s 與 WordPress 部署；Git 分支、PR、解衝突與 GitHub Actions 自動測試、建置與發佈 | [[docker-container-practice\|Docker 與 Compose]]、[[kubernetes-cluster-setup\|K8s 叢集建置]]、[[kubernetes-wordpress-deployment\|K8s WordPress 部署]]、[[hands-on-devops-course-1-1-to-6-2\|DevOps 1-1～6-2]] |
| 資料庫 | MySQL 正規化與索引調校、RDS PostgreSQL 實作與時間點還原；容器 PostgreSQL 完成單元一至四 | [[mysql-database-sql-practice\|MySQL 與 SQL]]、[[postgresql-operations-practice\|PostgreSQL 單元一至四]]、[[aws-rds-postgresql-practice\|RDS 實作]] |
| 資安 | Trivy 三層掃描（SBOM 尚未實作）、誤傳 `.env` 補救、Wireshark 封包判讀 | [[trivy-prelaunch-security-scan\|Trivy 三層掃描]]、[[kali-wireshark-security-practice\|Kali 與 Wireshark]] |

---

## 其他作品

- **Trivy 上線前資安檢查（課程實驗環境）**：個人實作 `trivy image`、`trivy fs`、`trivy config` 三層掃描與修復（映像檔漏洞 `66 → 9 → 0`、移除誤傳 `.env`、記錄暫緩規則理由；SBOM 尚未實作）；[[trivy-prelaunch-security-scan|實作紀錄]]
- **VPC 封包闖關互動小遊戲**：純前端 5 關拖曳練習，拆解子網路、路由表、IGW、NAT 與安全群組；[線上試玩](./static/vpc-packet-game.html)｜[[aws-vpc-explained-with-practice|搭配文章]]
- **本網站（`cloud-devops-notes`）**：以 Obsidian 寫稿、Quartz v4 建置並透過 GitHub Actions 發佈至 Pages；[原始碼](https://github.com/MaoChen-Yang/cloud-devops-notes)｜[線上站點](https://maochen-yang.github.io/cloud-devops-notes/)｜[[devops-blog-setup-and-git-walkthrough|建站紀錄]]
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
