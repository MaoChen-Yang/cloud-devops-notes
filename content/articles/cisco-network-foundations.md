---
title: "Cisco 網路基礎實作：IOS、VLAN 與路由"
description: "整理 Cisco IOS 操作模式與管理介面、L2 Switch MAC 學習與埠安全、VLAN 分段與 802.1Q Trunk、單臂路由 Inter-VLAN Routing，以及靜態路由與 OSPFv2 動態路由的核心觀念與驗證方法。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - network/cisco
  - security/network
  - notes/workflow
draft: false
aliases:
  - "Cisco 網路基礎實作：IOS、VLAN 與路由"
  - "Cisco 網路基礎實作"
---

雲端上的 VPC、子網路與路由表，背後其實都源自傳統企業網路的二層交換與三層路由觀念。這篇把 Cisco 網路基礎實作從設備登入一路串到動態路由：涵蓋 IOS 操作模式、L2 Switch、VLAN 與 Trunk、Inter-VLAN Routing、靜態路由與 OSPF，所有設定範例皆改以通用網段與設備名稱呈現。

> **截圖說明**：文中截圖來自 Packet Tracer 實驗環境，位址皆為實驗用。

---

## 一、Cisco IOS 操作模式與基本管理

**Cisco IOS（Internetwork Operating System，Cisco 網路設備的作業系統）** 採用分層式的命令列介面（CLI）。新設備透過 Console 線（序列埠參數 `9600 / 8-N-1 / None`）連入後，會依權限在不同層級切換：

| 模式名稱 | 提示字元 | 權限與常見用途 | 切換方式 |
|---|---|---|---|
| **一般用戶模式（User EXEC）** | `RouterA>` | 基本狀態檢視、`ping`、`traceroute`，無法修改設定 | 登入預設進入 |
| **特權模式（Privileged EXEC）** | `RouterA#` | 檢視設定檔（`show running-config`）、存檔（`copy running-config startup-config`）、除錯 | `enable` 進入、`disable` 退回 |
| **全域設定模式（Global Config）** | `RouterA(config)#` | 修改整台設備參數（`hostname`、`enable secret`、`no ip domain-lookup`） | `configure terminal` 進入、`end` 退回 |
| **子設定模式（Sub-Config）** | `(config-if)#` / `(config-line)#` / `(config-router)#` | 針對介面、Console／VTY 線路或路由協定細部調整 | `exit` 退上一層、`Ctrl+Z` 回特權模式 |

### 幾個實務必備的管理習慣
- **區分記憶體與持久化組態**：修改中的設定在 RAM（`running-config`），重開機會消失；務必執行 `copy running-config startup-config` 寫入 NVRAM。
- **介面狀態雙欄判讀**：用 `show ip interface brief` 檢查介面時，同時看實體狀態（Status）與線路協定（Protocol）：
  - `up / up`：實體層與資料鏈結層皆正常。
  - `up / down`：線有接通，但封裝格式、Keepalive 或時脈（Clock Rate）不匹配。
  - `administratively down / down`：介面被關閉，進介面補上 `no shutdown` 即可開啟。
- **安全與操作防誤**：以 `enable secret <your-password>`（雜湊保護，優先權高於明文 `enable password`）搭配 `service password-encryption` 保護密碼；在 Console 補上 `logging synchronous` 避免系統訊息打斷輸入，並用 `no ip domain-lookup` 防止打錯指令卡住查詢 DNS。

---

## 二、L2 Switch 運作機制與二層防護

相較第一層集線器（Hub）所有埠共用碰撞域與頻寬，**L2 Switch（第二層交換器）** 讓每個埠成為獨立碰撞域並以專用晶片（ASIC）高速轉發，核心靠一張 **MAC Address Table（MAC 位址表）** 運作：

1. **學習（Learning）**：訊框進埠時，讀取來源 MAC 並記錄「MAC ↔ 進入埠」。
2. **轉發與過濾（Forwarding / Filtering）**：目的 MAC 在表內就精準送到對應埠。
3. **洪泛（Flooding）**：遇到未知單播或廣播訊框（`ffff.ffff.ffff`），複製送到除來源埠以外的所有埠。

### 交換器遠端管理與埠安全（Port Security）
- **管理介面與預設閘道**：L2 Switch 本身不執行三層路由，設定管理用虛擬介面（SVI，如 `interface vlan 99`）並 `no shutdown` 後，還需要設定 `ip default-gateway`，跨網段的遠端連線才回得去。
- **Port Security（埠安全）**：只能在靜態存取埠（`switchport mode access`）啟用，用來限制單一埠可接入的 MAC 數量（預設 1 個）並支援 `sticky` 自動黏貼寫入組態，防止未授權設備或 MAC 氾濫攻擊。

  若觸發違規導致介面進入 `err-disabled`，拔除非法設備後需手動執行 `shutdown` 再 `no shutdown` 才能復原；驗證指令為 `show mac-address-table` 與 `show port-security interface <介面>`。

