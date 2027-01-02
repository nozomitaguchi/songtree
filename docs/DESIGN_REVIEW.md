# デザインレビュー

## 方針比較

| 案 | 強み | 確認する点 |
| --- | --- | --- |
| レコード棚 | 曲を手に取りたくなる視覚性 | 曲数が増えた時の一覧性 |
| 音楽雑誌 | 長いノーツと曲の背景を読ませる | スマホで縦に長くなりすぎないか |
| ミニマルな年表 | 経歴と曲の順序を追いやすい | 印象が弱くならないか |

## 初期レビュー 2026-10-04

実装確認：仮の曲と本人の経歴を混同しない表示、推定年度の注記、他者作詞曲の歌詞データ・ボタン非掲載、単一audio要素、曲変更時の停止とローカルURL解放、モーダルの閉じる・Escape、操作領域44px、長い曲名の折返し、固定プレイヤー用の下余白、読み込みエラー、reduced-motion。

修正：経歴を曲の前に追加。曖昧な年をnullで保持。プレイヤーのアップロード操作にキーボードフォーカス表示。スマホではプレイヤーを複数行に組み替え。

検証：npm run checkによる構文・データ・非掲載歌詞チェック。実ブラウザでのPC/スマホ表示・音声再生は未検証。現在の環境ではSitesの指定するcontrol-browserが利用できないため、代わりのブラウザ手段でのQAは行わない。画面レビューを済ませたとは扱わない。

残る項目：好みの案の選定、実曲・実音源、活動年代の確認、iPhoneでの再生、アクセシビリティと実画面の検証、正式な音源保管方法。

この記録は5回のレビューを完了したという意味ではない。方向選定後に画面レビューを行い、必要な修正を繰り返す。

追加要件：曲に紐づかない時代のノーツ。各経歴を開いて独立した文章を表示できる。本人の感情は創作せず、未入力はnullとする。未入力時には記入領域の用途が分かる表示を入れた。

## Git treeへの変更 2026-10-04

本人指定で3案比較からGit treeへ移行。主線と2本の枝で並行活動を表現し、曲をコミット風のボタンにした。felice終了とpatalpのその後未確認を区別。画面サイズとノーツ展開に追従してSVGの線を再描画する。色に加えて枝名も表示する。スマホでは3レーンの幅を縮める。構文とデータの整合性をチェック。実画面での検証は未実施。

## 明るい背景と1曲1コミット 2026-10-04

本人の追加指示を反映。背景を生成りにし、年表以外のセクションを削除。曲を独立したコミット点として17曲表示。felice/patalpの曲は交互の仮順で配置。経歴は年または枝名と情報印だけを表示し、クリックで詳細を読む。活動終了の文言とイベントを配信データから削除。枝は最後の記録で終える。ノーツは曲と経歴で同じモーダルに切り替えて表示。

検証：構文、データID、配信歌詞の対象、1曲1行とリンク、rainbow/交差点の時期を確認。実画面・スマホの見た目は、Sites指定のcontrol-browserが使えないため未検証。歌詞取得に使ったSunoのブラウザをSitesのQAに流用していない。

## Songtree by nozomitaguchiと登録音源プレイヤー 2026-10-05

最新の本人指定どおりアイコンを削除し、Songtree by nozomitaguchiをポートフォリオの元の作者名位置から左揃えに配置。作者名は小さな副字。スマホでも1段。登録音源のプレイヤーからアップロード操作や説明を省き、曲名と音声操作と閉じる操作に整理。詳細の「再生」は実際の再生を開始し、失敗は隠さず通知する。単一のaudio要素で曲を切り替える。

構文・データ検証と軽量の再生動作検証を実施。Sites指定のcontrol-browserが利用できないため、実画面・実ブラウザでの音声再生は未検証。

## Production notes転記 2026-10-05

本人のポートフォリオの8曲（スピラ・こちょばい・またね・天国が生まれた日・待ち合わせ・モノクロ・かたぐるま・どこまでが僕）のProduction notesを、そのサイトのarticle.jsが参照する本人GitHubのMarkdownから転記。セクション見出しや区切り記号を本文から除き、箇条書きの文章を維持。UIタブ名をProduction notesに変更。元ノーツと出典を保存し、全8曲の文字内容一致を検証。歌詞と音源には手を加えない。

## 新しい曲を上に表示 2026-10-05

