---
title: "MyNetSucc｜雲端與 DevOps 作品集"
description: "聚焦 AWS、監控維運與 CI/CD 自動化部署的個人求職 Profile 主站，彙整專案作品、實戰復盤與學習知識庫。"
date: 2026-12-14
updated: 2026-12-28
type: moc
tags:
  - ai/llm-wiki
  - devops/ci-cd
  - devops/github-pages
  - tools/obsidian
  - tools/quartz
draft: false
aliases:
  - "首頁總目錄"
  - "部落格首頁"
---

## 個人簡介

我正在累積 **雲端與 DevOps** 實作經驗，這裡是我的個人作品集與技術知識庫主站，記錄每一個動手實作的步驟、排錯過程、復盤與觀念整理。

- **目前準備方向**：AWS SAA（Solutions Architect Associate）、Git／GitHub 版本控制、CI/CD 自動化部署與資訊安全基礎。
- **知識庫與發布方式**：以 Obsidian 本地撰寫與審查、LLM Wiki 維護雙向連結，再經由 GitHub Actions 的 `build → test → deploy` 三站自動發布至 GitHub Pages。
- **GitHub**：[MyNetSucc](https://github.com/MyNetSucc)
- **其他聯絡方式**：`TODO：補上公開 LinkedIn 或不含個資風險的聯絡管道（暫不放 Email）`
- **延伸閱讀**：[[about-me|關於我：雲端與 DevOps 學習筆記]]

---

## 技能清單

| 領域 | 已知實作與學習內容 | 備註 / 待補 |
|---|---|---|
| **AWS** | S3、VPC、EC2、RDS、ALB、CloudFront（雪梨區域主控台十章 47 動作實作與資源清理、保留預算告警）；CloudWatch 告警／儀表板／自訂指標／Log 收集與 SNS 通知 | 準備 AWS SAA 中 |
| **Docker** | `debris-flow-monitoring` 專案使用 Docker Compose 啟動服務 | `TODO：補充更多 Docker 實戰重點` |
| **Kubernetes** | `TODO：補充實際操作或學習中的 Kubernetes 內容` | 僅列已實作內容 |
| **Prometheus** | `debris-flow-monitoring` 專案整合 Prometheus 監控告警 | `TODO：補充具體指標與告警經驗` |
| **CI/CD** | GitHub Actions `build → test → deploy` 三站品質關卡與 GitHub Pages 自動部署、YAML 縮排排錯、Git Branch／PR 審查與衝突解決 | 見 [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄]] |
| **Linux / 網路** | Linux 執行權限排錯（GitHub Actions runner）、AWS VPC 網路實作基礎 | `TODO：補充更多 Linux 與網路實作項目` |
| **資安掃描** | Git 敏感檔案外洩補救觀念與演練（作廢憑證 → `git rm` → `.gitignore`） | `TODO：補充實際使用的資安掃描工具與流程` |

---

## 作品集

### 1. 土石流即時監測系統（`debris-flow-monitoring`）
- **原始碼**：[MyNetSucc/debris-flow-monitoring](https://github.com/MyNetSucc/debris-flow-monitoring)
- **線上展示（Demo）**：[https://mynetsucc.github.io/debris-flow-monitoring/](https://mynetsucc.github.io/debris-flow-monitoring/)
- **簡介**：自動化土石流即時監測系統，整合 CCTV 抓圖、YOLO11-seg 影像分割判釋、FastAPI 監控台、Docker Compose 與 Prometheus 監控告警（公開展示版使用虛構站點與合成影像）。

### 2. Luanti 維運賽 R5 監控
- **完整復盤**：[[luanti-r5-monitoring-postmortem|Luanti 維運賽 R5 監控攻防實錄]]
- **簡介**：7 人組隊（角色代號 R1～R7）於 AWS 架設遊戲伺服器互攻，負責 **R5 監控**（CloudWatch 告警、SNS 通知、5 格儀表板、在線人數自訂指標、log 收集），在兩波攻防之間補綁未連接 SNS 的告警並於第二波完成寄信驗證。

### 3. 本網站：DevOps Profile 與 LLM Wiki 知識庫（`devops-blog`）
- **原始碼**：[MyNetSucc/devops-blog](https://github.com/MyNetSucc/devops-blog)
- **線上站點**：[https://mynetsucc.github.io/devops-blog/](https://mynetsucc.github.io/devops-blog/)
- **簡介**：以 Obsidian + LLM Wiki + Quartz v4 建置的求職作品集與常青知識庫，搭配純 PowerShell 本地體檢腳本 `wiki-lint.ps1` 與 GitHub Actions 三站自動部署；架構與建置細節見 [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]]。

### 其他學習紀錄（僅放連結）
- [study-blog（GitHub）](https://github.com/MyNetSucc/study-blog)｜[線上站點](https://mynetsucc.github.io/study-blog/)
- [docker-study-blog（GitHub）](https://github.com/MyNetSucc/docker-study-blog)

---

## 文章分類

### 監控與維運實戰
- [[luanti-r5-monitoring-postmortem|Luanti 維運賽 R5 監控攻防實錄]] — 7 人 AWS 攻防演練中的 R5 監控建置、第一波問題（延遲約 8 分鐘、部分告警未綁 SNS）、補綁修正與第二波寄信驗證復盤。

### AWS 與雲端架構
- [[aws-classic-architecture-ten-chapters|AWS 經典架構十章實作]] — 雪梨區域主控台十章 47 動作實作紀錄（S3、VPC、EC2、RDS、ALB、CloudFront 等），完成後清理資源並只留預算告警。

### Git、CI/CD 與 DevOps 基礎
- [[hands-on-devops-course-1-1-to-6-2|DevOps 手打實作全紀錄（1-1～6-2）：從 Git 版控、CI/CD 到小組 PR 與衝突解決]] — 完成 1-1 至 6-2（動作 01～104）的實作歷程、YAML 縮排排錯、敏感檔案資安觀念與小組解衝突紀錄。
- [[devops-blog-setup-and-git-walkthrough|從零建置 DevOps 部落格框架與 Git 上傳實戰紀錄]] — Quartz v4 框架建置、Git 指令實戰、GitHub Pages 排錯上線與 `wiki-lint.ps1` TDD 驗證紀錄。

### 個人簡介與知識庫方法論
- [[about-me|關於我：雲端與 DevOps 學習筆記]] — 個人雲端學習方向與透過 Branch + PR 流程安全更新網站的實作紀錄。
- [[welcome-to-llm-wiki|開始使用 Obsidian + LLM Wiki + Quartz 部落格]] — 本網站的寫作、本地審查與自動發佈流程總覽。
- [[llm-wiki|LLM Wiki 知識庫工作流]] — 常青概念頁：透過 Ingest / Publish / Query / Lint 維持知識網健康度。

---

## 探索方式

- 使用左側 **檔案導覽（Explorer）** 或 **搜尋列** 快速瀏覽與檢索內容。
- 使用右側 **關聯圖譜（Graph View）** 與 **反向連結（Backlinks）** 查看文章與概念之間的關聯。
- 點擊文章上方的 **標籤（Tags）** 依技術主題篩選系列文章。
