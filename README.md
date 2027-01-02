# Songtree

nozomitaguchiの曲を、枝分かれする履歴としてたどるサイト。曲が主役。曲名を常時表示し、音源・歌詞・Production notesを開いて楽しむ。曲以外の節目は年の横に短い英語ラベルで表示する。

公開先は https://nozomitaguchi.github.io/songtree/ 。このリポジトリもpublic。

## 動かす

Node.js 20.19以降。

```sh
npm ci
npm start              # 作って配信し、ファイルを直すと作り直す。http://localhost:3000
npm run build          # dist/ を作る
npm run check          # 作って検査する（公開の前にも自動で走る）
npm run check:browser  # Chromeで実際に操作して確かめる（手元だけ。Playwrightが必要）
```

`PORT=8080 npm start` で番号を変えられる。サーバーは `0.0.0.0` で待つので、同じネットワークのスマホからも開ける。

`npm run check:browser` と、下の画像を作るスクリプトは、PlaywrightとChromeを使う。Playwrightはこのプロジェクトの依存に入れていない。別の場所に入れてある場合は `PLAYWRIGHT_FROM=<そのフォルダ>`、Chromeの場所は `CHROME_PATH` で指定する。

## フォルダ

| 場所 | 中身 |
| --- | --- |
| `content/songs/<曲ID>/` | 歌詞（`lyrics.md`）とProduction notes（`production-notes.md`）。`lyrics.lrc` は行ごとの歌う時間 |
| `data/tracks.json` | 曲の一覧 |
| `data/history.json` | 経歴の節目と、そこに属する曲の順番 |
| `src/` | ページのひな形、CSS、ブラウザで動くスクリプト |
| `public/` | 配信するファイル（音源、ジャケット、アイコン、共有カード）。音源のほかは、そのまま配信する |
| `scripts/` | サイトを作る・手元で配信する・画像を作る |
| `tests/` | 検査 |
| `sources/` | 出典と、画像の元。配信しない |
| `docs/` | 入力の手順（`CONTENT.md`）とレビューの記録（`DESIGN_REVIEW.md`） |
| `dist/` | できあがり。`npm run build` が毎回作り直す。手で直さない。Gitにも入れない |

AIが作業する時は、先に [AGENTS.md](AGENTS.md)（本人の指定の記録）を読む。

## 歌詞・ノーツ・曲を直す

歌詞とProduction notesは、GitHubの画面で [曲ごとのMarkdown](content/songs/) を直すだけで公開される。歌う時間（`lyrics.lrc`）は一緒に直さなくてよい。曲やYouTubeの動画を足す手順は [docs/CONTENT.md](docs/CONTENT.md)。

## 公開

`main` に反映すると、GitHub Actions（`.github/workflows/pages.yml`）が作って検査し、`dist/` だけをGitHub Pagesに公開する。検査に落ちた時は公開されず、前の版が残る。

Sites（`.openai/hosting.json`）は本人だけが見られるプレビューで、公開サイトとは別。`dist/` を配信するので、更新の前に `npm run build` をする。GitHubを正本とし、Sitesで直した場合も同じ内容をここへ反映する。

## 画像を作り直す

```sh
node scripts/make-share-images.mjs   # 共有カードと、ロック画面用のジャケット
node scripts/make-icons.mjs          # ファビコンとホーム画面のアイコン
```

共有カードは、曲名・ジャケット・年表のその曲のあたりの枝でできている。曲を足した時、曲名や順番を変えた時に古くなり、`npm run build` がどの曲かを知らせる。作り直すまでは前のカードのまま公開できる。トップのカードは、iPadの写真（`sources/share/ipad.jpg`）の画面に、その時の年表をはめ込んで作る。

## しくみ

- 年表と曲のページは、作る時にHTMLへ書き出す。スクリプトが動かなくても、曲名の一覧・歌詞・ノーツ・音源を使える。動画はYouTubeへのリンクになる。
- 曲を開くとアドレスが `/songs/<曲ID>/` に変わる。そのアドレスを直接開いても同じ画面になる。以前の `?song=<曲ID>` も使える。
- 日本語の書体は、その画面に出る文字だけをGoogle Fontsから受け取る（`src/app/fonts.js`）。
- 音はページに1つだけの `<audio>` で鳴らす（`src/app/player.js`）。画面の各部分はその状態を映すだけなので、2曲が同時に鳴ることはない。
- 再生中は、歌っている行が光る（`src/app/lyrics.js`）。時間は `lyrics.lrc` にあり、作る時に `lyrics.md` の行と言葉で突き合わせる（`scripts/lib/timing.mjs`）。歌詞を直しても、似ている行には時間がつく。つかない行は光らないだけで、公開は止まらない。
- 動画のある曲（`data/tracks.json` の `youtubeUrl`）には「YouTube」のタブが出る（`src/app/video.js`）。タブを開くまで、YouTubeには何も取りに行かない。曲と動画は同時に鳴らない。片方を再生すると、もう片方は一時停止する。
- 音源は、音を変えずに包みなおして配信する（`scripts/lib/mp3.mjs`）。ファイルに埋め込まれた歌詞と絵を外し、歌詞が光る曲は、再生位置を動かしても時間がずれない並びにする。
- 枝の線は、行が実際に置かれた位置から描く（`src/graph.js`）。

## 決めごと

- 原曲の制作時期で並べる。音源化・再制作の時期とは区別する。
- 年度の仮置きは `dating: inferred`。未確認の年は `null`。年・活動内容・作詞者を推測で確定しない。
- `lyricsByOwner: true` の曲だけ歌詞を載せる。それ以外は歌詞のファイルを作らない（作るとビルドが止まる）。
- feliceとpatalpの約2年間は、枝の並行として表示する。同時期の曲順は未確認。線の長さは時間の長さを表さない。活動の終了や合流は描かず、最後の曲まで線を引く。
- 音源・歌詞・写真は許可されたものだけ追加する。共同制作の場合は、音源を公開してよいかも確認する。

## 出典

- 歌詞は本人のSunoのページから（`sources/suno-lyrics.json`）。feliceの歌詞は取得していない。
- Production notesのうち8曲は、本人のポートフォリオの本文を転記した。元のURLは `data/tracks.json`、転記した時の本文は `sources/production-notes.json`。
- 動画は本人のYouTubeチャンネル [songs by nozomitaguchi](https://www.youtube.com/@songs_by_nozomitaguchi) のもの。2027-01-02の時点で11本。題名が同じで、長さも音源と1秒以内で合うことを確かめて、曲と結びつけた。
- ジャケットは、8曲がポートフォリオの画像、ほかはタイトルなどをもとに同じ水彩の調子で作ったもの（`sources/jackets/`）。
- 書体・ヘッダー・フッター・配色はポートフォリオに合わせている（Quicksand / Zen Kaku Gothic New）。
