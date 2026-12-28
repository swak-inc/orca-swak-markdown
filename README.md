# Swak Markdown

Orcaで議事録や手順書を、仕上がりを見ながら編集できます。見出し、表、コールアウトをSwakの書式で整え、コードはその場でコピー、完成した文書は章ごとに区切ったA4のPDFに保存できます。

Edit meeting notes and runbooks directly in Orca’s styled Markdown view. Navigate by heading, copy highlighted code, and export a searchable A4 PDF with a new page for each chapter.

![Orcaのライブ編集。見出し、チェックリスト、コード、右側の目次を表示](screenshots/markdown.png)

## インストール / Install

**Orcaデスクトップ 1.4.286以降**に対応しています。ツールバーは日本語です。Requires Orca desktop 1.4.286 or later. The toolbar labels are in Japanese.

1. [ ] Orcaの **Settings → Plugins** を開き、プラグインを有効にします。Open **Settings → Plugins** and turn on plugins.
2. [ ] **Add plugin → From a Git URL…** を選び、下のURLを貼り付けて **Install** を押します。公開元が **swak-inc** であることとアクセス内容を確かめて有効にします。Choose **Add plugin → From a Git URL…**, paste the URL below, and select **Install**. Review the publisher **swak-inc** and the requested access, then enable the plugin.

   ```text
   https://github.com/swak-inc/orca-swak-markdown#v1.1.0
   ```

3. [ ] Orcaのファイルタブで `.md` または `.markdown` を開き、上部のエディター切替で **Swak Markdown** を選びます。Open a Markdown file and choose **Swak Markdown** in the tab’s editor picker. [操作を試すサンプル / Try the sample](sample.md)

ターミナルから同じ版を入れる場合は、次のコマンドを使います。Orcaが確認を求めたら、表示された権限を確認してください。To install the same version from a terminal, run the command below and follow Orca’s approval prompt.

```sh
orca plugin install swak-inc/orca-swak-markdown@v1.1.0
```