問題：古い記録が上に並ぶため、Gitのコミットログで見慣れた新しい記録から読む順序と逆だった。表示行だけを反転し、history.json・tracks.jsonの制作順データは維持。felice・patalpの枝は古い主線の点から上向きに分岐し、それぞれの最新曲まで伸ばす。合流や活動終了の表現は追加しない。

再確認：npm run check成功。Nodeの仮DOM検証で、かたぐるまが最上段、Bornが最下段、moonbow・finderがANN入学より古い側、17曲が重複なく全て存在することを確認。2本の枝の起点・上向きカーブ・枝色と、各行・各コミット点のクリック対象17曲を検証。実画面はSites指定のcontrol-browserが利用できないため未検証。悪化した点はコード検証の範囲で見つからなかった。

## 全17曲の音源配置 2026-10-05

Sunoの通常のMP3ダウンロードから全17曲を取得。曲IDごとのaudioSrcに接続し、ファイルのMP3コーデック・再生時間・サイズとGitHub blob hashを検証。felice4曲の歌詞は配信JSONに含めない。単一プレイヤーの切り替え処理を維持。実ブラウザでの表示・再生は未検証。

## Rock bandの独立ブランチ 2026-10-05

問題：moonbow・finderが主線にあり、ロックバンドの曲という所属が線で分からなかった。Rock bandの節目と2曲をローズ系の専用枝に移動。高校期のみfeliceの横位置を再利用し、スマホのレーン数を増やさない。各枝の直後の古い主線を起点として計算し、rockの追加でfelice・patalpの分岐点が高校まで下がる不具合を防ぐ。活動終了や合流は描かない。

検証：構文・データチェックと仮DOMで17曲の一意性、新旧順、3枝の起点と上向き線・色・クリック対象を確認。実画面は指定のcontrol-browserが利用できず未検証。

## feliceの制作順 2026-10-05

本人指定の制作順two of us・midflower・空・ホワイトトリップにtrackIdsを更新。画面は新しい順なのでホワイトトリップ・空・midflower・two of us。仮年は古い2曲を2005、後の2曲を2006に合わせたが確認年とは扱わない。17曲の重複・欠落と、3枝の線・クリック対象・feliceの表示順を仮DOMで検証。実画面は未検証。

## GitHub Pages公開確認 2026-10-05

本人指定で公開先をGitHub Pagesに変更し、リポジトリ名をnozomitaguchi/songtreeへ変更。Sitesはownerのみの非公開に戻した。Actionsのdist配信が成功し、公開URLで17曲の一覧・最新順・feliceの確定順を確認。かたぐるまの再生操作でaudioのreadyState=4、paused=false、currentTimeの進行、duration=235.56秒、errorなしを確認し、閉じる操作で再生を終了。PCの公開画面をdocs/screenshots/songtree-public.jpgに記録。スマホ画面の再確認は未実施。

## Portfolio header alignment — 2026-10-05

Problem: logo and title differed from portfolio, especially mobile. Live portfolio: header 88px, logo 48px, title 17px / weight 400. Changed Songtree to those dimensions and the same SNS spacing, removed byline to preserve one row. Tree typography unchanged. npm run check passed. Live browser comparison follows deployment.

Live recheck: public portfolio and Songtree both measured header 88px × 1180px at viewport 1363px, logo 48px × 48px, title 17px / weight 400 with the same font stack. No horizontal overflow. Mobile rules match the portfolio with 48px logo and a single short title; no real mobile viewport check was available in this browser. No tree typography changes or regressions found.

## Shareable track URLs — 2026-10-05

Problem: a shared site link did not identify an open song. Added ?song=<stable track id>, History API navigation, direct-load restoration, and a compact copy-link button. Closing or starting playback returns to the base URL; Back and Forward restore the detail state. No automatic playback from links. Clipboard failure reveals a selectable URL. npm run check passed; live routing checks follow deployment.

Live recheck passed: opening kataguruma changed URL and page title; copy button reported success; reload restored its modal with audio paused; closing removed song query; Back reopened and Forward closed. white-trip shared state retained empty hidden lyrics. Published Actions completed successfully. Desktop screenshot reviewed: compact share control, no extra metadata or tree changes. Mobile browser viewport was not available for this check.

## Detail action icons — 2026-10-05

User requested symbol-only copy and play controls and removal of the Suno link. Replaced text buttons with lightweight SVG play/copy icons and 44px targets. Copy success shows a check mark and announces status through aria-live; accessible names and hover titles remain. Removed Suno DOM link and its JS updates. npm run check passed. Browser verification follows deployment.

