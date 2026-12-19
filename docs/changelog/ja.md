# 新機能（日本語）

CHANGELOG.md の各バージョンの「Added」項目の日本語訳で、「新機能」カードに使います（#1047）。各バージョンの項目数と順序は英語の変更履歴と同じです。カードではリンクと括弧の中身を省き、110 文字を超える行は途中で切ります。翻訳のないバージョンは英語で表示します。

## [2.9.0] - 2026-12-19

### Added
- 住人が本物の歩みで歩き出し、止まり、向きを変えます。足は滑らず床をとらえます ([#1204](https://github.com/ch-bas/threejs-sims-house-builder/issues/1204))
- 3Dで間仕切り壁を描くたびに職人が来てノックし、最後の壁のしばらく後に帰ります ([#1207](https://github.com/ch-bas/threejs-sims-house-builder/issues/1207)) <!-- show-me: walls -->

## [2.8.0] - 2026-12-13

### Added
- 椅子、ソファ、ベンチ、ベッドに置いた人物はそこに座り、座面を動かすと立ち上がります ([#1216](https://github.com/ch-bas/threejs-sims-house-builder/issues/1216)) <!-- show-me: catalogue -->
- 住人の表情が気分を表します：食事や会話のあとは満足げ、夜遅くは眠そう、行き詰まると不満げです ([#1209](https://github.com/ch-bas/threejs-sims-house-builder/issues/1209))
- 依頼主の家族の子どもは女の子と男の子として入居し、体の大きさに合わせて歩き、座り、眠ります ([#1197](https://github.com/ch-bas/threejs-sims-house-builder/issues/1197))
- 依頼主が作業着で訪れます。フェンス、生け垣、飛び石を並べて置くと、配達員がドアをノックします ([#1207](https://github.com/ch-bas/threejs-sims-house-builder/issues/1207))
- フォトモードと探索での近距離では、人物がより精細になります。細かな体とテクスチャをそのときだけ読み込みます ([#1208](https://github.com/ch-bas/threejs-sims-house-builder/issues/1208))

## [2.7.0] - 2026-12-12

### Added
- 配置した人物を 8 枚のポートレートから選べます。カタログのカードには次に置く人物が表示されます ([#1201](https://github.com/ch-bas/threejs-sims-house-builder/issues/1201)) <!-- show-me: catalogue -->
- 人物のポーズを選べます：立つ、見回す、話す、聞く、電話する、手を振る ([#1202](https://github.com/ch-bas/threejs-sims-house-builder/issues/1202))
- 足元がふさがっているベッドには横から入ります。2 人の場合は片側ずつ使います ([#1206](https://github.com/ch-bas/threejs-sims-house-builder/issues/1206))
- 住人がソファやアームチェアでときどき新聞を読みます。両手で持ち上げて読みます ([#1205](https://github.com/ch-bas/threejs-sims-house-builder/issues/1205))
- 住人が椅子の横からテーブルに着き、空いていれば反対側へ立ち上がります ([#1203](https://github.com/ch-bas/threejs-sims-house-builder/issues/1203))

## [2.6.0] - 2026-12-12

### Added
- リアルな人物：Microsoft Rocketbox の女性 4 人と男性 4 人がマネキンに代わり、すべてのエクスポートにも登場 ([#1192](https://github.com/ch-bas/threejs-sims-house-builder/issues/1192)) <!-- show-me: catalogue -->
- 住人が一日を過ごします：テーブルでの食事、デスクワーク、料理、ソファでのメール、電話、庭の散歩 ([#1194](https://github.com/ch-bas/threejs-sims-house-builder/issues/1194))
- 住人が 2 人で会話します：一人が話し、もう一人が聞き、交代します ([#1195](https://github.com/ch-bas/threejs-sims-house-builder/issues/1195))
- 顔がまばたきし、話し、ほほえみます。探索モードで近づくと住人が手を振ります ([#1196](https://github.com/ch-bas/threejs-sims-house-builder/issues/1196))

## [2.5.0] - 2026-12-11

### Added
- 共有リンクの QR コードと、家をスマホで AR の準備ができた状態で開く「スマホで AR」コード ([#1177](https://github.com/ch-bas/threejs-sims-house-builder/issues/1177)) <!-- show-me: export -->
- 腰壁：朝食カウンターや間仕切りに、どの内壁も低くでき、すべての表示とエクスポートに反映 ([#1178](https://github.com/ch-bas/threejs-sims-house-builder/issues/1178))
- 自分の 3D モデル（GLB）をマイ家具に取り込み、ちょうどよい大きさに ([#1179](https://github.com/ch-bas/threejs-sims-house-builder/issues/1179)) <!-- show-me: catalogue -->
- 踊り場付きの L 字・U 字階段、左回りにも右回りにも ([#1180](https://github.com/ch-bas/threejs-sims-house-builder/issues/1180))
- 図面にテキストのメモ。印刷や SVG・DXF の書き出しにも表示 ([#1181](https://github.com/ch-bas/threejs-sims-house-builder/issues/1181)) <!-- show-me: zones -->
- 階、部屋、ドアと窓、家具を文章で読み上げる、スクリーンリーダー向けの家の概要 ([#1182](https://github.com/ch-bas/threejs-sims-house-builder/issues/1182)) <!-- show-me: house-menu -->

## [2.3.0] - 2026-12-06

### Added
- 材料の見積もりで部屋ごとの材料と費用を一覧に。チェックリストと買い物リスト付き ([#1105](https://github.com/ch-bas/threejs-sims-house-builder/issues/1105), [#1127](https://github.com/ch-bas/threejs-sims-house-builder/issues/1127))
- 家具の切り抜き型紙を間取り図の縮尺で印刷し、紙の上でレイアウトを試せます ([#1126](https://github.com/ch-bas/threejs-sims-house-builder/issues/1126))
- 敷地の緯度・方位・日付を設定して実際の太陽を再現。部屋ごとの日照時間を間取り図に表示 ([#1106](https://github.com/ch-bas/threejs-sims-house-builder/issues/1106)) <!-- show-me: site -->
- バリアフリーとキッチンのチェックで、狭いドア、回転スペース、ワークトライアングルを間取り図に表示 ([#1107](https://github.com/ch-bas/threejs-sims-house-builder/issues/1107), [#1108](https://github.com/ch-bas/threejs-sims-house-builder/issues/1108))
- 「搬入経路をチェック」で、玄関・廊下・階段を通って家具を運び込めるか確認 ([#1109](https://github.com/ch-bas/threejs-sims-house-builder/issues/1109))
- マイ家具：寸法を入力して自分の家具を作り、カタログの家具と同じように配置 ([#1110](https://github.com/ch-bas/threejs-sims-house-builder/issues/1110)) <!-- show-me: catalogue -->
- 額縁・テレビ・ラグに自分の写真を。画像を実際のタイルサイズで床や壁の仕上げにも使えます ([#1111](https://github.com/ch-bas/threejs-sims-house-builder/issues/1111))
- 電気設備レイヤー：コンセント、スイッチ、照明。スイッチは照明とつながり、間取り図と印刷に表示 ([#1112](https://github.com/ch-bas/threejs-sims-house-builder/issues/1112))
- デザイン案：家の A/B 版を保存して並べて比較 ([#1113](https://github.com/ch-bas/threejs-sims-house-builder/issues/1113))
- 収納式ウォールベッド、手すり、段差のないシャワー、二世帯向けの部屋がある既製の家 ([#1114](https://github.com/ch-bas/threejs-sims-house-builder/issues/1114)) <!-- show-me: catalogue -->
- 小物をテーブル、カウンター、棚、窓台の上に置くと、一緒に動きます ([#1115](https://github.com/ch-bas/threejs-sims-house-builder/issues/1115))
- カタログにスポイト、お気に入り、最近使った家具 ([#1116](https://github.com/ch-bas/threejs-sims-house-builder/issues/1116)) <!-- show-me: catalogue -->
- バルコニーと、庭の舗装の上のパーゴラやカーポート。すべてのビューと書き出しに描画 ([#1117](https://github.com/ch-bas/threejs-sims-house-builder/issues/1117)) <!-- show-me: grounds -->
- ウォークスルーや回転の動画を録画し、部屋の 360° パノラマを撮影 ([#1118](https://github.com/ch-bas/threejs-sims-house-builder/issues/1118), [#1120](https://github.com/ch-bas/threejs-sims-house-builder/issues/1120)) <!-- show-me: photo -->
- Android スマホの AR で、家をテーブルの上に、家具を実物大で配置 ([#1119](https://github.com/ch-bas/threejs-sims-house-builder/issues/1119))
- 敷地の日付か今日の日付に合わせた季節。季節のアイテムと、作れる雪だるま ([#1121](https://github.com/ch-bas/threejs-sims-house-builder/issues/1121)) <!-- show-me: time -->
- 探索で育つ庭：畑が乾くと住人が水をやり、収穫したものを料理します ([#1122](https://github.com/ch-bas/threejs-sims-house-builder/issues/1122))
- 探索で歩き回るペット。ペットベッド、ペット用ボウル、キャットタワー、ペットドア付き ([#1123](https://github.com/ch-bas/threejs-sims-house-builder/issues/1123)) <!-- show-me: catalogue -->
- くつろぎお題：短いリストで小さな部屋を飾ります。達成する方法が必ずあります ([#1124](https://github.com/ch-bas/threejs-sims-house-builder/issues/1124))
- 部屋ごとの雰囲気とくつろぎ度、その理由を間取り図と「統計」に表示 ([#1125](https://github.com/ch-bas/threejs-sims-house-builder/issues/1125)) <!-- show-me: statistics -->

## [2.2.0] - 2026-12-05

### Added
- 上げ下げ窓、引き違い窓、ランニングマシン、エアロバイク、ホットタブ、車を追加。複数の色があるものもあります ([#621](https://github.com/ch-bas/threejs-sims-house-builder/issues/621)) <!-- show-me: catalogue -->
- ウッドデッキは芝生より一段高く、または家に接して床と同じ高さに置けます。上には庭のアイテムを置けます ([#924](https://github.com/ch-bas/threejs-sims-house-builder/issues/924)) <!-- show-me: grounds -->
- 縮尺を調整した間取り図で外側の角を 2 つ指定すると、家がその大きさになります ([#726](https://github.com/ch-bas/threejs-sims-house-builder/issues/726)) <!-- show-me: floor-plan -->
- フォトアルバムで各家の最初と最新の写真を並べて表示。「ストレージとバックアップ」にアルバムのサイズが出ます ([#912](https://github.com/ch-bas/threejs-sims-house-builder/issues/912)) <!-- show-me: storage -->
- 住人は見るテレビを自分でつけます。住人のカードから、全員の気分を頭の上に表示できます ([#910](https://github.com/ch-bas/threejs-sims-house-builder/issues/910), [#617](https://github.com/ch-bas/threejs-sims-house-builder/issues/617))
- 新しいチャレンジ「大家族の家」「ディナーパーティー」と、新しい実績「五つ星の寝室」「シェフのキッチン」 ([#909](https://github.com/ch-bas/threejs-sims-house-builder/issues/909), [#613](https://github.com/ch-bas/threejs-sims-house-builder/issues/613)) <!-- show-me: templates -->
- 「新機能」に「場所を見る」リンクが付き、各機能のあるパネルを開きます ([#931](https://github.com/ch-bas/threejs-sims-house-builder/issues/931)) <!-- show-me: help -->
- 壁の足元にやわらかな陰影。外のドアには上枠の飾りとパネル付きの扉が付きます ([#754](https://github.com/ch-bas/threejs-sims-house-builder/issues/754), [#758](https://github.com/ch-bas/threejs-sims-house-builder/issues/758)) <!-- show-me: quality -->
- ヒンディー語に対応し、全 10 言語になりました <!-- show-me: language -->

## [2.1.0] - 2026-11-30

### Added
- ゲームを遊ぶか、家を建てるだけか：最初に選び、ハウスメニューで切り替え。モードごとに家を保存します ([#1036](https://github.com/ch-bas/threejs-sims-house-builder/issues/1036))
- 依頼主が予算・敷地・希望つきの依頼を持ち込みます。最初のクイック依頼なら数分で評価まで進めます ([#1022](https://github.com/ch-bas/threejs-sims-house-builder/issues/1022), [#1029](https://github.com/ch-bas/threejs-sims-house-builder/issues/1029))
- 入居日：依頼主が家で一日を過ごし、感想を話して、星 1〜3 つで評価します ([#1023](https://github.com/ch-bas/threejs-sims-house-builder/issues/1023), [#1024](https://github.com/ch-bas/threejs-sims-house-builder/issues/1024), [#1030](https://github.com/ch-bas/threejs-sims-house-builder/issues/1030))
- 引き渡した家ごとに報酬と評判を得ます。レベルが上がると敷地、アイテム、階、手ごわい依頼主が開きます ([#1025](https://github.com/ch-bas/threejs-sims-house-builder/issues/1025), [#1026](https://github.com/ch-bas/threejs-sims-house-builder/issues/1026))
- デイリー依頼：毎日、全員に同じ依頼主。連続記録と共有できる結果つきです ([#1027](https://github.com/ch-bas/threejs-sims-house-builder/issues/1027))
- 「管理」の建築家キャリア画面に、収入、レベル、完成した家が表示されます ([#1025](https://github.com/ch-bas/threejs-sims-house-builder/issues/1025))
- インドネシア語、スペイン語、ブラジル・ポルトガル語に対応し、全 9 言語になりました <!-- show-me: language -->
- バックアップから「置き換える」と、保存した家と設定がバックアップと同じになります。「置き換えを取り消す」で元に戻せます ([#707](https://github.com/ch-bas/threejs-sims-house-builder/issues/707))
- L 字形の家にも切妻屋根と寄棟屋根。画面にもすべての書き出しにも反映されます ([#785](https://github.com/ch-bas/threejs-sims-house-builder/issues/785))
- 各階をそれぞれの間取り図の画像からトレースできます ([#936](https://github.com/ch-bas/threejs-sims-house-builder/issues/936))

## [2.0.0] - 2026-11-29

### Added
- カタログに 80 アイテムを追加し、全 158 点に。椅子とテーブル、ベッドと収納、キッチン・浴室・家事用品です ([#1031](https://github.com/ch-bas/threejs-sims-house-builder/issues/1031), [#1032](https://github.com/ch-bas/threejs-sims-house-builder/issues/1032), [#1033](https://github.com/ch-bas/threejs-sims-house-builder/issues/1033))
- 壁掛けアイテム：レンジフード、吊り戸棚、タオルウォーマー、ミラーキャビネット、ラジエーター、給湯器です ([#1033](https://github.com/ch-bas/threejs-sims-house-builder/issues/1033))
- 新しいドア：フレンチドア、ガラスドア、バーンドア、引込み戸、折れ戸、ガレージドア、袖付き玄関ドアです ([#1034](https://github.com/ch-bas/threejs-sims-house-builder/issues/1034))
- 暖炉、薪ストーブ、柱、パーティション、そして新しいインテリア、照明、庭のアイテムが加わりました ([#1034](https://github.com/ch-bas/threejs-sims-house-builder/issues/1034), [#1035](https://github.com/ch-bas/threejs-sims-house-builder/issues/1035))
- 住人が新しいアイテムで座り、眠り、食事し、遊びます。2 人掛けソファ、シングルベッド、ダイニングベンチ、トランポリンなどです ([#1031](https://github.com/ch-bas/threejs-sims-house-builder/issues/1031), [#1032](https://github.com/ch-bas/threejs-sims-house-builder/issues/1032), [#1035](https://github.com/ch-bas/threejs-sims-house-builder/issues/1035))
- 新しい窓：丸窓、縦すべり出し窓、アーチ窓、高窓、よろい戸付き窓です。バーンドアと引込み戸にはレールの場所が必要です ([#1034](https://github.com/ch-bas/threejs-sims-house-builder/issues/1034))
- 英語、ドイツ語、トルコ語、フランス語、簡体字中国語、日本語に対応しました。表示オプション → 言語で選べます ([#1038](https://github.com/ch-bas/threejs-sims-house-builder/issues/1038), [#1039](https://github.com/ch-bas/threejs-sims-house-builder/issues/1039), [#1040](https://github.com/ch-bas/threejs-sims-house-builder/issues/1040), [#1041](https://github.com/ch-bas/threejs-sims-house-builder/issues/1041), [#1045](https://github.com/ch-bas/threejs-sims-house-builder/issues/1045), [#1046](https://github.com/ch-bas/threejs-sims-house-builder/issues/1046), [#1048](https://github.com/ch-bas/threejs-sims-house-builder/issues/1048), [#1049](https://github.com/ch-bas/threejs-sims-house-builder/issues/1049), [#1050](https://github.com/ch-bas/threejs-sims-house-builder/issues/1050))
- 初回はブラウザーの言語で開き、その言語の数値・日付・金額の形式で表示します ([#1042](https://github.com/ch-bas/threejs-sims-house-builder/issues/1042))
- ショートカットは QWERTZ、トルコ語、AZERTY のキーボードに対応し、IME が使うキーは IME に任せます ([#1043](https://github.com/ch-bas/threejs-sims-house-builder/issues/1043))
- 「新機能」と SVG・印刷用の間取り図は表示中の言語になります。DXF ファイルは英語のままです ([#1047](https://github.com/ch-bas/threejs-sims-house-builder/issues/1047))