コミュニティカタログへの掲載状況はOrcaのページで確認できます。掲載後は **Settings → Plugins** で **Swak Markdown** を検索してインストールできます。Check the directory page for the listing status. Once listed, search for **Swak Markdown** in **Settings → Plugins**. [Orcaの掲載状況 / Directory status](https://orca.dev/plugins/swak-inc/orca-swak-markdown)

## ライブ編集と閲覧 / Editing and reading

**ライブ編集**では、表示された本文をクリックして書き換え、チェックボックスをクリックして進捗を更新できます。**閲覧**は同じタブで開きます。**目次**で章へ移動でき、境界をドラッグすると目次の幅が変わります。保存はMacで `⌘S`、WindowsとLinuxで `Ctrl+S` です。

Choose **ライブ編集** (Edit) to type directly into the document or check off a task. Switch to **閲覧** (Read) in the same tab. **目次** (Outline) jumps to a heading and can be resized. Save with `⌘S` on macOS or `Ctrl+S` on Windows and Linux.

| Markdown | 表示 / Appearance |
| :--- | :--- |
| `#` · `##` · `###` | 濃紺の章見出し、濃紺下線のセクション、記号なしの濃紺小見出し / Navy chapter banners, deep-navy underlined sections, and symbol-free navy subheadings |
| `==重要==` · `***要確認***` | ハイライトと赤太字 / Highlight and red bold |
| `> [!tip]` · `> [!warning]` | 補足と注意を色とアイコンで区別。13種類に対応 / 13 callout types with colors and icons |
| `- [ ]` · `- [x]` | クリックで切り替えられるタスク / Clickable tasks |
| YAML frontmatter | 文書冒頭のプロパティカード / A property card above the body |

### コードの色分けとコピー / Code highlighting and copy

コードフェンスの先頭に `js`、`gas`、`python` などの言語名を書くと、編集・閲覧の両方で色が付きます。コールアウト内のコードにも使えます。ブロック右上の **コピー** を押すと、本文の空行と字下げを保ってコピーし、ボタンに **コピーしました** と表示します。

Add a language to a fenced block for syntax highlighting in both views, including inside callouts. Hover over a block and choose **コピー** (Copy) to copy the code with its original line breaks and indentation. The button confirms the copy in place.

![Orcaのダークモード。閲覧表示で色分けされたJavaScriptとコピーボタン](screenshots/reading-dark.png)

## 章ごとのPDF保存 / PDF export by chapter

デスクトップでは、Swak Markdownのツールバーで **目次の右にある「PDF保存」** を押します。現在の編集内容が反映され、保存先を選べます。長い原稿で **保存先を選ぶ** と表示されたら、もう一度そのボタンを押してください。

Use **PDF保存** (Save PDF), next to **目次** in the plugin toolbar. The export includes your latest edits. If a long document finishes rendering after the first click, choose **保存先を選ぶ** (Choose destination) to open the save dialog.

- 先頭のH1はその位置から始まり、**本文の2つ目以降のH1** は新しいページから始まります。H2・H3は同じ章に続きます。The first H1 stays in the flow. Each subsequent top-level H1 starts a fresh page.
- 見出し帯、表、チェックボックス、コードの配色を明るいA4の紙面に保ちます。紙面は600 dpiで描き、検索・選択できるテキストとリンクを重ねます。表がページをまたいでもヘッダー行を複製しません。The light A4 page keeps the document’s styling, with a 600 dpi rendering, selectable text, clickable links, and clean multi-page tables without duplicated headers.

同梱のサンプルは先頭の章にチェックリストとコード、次の章に引き継ぎ表があります。You can export the same document yourself. [サンプル原稿 / Sample Markdown](sample.md) · [出力したPDF / Sample PDF](https://github.com/swak-inc/orca-swak-markdown/releases/download/v1.1.0/swak-markdown-sample.pdf)

## 文書の取り扱い / Document access

このプラグインはOrcaのサンドボックス内で、ファイルタブに開いた文書を扱います。編集結果はOrcaの文書APIに渡し、PDFは端末内で作成します。外部編集が重なった場合は、タブに表示される **手元の下書きを確認** から自分の原稿を取り出せます。iPhoneではOrca MobileのMarkdown画面を使います。

The plugin runs in Orca’s sandboxed editor. It works on the open document, saves edits through Orca, and generates PDFs on the device. If edits conflict, you can recover the local draft from the open tab. Orca Mobile uses its own Markdown view.

## 開発 / Development

配布版はビルド済みです。共有するMarkdownモデル・配色・目次はVS Code版の固定コミットから読み込みます。The release includes its built assets. To rebuild, check out the shared VS Code source at the revision pinned by the build. [共有元のコミット / Pinned source](https://github.com/swak-inc/vscode-swak-markdown/tree/31d6e17bcb16114b6654d0771bcba8f1d2f75c3c)

1. [ ] `vscode-swak-markdown` をこのリポジトリと同じ親フォルダーに置き、上記のコミットに切り替えます。別の場所を使う場合は `SWAK_MARKDOWN_SOURCE` を設定します。Check out the pinned source alongside this repository, or set `SWAK_MARKDOWN_SOURCE` to its location.
2. [ ] VS Code版で `npm ci`、`npm run build`、`npx playwright install chromium` を実行します。In the VS Code checkout, install dependencies, build the shared assets, and install Chromium.
3. [ ] Orca版で `npm ci` と `npm run build` を実行します。検証は `orca plugin check .`、`orca plugin test .`、`npm test` の順です。Install and build in the Orca checkout, then run the three checks.

## 関連プロジェクト / Related projects

同じ書式をObsidianやVS Codeでも使えます。The same document style is available in Obsidian, VS Code, and compatible editors. [Swak for Obsidian](https://github.com/swak-inc/obsidian-theme-swak) · [Swak Markdown for VS Code](https://github.com/swak-inc/vscode-swak-markdown)

株式会社SwakがMITライセンスで公開しています。同梱ライブラリと書体には各ライセンスが適用されます。Published by Swak Inc. under the MIT license. Bundled libraries and fonts retain their respective licenses. [Swak Inc.](https://swak.jp/) · [MIT License](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.txt)
