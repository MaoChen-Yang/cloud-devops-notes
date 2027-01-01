---
title: "看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組"
description: "用封閉社區與門禁比喻拆解 AWS VPC、子網路、路由表、IGW、NAT Gateway 與安全群組的分工，結合 AWS 十章實作與 Luanti 安全群組攻防經驗，並附互動式 VPC 封包闖關小遊戲。"
date: 2026-12-30
updated: 2027-01-01
type: article
tags:
  - aws/architecture
  - security/network
  - notes/workflow
draft: false
aliases:
  - "看懂 AWS VPC"
  - "AWS VPC 白話解析"
  - "VPC 社區門禁比喻"
---

剛接觸雲端網路時，最容易被一串縮寫淹沒：**VPC、Subnet、Route Table、IGW、NAT Gateway、Security Group**。每個詞單看都像教科書定義，合在一起卻常不知道「封包到底卡在哪裡」。

把整個 AWS 雲端網路想像成一座**自己蓋的封閉式社區**，每個元件對應到現實生活裡的門牌、路標、大門與警衛，整個架構就會清楚很多。這篇整理六大核心元件的白話分工，結合 [[aws-classic-architecture-ten-chapters|AWS 十章實作]] 與 [[luanti-r5-monitoring-postmortem|Luanti 攻防演練]] 真正踩過的坑，文末也附上一個可以直接在網頁上動手測試封包路徑的互動小遊戲。

> **隱私與截圖說明**：文內僅使用通用範例網段（如 `10.0.0.0/16`）與角色代號 `R1`～`R7`，不含 AWS 帳號 ID、真實公開 IP、Email 或內部資訊；實作截圖已裁切或遮蔽相關資訊。

---

## 一、先看全貌：封包從外網進到私有主機再回來的路線

```mermaid
flowchart LR
  User["外網訪客 (Internet)"]
  IGW["網際網路閘道 (IGW / 社區正大門)"]
  RT_Pub["公有路由表 (0.0.0.0/0 -> IGW)"]
  PubSub["公有子網路 (前院：代理伺服器 / NAT Gateway)"]
  SG["安全群組 (主機門口的警衛 / 有狀態)"]
  RT_Priv["私有路由表 (0.0.0.0/0 -> NAT Gateway)"]
  PrivSub["私有子網路 (後院：EC2 應用主機)"]

  User <-->|"1. 對外進出"| IGW
  IGW <-->|"2. 查公有路標"| RT_Pub
  RT_Pub <-->|"3. 轉送前院"| PubSub
  PubSub -->|"4. 經代理轉發 / 檢查入站"| SG
  SG <-->|"5. 核准放行 (回程自動通行)"| PrivSub
  PrivSub -.->|"6. 主動連外更新"| RT_Priv
  RT_Priv -.->|"7. 交由 NAT 轉址出去"| PubSub
```

如果把一個網路請求看成一封寄到社區的掛號信，它必須依序通過 **大門（IGW）→ 路標（Route Table）→ 前院（Public Subnet）→ 門口警衛（Security Group）→ 後院住戶（Private Subnet EC2）**，缺任何一環都會直接迷路或被擋在門外。

---

## 二、用社區門禁一次拆解六大元件

### 1. VPC（Virtual Private Cloud，虛擬私有雲）
- **白話比喻**：自己在雲端圈起來的一整座**獨立封閉社區**。
- **實際在做什麼**：定義整座社區可用的內部門牌號碼範圍（例如 `10.0.0.0/16` 這個 **CIDR 網段**，代表總共有 65,536 個私有 IP 可以分配）。不同 VPC 之間預設完全隔離，就像隔壁社區的住戶不能直接走進你家院子。
- **實作體會**：AWS 雖然會附贈一個預設 VPC（`172.31.0.0/16`），但所有預設子網路都直接對外開放。正式練習（如 [[aws-classic-architecture-ten-chapters|AWS 十章第 5 章]] 的 `course-site-vpc`）都會自己切一座 `10.0.0.0/16` 的新社區，網路邊界才抓得準。

### 2. 子網路（Subnet：公有子網路 vs 私有子網路）
- **白話比喻**：社區裡劃分出來的**「前院」與「後院」街區**，而且通常會跨兩個不同區域（**AZ，Availability Zone，可用區域**）分散風險，避免單一機房停電就整站掛掉。
- **實際在做什麼**：把 VPC 的大網段切成小塊（例如 `10.0.1.0/24` 當公有、`10.0.10.0/24` 當私有）。
  - **公有子網路（Public Subnet）**：放需要直接面對外網的設施，例如反向代理、負載平衡器（ALB）或 NAT Gateway。
  - **私有子網路（Private Subnet）**：放真正跑程式的 EC2 主機或資料庫，**不配公開 IP**，外網無法直接敲門。
