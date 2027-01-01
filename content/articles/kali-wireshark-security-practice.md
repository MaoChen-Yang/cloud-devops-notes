---
title: "Kali Linux 與 Wireshark 封包分析"
description: "整理授權實驗環境中的網路協定基礎、資訊蒐集與弱點掃描觀念、Wireshark 顯示過濾器與 ARP／ICMP／DNS／UDP／FTP／HTTP 封包判讀，以及對應的企業與個人資安防護策略。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - security/analysis
  - security/network
  - notes/workflow
draft: false
aliases:
  - "Kali Linux 與 Wireshark 封包分析"
  - "Wireshark 封包分析與資安防護"
---

想做好系統防護，只會開防火牆還不夠，還得看得懂網路線上實際跑了什麼封包、知道服務暴露了哪些面，以及出事時怎麼從流量裡找出蛛絲馬跡。這篇從網路模型基礎出發，整理在授權實驗環境中練習過的資訊蒐集觀念、弱點掃描工具、Wireshark 封包判讀（ARP、ICMP、DNS、UDP、FTP、HTTP），以及對應的防禦作法。

> **安全與截圖說明**：所有檢測練習皆限於隔離的授權實驗環境；本文聚焦於原理、判讀與防禦，不提供可直接套用的入侵、後門、暴力破解或中間人攻擊步驟，亦不公開任何實際目標、帳號、密碼或原始封包內容。截圖中的封包取自自己的實驗環境，本機位址已遮蔽。

---

## 一、看懂封包前的網路地基（OSI、Ethernet 與 TCP/IP）

打開封包分析工具時，畫面上展開的每一層標頭其實就對應 **OSI 七層模型** 與 **TCP/IP 協定堆疊**：

- **第二層（資料連結層／Ethernet）**：區域網路內靠 48-bit **MAC 位址**（前 3 bytes 為廠商代碼 OUI）遞送訊框，遇到跨網段時再交給預設閘道；同條實體線也能靠 **802.1Q VLAN** 切開廣播域。
- **第三層（網路層／IP 與 ICMP）**：靠 **IPv4／CIDR 子網路遮罩** 決定路由路徑；**ICMP** 封裝在 IP 裡，用來傳遞錯誤回報與 `ping` 探測（Echo Request 為 Type `8`、Echo Reply 為 Type `0`）。
- **第四層（傳輸層／TCP 與 UDP）**：**TCP** 透過三向交握（`SYN → SYN-ACK → ACK`）、序號與重傳機制保證可靠傳輸；**UDP** 不建連線、標頭精簡，適合 DNS 查詢或即時串流等低延遲場景。

---

## 二、Wireshark 過濾邏輯與常見協定判讀

**Wireshark（開源封包分析工具）** 主畫面把資訊分成三塊：上方的封包列表（Packet List）、中間依協定分層展開的封包細節（Packet Details），以及最下方原始十六進位與 ASCII 內容（Packet Bytes）。

### 1. Capture Filter vs. Display Filter
背景網路隨時充滿廣播與系統雜訊，用對過濾器才能快速聚焦：
- **擷取過濾（Capture Filter）**：在抓封包當下就先篩掉不要的流量，省記憶體與硬碟，但條件設錯時漏抓的封包無法回頭補救。
- **顯示過濾（Display Filter）**：全部先留存下來，事後在過濾列用 `[協定].[欄位] [運算子] [值]`（如 `==`、`!=`、`and`、`or`、`not`）反覆縮小範圍，適合除錯分析。

常用顯示過濾範例（以通用網段 `192.0.2.0/24` 為例）：
- `arp.opcode == 1`：只看 ARP 廣播查詢封包（排除回覆）。
- `dns.qry.name contains "example"`：篩出特定網域的 DNS 查詢。
- `tcp.flags.syn == 1 and tcp.flags.ack == 0`：觀察新建立的 TCP 連線請求。
- `tcp.flags.reset == 1`：找出被異常中斷（RST）的連線。

### 2. ARP、ICMP、DNS 與 UDP 封包判讀
- **ARP 與 Ping 排錯差異**：同網段 `ping` 不存在的主機時，Wireshark 會看到本機反覆廣播 `ARP Request` 卻收不到 `ARP Reply`，終端機回報「目的地主機無法連線」；跨網段 `ping` 不存在的主機時，封包會先交給閘道往外送，最後回報「要求等候逾時」。
- **DNS 與 UDP（Port 53）**：標準查詢走 `UDP 53`（Zone Transfer 或超大回應改走 `TCP 53`）。封包內可核對 `Transaction ID` 配對查詢與回應、`QR` 旗標（`0` 為查詢、`1` 為回應）與 `RCODE`（查無域名時回傳 `NXDOMAIN`）。二次查詢同網域看不到封包通常是命中本機 DNS 快取，清除快取後才會重新發出查詢。

