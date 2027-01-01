---
title: "Cisco Lab 實作：NAT、ACL 與 IPSec VPN"
description: "整理 Cisco 網路資安與邊界技術的用途、標準設定順序與驗證方法：涵蓋 Dynamic NAT、PAT（Overloading）、Static NAT、Extended ACL、VTY SSH 強化與 Site-to-Site IPSec VPN（含 NAT 豁免共存設計）。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - network/cisco
  - security/network
  - notes/workflow
draft: false
aliases:
  - "Cisco Lab 實作：NAT、ACL 與 IPSec VPN"
  - "Cisco NAT ACL IPSec VPN"
---

網路接通之後，緊接著要解決三個邊界問題：「內部私有 IP 怎麼上網與對外提供服務（NAT）」、「哪些流量該放行或攔截（ACL）」，以及「跨網際網路的總分公司流量怎麼加密傳輸（IPSec VPN）」。這篇整理這三項技術的用途、標準設定順序與驗證方式；所有設備名稱、IP 網段（採 RFC 1918 私有位址與 RFC 5737 教學保留公有位址）、密碼與金鑰皆改為通用範例，不公開實際 Lab 參數。

> **隱私與截圖說明**：文中的密碼與預共享金鑰僅以 `<your-password>`、`<pre-shared-key>` 佔位表示；截圖來自 Packet Tracer 實驗環境，位址皆為實驗用。

---

## 一、NAT：Dynamic NAT、PAT 與 Static NAT

**NAT（Network Address Translation，網路位址轉換）** 讓使用私有位址（RFC 1918：`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`）的內部主機，能透過公有 IP 與外部網際網路通訊。判讀轉址表時會用到四個視角：
- **Inside Local**：內網主機自己的私有 IP。
- **Inside Global**：內網主機轉址後呈現在外網的公有 IP。
- **Outside Local / Outside Global**：外部目的主機在內網與外網視角看到的 IP（多數情境相同）。

### 三種 NAT 的用途比較

| 類型 | 對應關係 | 適用場景 | 核心特色 |
|---|---|---|---|
| **Dynamic NAT** | 自動多對多 | 有整段公有 IP 池的內網連外 | 從公有 IP 池依序分配，池子用滿時新連線無法轉址 |
| **PAT（NAT Overloading）** | 自動多對一 | 最常見的用戶端上網方案 | 同時轉換 IP 與 TCP／UDP 來源埠號，讓大量內網主機共用單一公有 IP |
| **Static NAT** | 固定一對一 | DMZ 區對外提供服務的伺服器 | 永久綁定單一私有 IP 與單一公有 IP，允許外部主動連入 |

### 標準設定順序（四步驟）
配置 Dynamic NAT 或 PAT 時，依序完成四個動作最不容易漏項：
1. 在連接內網與外網的介面分別標註 `ip nat inside` 與 `ip nat outside`。
2. 建立 ACL 選出需要轉址的來源網段。
3. （Dynamic NAT 專用）用 `ip nat pool` 定義公有 IP 池範圍；若採 PAT 介面共用可省略。
4. 以 `ip nat inside source ...` 綁定轉換規則（**PAT 務必在尾端加上 `overload`**）。

```text
! 介面標記（通用範例：內網 192.168.10.0/24、外網 203.0.113.1）
RouterA(config)# interface g0/0
RouterA(config-if)# ip nat inside
RouterA(config-if)# exit
RouterA(config)# interface g0/1
RouterA(config-if)# ip nat outside
RouterA(config-if)# exit

! 類型 A：Dynamic NAT（從公有 IP 池動態分配）
RouterA(config)# access-list 1 permit 192.168.10.0 0.0.0.255
RouterA(config)# ip nat pool PUB_POOL 203.0.113.10 203.0.113.20 netmask 255.255.255.0
RouterA(config)# ip nat inside source list 1 pool PUB_POOL

! 類型 B：PAT / NAT Overloading（多台內網主機共用外網介面 IP）
RouterA(config)# ip nat inside source list 1 interface g0/1 overload

! 類型 C：Static NAT（將 DMZ 伺服器 192.168.50.10 固定對應至 203.0.113.50）
RouterA(config)# ip nat inside source static 192.168.50.10 203.0.113.50
```

