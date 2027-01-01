---
title: "AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC"
description: "記錄 AWS CloudFormation 單元一（動作 1～5）實作：在雪梨區域（ap-southeast-2）拆解 v1_s3_vpc.yaml 的 Parameters、!Sub、!Ref 與 Outputs，一次建立包含 S3 與完整 VPC 網路的 10 項雲端資源，並以 Template Studio 視覺化核對連線圖。"
date: 2026-12-31
updated: 2027-01-01
type: article
tags:
  - aws/architecture
  - devops/ci-cd
  - notes/workflow
draft: false
aliases:
  - "AWS CloudFormation 基礎設施即程式碼"
  - "CloudFormation 實作筆記"
---

先前在 [[aws-classic-architecture-ten-chapters|AWS 十章實作]] 裡，每一座 S3 儲存貯體、VPC 子網路、路由表與安全群組都是透過主控台一步步手動點出來的。手動操作很適合第一次認識服務，但只要環境需要重建第二套、或交給團隊維護，就很容易漏勾設定或清場漏刪。

**CloudFormation** 就是 AWS 原生的 **基礎設施即程式碼（IaC，Infrastructure as Code）** 工具——把整套雲端建築藍圖寫進一份 YAML 檔案，交給系統自動排程建立與清理。這篇整理 **單元一（動作 1～5）** 的實作重點。

> **進度與隱私說明**：本篇記錄已完成的單元一（動作 1～5，實際部署專案 `CloudFormation-test` 位於雪梨區 `ap-southeast-2`）；後續單元二至單元六（動作 6～17）尚未完成，後續補齊後再更新。文中不含任何 12 碼 AWS 帳號 ID 或真實資源 ID，截圖已裁切或遮蔽相關資訊。

---

## 一、看懂 `v1_s3_vpc.yaml` 四大核心寫法（動作 1～2）

把主控台區域固定在雪梨區（`ap-southeast-2`）後，檢視 `v1_s3_vpc.yaml` 這份雲端藍圖，核心結構由四個常用寫法組成：

| 寫法 / 區塊 | 白話作用 | 範本中的實際用途 |
|---|---|---|
| **`Parameters`**（參數） | 把會變動的名稱抽成變數 | 宣告 `ProjectName`（預設 `course-site`），換專案時不必重改整份範本 |
| **`!Sub`**（字串組合） | 像填空題一樣動態拼字串 | 用 `${ProjectName}-photos-${AWS::AccountId}` 自動組出全球唯一的 S3 儲存貯體名稱 |
| **`!Ref`**（資源引用） | 自動抓取其他資源剛建好的 ID | 讓子網路、路由表與安全群組自動引用 `AppVPC`，不用手動複製貼上 |
| **`Outputs`**（輸出） | 把部署完最常用的結果整理成清單 | 輸出 `PhotoBucketName`、`VpcId`、`PublicSubnetId`、`WebSecurityGroupId` 共 4 筆值 |

---

## 二、上傳範本建立堆疊與 10 項資源連線圖（動作 3～5）

上傳 `v1_s3_vpc.yaml` 建立堆疊 **`course-site-stack`**（參數維持 `course-site`）後，CloudFormation 會在「事件」分頁依序回報 `CREATE_IN_PROGRESS`，短短數十秒內全部完成並轉為綠色 **`CREATE_COMPLETE`**。

一次建好的 **10 項資源** 如下（1 座儲存貯體 ＋ 9 項完整 VPC 網路元件）：

```mermaid
flowchart TB
  Bucket["S3: PhotoBucket (獨立存放照片)"]
  subgraph VPC["AppVPC (獨立私有網路)"]
    PubSub["公有子網路 PublicSubnet"]
    PrivSub["私有子網路 PrivateSubnet"]
    RT["公有路由表 PublicRouteTable"]
    Route["預設路由 PublicDefaultRoute (0.0.0.0/0 -> IGW)"]
    Assoc["子網路路由關聯"]
    SG["Web 安全群組 WebSecurityGroup"]
  end
  IGW["網際網路閘道 InternetGateway"]
  Attach["IGW 掛載 VPCGatewayAttachment"]

  Attach --- VPC
  Attach --- IGW
  RT --> Route --> IGW
  RT --> Assoc --> PubSub
```

1. **驗收資源與輸出（動作 4）**：於「資源」分頁逐一核對 10 項資源皆達 `CREATE_COMPLETE`，再於「輸出」分頁確認 4 筆 `Outputs` 正確產生。
2. **視覺化核對（動作 5）**：從「範本」分頁打開 **Template Studio** 切換至「畫布」檢視，可以直接核對 `AppVPC` 與子網路、路由表、安全群組及 `InternetGateway` 之間的包含與連線關係，與手動查表相比一目了然。

「資源」分頁共 10 項，畫面拍到前 6 項，狀態都是 `CREATE_COMPLETE`：

![[cloudformation-stack-resources.png|course-site-stack 資源分頁，列出的資源狀態皆為 CREATE_COMPLETE]]

「輸出」分頁的 4 筆 `Outputs`：

![[cloudformation-stack-outputs.png|course-site-stack 輸出分頁，列出儲存貯體、子網路、VPC 與安全群組共 4 筆輸出]]

Template Studio 畫布上的資源連線：

![[cloudformation-template-studio.png|Template Studio 畫布，顯示 AppVPC 內的子網路、路由表、安全群組與外部連線]]

---

## 三、與後續實作的銜接

這套 YAML 範本建站思維也直接銜接到後面的 [[aws-rds-postgresql-practice|Amazon RDS 上雲實作]]：開課前先上傳一份 `cxcxc-rds-lab.yaml` 就能一鍵備齊 VPC、雙 AZ 私有子網路、應用主機與 IAM 角色，課程結束後刪除堆疊就能整批收乾淨。本篇單元二至單元六（動作 6～17）後續完成後會持續補齊。

---

## 相關閱讀

- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]
- [[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]]
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