### 3. FTP 與 HTTP 明文協定的風險驗證
- **FTP（TCP 21 控制通道 + TCP 20 資料通道）**：區分主動模式與被動模式，在封包中可直接看到狀態碼（如 `220` 就緒、`230` 登入成功、`530` 驗證失敗）與未加密的指令互動。
- **HTTP（TCP 80）**：觀察請求方法（`GET`、`POST` 等）、Host／User-Agent 標頭與狀態碼分類（`2xx` 成功、`3xx` 轉址、`4xx` 用戶端錯誤、`5xx` 伺服器錯誤）。
- **實務啟示**：透過 Wireshark 檢視傳統 FTP 與 HTTP 封包最直接的體會，就是**明文傳輸在區網或中繼節點毫無隱私可言**，正式環境務必改用 **SFTP／FTPS** 與 **HTTPS（TLS 加密）**。

用 `arp` 篩選，`192.168.122.99` 不存在，所以只有重複的詢問、沒有回應：

![[wireshark-arp.png|Wireshark 以 arp 篩選，詢問不存在主機的 ARP 封包沒有收到回應]]

用 `dns or icmp` 篩選，先查詢網域，再 `ping` 查到的位址：

![[wireshark-dns-icmp.png|Wireshark 以 dns or icmp 篩選，顯示 DNS 查詢、回應與 ping 往返封包]]

查詢不存在的名稱，回應為 `No such name`（`NXDOMAIN`）：

![[wireshark-dns-nxdomain.png|Wireshark 顯示 DNS 回應 No such name]]

HTTP 請求的分層，右側可以直接讀到明文的標頭內容：

![[wireshark-http-plaintext.png|Wireshark 顯示 HTTP GET 請求的各層協定與明文內容]]

---

## 三、授權環境的資訊蒐集與弱點掃描觀念

在進行防禦盤點或授權滲透測試前，評估系統暴露面分成兩大步驟：

### 1. 被動蒐集 vs. 主動蒐集
- **被動資訊蒐集（Passive Reconnaissance）**：不直接向目標主機送出探測封包，而是透過公開紀錄（如 DNS 查詢紀錄、網站歷史存檔與公開搜尋語法）盤點組織對外暴露了哪些子網域或過期頁面，避免無意間把測試頁或設定檔留在搜尋引擎索引中。
- **主動資訊蒐集（Active Reconnaissance）**：在取得授權的隔離網段內，透過主機存活探測與連接埠掃描（如 `nmap`）盤點主機開了哪些不必要的埠口與版本資訊，作為後續「關閉多餘服務、縮小攻擊面」的依據。

### 2. 弱點資料庫與自動化掃描
弱點掃描工具能協助維運人員快速找出**已知漏洞**（但無法直接擋住尚未揭露的零日漏洞 0-day）：
- **常見漏洞追蹤來源**：全球通用的 **CVE（MITRE 編號）**、台灣的 **TWCERT/CC** 與 **HITCON ZeroDay**，以及針對開源相依套件的 Google **OSV**。
- **掃描工具分工**：
  - **主機／網路型掃描**：例如自建開源的 **OpenVAS（Greenbone / GVM）**（由掃描引擎 `ospd-openvas`、管理服務 `gvmd` 與 Web 介面 `gsad` 組成）或商業工具 Nessus，用來全面檢查系統套件與組態弱點。
  - **網頁型掃描**：例如輕量級的 **Nikto**，快速檢查 Web 伺服器是否暴露危險預設檔案、過舊版本或缺少安全標頭。

---

## 四、常見網路威脅原理與分層防護對策

理解封包與服務弱點後，核心目標仍是把防護落實到網路、主機與帳號三層：

| 威脅面向 | 風險原理（概念） | 實務防護與偵測對策 |
|---|---|---|
| **區域網路欺騙與竊聽** | ARP 與傳統 DHCP 缺乏來源驗證，惡意節點可能干擾流量或冒充閘道 | 交換器啟用 Port Security、重要主機設靜態 ARP 綁定、全面採用 TLS／VPN 加密並留意憑證異常警告 |
| **服務漏洞與不當暴露** | 過舊服務版本、預設帳密或未修補的弱點可能遭遠端利用 | 定期更新修補、關閉不必要連接埠、最小權限隔離，並搭配定期弱點掃描與容器映像檔掃描 |
| **弱密碼與暴力嘗試** | 簡單密碼或跨站重複密碼容易被字典與自動化腳本猜中 | 強制密碼複雜度、登入失敗鎖定（如 `fail2ban`）、全面導入 **2FA／TOTP** 或無密碼 **Passkey（FIDO2／WebAuthn）** |
| **DNS 與連線隱私外洩** | 明文 DNS 查詢與未加密連線可能暴露存取紀錄 | 啟用 **DoT（DNS over TLS）** 或 **DoH（DNS over HTTPS）**，公用網路搭配可信賴的加密通道 |
| **縱深防禦與事後追查** | 單一防護被繞過時需要能即時發現與追查根因 | 結合防火牆、IDS／IPS、WAF、端點防護與集中日誌（SIEM），並透過雜湊比對與沙盒機制分析可疑檔案 |

在自己的虛擬機之間做連接埠掃描，用 `tcp.flags.syn == 1 && tcp.flags.ack == 0` 篩選。同一來源在極短時間內對大量不同埠送出 `SYN`，就是典型的掃描特徵：

![[wireshark-syn-scan.png|Wireshark 顯示同一來源對多個連接埠連續送出 SYN 封包]]

---

## 相關閱讀

- [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]]
- [[linux-server-vmware-practice|Linux Server 與 VMware 虛擬化實作]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