### 驗證與維運指令
- `show ip nat translations`：查看目前的轉換表（PAT 條目會額外顯示協定與埠號；Static NAT 條目即使無連線也會常駐）。
- `show ip nat statistics`：確認 Inside／Outside 介面指派是否正確，以及轉換命中（Hits）與逾期（Expired）統計。
- `clear ip nat translation *`：修改規則後清除快取中的動態條目（靜態條目不受影響）；排查封包流向時可短暫開 `debug ip nat`（`NAT:` 為去程、`NAT*:` 為回程），確認後隨即 `undebug all`。

Packet Tracer 實驗的轉換表與統計。`193.16.1.254` 搭配不同埠號的是 PAT 條目，最後一列沒有協定的是 Static NAT 常駐條目（實驗位址與上面的範例不同）：

![[cisco-nat-translations.png|show ip nat translations 列出 PAT、動態 NAT 與 Static NAT 條目，以及 show ip nat statistics 統計]]

---

## 二、Extended ACL：精細流量過濾與 VTY 安全強化

**ACL（Access Control List，存取控制清單）** 除了過濾穿越路由器的封包，也扮演「封包分類員」的角色（搭配 NAT 選轉址流量、搭配 VPN 選加密流量、搭配 VTY 控管遠端登入）。

相較 **Standard ACL**（編號 `1–99`）只比對來源 IP，**Extended ACL**（編號 `100–199` 或命名型 `ip access-list extended`）能同時比對 **協定類型（TCP／UDP／ICMP／IP）、來源 IP、目的 IP 與連接埠號**。

### 設定原則與套用位置
- **由上而下、命中即停**：限制最嚴格的單一主機或特定埠規則放最前面，較寬鬆的網段規則放後面。
- **末端隱含 `deny any`**：清單最後藏著一條看不見的「拒絕所有」，因此每份有效的過濾清單至少要有一條 `permit`，而且應先寫完規則再套用到介面。
- **每介面每方向最多 1 條**：一個介面的 `in` 與 `out` 方向各只能綁定一條 ACL；且只過濾穿越路由器的流量，不影響路由器本機發出的封包。
- **套用位置準則**：**Extended ACL 套在靠近來源端**（第一時間丟棄非法封包、省下沿途頻寬）；Standard ACL 則套在靠近目的端，以免誤傷來源前往其他合法網段的連線。
- **優先使用 Named ACL**：內建 `10、20、30...` 序號，後續可直接插隊（例如補序號 `15`）或用 `no 20` 刪單行，不必整份重寫。

```text
! Named Extended ACL（通用範例：拒絕內網連往 DMZ 伺服器的特定埠，其餘放行）
RouterA(config)# ip access-list extended BLOCK_ADMIN_PORTS
RouterA(config-ext-nacl)# remark Block Telnet from LAN to DMZ server
RouterA(config-ext-nacl)# deny tcp 192.168.10.0 0.0.0.255 host 192.168.50.10 eq 23
RouterA(config-ext-nacl)# permit ip any any
RouterA(config-ext-nacl)# exit
RouterA(config)# interface g0/0
RouterA(config-if)# ip access-group BLOCK_ADMIN_PORTS in
```

### 延伸：VTY 遠端網管與 SSHv2 強化
遠端管理設備時應關閉明文 Telnet，改用 SSHv2（產生至少 1024-bit RSA 金鑰），並在 `line vty` 下用 `access-class` 限制只有授權網管網段能連入：

```text
RouterA(config)# username netadmin secret <your-password>
RouterA(config)# ip domain-name example.local
RouterA(config)# crypto key generate rsa
RouterA(config)# ip ssh version 2
RouterA(config)# ip access-list standard MGMT_ONLY
RouterA(config-std-nacl)# permit 192.168.99.0 0.0.0.255
RouterA(config-std-nacl)# exit
RouterA(config)# line vty 0 4
RouterA(config-line)# login local
RouterA(config-line)# transport input ssh
RouterA(config-line)# access-class MGMT_ONLY in
```

