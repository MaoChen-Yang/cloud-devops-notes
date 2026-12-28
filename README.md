# 茂辰的雲端與 DevOps 實作筆記（`cloud-devops-notes`）

使用 **Obsidian + Quartz v4 + GitHub Pages** 維護的雲端與 DevOps 學習筆記站。本機以 Obsidian 撰寫 Markdown 與管理雙向連結，推送至 `main` 後由 GitHub Actions 自動建置、檢查並發布到靜態網站。

- **線上站點**：https://maochen-yang.github.io/cloud-devops-notes/
- **原始碼倉庫**：https://github.com/MaoChen-Yang/cloud-devops-notes

---

## 目錄結構

```text
cloud-devops-notes/
├── .github/workflows/deploy.yml   # GitHub Actions 部署流程（建置、檢查、發布）
├── content/                       # Obsidian Vault 與 Quartz 內容根目錄
│   ├── .obsidian/                 # 共用 Vault 設定（排除個人工作區暫存）
│   ├── raw/                       # 本機草稿區（.gitignore 與 Quartz 雙重排除）
│   ├── templates/                 # 文章與概念頁範本（不發布）
│   ├── index.md                   # 首頁與文章分類目錄
│   ├── articles/                  # 公開文章（英文小寫 kebab-case 檔名）
│   ├── wiki/                      # 常青概念頁
│   └── assets/                    # 公開文章圖片
├── scripts/
│   ├── wiki-lint.ps1              # 本機連結、Frontmatter 與標籤檢查腳本
│   └── test-wiki-lint.ps1         # 檢查腳本回歸測試
├── WIKI_SCHEMA.md                 # Frontmatter、命名、標籤與引用規範
├── AGENTS.md                      # 筆記整理與發佈作業規範
├── wiki-log.md                    # 站點內容更新紀錄
├── quartz.config.ts               # Quartz v4 站點設定
├── quartz.layout.ts               # 頁面版面與元件配置
└── quartz/                        # Quartz v4 引擎原始碼
```

---

## 本機寫作與檢查

### 1. 以 Obsidian 開啟內容目錄
在 Obsidian 選擇「開啟資料夾作為保管庫（Open folder as vault）」，並指向本倉庫內的 `content/` 資料夾。
- 新增筆記預設落在 `content/raw/`，受 `.gitignore` 與 Quartz `ignorePatterns` 保護，不會進版控或公開發布。
- 公開文章與概念頁統一放在 `content/articles/` 與 `content/wiki/`，使用英文小寫 kebab-case 檔名，並以 `[[slug|顯示文字]]` 互相連結。

### 2. 執行本機體檢
發布前在倉庫根目錄執行 PowerShell 檢查腳本，確認沒有斷鏈、裸別名或缺少必填欄位：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\wiki-lint.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-wiki-lint.ps1
```

### 3. 選配：本機預覽編譯畫面
若需在本機查看 Quartz 編譯後的網頁，安裝 Node.js 22 LTS 後於倉庫根目錄執行：

```powershell
npm ci
npx quartz build --serve
```

開啟 `http://localhost:8080` 即可預覽。

---

## 自動部署流程

推送至 `main` 或手動觸發 workflow 時，`.github/workflows/deploy.yml` 會依序執行三個階段：
1. **建置網站（`build`）**：安裝相依套件、編譯 Quartz 並上傳靜態產物。
2. **檢查文章標題與日期（`test`）**：確認 `content/` 下所有公開 Markdown 皆具備 `title:` 與 `date:`。
3. **發布到 GitHub Pages（`deploy`）**：通過檢查後自動更新線上站點。