Live recheck passed: both controls contain no visible text and measure 44×44px; accessible labels remain; Suno link count is zero. Copy reports success and changes to check symbol; play starts kataguruma (audio.paused=false) and closes modal. Reopened detail resets copy icon. Desktop screenshot reviewed: two minimal outlined circles, no layout regression. No separate mobile viewport check was available.

## Dialog initial focus — 2026-10-05

User's iPhone screenshot shows an unwanted focus ring on the auto-focused close button. Set autofocus on the song heading with tabindex=-1 and explicitly focus it after showModal, without scrolling. Suppress the outline only on this non-interactive heading; preserve interactive keyboard focus styles. npm run check passed. Live verification follows deployment; iPhone Safari itself is not available in the desktop browser.

Live recheck passed in desktop Chrome: direct URL reload focused detail-title with outline:none and close button not focused; Shift+Tab moved to close-detail with :focus-visible and solid outline. Closing and opening again focused the heading. Screenshot reviewed: no ring on close at rest. GitHub Pages deploy succeeded. iPhone Safari behavior requires device confirmation; no blanket suppression of button focus was introduced.

## Sharing, favicon and SEO — 2026-10-05

Removed the stale noindex directive from the public homepage. Added static descriptions, canonical URLs, OGP/Twitter cards using the existing iPad cover (1672×941), structured music data and a sitemap. Added a branch favicon in SVG/PNG/ICO and iOS/manifest icons. Generated 17 dedicated /songs/<id>/ pages with per-song metadata before JavaScript; copy now emits these URLs. Legacy ?song links still resolve. Added a site-root base URL to preserve media and scripts on nested routes, and a no-JS content fallback; felice lyrics remain absent. CI regenerates pages and validates canonicals, nested base URLs and lyric omission. Build and check passed. Live checks follow deployment; actual search indexing and social cache refresh are external.

Live recheck: dedicated kataguruma URL loads its dialog with canonical, per-song OGP title, cover, favicon and index directive. Registered audio resolves to /songtree/audio/kataguruma.mp3 and plays. Old query URL still opens and copy emits the new dedicated route. Initial live load caught base href appearing after resource tags; moved it ahead of all script/CSS preloads, added regression checks, redeployed and reverified. Raster icon strokes refined after image inspection. Pages and portfolio robots deploys succeeded. Social platforms themselves and search indexing were not forced or tested through account posting.

## Muted branch palette — 2026-10-05

User requested calmer, balanced branch colors. Before: felice ochre #976522 and patalp blue #506ca5 dominated the cream page. Changed felice to warm taupe #7d6f5e, patalp to slate #65717d, rock to dusty mauve #806b74; retained sage main. Graph now reads branch variables from CSS so lines, nodes, titles, labels, tags and detail accents stay consistent. Type sizes and layout unchanged. Build and checks passed; live visual review follows deployment.

Live visual recheck: public CSS resolves rock rgb(128,107,116), felice rgb(125,111,94), patalp rgb(101,113,125). Inspected the upper tree and both concurrent branch origins on the cream background; reduced ochre/blue dominance while retaining branch distinction. Line and title colors share the CSS palette. Screenshot saved. Layout and type unchanged; no new regression observed. Deploy completed successfully. No separate mobile viewport check was available.

## Unit descriptions — 2026-10-05

Added concise parenthetical descriptions to milestone labels: felice (jazz unit), patalp (acoustic unit), as specified by the owner. No changes to dates, songs, ordering or palette. npm run check passed. Live visual check follows deployment.

Live recheck passed: both unit descriptions visible beside their 2005 milestones. Screenshot reviewed at the parallel branch origins; no wrapping or layout change at desktop width. Deploy succeeded. No separate mobile viewport check performed.

## Timeline playlist — 2026-10-05

User wanted to listen without reopening each song. Added previous/next icon controls around native audio. Playlist follows visible latest-first timeline rows, including interleaved felice/patalp songs. Audio ended advances automatically; final track stops, boundaries disable controls, missing registered audio is skipped, local uploaded audio does not auto-advance. New audio replaces the single existing audio source. Mobile transport is a separate full-width player row. Build/check passed, including state/event tests for order, boundaries, previous/next, ended and skipped audio. Live browser playback and visual checks follow deployment.

