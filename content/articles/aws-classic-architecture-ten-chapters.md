---
title: "在 AWS 上從零蓋一座經典架構：十章實作紀錄"
description: "記錄我在 AWS 雪梨區域（ap-southeast-2）透過主控台親手跑完十章、47 個動作的實作過程：從開專案設預算、建私有 S3 倉庫、劃 VPC 網路、開 EC2 跑網站、架監控與日誌破案，到最後反序清場歸零只留預算告警。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - aws/architecture
  - notes/workflow
draft: false
aliases:
  - "在 AWS 上從零蓋一座經典架構：十章實作紀錄"
  - "AWS 十章實作"
  - "AWS 經典架構"
---

這篇是我自己在 **AWS 雪梨區域（`ap-southeast-2`）** 透過網頁主控台（AWS Management Console），一步一步跑完 **十章、47 個實作動作** 的學習紀錄。

整個練習走完一圈，就像從空地開始幫一個新部門蓋房子、接水電、開門營業、裝監視器，甚至還故意製造一次故障來練習破案；最後再把整棟建築照順序拆乾淨，**只留下每月預算提醒**守住荷包。

> **隱私與截圖說明**：這篇只記錄我實際做過的服務、步驟與數字，不放 AWS 帳號 ID、個人 Email 或公開 IP；文中截圖已裁切或遮蔽相關資訊。

---

## 一、先用一個社區比喻看懂整個架構

一開始面對一堆英文縮寫很容易頭昏，我自己是用「蓋社區」來記這十章碰到的所有東西：

- **新部門的獨立帳本（AWS Project：`course-site`）**＋**荷包警戒線（AWS Budgets）**：先開好專屬空間跟每月 **US\$5** 的預算提醒，才不怕練到一半帳單爆炸。
- **不對外開放的倉庫（Amazon S3）**：專門放課程照片這種靜態大檔，門鎖死（封鎖所有公開存取），外面直接開網址只會看到 `AccessDenied`。
- **自己劃出來的獨立社區（Amazon VPC）**：不用 AWS 給的預設社區，自己切出公有跟私有街區（Subnet）、裝大門（Internet Gateway）、立路標（Route Table），再幫房子上門鎖（Security Group）。
- **會自動裝潢的房子（Amazon EC2 + User Data）**＋**臨時工作證（IAM Role）**：主機一開機就自動裝好 Docker、拉網站程式碼、拿著唯讀工作證去倉庫同步照片，自己把 Nginx 網站跑起來。
- **站內站外雙重監視器（CloudWatch + SNS + Synthetics 金絲雀）**：主機內部看 CPU、記憶體跟 Nginx 日誌，外部每 5 分鐘派模擬瀏覽器去敲門，出事就靠雲端廣播站（SNS）寄信。
- **雲端行車紀錄器（AWS CloudTrail）**：誰在幾點幾分改了哪條規則，通通記下來，網站突然連不上時就靠它破案。

![[aws-ten-chapters-overview.png|AWS 上雲實作十章總覽圖，從專案與預算、團隊成員一路到稽核破案與清場收尾]]

---

## 二、十章、47 個動作實作回顧

下面是我逐章跑完 47 個動作的整理，每一章我只留最關鍵的實作內容跟一句最深的收穫：

