---
title: "茂辰的雲端與 DevOps 實作筆記"
description: "記錄 AWS、容器、Kubernetes、監控、CI/CD 與網路資安的動手實作與排錯過程。"
date: 2026-12-14
updated: 2027-01-01
type: moc
tags:
  - ai/llm-wiki
  - devops/ci-cd
  - devops/github-pages
  - tools/obsidian
  - tools/quartz
draft: false
aliases:
  - "茂辰的雲端與 DevOps 實作筆記"
  - "首頁總目錄"
  - "部落格首頁"
---

嗨，我是茂辰。這裡是我用來記錄 **雲端與 DevOps** 學習過程的地方。

比起把筆記塞在電腦裡放著長灰塵，我更喜歡把每次動手做完的步驟、踩過的坑、跟同學一起演練的復盤寫下來。寫給未來的自己看，也順便分享給一樣在學雲端的朋友。

- **寫作與發佈方式**：我平常在自己的電腦上用 Obsidian 寫筆記，再用一套文章互相串連的知識庫規則（LLM Wiki）整理重點。確認沒問題後推上 GitHub，就會透過自動化流程（GitHub Actions）把文章轉成網頁、自動上線到 GitHub Pages。
- **GitHub**：[MaoChen-Yang](https://github.com/MaoChen-Yang)
- **想多認識我一點**：可以先看 [[about-me|關於我：雲端與 DevOps 學習筆記]]

---

## 我最近在練這些

這陣子我把重心放在「真的動手把東西架起來、壞掉時查得出來」，目前累積的實作經驗大概分成這幾塊：

- **AWS 雲端基礎與架構**：我在雪梨區域（`ap-southeast-2`）用主控台從頭跑完十章、47 個實作動作，親手搭過雲端倉庫（S3）、獨立私有網路（VPC）、虛擬主機（EC2）、臨時工作證（IAM Role）跟稽核監視器（CloudTrail），做完也照相依順序清到只剩每月預算提醒；接續也以 YAML 範本練習 CloudFormation 基礎設施即程式碼（[[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼]]），並完成 8 大單元、13 個子單元的 [[aws-rds-postgresql-practice|Amazon RDS 上雲實作]]（私有網路隔離、IAM 短效憑證、PITR 災難還原與唯讀複本）。

  現在也正在準備 AWS SAA（Solutions Architect Associate）認證。
- **監控、告警與日誌排查**：不只看主機 CPU，也練過在主機裝監控小幫手（CloudWatch Agent）收記憶體、硬碟與網站日誌，搭配外部定時撥測（Synthetics 金絲雀）、雲端廣播站（SNS）、日誌查詢（Logs Insights）與操作紀錄（CloudTrail）排查故障。

  另外也實作過 Prometheus 監控鏈路，包含 Nginx `stub_status`、Exporter 指標翻譯、5 秒定時抓取、PromQL 速率換算（`rate()`）與斷線／流量暴增告警，整理在 [[prometheus-monitoring-practice|Prometheus 監控實作：從指標收集到告警]]。
- **Git 協作與自動化部署（CI/CD）**：從最基本的分支、開 PR、解衝突，到自己寫 GitHub Actions 的 `build → test → deploy` 三站流程，讓程式碼一推上去就能自動檢查並發佈到 GitHub Pages。中間也解過 YAML 縮排錯誤跟 Linux 執行權限的小坑，細節都記在 [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄]]。
- **容器與編排實作（Docker / Compose）**：完整走過映像檔拉取、容器生命週期、`logs`／`exec` 除錯、Volume 掛載保存資料、`.dockerignore` 與多階段建置（將映像檔由 `1.53GB` 瘦身至 `105MB`）、Compose 多服務內網 DNS 溝通，以及用 GitHub Actions 自動推送映像檔到 Docker Hub，完整路徑見 [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]。

  土石流監測小專題同樣採用 Docker Compose 整合服務與 Prometheus 監控。
