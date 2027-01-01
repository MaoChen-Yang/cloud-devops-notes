---
title: "Kubernetes 資源物件實作：WordPress 與 MariaDB 部署"
description: "在三節點 Kubernetes 叢集部署前後端分離的 WordPress 與 MariaDB：串連 NFS 跨節點共享儲存、ConfigMap、Secret、Deployment 與 NodePort Service，並完成瀏覽器對外存取與 YAML 災難還原驗證。"
date: 2026-12-28
updated: 2027-01-01
type: article
tags:
  - devops/kubernetes
  - devops/docker
  - notes/workflow
draft: false
aliases:
  - "Kubernetes 資源物件實作：WordPress 與 MariaDB 部署"
  - "Kubernetes WordPress 部署"
---

三節點 Kubernetes 叢集建起來之後，最能把抽象資源物件串成實戰體感的練習，就是把原本單機 Docker 跑過的 **WordPress + MariaDB** 雙層網站搬進叢集。這篇記錄從跨節點 NFS 共享儲存、ConfigMap 與 Secret 組態分離、前後端 Deployment 與 Service 串接，到 NodePort 對外開站與刪檔災難還原的完整實作過程。

> **隱私與截圖說明**：文中的 Secret 僅說明建立方式與 YAML 引用語法，不公開任何實際密碼值；終端機畫面由練習環境的實際輸出排版而成，網站內容為測試資料。

---

## 一、從單機 Docker 升級到 K8s 的對應關係

單機練習時（雙容器架構），可以用 `docker run --link` 與本機目錄 `-v` 快速把資料庫和網站串起來；放到三節點 K8s 叢集後，Pod 隨時可能被排到 `node1` 或 `node2`，原本的做法必須全部換成雲原生對應元件：

| 需求面向 | 單機 Docker 做法 | 三節點 K8s 對應元件與白話說明 |
|---|---|---|
| **組態與密碼** | `docker run -e` 寫死環境變數 | 拆成 **ConfigMap**（一般設定如時區、資料庫主機名）與 **Secret**（機敏密碼），讓設定與映像檔解耦。 |
| **前後端連線** | `--link db1:mysql` 靜態別名 | 改由 **Service（固定虛擬 IP 與 CoreDNS 名稱）** 動態尋址，前端連 `mydb`，後端 Pod 重建換 IP 也不斷線。 |
| **資料落地保存** | 本機目錄 `-v /docker_data/...` | 升級為 **NFS 跨節點共享目錄 `/data`** 搭配 `hostPath`，避免 Pod 故障漂移到別台節點後找不到資料。 |
| **故障自癒與入口** | 手動重啟容器與 `-p` 映射 | 由 **Deployment（管 ReplicaSet → Pod）** 自動拉回故障容器，搭配 **NodePort Service** 從任一節點對外提供服務。 |

---

## 二、核心資源物件怎麼協作？

實際寫 YAML 前，先把部署過程會碰到的五種物件角色對齊：

- **Pod（最小執行單位）**：把一個或多個緊密協作的容器包在一起，共用同一個 Pod IP 與儲存卷；但單獨建立的裸 Pod 沒有自癒能力。
- **Deployment（自動化維運控制器）**：掌管 ReplicaSet 與 Pod，確保健康副本數永遠等於設定值，也負責滾動更新（Rolling Update）與版本回滾。
- **Service（固定入口與四層負載平衡）**：用 Label Selector 抓出後端健康 Pod 組成 `Endpoints`（`Pod IP:targetPort`）。設定時須分清三個埠口：
  - `nodePort`：開在叢集每台節點實體 IP 上的對外埠（預設範圍 `30000–32767`），給外部瀏覽器連。
  - `port`：Service 虛擬 IP（ClusterIP）對叢集內部開放的埠。
  - `targetPort`：流量最後送進容器內部應用程式監聽的埠（例如 Nginx／Apache 的 `80`、MariaDB 的 `3306`）。