| 章節 | 主題與用到的工具 | 動作數 | 我實際做了什麼、學到什麼 |
|---|---|---|---|
| **第 1 章** | 建立專案與預算（AWS Projects、AWS Budgets） | 動作 01～05（5 個） | 建好 `course-site` 專案、確認區域在雪梨（`ap-southeast-2`）、看完免費額度與抵用金，馬上建好 **US\$5** 每月預算提醒（`course-site-monthly`）。**學到**：上雲第一件事不是開機器，是先把帳本分乾淨、把預算警戒線拉起來。 |
| **第 2 章** | 邀請團隊成員（AWS Settings 團隊管理） | 動作 06～08（3 個） | 看懂擁有者（管帳單跟成員）與一般成員（只管被授權專案）的差別，發出一封只勾選 `course-site` 的邀請並確認狀態為「擱置中 • 14 天後過期」。**學到**：新版體驗直接用邀請制管人，不用像以前那樣手動建一堆固定帳密。 |
| **第 3 章** | 從 GitHub 試跑網站（GitHub Codespaces + Docker） | 動作 09～13（5 個） | 檢視 `cxcxc-io/course-site` 的 `Dockerfile`、開雲端開發環境（Codespace）看 `git log`，用 `docker build`（8.2 秒完成）跟 `docker run -p 8080:80` 跑起 Nginx 確認首頁，驗完立刻刪掉 Codespace。**學到**：程式碼跟大照片要分開放，所以這階段照片破圖很正常；用完的雲端開發機也要隨手刪掉。 |
| **第 4 章** | 把課程照片放上雲端倉庫（Amazon S3） | 動作 14～18（5 個） | 在雪梨建好私有儲存貯體（`course-site-photos-*`），維持「封鎖所有公開存取」，建 `photos/aws-saa/` 資料夾上傳兩張照片，直接開物件網址驗證出現 `AccessDenied`。**學到**：靜態大檔放 S3 預設就是鎖起來的，千萬別為了省事把整個桶開成公開。 |
| **第 5 章** | 替網站劃自己的網路（VPC、Route Table、IGW、Security Group） | 動作 19～23（5 個） | 先看懂預設 VPC（`172.31.0.0/16`）為什麼不適合正式用，再用精靈自建 `course-site-vpc`（`10.0.0.0/16`、2 AZ、2 公有＋2 私有子網路），**刻意把 NAT 閘道跟 VPC 端點都選「無」避免按小時收費**；確認公有路由表有 `0.0.0.0/0 → IGW`、開啟公有子網路自動給公有 IPv4，並建安全群組只開 HTTP 80（對外）與限 AWS Instance Connect 前綴清單的 SSH 22。**學到**：網路規劃除了通不通，更要注意省錢地雷跟最小開放原則。 |
| **第 6 章** | 把網站開在虛擬機上（IAM Role、EC2、User Data、Instance Connect） | 動作 24～27（4 個） | 建好只帶 `AmazonS3ReadOnlyAccess` 的臨時工作證（`course-site-role`），開一台 Amazon Linux 2023 `t3.micro`、不建 `.pem` 金鑰對，貼上開機腳本（User Data）讓它 125.37 秒內自動裝好 Docker、從 S3 同步照片並啟動 Nginx 容器。中間遇到瀏覽器讀不懂 `.heic` 破圖，把照片轉成 `.jpg` 重同步就修好了，最後用免金鑰的 EC2 Instance Connect 進機確認本機 HTTP `200`。**學到**：給主機掛 IAM Role 遠比在機器裡塞帳密安全，開機腳本也能讓建站變得很省力。 |
| **第 7 章** | 資源監控與告警演練（SNS、CloudWatch Alarms、Synthetics 金絲雀） | 動作 28～31（4 個） | 建好 SNS 通知主題（`course-site-alarms`）並點開信箱確認訂閱；替 EC2 設了 `CPUUtilization > 80%` 與 `StatusCheckFailed >= 1` 兩組警報，再架一隻每 5 分鐘開 Chrome 從外部訪問 `/aws-saa.html` 的金絲雀（`course-site-heartbeat`，成功率 100%）。最後故意用 `yes` 把兩顆 vCPU 壓到 **98.08%**，親眼看著警報轉紅燈、信箱實收 ALARM 信。**學到**：監控設完一定要自己演練一次，確定紅燈會亮、信真的寄得到才算數。 |
| **第 8 章** | 網站日誌與記憶體監控（CloudWatch Agent、Logs Insights、Metric Filter） | 動作 32～36（5 個） | 幫主機角色補上 `CloudWatchAgentServerPolicy`，裝好 CloudWatch Agent 把系統記憶體（約 33%～34%）跟 Nginx JSON 日誌送上雲端；造 3 筆 404 驗證查詢，用 Logs Insights 一行語法統計出狀態碼分布（`200: 18`、`404: 4`、`400: 2`）；最後建指標篩選 `{ $.status >= 400 }` 與 5 分鐘總和 `>= 10` 的警報，連打 15 次 404 實測收信。**學到**：裝了 Agent 才看得到作業系統裡面的記憶體跟程式日誌，還能把文字日誌直接轉成會響的警報。 |
| **第 9 章** | 模擬斷線與稽核破案（Synthetics、Logs Insights、AWS assistant、CloudTrail） | 動作 37～41（5 個） | 故意刪掉安全群組的 HTTP 80 規則模擬手滑事故：先是外部金絲雀成功率掉到 0% 出現 `ERR_CONNECTION_TIMED_OUT`，接著查 Logs Insights 發現近 5 分鐘一筆 Nginx 請求都沒有（反證封包被擋在門外），再請 AWS assistant 協助定位，最後到 CloudTrail 核對 `RevokeSecurityGroupIngress` 原始紀錄並加回 HTTP 80，四組警報全恢復綠燈。**學到**：破案要由外而內先找證據（金絲雀 → 日誌為 0 → CloudTrail），確認原因再動手修。 |
| **第 10 章** | 反序清場歸零（資源清理與成本治理） | 動作 42～47（6 個） | 照相依順序從外拆到內，把這趟建的所有資源清乾淨，確認 EC2 儀表板全數歸零，**只留下第一章的每月 US\$5 預算提醒**。**學到**：上雲練習一定要有收尾儀式，懂怎麼拆跟懂怎麼建一樣重要。 |

