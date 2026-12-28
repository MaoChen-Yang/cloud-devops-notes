# LLM Wiki 維護日誌（`wiki-log.md`）

本檔案採**僅追加（Append-Only）**方式，依時間順記錄每一次知識庫的初始化、收錄（`INGEST`）、發佈（`PUBLISH`）與健檢（`LINT`）。

---

## 2026-12-14

- **[INIT]** 初始化 DevOps 學習歷程部落格架構（Quartz v4 + Obsidian Vault 對齊 `content/` + GitHub Pages 自動部署）。
  - 建立規範文件：`WIKI_SCHEMA.md`、`AGENTS.md`、`wiki-log.md`
  - 建立起步內容：`content/index.md`、`content/articles/welcome-to-llm-wiki.md`、`content/wiki/llm-wiki.md`
- **[PUBLISH]** 發佈實作紀錄文章 `content/articles/devops-blog-setup-and-git-walkthrough.md`（涵蓋主題一框架建置與主題二 Git 上傳實戰），附 6 張 GitHub 實際頁面截圖於 `content/assets/`，並更新 `content/index.md` 總目錄。
- **[PUBLISH]** 更新 `content/articles/devops-blog-setup-and-git-walkthrough.md`，補寫 GitHub Pages 正式上線（含 `deploy.yml` 跨平台權限修復 `58b4c58` 與 Run #4 綠燈截圖 `github-actions-green.png`、`github-pages-live-home.png`）及 Cua Driver `0.73.7` 專案範圍 MCP 安裝與唯讀驗證紀錄。
- **[LINT]** 全站內容與部署優化：核對 `.github/workflows/deploy.yml`（含 `push`、`workflow_dispatch`、`concurrency` 與最小權限）；補齊 `devops-blog-setup-and-git-walkthrough.md` 全部 8 張截圖的繁體中文 `alt` 替代文字與摘要；於 `welcome-to-llm-wiki.md` 與 `llm-wiki.md` 補上雙向引用；更新 `content/index.md` 標籤與導覽連結及 `quartz.layout.ts` 頁尾 GitHub Repo 連結；通過 `wiki-lint.ps1` 零錯誤零警告檢查。

## 2026-12-16

- **[PUBLISH]** 補齊課程 4-1（`.github/workflows/deploy.yml` 加入 `test` 站檢查 `title`/`date` 並串接 `deploy: needs: test`）與 5-1（以 `update-about` 分支新增 `content/articles/about-me.md` 並更新 `content/index.md`，透過 GitHub PR 審查合併上線）。

- **[PUBLISH]** 發佈學習紀錄文章 `content/articles/hands-on-devops-course-1-1-to-6-2.md`（記錄 2026-12-16 於 `C:\study-blog`、`MyNetSucc/study-blog` 與 `MyNetSucc/team-blog-directory` 手打完成 1-1～6-2 全部 104 動作的歷程、排錯與觀念，不含任何敏感原文），同步更新 `content/index.md` 總目錄並通過 `wiki-lint.ps1` 檢查。

## 2026-12-28

- **[INGEST/PR]** 於分支 `profile/homepage-first-articles` 將網站改造成求職 Profile 主站（尚未合併至 `main`，待 PR 審查）：
  - 更新 `content/index.md`（個人簡介潤色、7 大技能清單、作品集與文章分類，`study-blog` 與 `docker-study-blog` 僅放連結）及 `quartz.config.ts`、`quartz.layout.ts` 標題與頁尾連結。
  - 新增 `content/articles/luanti-r5-monitoring-postmortem.md`（Luanti 維運賽 R5 監控攻防實錄）與 `content/articles/aws-classic-architecture-ten-chapters.md`（AWS 經典架構十章實作）；皆僅使用已確認事實，未確認細節與截圖保留 `TODO` / Placeholder，不含 Email、AWS 帳號 ID 或組員真名。
  - 於 `WIKI_SCHEMA.md` 補登受控標籤：`aws/architecture`、`aws/cloudwatch`、`devops/monitoring`。
- **[LINT/PR]** 於分支 `profile/natural-tone` 將首頁與兩篇 AWS／監控文章改寫為自然輕鬆語氣（第一人稱、短句、白話比喻在前、術語在後），並依 Notion 實作筆記補齊兩篇 `TODO` 細目：
  - 更新 `content/index.md` 與 `quartz.config.ts` 標題為「茂辰的雲端學習筆記」，技能清單改為「我最近在練這些」自然敘述。
  - 更新 `content/articles/luanti-r5-monitoring-postmortem.md` 標題為「第一次守伺服器就被同學圍攻：我的監控攻防日記」，補齊 T12～T15 監控建置、第一波延遲約 8 分鐘與未綁 SNS 問題、中場 P0 補綁 4 支告警及第二波 1～3 分鐘內寄信驗證紀錄（組員僅以 `R1`～`R7` 標示）。
  - 更新 `content/articles/aws-classic-architecture-ten-chapters.md` 標題為「在 AWS 上從零蓋一座經典架構：十章實作紀錄」，依實際 10 章 47 動作補齊每章服務與心得（修正為實際實作的 Budgets／S3／VPC／IAM／EC2／Docker／CloudWatch／Synthetics／SNS／CloudTrail）及反序清場步驟。
  - 通過 `wiki-lint.ps1`（0 error / 0 warning）、`test-wiki-lint.ps1`（9/9）與隱私掃描（0 email／0 帳號 ID／0 真名／0 Slack 或班級內部資訊），所有截圖維持 placeholder。