- **關鍵觀念**：一個子網路是不是「公有」，**不是看名字取叫 Public**，而是看它綁定的路由表有沒有把對外流量指到 IGW。

### 3. 路由表（Route Table）
- **白話比喻**：插在每個街區出口的**交通路標**，告訴封包「要去哪個地址，該往哪條路轉」。
- **實際在做什麼**：每張路由表都預設有一條 `local` 規則（例如 `10.0.0.0/16 → local`），代表社區內部的機器本來就找得到彼此。真正決定對外出口的是預設路由 `0.0.0.0/0`（代表「社區以外的所有網際網路位址」）：
  - **公有路由表**：`0.0.0.0/0 → IGW`（往外網的信全部送去正大門）。
  - **私有路由表**：`0.0.0.0/0 → NAT Gateway`（後院住戶想往外寄信，先交給前院的代辦櫃檯轉寄）。

### 4. 網際網路閘道（IGW，Internet Gateway）
- **白話比喻**：社區唯一的**雙向正大門**。
- **實際在做什麼**：掛在 VPC 上的免費雲端閘道，負責讓具有公開 IP 的資源可以跟網際網路雙向溝通。一個 VPC 最多只掛一個 IGW；沒裝這扇門，整個社區就完全與世隔絕。

### 5. NAT 閘道（NAT Gateway，Network Address Translation）
- **白話比喻**：設在前院（公有子網路）的**「只出不進」代辦櫃檯**。
- **實際在做什麼**：私有子網路裡的 EC2 沒有公開 IP，但如果它需要主動連到外網下載系統安全更新或拉 Docker 映像檔，就需要把封包交給公有子網路的 NAT Gateway。NAT 會換成自己的公開 IP 幫它出去拿資料、再原路帶回給私有主機；但外網陌生人想主動從這條路連進私有主機，會被直接擋下。
- **成本提醒**：IGW 免費，但 **NAT Gateway 是按小時加上流量計費的**。做單機學習練習時（像 [[aws-classic-architecture-ten-chapters|AWS 十章第 5 章]]），若暫時用不到私有子網路主動連外，建立 VPC 時可以把 NAT Gateway 選為「無」，能直接避開最常見的雲端帳單地雷。

### 6. 安全群組（Security Group，SG）
- **白話比喻**：直接站在每台 EC2 門口的**「有狀態（Stateful）」門禁警衛**。
- **實際在做什麼**：控制這台機器允許哪些來源、走哪個協定與連接埠（Port）進出，屬於**白名單制（預設全拒絕，寫了才放行）**。
  - **有狀態（Stateful）的意思**：只要警衛檢查過**入站（Inbound）**放這封信進來，**回程的出站（Outbound）回應會自動放行**，不需要另外寫一堆回程規則。
  - **鏈式授權技巧**：私有子網路 EC2 的安全群組不需要寫死 IP，可以直接把入站來源設為「前院代理伺服器／負載平衡器的 Security Group ID」，只放行自家前院轉進來的流量。

| 元件 | 社區比喻 | 所在層級 | 核心任務 | 計費注意 |
|---|---|---|---|---|
| **VPC** | 獨立封閉社區 | 區域（Region） | 劃出專屬私有網段（CIDR）與隔離邊界 | 免費 |
| **Subnet** | 前院 / 後院街區 | 可用區域（AZ） | 區分對外暴露層與內部運算層 | 免費 |
| **Route Table** | 路口路標 | 綁定子網路 | 決定 `0.0.0.0/0` 該送往 IGW 或 NAT | 免費 |
| **IGW** | 雙向正大門 | 掛載於 VPC | 連接 VPC 與網際網路 | 免費 |
| **NAT Gateway** | 只出不進代辦櫃檯 | 公有子網路 | 讓私有主機主動連外，同時阻擋外網主動進入 | **按小時 + 流量計費** |
| **Security Group** | 門口有狀態警衛 | 綁定主機介面（ENI） | 依來源與埠號白名單控管進出流量 | 免費 |

---

## 三、兩次實作踩坑：把網路觀念變成排錯直覺

觀念背得再熟，真正出狀況時才知道有沒有吸收進去。下面兩個實際案例，都直接跟 VPC 和安全群組有關：

