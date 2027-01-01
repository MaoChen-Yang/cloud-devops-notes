---
title: "Linux Server 與 VMware 虛擬化實作"
description: "整理企業級 Linux 基礎網路服務（pfSense、DHCP、DNS、Nginx、fail2ban、XigmaNAS、LibreNMS、Webmin 與 Clonezilla）與 VMware vSphere 巢狀虛擬化環境（AD/DC/DNS、vSwitch、iSCSI、vMotion 與 HA/FT）的實作架構與觀念。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - linux/server
  - virtualization/vmware
  - devops/monitoring
  - notes/workflow
draft: false
aliases:
  - "Linux Server 與 VMware 虛擬化實作"
  - "Linux Server 與 VMware 實作"
---

公有雲上的託管服務用起來很方便，但把地端常見的企業服務親手從零架一遍，才會真正理解每一層在解決什麼問題。這篇把 **Ubuntu 24.04 LTS 網路服務架構** 與 **VMware vSphere 虛擬化資料中心** 兩套地端實作整合成一份筆記；所有實驗網段、主機名稱、帳號與密碼皆改以通用範例呈現。

> **截圖說明**：文章內的截圖位置保留為 placeholder，後續補上遮蔽環境資訊後的實測畫面。

---

## 一、Linux Server 企業基礎服務架構

整套 Linux 實驗建立在虛擬化雙網段環境中（外網區段例如 `192.0.2.0/24`、內網區段例如 `192.168.100.0/24`），先打造一台裝好基礎工具與編輯器設定的 Ubuntu 24.04 LTS 系統母機，再依角色複製出各台專責伺服器。

### 1. 邊界防護：pfSense 軟體防火牆
**pfSense（基於 FreeBSD 的開源防火牆與路由系統）** 擺在內外網交界處，負責封包過濾、NAT 與流量控管：
- 透過 Console 完成 WAN／LAN 介面指派後，進入 WebGUI 完成初始化精靈設定。
- 實作 **Port Forwarding（通訊埠轉發 / Destination NAT）**，讓外部請求經由防火牆指定埠口安全轉送至內網網頁伺服器。
- 透過 **Aliases（別名群組）** 搭配 Firewall Rules 實作特定網站封鎖，簡化多條規則的維護。

### 2. 網路基礎設施：DHCP 與 DNS
- **DHCP（`isc-dhcp-server`，動態主機組態協定）**：避免逐台手動設定 IP，透過 **DORA（Discover → Offer → Request → Acknowledge）** 四階段自動配發 IP、子網路遮罩、預設閘道與 DNS，並支援以 MAC 位址綁定固定保留 IP。

  建置獨立 DHCP 伺服器前，記得關閉 pfSense 內網介面的內建 DHCP，避免同網段出現兩台 DHCP 互相搶答。
- **DNS（BIND9，網域名稱系統）**：建立企業內部權威域名伺服器，設定正向區域（將域名對應到 IP 的 `A`／`CNAME` 記錄）與反向區域（由 IP 反查域名的 `PTR` 記錄），部署後使用 `nslookup` 與 `dig` 驗證正反向解析是否正常。

### 3. Web 服務與主機防禦：Nginx、fail2ban 與 GoAccess
- **Nginx Web 伺服器**：採用事件驅動非同步架構處理高並發連線（解決傳統 C10K 瓶頸）。除了靜態網頁託管，也實作 **Reverse Proxy（反向代理，站在後端應用前面統一接流量、隱藏真實主機並做負載平衡）**。
- **入侵偵測與防禦（IDS／IPS 觀念與 `fail2ban`）**：區分 **IDS（只偵測通報）** 與 **IPS（即時攔截）** 的差異。

  透過正規表示式（Regex）撰寫過濾規則，讓 `fail2ban` 監控 Nginx 存取日誌，針對短時間異常高頻連線或大量 `404` 掃描自動加入防火牆封鎖；另外也搭配 `iptables` 針對異常 ICMP 流量限速，並用 **GoAccess** 將純文字存取日誌轉成視覺化報表方便排查。

### 4. 集中儲存與監控維運：XigmaNAS、LibreNMS、Webmin 與 Clonezilla
- **XigmaNAS 網路儲存伺服器**：理解「儲存（提供空間）」與「備份（資料複本）」的本質差異，以及 **RAID（磁碟陣列，透過多顆硬碟組合換取容錯或讀寫效能）** 的不同層級。在 XigmaNAS 建立磁碟掛載區後，分別啟用 **SMB／CIFS（Windows／跨平台網路芳鄰）** 與 **FTP** 檔案分享服務並驗證權限讀寫。
- **LibreNMS 網路與資源監控**：在 Ubuntu 部署 LibreNMS（整合 Web、資料庫、PHP 與 SNMP），透過 **SNMP（簡易網路管理協定）** 定期輪詢各節點的 CPU、記憶體、介面流量與服務存活，解決人工巡檢無法即時發現異常的盲點。
- **Webmin／Usermin 與 Clonezilla（再生龍）**：以 Webmin／Usermin 提供瀏覽器圖形化管理介面輔助系統日常維運；災難復原層面則區分「檔案層級備份」與「整機映像檔備份」，實作以 **Clonezilla** 製作系統映像檔，確保主機硬碟損毀時可快速整機還原。