Live recheck passed: first track disables previous; next starts 天国が生まれた日, previous returns to かたぐるま. Seeking near its end through native audio controls caused automatic transition to 天国が生まれた日 with audio.paused=false. Registered source paths remain correct and no horizontal overflow at desktop. Screenshot reviewed: concise previous/audio/next transport on the existing fixed player. Paused after verification. Mobile CSS uses one full-width transport row; no iPhone runtime check was available. Deploy succeeded.

## ジャケットの引き継ぎ・統合 2026-10-05

前スレッドの未反映ファイルから追加9曲の画像と実装を回収。既存8曲は原画像を再利用し、全17曲の詳細、再生中プレイヤー、静的OG/Twitter画像へ設定。初期年表は変更しない。9枚の画像を目視し、紙質感・水彩・文字なしの共通画風と曲ごとの対応を確認。npm run checkで曲別メタデータ、ローカルPNGの実寸、歌詞非掲載、プレイリストの順序・自動送りを検証。実画面検証は公開後に実施。

## ジャケット読み込みの改善 2026-10-05

問題：srcの切り替え直後に古い画像が残り、1254pxのPNG（1枚約3MB）の読み込みが遅かった。全17曲に320pxの表示用WebPを追加。合計51,171,875 bytesから348,066 bytesへ99.32%削減。共有用の原画像は維持。読み込み前に古い画像を隠し、デコード後に表示。曲を連続で開く場合は最後の要求だけ反映。読み込み失敗時は古い画像や壊れた画像を表示しない。フォーカス・ポインター接近時と前後曲の先読み、曲別URLでの画像preloadを追加。画像リクエストを共有して重複を防止。

検証：既存の再生テストに遅延・読み込み順の逆転・失敗・キャッシュ再表示の回帰チェックを追加。npm run checkで全17曲の表示画像サイズと既存の共有メタデータ・プレイリスト動作を検証。

## 2026-10-07 — patalpの3曲追加
- 問題：共有プレイリストの3曲が未登録。本人が作詞していない曲を歌詞非掲載で追加する依頼。
- 修正：花火・大切な人へ・あいのうたの指定Suno版MP3、紙質感の水彩ジャケットと320px WebP、曲別共有ページを追加。担当は#Musicのみ、lyrics:null。原曲の年代・作詞者名は推測せず、画面順は本人指定により大切な人へを待ち合わせの後、花火・あいのうたをどこまでが僕の前に配置。
- 再確認：npm run build/check成功。20曲の静的ページ、非掲載歌詞の除外、前後曲・自動送り、遅い旧画像の上書き防止を確認。新MP3の長さは262.44/182.04/273.96秒で指定版に一致。
- 悪化・限界：画面上の配置は本人確認済み。原曲の制作年は未確認。公開後のブラウザでpatalpの並び（スピラ→花火→あいのうた→どこまでが僕→こちょばい→待ち合わせ→大切な人へ）を確認。3曲とも再生開始と対応MP3 URLを確認。花火・大切な人への詳細に歌詞タブがないこと、全20曲の静的ページに非所有歌詞が含まれないことを確認。既存曲切り替え直後の画像srcが空・visibility:hiddenとなり前の画像が残らないことも確認。

## 2026-10-07 — 曲順の訂正
- 問題：以前という指定を画面の前と解釈し逆順にした。またユニット交互配置で待ち合わせと大切な人への間にmidflowerが入った。
- 修正：花火・あいのうたをどこまでが僕より以前へ移動。大切な人へに全表示行での隣接指定を追加し、待ち合わせの直後に配置。felice内の相対順は保持。
- 再確認：20曲の公開ページ、再生順、歌詞非掲載、画像切り替えに加え、全曲の並びで隣接と新旧順を検証。
- 悪化：追加なし。原曲の年は未確認のまま。

## 2026-10-08 — felice「フェイク」追加
- 依頼：作曲のみ担当の「フェイク」をtwo of usより以前の隣接位置へ追加。
- 修正：歌詞・作詞者名は非掲載、#Musicのみ。指定Suno版（209.92秒）の音源をMP3へ変換し、タイトルのみをもとに紙質感の水彩カバーと320px WebPを追加。原曲の年は推測しない。新しい順の表示ではtwo of usの直後にフェイクを固定し、待ち合わせ→大切な人への隣接も保持。
- 検証：build/checkで21曲、非掲載歌詞、feliceの順序と全行の隣接、既存プレイヤーと画像切り替えを確認。音源はffprobeでSunoと同じ長さを確認。公開後の再生確認を実施する。
- 限界：ローカルブラウザーQAに必要なcontrol-browserが利用できないため、ローカルプレビューとモバイル実機検証は未実施。既存レイアウトの変更なし。

