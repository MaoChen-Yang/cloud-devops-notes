---
title: "Kubernetes 叢集建置紀錄：Vagrant 三節點環境"
description: "在 Windows 主機以 Vagrant 與 VirtualBox 建立 Rocky Linux 9 三節點 Kubernetes v1.24.0 叢集，整理 Control Plane 與 Worker 分工、containerd／CRI／CNI 角色、自動化安裝流程，以及網路與套件來源問題的排除紀錄。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - devops/kubernetes
  - devops/docker
  - notes/workflow
draft: false
aliases:
  - "Kubernetes 叢集建置紀錄：Vagrant 三節點環境"
  - "Kubernetes 叢集建置"
---

單機跑幾個容器時用 Docker Compose 就很順手，但一旦需要多台主機分工、故障自動重建與統一排程，就會進入 **Kubernetes（K8s，容器編排系統）** 的領域。

這篇整理在 Windows 主機上透過 Vagrant 與 VirtualBox 建立三節點 Rocky Linux 9 叢集（Kubernetes `v1.24.0`）的建置流程、核心元件分工、底層容器介面，以及過程中碰到的網路與套件來源排錯紀錄。

> **截圖說明**：文中終端機畫面由練習環境的實際輸出排版而成。

---

## 一、Vagrant 與 VirtualBox 三節點環境

要在單台 Windows 筆電或桌機上模擬多主機叢集，採用 **VirtualBox（虛擬機管理程式，Hypervisor）** 作為底層虛擬化環境，並搭配 **Vagrant（用設定檔自動化建立、啟動與銷毀虛擬機的工具）** 統一管理三台節點。

### 前置安裝順序
在 Windows 上依序安裝，避免相依性或環境變數缺失：
1. **Visual Studio C++ 2019 執行階段套件**（裝完重開機，確保底層執行庫載入）。
2. **Oracle VM VirtualBox**。
3. **Vagrant**，並將 `C:\Program Files\Vagrant\bin` 加入系統 `Path`，開啟終端機執行 `vagrant` 確認指令可用。

### 三節點拓撲規格
透過 `Vagrantfile` 拉取 `generic/rocky9`（Rocky Linux 9）映像檔，自動建出 1 台控制節點與 2 台工作節點：

| 虛擬機名稱 | 主機名稱（FQDN） | 固定 IP | 規格 | 叢集角色 |
|---|---|---|---|---|
| `master` | `master.example.com` | `192.168.122.10` | 4 vCPUs / 4 GB RAM | `control-plane`（控制平面） |
| `node1` | `node1.example.com` | `192.168.122.11` | 4 vCPUs / 4 GB RAM | Worker（工作節點） |
| `node2` | `node2.example.com` | `192.168.122.12` | 4 vCPUs / 4 GB RAM | Worker（工作節點） |

在放有 `Vagrantfile` 的目錄執行 `vagrant up` 即可一次拉起三台主機；平常關機或維護會搭配 `vagrant halt`（關機）、`vagrant suspend`／`vagrant resume`（暫停與恢復）、`vagrant reload master`（重載單台設定與網路）及 `vagrant destroy -f`（整組清除）。

三台節點都在執行中：

![[k8s-vms-running.png|vagrant status 顯示 master、node1、node2 皆為 running]]

---

## 二、Control Plane 與 Worker 的核心分工

Kubernetes 叢集分成 **Control Plane（控制平面，負責決策與記錄狀態）** 與 **Worker Node（資料平面／工作節點，負責實際跑容器與轉發流量）** 兩大區塊：

| 節點平面 | 元件名稱 | 白話角色與職責 |
|---|---|---|
| **Control Plane**（`master`） | `kube-apiserver` | 叢集唯一的 REST API 總入口（預設安全埠 `6443`），負責認證與授權，也是唯一能直接讀寫 `etcd` 的元件。 |
| **Control Plane**（`master`） | `etcd` | 分散式 Key-Value 資料庫，保存叢集所有資源設定與即時狀態（操作 `etcdctl` 備份時需設 `ETCDCTL_API=3`）。 |
| **Control Plane**（`master`） | `kube-scheduler` | 調度器，依節點剩餘 CPU／記憶體與標籤規則，幫新建的 Pod 挑出最適合的 Worker 節點。 |
| **Control Plane**（`master`） | `kube-controller-manager` | 自動化控制中心，持續比對實際狀態與期望狀態，節點或 Pod 掛掉時自動觸發重建自癒（Self-Healing）。 |
| **Worker Node**（`node1`、`node2`） | `kubelet` | 每台節點上的核心代理程式，負責向 API Server 註冊、掛載儲存、建立 Pod 基礎容器、拉取映像檔與執行健康探針。 |
| **Worker Node**（`node1`、`node2`） | `kube-proxy` | 維護 Service 的虛擬 IP 與負載平衡規則（預設 `iptables` 模式，規模大時可切換為核心雜湊表 **IPVS** 模式）。 |
| **Worker Node**（`node1`、`node2`） | Container Runtime | 實際啟動與管理容器的底層引擎（K8s 1.24 起直連 `containerd`）。 |

