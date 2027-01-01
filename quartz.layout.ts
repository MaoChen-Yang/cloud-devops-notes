import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import { QuartzComponent, QuartzComponentProps } from "./quartz/components/types"
import { h } from "preact"

// collapseByDefault 是全站共用設定；桌機右側欄空間足夠，這裡改回預設展開
const baseToc = Component.TableOfContents()
const expandedToc: QuartzComponent = (props: QuartzComponentProps) =>
  h(baseToc, { ...props, fileData: { ...props.fileData, collapseToc: false } })
expandedToc.css = baseToc.css
expandedToc.afterDOMLoaded = baseToc.afterDOMLoaded

// 所有頁面共用的元件
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [],
  footer: Component.Footer({
    links: {
      "GitHub Profile": "https://github.com/MaoChen-Yang",
      Repo: "https://github.com/MaoChen-Yang/cloud-devops-notes",
      Quartz: "https://quartz.jzhao.xyz/",
    },
  }),
}

// 單篇文章 / Wiki 概念頁版面
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    Component.ConditionalRender({
      component: Component.Breadcrumbs(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ArticleTitle(),
    Component.ContentMeta(),
    Component.TagList(),
    // 1200px 以下由 custom.scss 顯示此處的可收合目錄；首頁與無標題頁面不渲染
    Component.ConditionalRender({
      component: Component.TableOfContents(),
      condition: (page) => page.fileData.slug !== "index" && (page.fileData.toc?.length ?? 0) > 0,
    }),
  ],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
        { Component: Component.ReaderMode() },
      ],
    }),
    Component.Explorer(),
  ],
  right: [Component.Graph(), Component.DesktopOnly(expandedToc), Component.Backlinks()],
}

// 標籤頁 / 資料夾列表頁版面
export const defaultListPageLayout: PageLayout = {
  beforeBody: [Component.Breadcrumbs(), Component.ArticleTitle(), Component.ContentMeta()],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
      ],
    }),
    Component.Explorer(),
  ],
  right: [],
}
