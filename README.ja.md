<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <b>日本語</b> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Three.js ハウスビルダー

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> これは[英語の README](README.md) の翻訳です。内容に違いがある場合は、英語の README が優先されます。

<!-- readme:intro -->
ブラウザーだけで動く、軽量なオープンソースの家づくりアプリです。敷地を決めて壁を建て、階や階段、屋根を加え、部屋ごとに家具を配置したら、一人称視点で家の中を歩いたり、間取り図を印刷や CAD 用にエクスポートしたりできます。お客様の家を建て、住んでもらって評価を受けるゲームとして遊ぶことも、自分の家を自由に建てることもできます。

サーバーもアカウントも不要です。家はブラウザーに保存され、リンクを送るだけで共有できます。アプリは日本語を含む 10 言語に対応しています。

**[アプリを開く](https://ch-bas.github.io/threejs-sims-house-builder/)**

![3D 表示のエディター：ゴールデンアワーの光に照らされた、家具付きの 2 階建ての家。壁はカットアウェイ表示で、庭にはテラス、ウッドデッキ、池、プールがあります](docs/images/editor-3d.png)

| | |
|---|---|
| ![夜の家。照明がともり、住人がキッチンとリビングを歩いています](docs/images/night.png) | ![一人称視点で家の中を歩き、リビングを抜けて庭へのドアに向かうところ](docs/images/explore.png) |
| ![1 階の 2D 間取り図。部屋、ドアの開き、階段、家具、庭の舗装面が描かれています](docs/images/plan-2d.png) | ![同じ家をスマートフォンで表示したところ。タッチ操作用のドックとカタログのバーがあります](docs/images/phone.png) |

<!-- readme:features -->
## 主な機能

- **ゲームとしても、家づくりとしても**: お客様のために家を建てると、入居して 1 日暮らし、評価してくれます。自分の家を自由に建てることもできます。
- **本格的な建物**: 最大 4 階建て、階段、長方形または L 字の間取り、陸屋根・切妻屋根・寄棟屋根に対応しています。
- **家具配置**: 豊富な家具とインテリアのカタログに加え、マイ家具、テーマ、部屋のテンプレートも使えます。
- **3D と 2D**: 3D 表示でも 2D 間取り図でも編集でき、スナップと複数選択に対応し、どの操作も元に戻せます。
- **ウォークスルー**: 住人が料理をし、食事をし、眠り、庭に出る様子を見ながら、一人称視点で家の中を歩けます。
- **光と天気**: 時刻に合わせた日差しと影、夜空と照明、雨や雪を表現します。
- **保存と共有**: 自動保存、家のライブラリー、共有リンク、復元ポイント、バックアップがあります。
- **エクスポート**: PNG 画像、GLB モデル、SVG・DXF の間取り図、縮尺どおりの印刷、スマートフォンでの AR 表示に対応しています。

<!-- readme:run -->
## 動かし方

Node 22 では Node.js 22.22.2 以降、Node 24 では 24.15 以降、または Node 26 以降が必要です。

```bash
npm install
npm run dev
```

本番ビルドは、`out/` に静的ファイルのフォルダーとして出力されます。

```bash
npm run build
npm start
```

<!-- readme:docs -->
## ドキュメント

ユーザーガイドは [Wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki)（英語）にあります。各リリースの追加内容は[変更履歴](CHANGELOG.md)に記載されています。開発に参加する方は、モジュール構成を [docs/architecture.md](docs/architecture.md) で、その他の情報を [CONTRIBUTING.md](CONTRIBUTING.md) で確認できます。

<!-- readme:privacy -->
## プライバシー

公開サイトでは、[GoatCounter](https://www.goatcounter.com/) で訪問数を匿名で数えています。Cookie は使わず、あなたを識別する情報も、家のデータや共有リンクも送りません。オフにするには、**ストレージとバックアップ**で**匿名の利用カウント**のチェックを外してください。

<!-- readme:license -->
## ライセンス

[MIT](LICENSE)。サードパーティーのライセンスは [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt) に記載されています。

人物：Microsoft Rocketbox のアバター（MIT ライセンス、Copyright (c) 2020 Microsoft）。[rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs) で変換しています。本プロジェクトは Microsoft とは関係ありません。
