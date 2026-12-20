# Library

競技プログラミング用の個人ライブラリです。解答リポジトリ [cp-solutions](https://github.com/Vinomial/cp-solutions) から、シンボリックリンク経由で参照しています。

## 構成

```
cpp/     自作 C++ ライブラリ
python/  Python ライブラリ（自作 + 出典明記の外部コード）
vendor/  外部ライブラリ（フォークではなくコピー）
```

### [`cpp/`](./cpp/) — 自作 C++ ライブラリ

データ構造・数学・グラフ・幾何・多項式・文字列など。各 `.hpp` に同名の `.md` で仕様・使用例を添えています。一覧は [cpp/README.md](./cpp/README.md) を参照してください。

### [`python/`](./python/) — Python ライブラリ

| ディレクトリ | 内容 | ライセンス |
|---|---|---|
| [`SortedSet/`](./python/SortedSet/) | [tatyam](https://qiita.com/tatyam/items/492c70ac4c955c055602) 氏による $O(\sqrt N)$ SortedSet/SortedMultiset/BucketList | [Unlicense](./python/SortedSet/LICENSE)（Public Domain） |

### [`vendor/`](./vendor/) — 外部ライブラリ

| ディレクトリ | 内容 | ライセンス |
|---|---|---|
| [`ac-library/`](./vendor/ac-library/) | [AtCoder Library](https://github.com/atcoder/ac-library) 公式実装 | [CC0 1.0](./vendor/ac-library/LICENSE)（Public Domain） |

## 利用方法

`cp-solutions` と `cp-library` を同じ親ディレクトリに clone し、`cp-solutions` 側にシンボリックリンク `library -> ../cp-library` を張って参照します。必要なコードは解答ファイルへ貼り付けて使います。

```bash
# cp-solutions リポジトリ側（library は .gitignore 済み）
ln -s ../cp-library library
```

ライブラリの変更は `cp-solutions` ではなく、この `cp-library` リポジトリで commit・push します。

## PDF 出力

`cpp/` の自作ライブラリ（各 `.md` のドキュメント + `.hpp` のソース）を、`cpp/README.md` の順で1つの PDF にまとめます。`python/`・`vendor/` の第三者コードは含めません。

```bash
npm --prefix tools/pdf run setup   # 初回のみ（依存パッケージと Playwright の Chromium を取得）
npm --prefix tools/pdf run build   # -> library.pdf（中間の library.html も出力）
```

`cpp/README.md` に未掲載の `.md` や、ドキュメントのない `.hpp` があれば警告を出したうえで末尾に追加します（ドキュメント同期漏れのチェックも兼ねる）。

## ライセンス

- `cpp/` の自作コードには明示的なライセンスを設定していません（現状はデフォルトで著作権留保）
- `python/`・`vendor/` 配下の外部コードは、それぞれ上記表に記載のライセンスに従います
- 第三者コードを追加する際の判断基準・手順は [MAINTENANCE.md](./MAINTENANCE.md) にまとめています