---

## 三、containerd、CRI 與 CNI 各自管什麼？

剛進 K8s 1.24 環境時常會冒出一個疑問：「為什麼說 K8s 棄用了 Docker？在節點打 `docker ps` 怎麼看不到 K8s 跑的容器？」把底層三個名詞拆開看就很清楚：

1. **CRI（Container Runtime Interface，容器執行時介面）**：`kubelet` 用來命令底層容器引擎的標準 gRPC 介面。

   Docker Engine 本身沒有實作 CRI，舊版 K8s（1.23 以前）得靠內建轉接頭 `dockershim` 繞兩層；K8s 1.24 正式移除 `dockershim`，改由 `kubelet` 直接透過 CRI 溝通容器引擎。
2. **`containerd`（高階容器常駐服務）與 `runc`（低階執行工具）**：`containerd` 負責拉取映像檔、管理快照與呼叫底層 `runc` 建立 Linux Namespaces（隔離）與 cgroups（限額）。

   因為 Docker 打包出來的映像檔同樣符合 **OCI（Open Container Initiative，開放容器標準）**，`Dockerfile` 與現有映像檔完全不用改就能在 `containerd` 上運行；差別只在節點底層除錯指令從 `docker` 改為 **`crictl`**（專看 K8s 的 `k8s.io` 命名空間）、`nerdctl` 或 `ctr`。
   - 在 Rocky Linux 9 上部署 `containerd` 時，`/etc/containerd/config.toml` 須確認 **`SystemdCgroup = true`**，與 `kubelet` 統一使用 `systemd` cgroup driver，避免高負載時資源控管不一致。
3. **CNI（Container Network Interface，容器網路介面）**：當 `containerd` 建好 Pod 的基礎網路空間（Pause 容器）後，呼叫 CNI 外掛（組態在 `/etc/cni/net.d`，執行檔在 `/opt/cni/bin`）配發跨節點互通的 Pod IP 與路由。

   本次三節點叢集採用 **Calico** 作為 CNI 外掛（另也對照過 Flannel 網路，多網卡節點須注意指定 `--iface` 並讓 CIDR 與 `--pod-network-cidr` 一致）。

---

## 四、三節點叢集安裝流程（Kubernetes v1.24.0）

除了單機輕量練習工具（Minikube 與以 Docker 容器模擬多節點的 kind），正式多節點建置的核心步驟分為「作業系統前置」與「控制平面初始化＋節點加入」兩段。

### 1. 作業系統與核心前置（所有節點）
在 `master`、`node1`、`node2` 上須完成幾項 K8s 必要設定：
- 關閉 Swap 虛擬記憶體（`swapoff -a` 並註解 `/etc/fstab` 對應行），避免干擾容器記憶體排程與限額計算。
- 停用 SELinux 與防火牆（`firewalld`），避免跨節點元件與 CNI 封包被阻擋。
- 載入 `br_netfilter` 與 IPVS 核心模組，並在 `/etc/sysctl.d/k8s.conf` 開啟 `net.bridge.bridge-nf-call-iptables = 1` 與 `net.ipv4.ip_forward = 1`。
- 安裝並啟用 `containerd` 作為 CRI 執行時。

### 2. 透過自動化 Playbook 部署（Rocky Linux 9 環境）
在 `master` 節點的 `k8s_playbooks_rocky9` 目錄依序執行兩支腳本，把上述手動 `kubeadm` 步驟一次串齊：
1. `./runenv-1.24.sh`：透過 Ansible 平行設定三台主機的系統參數、`containerd` 與套件庫，確認三台輸出皆為 `unreachable=0 failed=0`。
2. `./runk8s-1.24.sh`：在 `master` 執行 `kubeadm init` 初始化控制平面（配置 kubeconfig 憑證）、讓 `node1` 與 `node2` 透過 `kubeadm join` 加入叢集，並自動套用 Calico CNI 網路外掛。