## 2026-11-08 — 歌詞・Production notesのMarkdown化
- 問題：本文の編集にJSONの改行エスケープが必要で、元のノートの箇条書きが表示上は平文になっていた。
- 修正：歌詞13件とノート8件を曲ごとのMarkdownに移行。歌詞の改行を保ち、ノートの箇条書きや区切り線をHTMLとして表示する。曲詳細とJavaScript無効時の曲別ページに同じ変換結果を使う。
- 再確認：ビルドと全21曲のチェックが成功。PCのブラウザで「こちょばい」の歌詞とノートの切り替え、入れ子の箇条書き、曲別URLの再読み込みを確認。入れ子を含む本文はモーダル内で折り返された。
- 限界：スマートフォン実機での表示確認は未実施。

## 2026-12-31 — 全体の磨き直し

依頼：Songtreeをたくさんブラッシュアップする。範囲と優先順位はClaudeが決めた。年表だけの初期画面、配色、並び順、曲名、歌詞の扱いは変えていない。画面の動きの変更点は[AGENTS.md](../AGENTS.md)の「2026-12-31」にまとめた。

### 1回目：軽さと土台

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 最初の表示で369KB読み、うち約320KBが書体（日本語フォントのCSSと、20個に分かれたファイル）。曲を開くとさらに125KB | 画面に出る文字だけをGoogle Fontsに頼む。歌詞とノーツの分は曲を開く時に取り寄せる | 88KB、曲を開くと41KB。曲のページは496KBが130KBに。書体は同じ |
| 年表をスクリプトで組み立てていたため、遅い回線のスマホ（1.6Mbps、CPUの速さ1/4で再現）では年表が出るまで2.1〜2.3秒 | 年表を最初からHTMLに書き出す | 0.8〜0.9秒。読み込み中のずれ（CLS）は0.047が0.0001に |
| `dist/` が元データとできあがりを兼ね、どちらを直すのか分かりにくい | 元（`src` `data` `public`）とできあがり（`dist`）を分け、スクリプトは役割ごとの小さなファイルにした | 作り直した時点の年表は、前の画面と画素単位で一致（PC・スマホ） |

### 2回目：曲の詳細とプレイヤー

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 再生すると詳細が閉じ、歌詞を読みながら聴けない | 開いたままにする。プレイヤーは詳細の上でも使える。次の曲へ進むと詳細も進む | 4つの画面サイズで、開く、再生、次の曲、閉じるを確認 |
| ブラウザ標準の音声コントロールは、ブラウザごとに見た目も幅も違い、枠になじまない | 自前の再生位置・ボタン・音量に統一。ロック画面、イヤホン、スペースキーでも操作できる | ChromeとWebKitGTK（Safariと同じ系統）で同じ見た目 |
| 横向きのスマホ（844×390）で曲を開くと、歌詞が1行も見えない | ジャケットと曲名を左、歌詞を右の2列にする | 開いてすぐ7行、再生中も5行見える。667×320、852×340、932×430でも確認 |
| 歌詞と曲名が言葉の途中で折り返す（「感じ／てた。」など） | 文節を知っているブラウザ（Chrome・Edge）では文節で折り返す | Safariの `text-wrap: pretty` は切れ目をかえって増やしたので使わない。Safariでは前と同じ |
| 担当タグとタブの小さい字は、地の色との明るさの差が4.0。目安の4.5に届かない（axe-core） | 小さい字だけ枝の色を少し濃くした | 年表・詳細・プレイヤー・404の6場面とも指摘0件 |

### 3回目：共有と検索

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 曲のリンクの画像が正方形で、横長に切り取るXなどでは上下が欠ける。トップの画像は、前の配色と見出しの画面のまま | 1200×630のカードを22枚作った。曲ごとに曲名・ジャケット・年表のその曲のあたりの枝。トップは同じiPadの写真に今の年表をはめ込む | 全カードを目視。曲を足したり直したりすると、古くなったカードをビルドが知らせる |
| 見つからないアドレスに、このサイトの案内がない | 年表と一言を出す。大文字小文字や `.html` の違いだけなら、その曲へ移る | ChromeとWebKitGTKで確認 |
| 題名や検索向けの情報の形が、ほかの作品とそろっていない | 共通の方針に合わせた（題名は「曲名｜Songtree」） | 22ページとも、作品共通の点検に合格 |
| 小さいタブで枝のアイコンがつぶれる | 小さい絵は幹と枝1本だけに描き直した。ホーム画面用は枝2本 | 16・32・48pxとホーム画面の大きさで目視 |