---

## 三、VLAN 分段、802.1Q Trunk 與 Inter-VLAN Routing

在傳統平面的二層網路裡，廣播封包會傳遍所有主機。**VLAN（Virtual LAN，虛擬區域網路）** 把單一實體交換器在邏輯上切成多個獨立的廣播域，通常對應到各自的 IP 子網路（**一個 VLAN = 一個廣播域 = 一個 IP 子網**），達到部門隔離、抑制廣播風暴與彈性調整位置的效果。

### 1. Access 埠與 Trunk 埠
- **Access 埠**：連接終端主機，只屬於單一 VLAN。
- **Trunk（幹道埠）**：用於交換器互連或連接路由器，一條實體線承載多個 VLAN 流量。業界標準 **IEEE 802.1Q** 會在乙太網路訊框內插入 4-Byte 標籤（含 12-bit VLAN ID，支援最多 4096 個 VLAN）並重算檢查碼（FCS）。
- **Native VLAN（本機 VLAN）**：802.1Q Trunk 上唯一不加標籤（Untagged）傳輸的指定 VLAN（出廠預設為 VLAN 1）。

  **Trunk 兩端的 Native VLAN 設定必須完全一致**，否則會造成跨 VLAN 流量錯亂與安全風險；此外，實務上應明確固定 `switchport mode trunk`、限制允許通過的 VLAN 清單（`allowed vlan`），並加上 `switchport nonegotiate` 停用動態協商（DTP）。

```text
! 交換器建立 VLAN、指派 Access 埠與設定 Trunk（通用範例）
SwitchA(config)# vlan 10
SwitchA(config-vlan)# name DeptA
SwitchA(config-vlan)# vlan 20
SwitchA(config-vlan)# name DeptB
SwitchA(config-vlan)# exit
SwitchA(config)# interface range fa0/1 - 4
SwitchA(config-if-range)# switchport mode access
SwitchA(config-if-range)# switchport access vlan 10
SwitchA(config-if-range)# exit
SwitchA(config)# interface fa0/24
SwitchA(config-if)# switchport mode trunk
SwitchA(config-if)# switchport trunk native vlan 99
SwitchA(config-if)# switchport trunk allowed vlan 10,20,99
SwitchA(config-if)# switchport nonegotiate
```

> **除錯細節**：埠口設成 Trunk 後就不會出現在 `show vlan brief`（該指令只列 Access 埠），改以 **`show interfaces trunk`** 與 `show interface <介面> switchport` 檢查；另外，跨交換器傳輸某 VLAN 時，沿途每台交換器的 VLAN 資料庫都必須有建立該 VLAN，否則封包會被丟棄。

### 2. Inter-VLAN Routing（跨 VLAN 路由）
不同 VLAN 之間無法直接二層互通，需要靠三層設備轉發。實作中採用經典的 **單臂路由（Router-on-a-Stick）**，將路由器單一實體介面切成多個邏輯子介面（Subinterfaces），各自對應一個 VLAN 並擔任該網段的預設閘道（大型環境則改由三層交換器開啟 `ip routing` 搭配 SVI 介面處理）：

```text
! 路由器單臂路由設定（通用範例）
RouterA(config)# interface g0/0
RouterA(config-if)# no ip address
RouterA(config-if)# no shutdown
RouterA(config-if)# exit
RouterA(config)# interface g0/0.10
RouterA(config-subif)# encapsulation dot1Q 10
RouterA(config-subif)# ip address 192.168.10.254 255.255.255.0
RouterA(config-subif)# exit
RouterA(config)# interface g0/0.20
RouterA(config-subif)# encapsulation dot1Q 20
RouterA(config-subif)# ip address 192.168.20.254 255.255.255.0
RouterA(config-subif)# exit
RouterA(config)# interface g0/0.99
RouterA(config-subif)# encapsulation dot1Q 99 native
RouterA(config-subif)# ip address 192.168.99.254 255.255.255.0
```

在子介面上必須先設定 `encapsulation dot1Q <vlan-id>`，IOS 才允許指定 IP；設定完成後，以 `show ip interface brief` 確認各子介面皆為 `up/up`，並從不同 VLAN 主機（確認已設正確 Gateway）互 `ping` 驗證跨網段連通。

實驗中的幹道狀態，以及單臂路由各子介面（實驗的 VLAN 編號與上面的範例不同）：

![[cisco-interfaces-trunk.png|show interfaces trunk 顯示兩個幹道埠使用 802.1q，允許 VLAN 12、13 與 99 通過]]

![[cisco-subinterfaces-brief.png|show ip interface brief 顯示各子介面皆為 up]]

---

## 四、靜態路由與選路核心原則

**路由（Routing）** 是路由器在第三層依目的 IP 逐跳（Hop-by-Hop）把封包送到目標網段的過程。查表時遵循三個順序原則：