- **ConfigMap（一般組態）**：以明文 Key-Value 或檔案形式存放非機敏設定，支援注入成環境變數（`env`）或掛載為檔案目錄（`Volume`）。
- **Secret（機敏組態）**：存放密碼、Token 或憑證；預設以 **Base64 編碼**（編碼不是加密，正式環境須搭配 RBAC 權限控管與 `etcd` 靜態加密）。與 ConfigMap 一樣，物件名稱須為小寫英數與連字號 `-`，**不可含底線 `_`**。

---

## 三、前置作業：建置跨節點 NFS 共享儲存

讓 `master` 擔任 **NFS（Network File System，網路檔案系統）** 伺服器，把 `/data` 分享給 `node1` 與 `node2` 同時掛載，確保不管資料庫或網站 Pod 落到哪一台 Worker，讀寫的都是同一份資料：

1. **準備目錄與套件**：在 `master` 建立 `/data/db` 與 `/data/wordpress`，並在 `node1`、`node2` 建立 `/data` 掛載點；三台節點皆安裝 `nfs-utils`。
2. **啟動 NFS Server（`master`）**：
   ```bash
   echo "/data *(rw,no_root_squash)" >> /etc/exports
   systemctl enable nfs-server --now
   systemctl enable rpcbind --now
   exportfs -av
   ```
   其中的 `no_root_squash` 允許容器內的 root／資料庫行程正常寫入，不會被降權成 `nobody`。
3. **Worker 節點永久掛載（`node1`、`node2`）**：
   ```bash
   echo "master:/data /data nfs defaults,_netdev 0 0" >> /etc/fstab
   systemctl daemon-reload
   mount -a
   df -h | grep data
   ```
   加上 `_netdev` 讓系統等網路就緒後再掛載，避免開機卡住；`df -h` 看到 `master:/data` 掛載至 `/data` 即代表跨節點共享儲存就緒。

---

## 四、部署順序：後端資料庫（MariaDB）→ 前端網頁（WordPress）

容器化雙層架構遵循「先後端、再前端」的順序，讓資料庫就緒並建好資料庫後，前端啟動才能直接連上。

### 1. 建立 ConfigMap 與 Secret（不公開實際密碼）
將非機敏的時區放進 ConfigMap `mydb-env`，資料庫管理密碼交給 Opaque Secret `mydb-pwd`：

```bash
cat <<EOF > mydb_env
TZ=Asia/Taipei
EOF
kubectl create configmap mydb-env --from-env-file=mydb_env

# 以字面參數建立 Opaque Secret（實際執行時將佔位字換成自訂密碼）
kubectl create secret generic mydb-pwd \
  --from-literal=MYSQL_ROOT_PASSWORD='<your-db-password>'
```

實作中也刻意先試了一次「不給密碼直接啟動 `mariadb:10.5`」：Pod 很快陷入 `CrashLoopBackOff`，透過 `kubectl logs` 就能看到容器明確回報缺少 `MYSQL_ROOT_PASSWORD`。

### 2. 部署 MariaDB（`mydb`）並暴露 Service
撰寫 `deploy-mydb.yaml`，以 `secretKeyRef` 引用 `mydb-pwd`、以 `configMapKeyRef` 引用 `mydb-env`，加上 `utf8mb4` 中文編碼參數，並將跨節點共享的 `/data/db` 掛載到 `/var/lib/mysql`：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mydb
  labels:
    app: mydb
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mydb
  template:
    metadata:
      labels:
        app: mydb
    spec:
      containers:
        - name: mariadb
          image: mariadb:10.5
          imagePullPolicy: IfNotPresent
          args:
            - "--character-set-server=utf8mb4"
            - "--collation-server=utf8mb4_unicode_ci"
          env:
            - name: MYSQL_ROOT_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: mydb-pwd
                  key: MYSQL_ROOT_PASSWORD
            - name: TZ
              valueFrom:
                configMapKeyRef:
                  name: mydb-env
                  key: TZ
          volumeMounts:
            - name: mydb-data
              mountPath: /var/lib/mysql
      volumes:
        - name: mydb-data
          hostPath:
            path: /data/db
            type: Directory