- **Kubernetes 叢集與資源物件**：透過 Vagrant 與 VirtualBox 建置三節點 Rocky Linux 9 叢集（K8s `v1.24.0` + Calico CNI + `containerd`），釐清 Control Plane／Worker 分工與 CRI／CNI 機制。

  也實作以 NFS 跨節點共享儲存、ConfigMap、Secret、Deployment 與 NodePort Service 部署 WordPress + MariaDB 與 YAML 災難還原，整理在 [[kubernetes-cluster-setup|Kubernetes 叢集建置紀錄：Vagrant 三節點環境]] 與 [[kubernetes-wordpress-deployment|Kubernetes 資源物件實作：WordPress 與 MariaDB 部署]]。
- **基礎資安與網路實作（Trivy / Cisco / Wireshark）**：練過不小心把敏感檔案推上 Git 時的補救流程（作廢憑證、移除追蹤與補上 `.gitignore`），也實作過以 Trivy 執行映像檔、專案目錄與 Dockerfile 三層上線前掃描（將漏洞從 `66` 清零並產出正式報告檔），詳見 [[trivy-prelaunch-security-scan|Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描]]。

  網路層走過 Cisco IOS、VLAN／802.1Q Trunk、單臂路由、靜態與 OSPFv2 路由、NAT／PAT、Extended ACL、VTY SSH 與 Site-to-Site IPSec VPN，整理在 [[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]] 與 [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]]。

  授權實驗環境中也練習過資訊蒐集觀念、弱點掃描、Wireshark 封包過濾判讀與防護強化，整理在 [[kali-wireshark-security-practice|Kali Linux 與 Wireshark 封包分析]]。
- **Linux 伺服器與 VMware 虛擬化**：在 Ubuntu 24.04 LTS 與雙網段環境架設過 pfSense、DHCP、BIND9 DNS、Nginx 反向代理、fail2ban／GoAccess、XigmaNAS／RAID、LibreNMS、Webmin 與 Clonezilla。

  虛擬化則實作 VMware vSphere 巢狀環境（AD／DC／DNS、vSwitch／VMkernel、iSCSI 共享儲存、vMotion 與 HA／FT），整理在 [[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]]。
- **關聯式資料庫與 SQL（MySQL / PostgreSQL）**：掌握資料表正規化、PK／FK 約束、DDL／DML／DQL／DCL、JOIN 與分組統計、B-Tree 索引與 `EXPLAIN` 調校、交易 ACID 與 `mysqldump` 邏輯備份（[[mysql-database-sql-practice|MySQL 資料庫設計與 SQL 實作]]）。

  另外完成 PostgreSQL 18.7 容器化維運、最小權限、百萬筆壓測調校與 `CONCURRENTLY` 無鎖建索引（[[postgresql-operations-practice|PostgreSQL 資料庫維運實作]]），以及 [[aws-rds-postgresql-practice|Amazon RDS 上雲實作]] 的雲端託管、監控、還原與讀寫分離。

---

## 最近做過的小專案與實戰