### 4回目：作ったものを操作して見つけた不具合

どれも公開の前に直した。

- スクリプトが動く前と動かない時、曲のページでヘッダーが「閉じる」に重なって押せない。重なりの順を直した。
- `<dialog>` のないiPhone（iOS 15.4より前）で曲が開かない。スクリプトなしと同じ、曲ごとのページを見せる。
- 音源の読み込みに失敗した後、もう一度再生しても案内が残る。再生し直した時に消す。
- 最初の再生でだけ、読み込み中の輪がすぐ出て、消える時に跳ねる（紹介動画の試し撮りで見つかった）。待ちが0.24秒より短い時は出さず、その場で消す。
- 曲を足す手順を通しで試すと、共有カードを作れない環境で検査が落ちる。カードがなくても公開できるようにした。

公開した後に見つけて、同じ日に直したもの。

- 曲を開いた時と次の曲へ進んだ時、歌詞の書体が届くまでの間だけ詳細が縮み、届くと元の高さに伸びる（スマホで337pxから812px。書体が0.3秒遅れる回線では約0.4秒続く）。歌詞を先に置いて高さを決め、書体が届いてから見せるようにした。前後の曲の歌詞と書体も先に取り寄せる。書体や歌詞をわざと遅らせて、高さが最初の1コマから変わらないことをChromeとWebKitGTKで確認。

### 検証

- `npm run check` は52件、`npm run check:browser` は31件（Chrome。390×844、844×390、820×1180、1280×800と、幅320〜1920）、WebKitGTK 2.52は19場面。公開する版ですべて通した。
- わざと13か所を壊し、検査がすべて気づくことを確かめた。
- 歌詞やノーツのMarkdownだけを直した場合も、これまで通り検査を通って公開まで進む。ワークフローは変えていない。

### 悪化した点・割り切った点

- 再生しても詳細が閉じないので、年表に戻るには一度閉じる操作が要る。
- リポジトリは約3MB増えた（共有カード）。元の大きさのジャケット（1枚2〜3MB）は、前に共有されたリンクが参照しているので公開フォルダに残した。訪問者が読むのは小さい方だけ。
- 曲名・ジャケット・順番を変えた時は、共有カードを作り直すまで前の絵が残る。

### 未確認

- 実機のiPhone・iPadのSafari。とくにロック画面の操作と、画面を消した状態での曲の自動送り。
- X・LINEなどに実際に貼った時の見え方。前に貼られたリンクは、各サービスが覚えている古い画像がしばらく出る。
- Sitesの非公開プレビュー（この作業環境からは更新できない）。

## 歌っている行を光らせる 2027-01-01

依頼：Songtreeの歌詞を曲に合わせて光らせ、歌っている行がわかるようにする（Claudeが出した案から本人が選んだ）。光り方と動き方はClaudeが決めた。歌詞の言葉、初期画面、配色の土台は変えていない。

### 1回目：行ごとの時間

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| どの行がいつ歌われるかの記録がない | 本人作詞の13曲、375行の時間を割り出した。曲から歌声だけを取り出し、歌詞の文字と音を突き合わせ、声の立ち上がりに合わせる | 1行ずつ切り出して音声認識で聞き直し、歌詞どおりの言葉が入っていることを確認 |
| 漢字で始まる行に、光るのが0.3〜0.7秒遅いものがある（大きさの違う2つのモデルの差で見つけた） | 読みでそろえ直し、19行を直した | 新しい時間から聞くと、落ちていた1文字めが聞こえる（「をぬぐう」が「涙をぬぐう」に）。2つのモデルの差は、まん中の値で0.02〜0.04秒 |
| 音源に入っている歌詞では2回くり返すのに、実際は1回しか歌われない行が4つある。逆に、続けて何度か歌うのに1回しか書いていない行もある | 歌われない分は時間を作らず、くり返しは1行に時間をいくつも持たせた | 波形と聞き直しで確認 |