若是純手動 `kubeadm` 建置，流程會是：

1. 在 `master` 執行 `kubeadm init`：

   ```bash
   kubeadm init \
     --service-cidr 10.96.0.0/12 \
     --pod-network-cidr 172.16.0.0/16 \
     --apiserver-advertise-address 0.0.0.0
   ```

2. 在 `node1`/`node2` 執行帶有一次性 `<token>` 與 `<ca-cert-hash>` 的 `kubeadm join`。
3. 套用 CNI YAML，讓節點從 `NotReady` 轉為 `Ready`。

### 3. 叢集狀態驗證
執行 `kubectl get nodes` 與 `kubectl get pods -A` 確認安裝結果：
- `master.example.com`（`control-plane`）、`node1.example.com`、`node2.example.com` 三台節點狀態均為 **`Ready`**，版本皆為 **`v1.24.0`**。
- `kube-system` 命名空間下的 `calico-kube-controllers`、`calico-node`、`coredns`、`etcd`、`kube-apiserver`、`kube-controller-manager`、`kube-scheduler`、`kube-proxy` 全數為 **`Running`**。

節點狀態與全部 Pod：

![[k8s-get-nodes.png|kubectl get nodes 顯示三台節點皆為 Ready，版本 v1.24.0。]]

![[k8s-get-pods.png|kubectl get pods -A 顯示所有元件皆為 Running]]

---

## 五、建置過程中的問題與排除紀錄

實際動手建環境時，最花時間的往往不是指令本身，而是底層虛擬化、網路與套件來源的相容性：

### 1. Windows Vagrant Provider 衝突
執行 `vagrant up` 時，Vagrant 在 Windows 上有時會預設嘗試呼叫 Hyper-V，導致報出 `The Hyper-V cmdlets for PowerShell are not available` 或 `No usable default provider could be found`。
- **排除方式**：明確加上 `--provider=virtualbox` 指定使用 VirtualBox；確認 Visual Studio C++ 2019 裝完後有重開機，並以系統管理員身分重開終端機讓 `Path` 生效。

### 2. Master 網路異常與初始化逾時
建立虛擬網卡或從 `master` 執行 `./runenv-1.24.sh` 對三台主機平行初始化時，容易因為虛擬網卡狀態未就緒或暫時性網路逾時中斷。
- **排除方式**：透過 `vagrant reload master` 重新套用 `Vagrantfile` 網路設定並重啟主機，再重複執行 `./runenv-1.24.sh` 直到三台節點都出現 `unreachable=0 failed=0`。

  若遇到 CNI 跨節點連線異常，則依序檢查 `iptables` 規則、Rocky Linux 9 底層 `nftables` 相容性，以及 `/etc/sysctl.d/k8s.conf` 中的 `bridge-nf-call-iptables` 與 `ip_forward` 是否確實為 `1`。

### 3. 套件來源與版本相容問題
- **Kubernetes YUM 套件庫**：使用新版官方來源 `https://pkgs.k8s.io/core:/stable:/v1.24/rpm/`（搭配 GPG 金鑰驗證），安裝時明確鎖定版本（如 `kubectl-1.24.0`）並加上 `--disableexcludes=kubernetes`。
- **Rocky Linux 9 安裝 Docker CE 相容性**：前置練習在 Rocky Linux 9 節點直接 `yum install docker-ce -y` 裝最新版時，出現無法啟動容器的狀況。

  改鎖定相容版本 `docker-ce-24.0.7-1.el9.x86_64`，並修改 `/usr/lib/systemd/system/docker.service` 的 `ExecStart`（加上 `--default-ulimit nofile=65536:65536` 與 `--containerd=/run/containerd/containerd.sock`）後執行 `systemctl daemon-reload` 與重啟服務即恢復正常。
- **Docker Hub 拉取次數限制**：匿名帳號每 6 小時限制拉取 100 次，頻繁測試很容易撞到 `pull rate limit`；後續部署 YAML 建議將 `imagePullPolicy` 設為 `IfNotPresent`，本機已有映像檔時不再重複連網拉取。

重跑 `./runenv-1.24.sh` 的摘要，三台都是 `unreachable=0 failed=0`（各有 1 項被 Playbook 設定為可忽略的錯誤）：

![[k8s-runenv-recap.png|Ansible PLAY RECAP 顯示三台主機 failed 為 0 項]]

---

## 相關閱讀

- [[kubernetes-wordpress-deployment|Kubernetes 資源物件實作：WordPress 與 MariaDB 部署]]
- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