### 1. 土石流即時監測系統（`debris-flow-monitoring`）
- **原始碼**：[MaoChen-Yang/debris-flow-monitoring](https://github.com/MaoChen-Yang/debris-flow-monitoring)
- **線上展示**：[點這裡看 Demo](https://maochen-yang.github.io/debris-flow-monitoring/)
- **在做什麼**：我把監視器抓圖、AI 影像分割判釋（YOLO11-seg）、網頁監控台（FastAPI）用 Docker Compose 串起來，再接上 Prometheus 做監控告警。公開展示頁用的是虛構站點與合成影像，方便直接點開看流程。

### 2. 遊戲伺服器維運攻防：負責監控與雙機聯測
- **完整日記**：[[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]、[[luanti-r5-monitoring-round-two|第二次守伺服器：告警響了 61 次，我學會看懂哪一聲最快]]
- **在做什麼**：7 個人（用 `R1`～`R7` 分工）在 AWS 上架了一台 Luanti 遊戲伺服器互相攻防，擔任 **R5（監控）**。

  從零搭起 5 格戰情儀表板、在線人數自訂指標、遊戲日誌收集跟告警寄信，在第一波吃虧後緊急補綁通知，第二波攻擊時，有觸發的告警都成功送出通知，遊戲停機、備份被刪這類事件多在 1～3 分鐘內就收到；後續雙機聯測（`G4-A01`）完成 `20/20` 驗簽與 `13/13` 握手，並整理出 `7` 筆 CLI 逾時待改善項目。

### 3. VPC 封包闖關互動小遊戲（純前端）
- **線上試玩**：[開啟 VPC 封包闖關小遊戲](./static/vpc-packet-game.html)（手機與電腦皆可直接操作）
- **搭配文章**：[[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]]
- **在做什麼**：把 VPC、子網路、路由表、IGW、NAT Gateway 與安全群組做成 5 關互動小遊戲，透過拖曳元件與選擇路由，讓封包從外網一路打通到私有子網路 EC2 再成功回傳，答錯提供白話提示、答對即時動畫通關計分。

### 4. 就是你現在看到的這個網站（`cloud-devops-notes`）
- **原始碼**：[MaoChen-Yang/cloud-devops-notes](https://github.com/MaoChen-Yang/cloud-devops-notes)
- **線上站點**：[https://maochen-yang.github.io/cloud-devops-notes/](https://maochen-yang.github.io/cloud-devops-notes/)
- **在做什麼**：用 Obsidian 寫稿、Quartz v4 轉成靜態網頁，加上自己測過的 PowerShell 檢查腳本 `wiki-lint.ps1` 防死鏈。建站過程和 Git 上傳步驟我都整理在 [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]]。

### 其他練習倉庫
- [study-blog（GitHub）](https://github.com/MaoChen-Yang/study-blog)｜[線上站點](https://maochen-yang.github.io/study-blog/)
- [docker-study-blog（GitHub）](https://github.com/MaoChen-Yang/docker-study-blog)

---

## 文章分類

### 監控與維運實戰
- [[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]] — 7 人 AWS 遊戲伺服器互攻實錄：從零搭起監控、第一波慢了 8 分鐘又漏寄信的原因，以及補救後第二波的實測結果。
- [[luanti-r5-monitoring-round-two|第二次守伺服器：告警響了 61 次，我學會看懂哪一聲最快]] — 12/31 第二次攻防的 R5 監控復盤：不同通知管道的速度差、該響沒響的告警，以及防火牆讓玩家斷線約 9 分鐘的處理過程。
- [[prometheus-monitoring-practice|Prometheus 監控實作：從指標收集到告警]] — 以 Nginx、Exporter 與 Prometheus 實作 5 秒抓取、PromQL 速率查詢、內建圖表與斷線／流量暴增告警的 29 個步驟紀錄。

### AWS 雲端實作
- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]] — 8 大單元、13 個子單元完整實作：私有子網路隔離、Secrets Manager、百萬筆還原、IAM 免密碼登入、Database Insights 調校與鎖定排錯、PITR 無縫改名切換、唯讀複本與反序清場。
- [[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC]] — 拆解 `v1_s3_vpc.yaml` 的 `Parameters`、`!Sub`、`!Ref` 與 `Outputs`，一次建立 10 項 S3 與 VPC 資源並以 Template Studio 核對連線圖（單元一紀錄）。
- [[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]] — 用白話與社區比喻拆解 VPC 六大核心元件，結合 AWS 十章與 Luanti 安全群組攻防實例，並內嵌互動式 VPC 封包闖關小遊戲。
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]] — 在雪梨區域一步步跑完十章 47 個動作：開帳本、建倉庫、劃網路、架網站、設監控、靠日誌破案，最後清場歸零只留預算告警。

### Kubernetes 叢集與部署
- [[kubernetes-cluster-setup|Kubernetes 叢集建置紀錄：Vagrant 三節點環境]] — Vagrant／VirtualBox 三節點 Rocky Linux 9（K8s `v1.24.0`）叢集建置、Control Plane 與 Worker 分工、containerd／CRI／CNI 機制，以及網路與套件來源排除紀錄。
- [[kubernetes-wordpress-deployment|Kubernetes 資源物件實作：WordPress 與 MariaDB 部署]] — 以 NFS 跨節點共享儲存、ConfigMap、Secret、Deployment 與 NodePort Service 串接前後端應用，含對外驗證與 YAML 災難還原實測。

### 網路與資安實作
- [[trivy-prelaunch-security-scan|Trivy 上線前資安檢查：映像檔、專案與 Dockerfile 三層掃描]] — 以 Trivy 對映像檔、專案目錄與 Dockerfile 執行三層掃描，將映像檔漏洞由 `66` 清零、移除誤傳的 `.env`、補齊 `HEALTHCHECK` 與 `.trivyignore` 評估理由並輸出三份正式報告檔。
- [[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]] — Cisco IOS 模式與管理、L2 Switch 與埠安全、VLAN 分段、802.1Q Trunk、單臂路由 Inter-VLAN Routing，以及靜態路由與 OSPFv2 驗證紀錄。
- [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]] — Dynamic NAT、PAT、Static NAT、Extended ACL、VTY SSH 強化與 Site-to-Site IPSec VPN（含 NAT 豁免）的用途、設定順序與驗證方法。
- [[kali-wireshark-security-practice|Kali Linux 與 Wireshark 封包分析]] — 授權實驗環境的資訊蒐集觀念、弱點掃描、Wireshark 封包過濾與 ARP／DNS／UDP／FTP／HTTP 判讀及分層防護整理。

### Linux 伺服器、虛擬化與資料庫
- [[postgresql-operations-practice|PostgreSQL 資料庫維運實作：容器持久化、最小權限、複合索引與無鎖建置]] — Docker Compose 啟動 PostgreSQL 18.7 與 pgAdmin 4，涵蓋 `.env` 排除、具名資料卷持久化、最小權限、百萬筆壓測調校（快約 1,610 倍）與 `CONCURRENTLY` 無停機建索引（單元一至四紀錄）。
- [[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]] — pfSense、DHCP、DNS、Nginx、fail2ban、XigmaNAS、LibreNMS、Webmin／Clonezilla，以及 VMware vSphere 的 AD／DC／DNS、虛擬網路、iSCSI 與 vMotion 實作紀錄。
- [[mysql-database-sql-practice|MySQL 資料庫設計與 SQL 實作]] — 關聯式資料庫正規化、主鍵與外來鍵、SQL 查詢與修改、JOIN、索引調校、交易 ACID 與備份觀念整理。

### 容器、Git 與 CI/CD 練習
- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]] — 整合 50 個容器動作與 CI/CD 交付：從映像檔拉取、Volume 資料保存、多階段建置瘦身到 Compose 多服務內網與自動推上 Docker Hub。
- [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄（1-1～6-2）：從 Git 版控、CI/CD 到小組 PR 與衝突解決]] — 從 1-1 到 6-2 共 104 個動作的練習紀錄，包含 YAML 排錯、敏感檔案補救與小組解衝突。
- [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]] — 怎麼把這個部落格從零架起來、推上 GitHub，並解掉 GitHub Pages 部署權限問題。
- [[cua-driver-project-scoped-setup|Cua Driver 安裝與唯讀驗證：把桌面自動化限制在單一專案]] — 在 Windows 安裝桌面自動化驅動，只接上單一專案、不設開機啟動，並用唯讀指令確認連線正常。

### 關於我與筆記方法
- [[about-me|關於我：雲端與 DevOps 學習筆記]] — 我的學習方向，以及用 Branch + PR 安全更新網站的練習紀錄。
- [[welcome-to-llm-wiki|開始使用 Obsidian + LLM Wiki + Quartz 部落格]] — 我平常怎麼寫文章、在本地檢查、再發佈上線。
- [[llm-wiki|LLM Wiki 知識庫工作流]] — 怎麼靠收錄、發佈、查詢與體檢四個步驟，讓筆記越寫越有條理。

---

## 逛站小提示

- 左邊有 **檔案導覽** 跟 **搜尋列**，可以直接找你有興趣的主題。
- 右邊有 **關聯圖譜（Graph View）** 跟 **反向連結（Backlinks）**，可以看到文章之間怎麼互相呼應。
- 每篇文章上面的 **標籤（Tags）** 都可以點，會直接列出同一個主題的筆記。