### 2回目：音とのずれ

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| Chromeで再生位置を動かすと、鳴っている音が表示の時間と最大1.17秒ずれる（2曲で実測）。音源のビットレートが変わるため、ブラウザがおおまかな目次で位置を探している | 音のデータには触れず、ファイルの中の並びだけを均等にして配信する | 同じ場所で0.05秒以内。21曲とも、ほどいた音は元と1ビットも違わない |
| 音源ファイルに、歌詞と絵が埋め込まれている。画面に出していない文字まで配信していた | 歌詞と絵を外す。曲名・作者・Sunoで作ったという記録と、その署名（C2PA）は残す | 21曲とも検査が見張る。音が鳴る前に読む量も、最大0.64MB減った |

### 3回目：光り方と動き

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 光り方を12通り並べた。太字は行の幅が変わって揺れ、色だけでは枝の色と紛れ、点や線は年表の記号と紛れる | 行の後ろに暖かい灯り。ほかの行は少し薄くする | 薄くした字と地の明るさの差は5.4、光っている行は15（目安は4.5） |
| ブラウザ標準のなめらかなスクロールは、1行分だと約0.1秒で終わり、がくっと見える。速さもブラウザごとに違う | 0.6〜0.9秒で滑る動きを自前で持つ | ChromeとWebKitGTKで、毎秒60コマの位置を記録して確認 |
| 読みたい所へスクロールしても、次の行で引き戻される | 見ている人が動かしたら追わない。光る行が見える所へ戻るか、再生位置を動かすと、また追う | 操作の検査に加えた |

### 4回目：操作して見つけた不具合

どれも公開の前に直した。

- 画面が滑っている途中で次の行に移ると、行きすぎる。横向きのスマホでは、光る行が画面の外に出た。動いている途中の見た目の位置ではなく、落ち着く位置から測るようにした。
- スマホの向きを変えると、次の行まで光る行が見えない。大きさが変わったら、その場で合わせ直す。
- 詳細を閉じて開き直すと、次の行まで動かない。開き終わったら、すぐその行へ動く。
- 端末が重くて処理が遅れると、再生位置を動かしたと取り違える。経った時間と比べて見分ける。

### 検証

- `npm run check`（74件）と `npm run check:browser`（41件）が通る。今回の分は、歌詞と時間、音源、画面の操作を合わせて32件。
- その検査が見落とさないかを、コードをわざと22か所壊して確かめた（光るのが遅い、別の曲の歌詞が光る、音源に歌詞が残る、署名が消える、など）。どれも検査が知らせた。
- 本人の直し方をまねて試した。誤字と行の分割、行の書き直しと追加、歌詞を空にする、`lyrics.lrc` を壊す・消す、音源を別の長さのものに替える、歌詞だけの新しい曲を足す。どれも公開は止まらず、時間の合わない行が光らないだけだった。
- 13曲の歌詞をでたらめに直す実験を1,500回（のべ42,385行）した。99.3%の行が正しい時間のままで、残りのほとんどは、同じ言葉をくり返す行の取り違え。
- 画面は、縦と横のスマホ、タブレット、パソコンをChromeで、3つの大きさをWebKitGTK（Safariと同じ系統）で見た。

### 悪化した点・割り切った点

- 光る13曲の音源は、1曲あたり平均0.7MB（14%）大きくなった。位置を均等にするための余白。
- 行の単位で光る。1文字ずつは光らせない。歌詞にない声（「ああ」など）の間も光らない。
- 音源を差し替えたら、時間は作り直しになる。
- 音源に付いている署名（C2PA）は、元のファイルに対するもの。配信するファイルを調べると「あとから変更された」と出るはず（確かめていない）。音は同じで、Sunoで作ったという記録は読める。

### 未確認

- 実機のiPhone・iPadのSafari。
- WebKitGTKでは、再生位置を動かした後、鳴っているのに再生ボタンの輪が回り続ける。前の版でも同じで、実機のSafariで起きるかは分からない。

## 曲の動画（YouTube）のタブ 2027-01-02

依頼：それぞれの曲にYouTubeのタブを足す。動画は本人のチャンネルから。見せ方と作り方はClaudeが決めた。初期画面、歌詞、ノーツ、配色は変えていない。