### 案例一：AWS 十章實作——刪掉一條 HTTP 80 規則，如何從外到內破案？
在 [[aws-classic-architecture-ten-chapters|AWS 十章實作]] 中，第 5 章自建了 `course-site-vpc`（`10.0.0.0/16`、跨 2 個 AZ、2 公有＋2 私有子網路），公有路由表接上 IGW、刻意不開 NAT 省費，安全群組只開放對外的 `HTTP 80` 與限定 AWS Instance Connect 前綴清單的 `SSH 22`。

到了第 9 章故意把安全群組的 `HTTP 80` 入站規則刪掉後，整條排錯證據鏈非常典型：
1. **最外層先叫**：每 5 分鐘模擬瀏覽器敲門的 Synthetics 金絲雀成功率歸零，回報 **`ERR_CONNECTION_TIMED_OUT`**（注意：不是 `Connection Refused`，代表封包連回音都沒有，多半卡在網路或防火牆）。
2. **往內看伺服器日誌**：查詢 CloudWatch Logs Insights，發現故障期間 **Nginx 日誌筆數為 `0`**。這直接反證封包「根本沒碰到 EC2 裡的 Nginx」，問題鎖定在主機外圍的網路或安全群組。
3. **查稽核紀錄抓兇手**：翻開 CloudTrail，立刻抓到 `RevokeSecurityGroupIngress` 事件，確認是安全群組入站規則被移除；把 `HTTP 80` 補回後，四組告警馬上恢復綠燈。

`course-site-vpc` 的資源對應圖，以及規則被刪後金絲雀回報的逾時：

![[aws-vpc-resource-map.png|course-site-vpc 資源對應圖，顯示子網路、路由表與網際網路閘道的連線]]

![[aws-canary-timeout.png|金絲雀成功率掉到 0%，錯誤為 ERR_CONNECTION_TIMED_OUT]]

### 案例二：Luanti 攻防實戰——不開 SSH 門，以及安全群組被清空的即時反應
在 [[luanti-r5-monitoring-postmortem|Luanti 遊戲伺服器攻防演練]] 中，團隊把遊戲主機架在雪梨區域，安全群組採取極簡暴露策略：
- **對外只開遊戲用的 `UDP 30000`**，完全不開 `SSH 22`；平時維運全部改走 **AWS SSM Session Manager**（靠主機的 IAM Role 主動跟 AWS 端點溝通，不需對外開管理埠）。
- 第二波互攻時，敵對組兩度清空安全群組的入站規則，導致玩家封包直接被擋在門外。所幸監控端部署了 `luanti-g4-sg-change` 異動告警（全場觸發 4 次）與外部 `UDP 30000` 偵測，在 **1～3 分鐘內**就寄信通知，由負責網路與防火牆的 `R3` 迅速補回規則恢復服務。
- 這場實戰也印證了一件事：**安全群組是第一道也是最容易被誤改的防線**——除了遵循最小開放原則，更應該把安全群組異動納入自動化告警。

最小開放規則的例子，取自十章實作的 `course-site-web` 安全群組，只有 HTTP 80 與限定來源的 SSH 22：

![[aws-security-group-rules.png|course-site-web 安全群組的 2 條傳入規則，分別是 SSH 與 HTTP]]

Luanti 環境的 `luanti-g4-sg-change` 告警設定，1 分鐘內有 1 次異動就會觸發（拍攝時狀態已恢復正常）：

![[aws-sg-change-alarm.png|CloudWatch 警示清單中的 luanti-g4-sg-change，條件為 SecurityGroupChange 大於等於 1 次]]

---

## 四、動手玩一次：VPC 封包闖關小遊戲

看完觀念之後，直接用底下的純前端互動遊戲走一遍封包路線。遊戲包含 5 個關卡（架構拼裝、公有路由、安全群組有狀態門禁、NAT 私有出站、實戰排錯），支援電腦滑鼠拖曳與手機點擊放置，答錯會有白話提示、答對會有封包動畫並計分：

- 👉 [點此全螢幕開啟 VPC 封包闖關小遊戲](../static/vpc-packet-game.html)（手機建議點此開啟，畫面更寬敞）

<div style="margin: 1.25rem 0; border-radius: 12px; overflow: hidden; border: 1px solid rgba(143, 159, 169, 0.35); box-shadow: 0 8px 24px rgba(0,0,0,0.12);">
  <iframe
    src="../static/vpc-packet-game.html"
    title="VPC 封包闖關互動小遊戲"
    loading="lazy"
    style="width: 100%; height: 780px; border: 0; display: block; background: #0f172a;"
  ></iframe>
</div>

---

## 相關閱讀

- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]
- [[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC]]
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]]
- [[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]
- [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