第 4 章直接開物件網址，被擋在門外：

![[aws-s3-access-denied.png|S3 物件網址回傳 AccessDenied]]

第 5 章建好的 VPC 資源對應圖：

![[aws-vpc-resource-map.png|course-site-vpc 資源對應圖，顯示 4 個子網路、路由表與網際網路閘道的連線]]

第 7 章壓測把 CPU 推到 98.08%，警報轉紅，信箱也收到通知：

![[aws-cpu-alarm-chart.png|CPUUtilization 曲線衝破 80% 門檻，狀態為警示中]]

![[aws-alarm-email.png|CloudWatch 警報通知信，course-site-cpu-high 由 OK 轉為 ALARM]]

第 9 章在 CloudTrail 找到的關鍵紀錄：

![[aws-cloudtrail-revoke.png|CloudTrail 的 RevokeSecurityGroupIngress 事件詳細資訊]]

---

## 三、收尾清場：我照這個反序把東西拆乾淨

以前剛碰雲端時，最怕亂刪刪不掉（被相依關係卡住），或是漏刪一個小東西月底收到帳單。第十章帶我走完一次標準的反序拆解，我覺得非常受用：

1. **先停刪金絲雀跟 4 組 CloudWatch 警報**：金絲雀是按次計費的，先關掉最省錢，也能避免等一下刪主機時警報信瘋狂洗版，確認警報歸零（`0`）。
2. **終止 EC2 主機**：把虛擬機終止掉，它佔用的網路介面（ENI）釋放出來後，後面拆 VPC 才不會卡住。
3. **清掉 3 個日誌群組跟 SNS 主題**：把金絲雀跟 Nginx 的日誌群組清成 `0`，SNS 通知主題也刪掉。
4. **刪除自建 VPC**：一口氣移掉 `course-site-vpc` 跟它的 9 個關聯資源（子網路、路由表、IGW、安全群組），確認只剩系統預設 VPC。
5. **清空再刪 2 組 S3 儲存貯體**：S3 桶一定要先清空裡面的檔案才能刪，我把照片桶跟金絲雀結果桶都清空刪掉，確認儲存貯體歸零（`0`）。
6. **刪除 IAM 角色並做最後盤點**：刪掉 `course-site-role`，打開雪梨 EC2 儀表板逐項確認——執行中主機 `0`、磁碟區 `0`、彈性 IP `0`、快照 `0`、負載平衡器 `0`，**唯一留下來的只有每月 US\$5 的預算提醒（`course-site-monthly`）**。

清場後的 EC2 儀表板。執行中的主機、磁碟區、彈性 IP、快照與負載平衡器都是 `0`；「執行個體」與「安全群組」仍各顯示 `1`：

![[aws-ec2-dashboard-zero.png|EC2 儀表板資源數量，執行中的執行個體為 0 台]]

S3 儲存貯體歸零：

![[aws-s3-buckets-zero.png|S3 一般用途儲存貯體為 0 個，畫面顯示已成功刪除儲存貯體]]

保留下來的每月預算提醒（第 1 章建立時的畫面）：

![[aws-monthly-budget.png|course-site-monthly 預算為 5 美元，已使用 0 美元]]

---

## 四、跑完十章的整體心得

這十章跑下來，最大的收穫不是背了多少 AWS 服務名稱，而是**把平常零散的概念串成一條真的會動的線**——原來 S3、VPC、IAM、EC2、CloudWatch、SNS 跟 CloudTrail 在一個小網站裡是這樣互相配合的。

特別是第九章「故意刪掉 HTTP 80 再靠日誌跟 CloudTrail 破案」，還有第十章「照順序清到全零只留預算」，讓我對「怎麼維運」跟「怎麼顧成本」有了很真實的手感。接下來我會繼續搭配準備 AWS SAA，把這些實作經驗慢慢沉澱成更多概念筆記。

---

## 相關閱讀

- [[aws-cloudformation-iac-practice|AWS CloudFormation 基礎設施即程式碼：用 YAML 範本一次建好 S3 與 VPC]]
- [[aws-rds-postgresql-practice|Amazon RDS 上雲實作：從私有網路隔離、IAM 驗證到時間點還原與唯讀複本]]
- [[aws-vpc-explained-with-practice|看懂 AWS VPC：用社區門禁拆解子網路、路由表、IGW、NAT 與安全群組]]
- [[luanti-r5-monitoring-postmortem|第一次守伺服器就被同學圍攻：我的監控攻防日記]]
- [[about-me|關於我：雲端與 DevOps 學習筆記]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