```

套用後確認 `mydb` Pod 轉為 `1/1 Running`，接著進入容器建立 WordPress 專用的 `wp` 資料庫（`CREATE DATABASE wp;`），並為後端建立 Service：

```bash
kubectl apply -f deploy-mydb.yaml
kubectl expose deployment mydb --port=3306
```

叢集內的前端容器直接透過 CoreDNS 呼叫 Service 名稱 `mydb`（3306 埠）即可連線。資料庫只給叢集內部使用，所以維持預設的 `ClusterIP`，不對外開埠。

### 3. 部署 WordPress（`myweb`）並引用 ConfigMap 與 Secret
前端設定中，最關鍵的是把 `WORDPRESS_DB_HOST` 指向後端 Service 名稱 **`mydb`**。一般連線參數放進 ConfigMap `wordpress-env`，資料庫密碼則直接透過 `secretKeyRef` 共用剛剛建好的 `mydb-pwd`（避免把密碼明文寫進 ConfigMap 或 YAML）：

```bash
cat <<EOF > wordpress_env
WORDPRESS_DB_NAME=wp
WORDPRESS_DB_USER=root
WORDPRESS_DB_HOST=mydb
ServerName=localhost
EOF
kubectl create configmap wordpress-env --from-env-file=wordpress_env
```

在 `deploy-myweb.yaml` 中，將 `wordpress` 容器的環境變數分別綁定 `configMapKeyRef`（`wordpress-env`）與 `secretKeyRef`（`mydb-pwd`），並將 `/data/wordpress` 掛載至 `/var/www/html`：

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myweb
  labels:
    app: myweb
spec:
  replicas: 1
  selector:
    matchLabels:
      app: myweb
  template:
    metadata:
      labels:
        app: myweb
    spec:
      containers:
        - name: myweb
          image: wordpress
          imagePullPolicy: IfNotPresent
          env:
            - name: WORDPRESS_DB_NAME
              valueFrom:
                configMapKeyRef:
                  name: wordpress-env
                  key: WORDPRESS_DB_NAME
            - name: WORDPRESS_DB_USER
              valueFrom:
                configMapKeyRef:
                  name: wordpress-env
                  key: WORDPRESS_DB_USER
            - name: WORDPRESS_DB_HOST
              valueFrom:
                configMapKeyRef:
                  name: wordpress-env
                  key: WORDPRESS_DB_HOST
            - name: ServerName
              valueFrom:
                configMapKeyRef:
                  name: wordpress-env
                  key: ServerName
            - name: WORDPRESS_DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: mydb-pwd
                  key: MYSQL_ROOT_PASSWORD
          volumeMounts:
            - name: myweb-data
              mountPath: /var/www/html
      volumes:
        - name: myweb-data
          hostPath:
            path: /data/wordpress
            type: Directory
```

兩個 Pod 與 Service 的狀態：

![[k8s-wordpress-pods-svc.png|kubectl get pods,svc 顯示 mydb 與 myweb 皆為 Running，Service 類型分別為 ClusterIP 與 NodePort]]

> **和練習環境的差異**：上面的 YAML 是整理後的寫法。練習時 WordPress 的資料庫密碼放在 ConfigMap `wordpress-env`、`mydb` 沒有加 `utf8mb4` 參數、`myweb` 的 `imagePullPolicy` 是 `Always`；這三處以文中的寫法為準，密碼尤其應該放在 Secret。

---

## 五、NodePort 對外提供服務與驗證結果

接著為前端 `myweb` 建立 NodePort Service 對外開放 `80` 埠：

```bash
kubectl expose deployment myweb --port=80 --type=NodePort
kubectl get svc
```