### 驗證指令
- `show access-lists`：核對規則順序與每行尾端的命中計數（`matches`）。
- `show ip interface <介面>`：檢查 `Inbound access list` 與 `Outgoing access list` 欄位，確認 ACL 已套用在正確介面與方向。

---

## 三、Site-to-Site IPSec VPN：架構、設定順序與驗證

當總公司與分公司需要透過公共網際網路互通私有網段時，**IPSec VPN（第三層安全框架）** 會把原始私有封包整包加密，外面再套上兩端公有 IP 的新標頭（**Tunnel Mode**），讓封包在公共網路上走一條加密隧道。

### 1. 三大安全目標與兩階段協商
- **機密性（Confidentiality）**：用對稱加密（如 **AES-128**）把資料變成亂碼，並靠 **Diffie-Hellman（DH）** 在公開線路上算出同一把共享金鑰而不直接傳送鑰匙。
- **資料完整性（Data Integrity）**：用 **HMAC-SHA** 幫封包加上帶金鑰的指紋，傳輸中被竄改立刻識破。
- **來源驗證（Authentication）**：透過 **PSK（預共享金鑰）** 或憑證確認隧道另一端真的是自家設備。
- **協定選擇**：主流使用 **ESP（IP Protocol 50）** 同時提供加密與驗證；舊式 AH（Protocol 51）不加密且會驗證外層 IP 標頭，實務上幾乎淘汰。
- **IKE 兩階段協商（UDP 500）**：
  - **Phase 1（IKE SA）**：談好談判規則、做 DH 金鑰交換並驗證身分，建立安全談判通道。
  - **Phase 2（IPSec SA）**：在安全通道內談好資料保護套餐（Transform Set），建立雙向加密隧道。

### 2. 標準設定六步驟與兩端鏡像原則
以下以 `RouterA`（內網 `10.10.1.0/24`、外網 `203.0.113.10`）與 `RouterB`（內網 `10.20.1.0/24`、外網 `198.51.100.20`）為通用範例：

| 步驟 | 做什麼 | 兩端鏡像規則 |
|---|---|---|
| **1. ISAKMP Policy + Key** | 訂 Phase 1 演算法與 PSK 通關密語 | Policy 參數相同（編號可不同）、金鑰相同、`address` 指向對方外網 IP |
| **2. Transform Set** | 訂 Phase 2 資料保護套餐（ESP + AES + SHA） | 演算法相同（套餐名稱可不同） |
| **3. Crypto ACL** | 用 Extended ACL 挑出要加密的「感興趣流量」 | 兩端來源與目的網段**互換**（此處 `permit` 代表要加密，沒命中不會被丟棄） |
| **4. Crypto Map** | 把 Peer、Crypto ACL 與 Transform Set 綁成一張規則卡 | `set peer` 指向對方外網 IP |
| **5. 套用介面與補路由** | 把 Crypto Map 貼到外網介面，確保往對端內網的封包走外網介面 | 各貼各的外網介面，補往對端內網的靜態路由 |
| **6. 邊界 ACL 放行** | 若外網介面已有 Inbound ACL，放行 UDP `500`（`isakmp`）、`esp`、必要時加 UDP `4500`（NAT-T） | 兩端來源與目的公有 IP 互換 |