1. **最長字首匹配（Longest Prefix Match）**：只要同時符合多條路由，永遠挑子網路遮罩最長（範圍最精準）的那條，優先於任何協定可信度。
2. **管理距離（Administrative Distance, AD）**：遮罩長度相同但來自不同路由來源時，比 AD 值，**數字越小越可信**（直連 `0`、靜態 `1`、Internal EIGRP `90`、OSPF `110`、RIP `120`）。
3. **度量值（Metric）**：同一個協定學到多條相同網段時，才比較該協定的路徑成本（例如 OSPF 的累加 Cost）。

### 靜態路由、預設路由與浮動備援
- **一般靜態路由**：`ip route <目的網段> <遮罩> <下一跳 IP>`，精確可控且不佔路由更新頻寬；只有下一跳可達或出介面 `up/up` 時才會寫入路由表（`show ip route` 顯示代號 `S`）。
- **靜態預設路由（Default Route）**：用於只有單一對外出口的末梢網路（Stub Network），以 `ip route 0.0.0.0 0.0.0.0 <出口下一跳>` 把所有未知目的地統一往外送（顯示 `S*` 與 `Gateway of last resort`）。
- **浮動靜態路由（Floating Static Route）**：在指令尾端加上較大的 AD 值（例如高於主路由或 OSPF 的 `110`），平時隱藏在背景，主線路中斷時自動浮出接管轉發。

---

## 五、OSPFv2 動態路由與驗證方式

網段數量一多，手動維護靜態路由容易漏改。

**OSPFv2（Open Shortest Path First，開放式最短路徑優先）** 是公有標準的 **Link-State（連結狀態）** 動態路由協定：不同於距離向量協定（如 RIPv2 靠鄰居轉述與跳數上限 15 跳），OSPF 路由器會收集同區域內所有鏈路狀態（LSA）建出一致的拓樸資料庫（LSDB），再用 Dijkstra（SPF）演算法以介面頻寬換算 **Cost** 找出最佳無環路徑。

### 1. 四階段運作與分層概念
OSPF 啟動後依序走過四個階段：
1. **建立鄰居（Neighbor Table）**：發送 Hello 封包（多播 `224.0.0.5`）確認參數。
2. **同步拓樸資料庫（LSDB）**：歷經 `Down → Init → Two-Way → ExStart → Exchange → Loading → Full` 七個狀態完成同步；廣播網段在 `Two-Way` 選出 DR／BDR 減少鄰居數量。
3. **計算 SPF 樹**：各自以自己為根算出最低累加 Cost 路徑。
4. **寫入路由表**：結果以代號 `O` 寫進 `show ip route`。

大型網路採分層 Area 設計，所有非骨幹區域皆須連到核心 **Area 0（Backbone Area）**。

### 2. 基本配置與被動介面優化
OSPF 使用 **Wildcard Mask（反向遮罩，`0` 代表精確比對、`1` 代表忽略）** 指定要參與的介面網段，而 `process-id` 僅在本機有效、跨路由器不須相同：

```text
! 路由器啟用 OSPFv2 並搭配被動介面（通用範例）
RouterA(config)# router ospf 1
RouterA(config-router)# router-id 1.1.1.1
RouterA(config-router)# network 192.168.10.0 0.0.0.255 area 0
RouterA(config-router)# network 10.0.12.0 0.0.0.3 area 0
RouterA(config-router)# passive-interface default
RouterA(config-router)# no passive-interface g0/1
```

將連接使用者網段的介面設為 **Passive Interface（被動介面）**，既能把網段宣告進 OSPF，又不會對沒有其他路由器的區域網路空發 Hello 封包；搭配 `passive-interface default` 再針對需要建鄰居的介面下 `no passive-interface`，在多子介面環境特別省事。

若事後修改 `router-id`，須執行 `clear ip ospf process` 重啟程序才會生效。

### 3. 常用驗證與鄰居排錯檢查點
- `show ip ospf neighbor`：確認鄰居狀態進入 **`FULL`**。
- `show ip ospf interface brief`：核對各介面的 Area、Cost 與角色。
- `show ip ospf database` 與 `show ip route`：確認 LSDB 同步且路由表出現 `O` 路由條目。
- **鄰居建不起來時的排查清單**：確認兩端 **Area ID、子網路遮罩、Hello／Dead Timer、認證設定** 完全一致，且 **Router ID 與介面 IP 不可重複**；若開了 `debug ip ospf adj` 除錯，查完務必用 `undebug all` 關閉以免拖垮 CPU。

實驗路由器的路由表，同時看得到直連（`C`）、靜態（`S`）、OSPF（`O`、`O IA`）與 OSPF 帶入的預設路由（`O*E2`）：

![[cisco-ospf-route.png|show ip route 列出直連、靜態與 OSPF 路由條目]]

---

## 相關閱讀

- [[cisco-nat-acl-ipsec-vpn-lab|Cisco Lab 實作：NAT、ACL 與 IPSec VPN]]
- [[aws-classic-architecture-ten-chapters|在 AWS 上從零蓋一座經典架構：十章實作紀錄]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