查詢輸出確認 `myweb` 取得系統分配的 NodePort（實作紀錄為 `80:32561/TCP`）。打開瀏覽器連線至任一節點 IP 加上該 NodePort（`http://<任一節點IP>:<NodePort>`），驗證結果如下：
- 因為資料庫主機、名稱與帳密都已經透過環境變數寫入 `wp-config.php`，WordPress 直接略過資料庫設定頁，進入網站初始化畫面。
- 填寫站名、管理員帳號與測試資料完成安裝後，成功登入後台並發佈一篇測試文章，證實前端 → CoreDNS (`mydb`) → MariaDB → NFS `/data` 整條路徑暢通。

WordPress 安裝畫面，以及發佈後的測試文章：

![[k8s-wordpress-install.png|WordPress 安裝頁，填寫網站標題與管理員帳號，密碼以圓點隱藏]]

![[k8s-wordpress-post.png|WordPress 首頁顯示第一篇測試文章]]

---

## 六、YAML 備份與災難還原驗證

部署完成後進一步驗證「運算無狀態、資料持久化」的價值：

1. **匯出線上 YAML 備份**：
   ```bash
   kubectl get deployments mydb -o yaml > deploy-mydb-backup.yaml
   kubectl get deployments myweb -o yaml > deploy-myweb-backup.yaml
   ```
2. **模擬誤刪應用**：執行 `kubectl delete deployment mydb` 與 `kubectl delete deployment myweb`，此時兩個 Pod 全數消失，瀏覽器重整出現無法連線。
3. **快速還原**：重新 `kubectl apply -f deploy-mydb-backup.yaml` 與 `deploy-myweb-backup.yaml`，待兩個 Pod 恢復 `Running` 後重整原本的網址與 NodePort。

**驗證結果**：不用改網址、不用重新設定 WordPress，剛剛發佈的文章完好如初。原因有兩個：第一，刪除 Deployment 時沒有刪掉 Service，原本的 ClusterIP、NodePort 與 Label Selector 都還在，新長出來的 Pod 立刻被 `Endpoints` 自動接回；第二，資料庫與網站檔案落在跨節點 NFS `/data` 上，與容器生命週期完全分離。

備份後刪除兩個 Deployment，Pod 消失、網頁連不上，但 Service 還在：

![[k8s-wordpress-delete.png|刪除 Deployment 後查無 Pod，curl 無法連線，Service 仍然存在]]

套用備份 YAML 還原，同一個網址又看得到文章：

![[k8s-wordpress-restore.png|套用備份後兩個 Pod 恢復 Running，curl 找得到測試文章]]

![[k8s-wordpress-after-restore.png|還原後的 WordPress 首頁，測試文章仍在]]

### 補充：重開機後資料庫變成空的

後來把三台虛擬機重新開機，遇到一個相關的坑：兩台 Worker 的 NFS 沒有自動掛上 `/data`。結果兩個 Pod 的反應不一樣：

- `myweb` 的 `hostPath` 設了 `type: Directory`，找不到目錄就停在 `FailedMount`，一看就知道有問題。
- `mydb` 當時沒有設定 `type`，Kubernetes 直接在節點本機建了新目錄，MariaDB 照常顯示 `Running`，但裡面是空的資料庫。

處理方式是先把兩個 Deployment 縮到 `0`，在兩台 Worker 執行 `mount -a` 並確認 `/data` 已掛上，再把副本數調回 `1`。原本的資料一直在 `master` 的 NFS 目錄裡，沒有受損。這也是上面的 YAML 都加上 `type: Directory` 的原因：**寧可起不來，也不要默默寫到錯的地方。**

---

## 相關閱讀

- [[kubernetes-cluster-setup|Kubernetes 叢集建置紀錄：Vagrant 三節點環境]]
- [[docker-container-practice|Docker 容器實作：從映像檔到 Compose]]
- [[index|茂辰的雲端與 DevOps 實作筆記]]