```text
! RouterA 端 Site-to-Site IPSec VPN 通用設定範例（RouterB 依鏡像規則對調）
! Step 1: Phase 1 政策與預共享金鑰
RouterA(config)# crypto isakmp policy 10
RouterA(config-isakmp)# authentication pre-share
RouterA(config-isakmp)# hash sha
RouterA(config-isakmp)# encryption aes 128
RouterA(config-isakmp)# group 2
RouterA(config-isakmp)# exit
RouterA(config)# crypto isakmp key <pre-shared-key> address 198.51.100.20

! Step 2: Phase 2 資料保護套餐
RouterA(config)# crypto ipsec transform-set LAB_TSET esp-aes 128 esp-sha-hmac

! Step 3: Crypto ACL（挑出本端內網 → 對端內網流量）
RouterA(config)# access-list 110 permit ip 10.10.1.0 0.0.0.255 10.20.1.0 0.0.0.255

! Step 4: Crypto Map 綁定
RouterA(config)# crypto map VPN_MAP 10 ipsec-isakmp
RouterA(config-crypto-map)# set peer 198.51.100.20
RouterA(config-crypto-map)# match address 110
RouterA(config-crypto-map)# set transform-set LAB_TSET
RouterA(config-crypto-map)# exit

! Step 5: 套用至外網介面並確認路由指向外網出口
RouterA(config)# interface g0/1
RouterA(config-if)# crypto map VPN_MAP
RouterA(config-if)# exit
RouterA(config)# ip route 10.20.1.0 255.255.255.0 198.51.100.20
```

### 3. 與 NAT 共存的關鍵陷阱：NAT 豁免（NAT Exemption）
同一台邊界路由器同時跑 PAT 上網與 Site-to-Site VPN 時，Cisco IOS 會**先執行 NAT，再檢查 Crypto Map**。若 NAT 用只看來源的 Standard ACL，去分公司的封包會先被改成公有 IP，導致後續對不上 Crypto ACL 而以明碼送出失敗。

解法是把 NAT 改用 Named Extended ACL，在最上方先 `deny` 要走 VPN 的內網對內網流量（這裡的 `deny` 是「不轉址」，不是丟棄），下面再 `permit` 其餘上網流量：

```text
RouterA(config)# ip access-list extended NAT_EXEMPT
RouterA(config-ext-nacl)# deny ip 10.10.1.0 0.0.0.255 10.20.1.0 0.0.0.255
RouterA(config-ext-nacl)# permit ip 10.10.1.0 0.0.0.255 any
RouterA(config-ext-nacl)# exit
RouterA(config)# ip nat inside source list NAT_EXEMPT interface g0/1 overload
```

### 4. 觸發測試與五個驗證指令
IPSec 隧道屬於「有感興趣流量才建立」的機制，設定完不送封包時 SA 表會是空的。測試時須從內網主機 `ping` 對端內網主機（或在路由器用 Extended Ping 指定內網介面當來源），第一個封包掉包（`.!!!!`）屬觸發 IKE 協商的正常現象。

驗證順序由設定查到雙向計數：
1. `show crypto isakmp policy` 與 `show crypto ipsec transform-set`：確認兩端參數一致。
2. `show crypto map`：確認 Peer、ACL 與外網介面綁定正確。
3. `show crypto isakmp sa`：確認 Phase 1 狀態為 **`QM_IDLE`**、Status 為 **`ACTIVE`**（卡在 `MM_NO_STATE` 查連線與 Policy；卡在 `MM_KEY_EXCH` 查金鑰大小寫與 Peer 位址）。
4. `show crypto ipsec sa`：確認 `#pkts encaps / encrypt / digest` 與 `#pkts decaps / decrypt / verify` **雙向計數同步上升**；若只有 `encaps` 增加而 `decaps` 為 0，通常問題出在對端回程路由或鏡像設定。
5. 修改參數後可用 `clear crypto isakmp` 與 `clear crypto sa` 清除舊合約重新協商。

Phase 1 狀態為 `QM_IDLE`、`ACTIVE`：

![[cisco-isakmp-sa.png|show crypto isakmp sa 顯示狀態 QM_IDLE 與 ACTIVE]]

Phase 2 的 `encaps` 與 `decaps` 雙向都有計數：

![[cisco-ipsec-sa.png|show crypto ipsec sa 顯示加密與解密封包計數，進出方向的 SA 皆為 ACTIVE]]

隧道建立後，從一端內網主機 `ping` 對端內網主機：

![[cisco-vpn-ping.png|跨站點 ping 四個封包全部回覆，遺失率 0%]]

---

## 相關閱讀

- [[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]]
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