### 1回目：どの動画がどの曲か

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 曲と動画の対応の記録がない | チャンネルの動画11本と再生リストを読み、題名で曲と結びつけた | 11本とも題名が曲名と同じ（moonbowとrainbowは大文字だけ違う）。長さも音源と1秒以内で合う。本物のプレイヤーが返す題名も、11曲とも曲名と同じ |
| 21曲のうち10曲には、まだ動画がない | その曲にはタブを出さない。空のタブや「準備中」は作らない | 10曲とも、詳細は前と同じ |
| アドレスの貼り方はいろいろある（共有、スマホ、ショート動画） | どの形でも受け取る。動画でないアドレスはビルドを止めて、曲の名前を知らせる | 8通りの正しい形と、9通りの間違いを検査に加えた |

### 2回目：見え方

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 歌詞からYouTubeへ移ると、詳細の高さが縮んでタブの場所が動く | 高さはそのまま残す。再生バーが出て場所が減ったら、その分だけ縮める | 10通りの大きさで、前後の高さが同じ。動画の下に、空白だけの続きはできない。スマホの向きを変えて戻しても元の高さ |
| 低い画面や、再生バーが出ている時、動画の下が隠れる | タブを選んだ時に、全体が見える所まで送る。横向きのスマホでは動画の方を小さくする。見ている途中でバーが出て隠れた時は、動画が始まる時に見える所まで動く | 10通りの大きさで、バーのある時もない時も、再生中の動画は全体が見える |
| YouTubeは縦横200ピクセル以上を求めているが、スマホの幅では高さが197になる | プレイヤーは200のまま、動画の外側の黒い線だけを枠の外に出す | 幅390で黒い線は出ない。幅320では上下に細い黒帯が残る |
| 回線が遅いと、プレイヤーが自分の絵を描くまで約0.6秒、真っ黒になる（遅い回線をまねて実測） | それまでは、同じ絵をこちらで見せておく。待つ長さは、プレイヤーが来るまでの時間に合わせる。その間も、押せば再生が始まる | 4通りの回線で、暗くなるコマは0 |
| 動画の下の「YouTubeで見る」が、プレイヤーの中のボタンと重なる | 外した。スクリプトが動かない時だけ出す | 画面で確認 |

### 3回目：音と操作

| 問題と根拠 | 修正 | 再確認 |
| --- | --- | --- |
| 曲と動画が同時に鳴る | 片方を再生すると、もう片方を止める。ほかのタブへ移った時、詳細を閉じた時、次の曲へ進んだ時も止める | 本物のプレイヤーで確認。再生を押した直後（0〜0.25秒）にタブを離れても、見えない所で鳴り続けない |
| YouTubeのスクリプトを入れると、よそのコードがこのサイトの中で動く | 入れない。プレイヤーとの合図だけを、自前でやりとりする | 本物のプレイヤーで、再生と停止の合図が両方向とも届く |
| タブを開くだけで、戻るボタンの行き先が変わる恐れがある | プレイヤーの枠を毎回新しく作り、履歴に足さない | 戻るで年表に戻る |

### 検証

- `npm run check`（80件）と `npm run check:browser`（63件）が通る。今回の分は28件。検査の中ではYouTubeの代わりに小さなページが答えるので、ネットワークも本物の動画もいらない。
- その検査が見落とさないかを、コードをわざと12か所壊して確かめた（動画が始まっても曲が止まらない、閉じてもプレイヤーが残る、タブを開く前に読みに行く、など）。どれも検査が知らせた。
- 本物のプレイヤーは、Chromeで11曲とも開いた。この作業環境からは動画の中身（映像の配信元）に届かないため、再生と停止は、本物のプレイヤーに手元の短い映像を渡して確かめた。
- WebKitGTK（Safariと同じ系統）は、3つの大きさで、代わりのページを使って一通り操作した。本物のプレイヤーとは合図が通じるところまで。

### 悪化した点・割り切った点

- 動画の中を押した後は、キーボードの操作はYouTubeのものになる。Escで詳細を閉じるには、先に詳細のどこかを押す。
- 曲と動画の結びつけは手で足す。チャンネルに動画が増えても、自動では出ない。
- タブを開くと、YouTubeから約1.3MBを読む。開かなければ0。

### 未確認

- 実機のiPhone・iPadのSafari。とくに、1回のタップで再生が始まるか。
- WebKitGTKでは、本物のプレイヤーが真っ黒のままになる。YouTubeの標準の貼り付けコードだけのページでも同じなので、この環境のブラウザのせいと見ている。