> **[截圖 Placeholder]** 預留 pfSense 規則、Nginx／fail2ban 狀態與 LibreNMS 監控儀表板畫面（待補遮蔽後截圖）。

---

## 二、VMware vSphere 巢狀虛擬化資料中心

為了在單台電腦上模擬企業級多主機虛擬化環境，採用 **Nested vSphere（巢狀虛擬化）** 架構：底層由 VMware Workstation 建立獨立 Host-Only 虛擬網段，裡面同時運行 1 台 Windows Server（AD／DC／DNS）、2 台 **ESXi（第一型裸機虛擬化作業系統）** 主機，以及 1 台集中管理介面 **vCenter Server（VCSA）**。

### 1. Active Directory、網域控制站與 DNS（AD / DC / DNS）
vSphere 叢集高度仰賴穩定的名稱解析。

建置一台 Windows Server 虛擬機（範例主機 `ad-dc.lab.local`），安裝 **AD DS（Active Directory Domain Services，企業集中式帳號與資源目錄服務）** 並升級為網域控制站，同時在內建 DNS 管理員建立正向對應區域（`A` 記錄）與 IPv4 反向對應區域（`PTR` 記錄），將兩台 ESXi（範例 `esxi-01.lab.local`、`esxi-02.lab.local`）與 vCenter 納入正反向解析並驗證互通。

### 2. 虛擬網路（Virtual Networks）
ESXi 透過 **vSwitch（虛擬交換器）** 把實體網卡資源切分給上層使用，下行連接埠分成兩種用途：
- **VM Port Group（虛擬機連接埠群組）**：專門給第二層虛擬機（Guest VM）收發業務流量。
- **VMkernel Port（核心介面）**：專門給 ESXi 宿主機本身使用，像是主機管理介面、連接外部儲存（iSCSI）、即時遷移（vMotion）與容錯同步（FT Logging），實務上會將不同用途的 VMkernel 流量區隔開來。
- 架構上亦區分單台主機獨立管理的 **vSS（標準虛擬交換器）** 與跨多台 ESXi 統一控管的 **vDS（分散式虛擬交換器）**。

### 3. 虛擬化共享儲存（vStorage 與 iSCSI）
如果虛擬機檔案只放在單台 ESXi 的本機硬碟，一旦主機要維修或故障，虛擬機就搬不走。

透過 **iSCSI（透過 TCP/IP 網路傳輸 SCSI 區塊儲存指令的協定）**，在儲存伺服器開放 LUN 空間，讓兩台 ESXi 設定 iSCSI 軟體介面卡（Software Adapter）並綁定專用 VMkernel 網路，連線後將共享空間格式化成 **VMFS（VMware 叢集檔案系統）** 掛載為共用 Datastore，使兩台主機都能存取同一組虛擬機檔案。

### 4. vMotion 即時遷移、HA 與 FT
當共用儲存與專用網路都就位後，就能操作 vSphere 最核心的高可用與維運功能：
- **vMotion（零停機即時遷移）**：實作三種移轉模式——**Storage vMotion**（線上把虛擬機磁碟從本機搬進共享 Datastore）、**Compute vMotion**（線上把運行中的虛擬機從 `esxi-01` 搬到 `esxi-02`，服務不中斷）、以及同時變更運算主機與儲存區的雙重移轉。
- **vSphere HA（High Availability，高可用性）**：將多台 ESXi 組成叢集並開啟 HA；當某台 ESXi 異常斷電時，叢集會偵測心跳消失，自動在健康主機上重新啟動受影響的虛擬機。
- **vSphere FT（Fault Tolerance，容錯）**：透過專用 FT Logging 網路在另一台主機即時維持一台同步的影子虛擬機（Shadow VM），當主機硬體突然故障時無縫接管、不掉連線。

> **[截圖 Placeholder]** 預留 vCenter 掛載 iSCSI 共用 Datastore 與執行 Compute／Storage vMotion 的操作畫面（待補遮蔽後截圖）。

---

## 相關閱讀

- [[kubernetes-cluster-setup|Kubernetes 叢集建置紀錄：Vagrant 三節點環境]]
- [[cisco-network-foundations|Cisco 網路基礎實作：IOS、VLAN 與路由]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
