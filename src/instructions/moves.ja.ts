// 操作説明ページ（技表）の日本語 (HPA-902). moves.ts is the English source;
// guideText.ts looks each text up by its English section title and row name.
// Sentences use the plain dictionary form, as in src/i18n/ja.ts, whose
// glossary and list of names kept in English apply here too.
//
// Fighting-game glossary:
//   guard ガード · blocked ガードされる · chip 削り · hit ヒット · hit stop ヒットストップ
//   knockdown ダウン · knock away 吹き飛ばす · screen's edge 画面端 · launch 打ち上げる
//   Hit Up 打ち上げ · chase 追撃 · chain チェーン · cancel キャンセル
//   dash ダッシュ · backdash バックステップ · air dash 空中ダッシュ · double jump 二段ジャンプ
//   crouch しゃがみ · sweep 足払い · grab つかみ · throw / chuck 投げ
//   command throw コマンド投げ · counter stance 当て身 · stance 構え
//   recovery 硬直 · startup 出がかり · miss 空振り · open (to a hit) 無防備 / 隙
//   invincible 無敵 · projectile 飛び道具 · fireball 火球 · flurry 乱打
//   beating 袋叩き · special 必殺技 · super 超必殺技 · stock ストック
//   half a stock 半ストック · power パワー · life / health 体力
//   at 30% or less 30% 以下 · below 30% 30% 未満 · Evil form イービル版
// DoraEmon's supers and 機猫神 moves carry the original game's own names.
import type { GuideText } from './guideText';

const text: GuideText = {
  titles: {
    'How to play': '遊び方',
    'Movement & basics': '移動と基本操作',
    Specials: '必殺技',
    'Supers & system': '超必殺技とシステム',
    'Memory, the burn & BLASTER': '記憶・焼却・ブラスター',
    'Training buttons': 'トレーニング用ボタン',
    'The wind': '風',
  },
  notes: {
    'No stock cost': 'ストック消費なし',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks for most fighters. Without enough stock, Ryuko shouts NO SUPER and gains a little power instead. Any connected punch or kick can be cancelled into a special or super.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。ほとんどのキャラクターは最大 3 ストック。ストックが足りないと、Ryuko は NO SUPER と叫び、代わりにパワーが少し増える。当たったパンチやキックは、必殺技か超必殺技でキャンセルできる。',
    'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。ゲージが満タンになるごとに 1 ストックになる。ほとんどのキャラクターは最大 3 ストック。',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks. Without enough stock, a super only gains a little power.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。最大 3 ストック。ストックが足りないと、超必殺技は出ず、パワーが少し増えるだけになる。',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks. She has no EX mode.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。最大 3 ストック。EX モードはない。',
    'Power gauge: hits, blocking and taking damage fill it — up to five stocks. He has no EX mode.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。最大 5 ストック。EX モードはない。',
    'Power gauge: hits, blocking and taking damage fill it — up to five stocks. She has no EX mode.':
      'パワーゲージ: 攻撃のヒット、ガード、被ダメージで溜まる。最大 5 ストック。EX モードはない。',
    Automatic: '自動発動',
    'Power gauge: his stocks hold 90 power each, up to five — once full he taunts, giving the opponent 20.':
      'パワーゲージ: ストックは 1 つにつきパワー 90 で、最大 5 ストック。満タンになると挑発し、相手にパワー 20 を与える。',
  },
  inputs: {
    'run, back dash or high jump': '走り、バックステップ、ハイジャンプ',
    '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>E</kbd>':
      '<span class="motion">↓←</span><kbd>G</kbd> か <kbd>E</kbd>',
    '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd><span class="sep">+</span>any attack':
      '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd><span class="sep">+</span>攻撃キー',
    'Menu button': 'メニューボタン',
    'hold away': '後ろ入れ',
    '<kbd>W</kbd><span class="sep">,</span><kbd>W</kbd> in air':
      '<kbd>W</kbd><span class="sep">,</span>空中で<kbd>W</kbd>',
    '<kbd>⇧</kbd> or <span class="motion">→→</span>':
      '<kbd>⇧</kbd> か <span class="motion">→→</span>',
    '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit':
      '<kbd>K</kbd><span class="sep">,</span> ヒット時に <kbd>W</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓←</span><kbd>G</kbd>',
    '<kbd>J</kbd> close': '近距離で <kbd>J</kbd>',
    '<kbd>K</kbd> while blocking': 'ガード中に <kbd>K</kbd>',
    '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>':
      '<kbd>E</kbd> か <span class="motion">↓↓</span><kbd>K</kbd>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>, then again':
      '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>、続けてもう一度',
    '<kbd>E</kbd> or <span class="motion">↓→↓→</span><kbd>H</kbd>':
      '<kbd>E</kbd> か <span class="motion">↓→↓→</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓←</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">←↓→</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">←↓→</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>G</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓→</span><kbd>G</kbd>',
    '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">→↓←</span><kbd>H</kbd>',
    '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>H</kbd>':
      '<span class="motion">↓←</span><kbd>G</kbd> か <kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓→</span><kbd>H</kbd>',
    '<span class="motion">↓←</span><kbd>G</kbd>, <kbd>H</kbd> or both':
      '<span class="motion">↓←</span><kbd>G</kbd>、<kbd>H</kbd>、または両方同時',
    '<span class="motion">↑</span> in a forward dash':
      '前ダッシュ中に <span class="motion">↑</span>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air':
      '空中で <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
    '<span class="motion">↓↓</span><kbd>G</kbd>, <kbd>H</kbd> or both':
      '<span class="motion">↓↓</span><kbd>G</kbd>、<kbd>H</kbd>、または両方同時',
    'a full turn of the stick and <kbd>G</kbd>': 'レバー一回転＋<kbd>G</kbd>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> or <kbd>H</kbd> in air':
      '空中で <kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> か <kbd>H</kbd>',
    '<kbd>W</kbd>, <span class="motion">→→</span> in air':
      '空中で <kbd>W</kbd>、<span class="motion">→→</span>',
    '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>G</kbd>':
      '<kbd>F</kbd> か <span class="motion">→↓←</span><kbd>G</kbd>',
    '<kbd>E</kbd> or <span class="motion">→←↓→</span><kbd>G</kbd>':
      '<kbd>E</kbd> か <span class="motion">→←↓→</span><kbd>G</kbd>',
    '<span class="motion">←</span> held for 0.6s then <span class="motion">→</span><kbd>G</kbd>':
      '<span class="motion">←</span> を 0.6 秒溜めて <span class="motion">→</span><kbd>G</kbd>',
    '<kbd>G</kbd> five times within a second':
      '1 秒以内に <kbd>G</kbd> を 5 回',
    '<kbd>F</kbd> or <span class="motion">→↓↘</span><kbd>G</kbd>':
      '<kbd>F</kbd> か <span class="motion">→↓↘</span><kbd>G</kbd>',
    '3 lamps': 'ランプ 3 個',
    '<span class="motion">↓↓</span><kbd>G</kbd> or <kbd>E</kbd>':
      '<span class="motion">↓↓</span><kbd>G</kbd> か <kbd>E</kbd>',
    '<span class="motion">↓→</span><kbd>H</kbd> or <kbd>F</kbd>':
      '<span class="motion">↓→</span><kbd>H</kbd> か <kbd>F</kbd>',
    'in air <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>':
      '空中で <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓↓</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓↓</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
    '<kbd>W</kbd><span class="sep">,</span> <kbd>W</kbd> in air':
      '<kbd>W</kbd><span class="sep">,</span> 空中で <kbd>W</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>':
      '<kbd>F</kbd> か <span class="motion">↓→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
    'hold <kbd>E</kbd>': '<kbd>E</kbd> を押し続ける',
    'under his name': '名前の下',
    'every round': '毎ラウンド',
    'every skill and super': 'すべての必殺技と超必殺技',
    '30% life or less': '体力30%以下',
    'a learned move': '学習した技',
    'FLASHBACK and every super': 'フラッシュバックとすべての超必殺技',
    'at 30% life': '体力 30% で',
    '<kbd>K</kbd> or <span class="motion">↘</span><kbd>G</kbd>':
      '<kbd>K</kbd> か <span class="motion">↘</span><kbd>G</kbd>',
    'BORE, TOPPA!': '穴掘り、突破！',
    DRILL: 'ドリル',
    'SCREW-IN, TOPPA!': 'スクリューイン、突破！',
  },
  shared: {
    'How to play': {
      'Character select': {
        name: 'キャラクター選択',
        desc: "タイトルメニューの VS で、原作の選択画面が開く。方向キーを押し続けると、半秒後からリピートする。<kbd>G</kbd>、<kbd>H</kbd>、<kbd>J</kbd>、<kbd>K</kbd> のいずれかで 1P のキャラクターを決め、続けて同じキーで相手を選ぶ。⇄ の付いたマスは 2 つのフォームを持ち（Z-MEGA のマスには SHIN-Z もいる）、決定前に <kbd>E</kbd>（2P は <kbd>'</kbd>、パッドは LB）でカーソル下のフォームを切り替える。VS でもストーリーモードでも、3-TIMES から 5-TIMES に、Z-MEGA から SHIN-Z に切り替えられる。GATE LOCK のマスは選べないが、DoraEmon のマスは選べる。Vs. CPU の試合に勝つとこの画面に戻る。メニューの「キャラクター選択」からも開き直せる。",
      },
      Menu: {
        name: 'メニュー',
        desc: 'キャラクター、相手キャラクター、ステージの選択と「対戦相手」の切り替えは、どれもすぐに反映され、新しい試合が始まる。ただしフリー練習中に練習相手を選んだ場合は、進行中の試合がそのまま切り替わる。フリー練習に制限時間はない。練習相手は、棒立ち、上段ガード、しゃがみガード、空中ガード、間合いに入ると攻撃、飛び込み、原作の CPU 操作のいずれかにできる。<b>ストック最大</b>は棒立ち中に超必殺技用のストックを補充し、<b>体力低下</b>は体力を 30% 弱に保つので、低体力限定の超必殺技を出せる。Vs. CPU は、原作の CPU が相手キャラクター自身の技と超必殺技で戦う。',
      },
      'Pause / Restart': {
        name: 'ポーズ / リスタート',
        desc: 'ウィンドウから離れると、試合はポーズされる。<kbd>P</kbd> でポーズを切り替え、<kbd>R</kbd> で試合（または画面）をやり直す。G はパンチ、H はキック、J はつかみ・投げ、K は打ち上げ。必殺技と超必殺技はコマンド入力で出す。U、I、1〜5 にショートカットはない。タッチ端末では画面上のボタンが同じキーとして働くので、コマンドは矢印ボタンをタップして入力する。横向きにすると画面が広く使える。',
      },
    },
  },
  fighters: {
    ryuko: {
      role: 'ゲッターパイロット',
      tag: '万能型の主人公。立ちパンチ・立ちキックから最大 3 段のチェーンが出せ、当たった攻撃は必殺技・超必殺技でキャンセルできる。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '歩き / しゃがみ',
            desc: '1 人プレイでは矢印キーでも移動できる。2 人の VS では、矢印キーは 2P の方向キーになる。<kbd>S</kbd> か ↓ を押し続けるとしゃがむ。',
          },
          Guard: {
            name: 'ガード',
            desc: 'ジャンプ攻撃はしゃがみガードを崩す。',
          },
          'Jump / Double Jump': {
            name: 'ジャンプ / 二段ジャンプ',
            desc: '空中で方向キーをすべて離してから、もう一度ジャンプを押す。左右で軌道を操作できる。1 回のジャンプにつき、二段ジャンプと空中ダッシュは 1 回ずつ。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: '地上でも空中でも、同じ方向を一度離してから素早く 2 回入力する。後ろ入れしながら <kbd>⇧</kbd> でバックステップ。',
          },
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '立ちパンチがヒットするかガードされたら、もう一度押すと次が出る（最大 3 段）。2 段目のパンチは 3 回ヒットする。キックチェーンへの乗り換えもできる。空振りした攻撃からはつながらない。ボタンを押しっぱなしにしても連続では出ない。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '立ちキックの 3 段目は 8 回ヒット、ジャンプキックは 3 回ヒットする。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: '上方向への蹴り。ヒットストップの終わり際（または直後）にジャンプを押すか押し続けると、空中へ追撃する。ガードされた場合や空振りでは追撃できない。',
          },
        },
        Specials: {
          'Drill Punch': {
            name: 'ドリルパンチ',
            desc: '地上では 6 ヒット。ジャンプ中は空中ドリルになる。初段で相手を浮かせ、以降は間合い内にいる限り、ヒットやガードのたびに威力の低い打撃が追加される。着地すると終了し、硬直が残る。',
          },
          'Spinning Axe': {
            name: '回転斧',
            desc: '斧は同時に 1 本まで。斧が飛んでいる間にもう一度入力しても、Ryuko が立つだけになる。',
          },
          'IORI <em>×3</em>': {
            name: 'IORI <em>×3</em>',
            desc: '前進しながら攻撃する。終わり際にもう一度押すと 2 段目が出て、次がダウンを奪うフィニッシュになる。押しっぱなしでは 1 段だけ。超必殺技でキャンセルできる（2 ストック、高速版）。',
          },
          Throw: {
            name: '投げ',
            desc: 'ガードを無視してつかんで投げる。空振りすると硬直が残る。ジャンプでかわされ、出がかりは打撃で潰される。',
          },
          Daisetsuzan: {
            name: '大雪山おろし',
            desc: 'コマンド投げ。変身して相手を頭上で回し、空高く放り投げ、落ちてきたところをミサイル 2 発で迎え撃つ。空振りすると硬直が長い。離れて出すと、つかみの間合いは短くなるが、動作中ずっとつかみ判定が残る。体力 30% 以下では<b>イービル DST</b> になる（投げる前に 5 回打撃を加える）。',
          },
        },
        'Supers & system': {
          'Getter Beam': {
            name: 'ゲッタービーム',
            desc: '空中でも出せる。体力 30% 以下では強化版になる。',
          },
          Musashi: { name: 'ムサシ', desc: '近距離でつかむ。' },
          'Getter Change Attack': {
            name: 'ゲッターチェンジアタック',
            desc: '近距離でつかむ。',
          },
          'Axe / Black Rush': {
            name: 'アックス / ブラックラッシュ',
            desc: '斧を投げる。体力 30% 未満ではブラックゲッターメガラッシュになる。',
          },
          'Mega Getter Beam': {
            name: 'メガゲッタービーム',
            desc: '3 ストックすべてが必要。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替え式。EX 中は、↓→ G で EX ファイア（前入れで溜め、最大溜めは打ち上げる）、↓→↓→ G で EFS（4 発＋打ち上げ弾）。Vs. CPU: ラウンド開始時に ↓ を押し続ける。',
          },
        },
      },
    },
    zoma: {
      role: '消える龍の連撃',
      tag: '立ちパンチ・立ちキックから 3 段のチェーンが出せる。前を入れ続ける間は走り、体力 30% 未満では 4 つ目の超必殺技がシンスパークになる。',
      sections: {
        'Movement & basics': {
          'Punch / Kick chain': {
            name: 'パンチ / キックチェーン',
            desc: 'ヒットかガードされた時に、どちらかをもう一度押すと 2 段目、さらに押すと 3 段目が出る。↓ を押し続けるとしゃがみパンチと足払いに、空中では空中パンチと空中キックになる。',
          },
          'Run / Backdash': {
            name: '走り / バックステップ',
            desc: '前を入れ続ける間は走り、走り中の ↑ で高く跳ぶ。後ろ入れの場合は後ろへ跳びのく。空中の ↑ は二段ジャンプ、空中の →→ は空中ダッシュ。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: 'ヒット時に ↑ で追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: '近距離でつかんで叩きつけ、放り投げてから手斧を投げつける。',
          },
        },
        Specials: {
          DRAGON: {
            name: 'ドラゴン',
            desc: '空中でも出せる。当たった後は、2 ストック消費でスパークか DST にキャンセルできる。',
          },
          FIRE: {
            name: 'ファイア',
            desc: '火球は同時に 1 発まで。飛んでいる間にもう一度入力するとパンチになる。',
          },
          'dragon 2': {
            name: 'ドラゴン 2',
            desc: '姿を消して前方から攻撃する。<span class="motion">↓←</span><kbd>H</kbd> ならより遠くから、<span class="motion">↓←</span><kbd>G</kbd>+<kbd>H</kbd> ならその場で攻撃する。',
          },
          BOMB: {
            name: 'ボム',
            desc: '前方の目印に爆弾が 3 発落ちる。5 回使うと、次はリロードする。',
          },
          'G Beam': { name: 'G ビーム', desc: '—' },
        },
        'Supers & system': {
          SPAKE: {
            name: 'スパーク',
            desc: '突進して体当たりする。空中でも出せる。',
          },
          DST: {
            name: 'DST',
            desc: '近距離のコマンド投げ。放り投げて空中で追い打ちし、吹き飛ばす。',
          },
          EN300: { name: 'EN300', desc: '—' },
          'BOMB / Shin Spark': {
            name: 'ボム / シンスパーク',
            desc: '体力 30% 未満では 3 ストック消費の<b>シンスパーク</b>、それ以外はボム（ストック消費なし）。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。早いタイミングは <kbd>K</kbd>、遅いタイミングは <kbd>G</kbd>+<kbd>H</kbd>。',
          },
        },
      },
    },
    kiki: {
      role: "分岐する K' と 11 発の火球",
      tag: "チェーンは Zoma と同じ。K' は突進打撃、飛び道具、ブラックアウトに派生し、マジックファイアは 11 発の火球を放つ。",
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Zoma と同じ。3 段目のパンチは大きく踏み込む。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Zoma と同じ。3 段目のキックは飛んでいく拳。↓ を入れながら <kbd>H</kbd> で、跳ねて進むジャガイモを投げる。',
          },
          'Hop / Backdash': {
            name: 'ステップ / バックステップ',
            desc: '前へ小さく跳び、後ろ入れなら後ろへ跳ぶ。空中では →→ で空中ダッシュ。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: 'ヒット時に ↑ で追撃する。',
          },
          Chuck: { name: '投げ', desc: '近距離でつかみ、最後に爆発させる。' },
        },
        Specials: {
          'DRAGON O': {
            name: 'ドラゴン O',
            desc: '上昇する多段ヒット技。空中でも出せる。',
          },
          "K'": {
            name: "K'",
            desc: '続けて <span class="motion">→</span><kbd>H</kbd> で突進打撃（ヒット後すぐに繰り返すと強化）、<span class="motion">→</span><kbd>G</kbd> で飛び道具、<span class="motion">←</span><kbd>H</kbd> でブラックアウト。',
          },
          TATUMAKI: {
            name: '竜巻',
            desc: '跳び上がって回転する技。着地の瞬間に、2 ストック消費で乱舞かマジックファイアにキャンセルできる。',
          },
        },
        'Supers & system': {
          ranbu: { name: '乱舞', desc: '突進して叩きつけ、そのまま乱打する。' },
          'MAGIC FIRE': {
            name: 'マジックファイア',
            desc: '11 発の火球を放つ。',
          },
          'EN3 majic dance': {
            name: 'EN3 マジックダンス',
            desc: '3 ストック消費。相手を打ち上げると魔女たちが飛来し、ビームで相手を何度も跳ね回らせる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    chung: {
      role: '三角跳びと手裏剣',
      tag: 'チェーンは Zoma と同じ。三角跳びは壁に張り付き、ゲイザーとリーは体力 30% 未満でイービル版になる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Zoma と同じ。3 段目のパンチは、相手を捕らえて吹き飛ばす打撃。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Zoma と同じ。↓ を入れながら <kbd>H</kbd> は、ダウンを奪う燃える蹴り。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: 'ダッシュし、後ろ入れならバックステップする。空中の ↑ は二段ジャンプ、空中の →→ は空中ダッシュ。',
          },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: {
            name: '投げ',
            desc: '近距離でつかみ、画面端まで投げ飛ばす。',
          },
        },
        Specials: {
          Dragon: { name: 'ドラゴン', desc: '空中でも出せる。' },
          'Fire ball': { name: 'ファイアボール', desc: '手裏剣を投げる。' },
          orochi: { name: 'オロチ', desc: '—' },
          'Burn Knock': { name: 'バーンナックル', desc: '—' },
          'jump wall move': {
            name: '三角跳び',
            desc: '後方へ跳んで壁に張り付く。<kbd>H</kbd> で壁を蹴って攻撃し、<kbd>G</kbd> か ↑ で跳び離れる。',
          },
          'air fire': { name: 'エアファイア', desc: '空中専用。' },
        },
        'Supers & system': {
          gesar: {
            name: 'ゲイザー',
            desc: '空中では手裏剣になる。体力 30% 未満では<b>イービルゲイザー</b>。',
          },
          lee: {
            name: 'リー',
            desc: '相手を蹴り上げて空中に浮かせる連続蹴り。体力 30% 未満では<b>イービルリー</b>。',
          },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。相手を感電させてから持ち上げ、振り回して放り投げる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。いくつかの技が EX 版になる。',
          },
        },
      },
    },
    amiro: {
      role: 'メテオ落下とビームドローン',
      tag: 'チェーンは Chung と同じ。コマンド投げは相手を真上に投げ、NT、ファンネル、メテオは体力 30% 未満でイービル版になる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。3 段目のパンチは踏み込んで、相手を画面端まで吹き飛ばす。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。3 段目のキックは弾むボールを放つ。↓ を入れながら <kbd>H</kbd> は足払い。',
          },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: { name: '投げ', desc: 'つかんで回転させながら放り投げる。' },
        },
        Specials: {
          Dragon: { name: 'ドラゴン', desc: '空中でも出せる。' },
          BEAM: { name: 'ビーム', desc: '—' },
          'Coment chuck': {
            name: 'コマンド投げ',
            desc: 'つかんで相手を真上に投げる。',
          },
          'morning star': {
            name: 'モーニングスター',
            desc: '鎖付きの鉄球を振るう。',
          },
        },
        'Supers & system': {
          scc: { name: 'SCC', desc: 'つかんで放り上げ、ビームを撃つ。' },
          medeo: {
            name: 'メテオ',
            desc: '隕石を落とす。体力 30% 未満では<b>イービル</b>版になる。',
          },
          NT: {
            name: 'NT',
            desc: '飛行ユニットが離れた間合いから攻撃する。体力 30% 未満では<b>イービル</b>版になる。',
          },
          funnal: {
            name: 'ファンネル',
            desc: 'ドローンがビームを撃つ。体力 30% 未満では<b>イービル</b>版になる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。必殺技と超必殺技が別バージョンに入れ替わる。',
          },
        },
      },
    },
    anmc: {
      role: 'ロケット跳躍とビームを撃つ球',
      tag: 'チェーンは Chung と同じ。2 種類の飛び道具はどちらも空中で撃てる。EX モードでは、メカスーツの代わりに翼のある鳥の着ぐるみでガードする。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。3 段目のパンチは突進して、相手を画面端まで吹き飛ばす。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。3 段目のキックは相手を吹き飛ばす。↓ を入れながら <kbd>H</kbd> はダウンを奪う。',
          },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: { name: '投げ', desc: 'つかんで回しながら投げ飛ばす。' },
        },
        Specials: {
          'fly move': {
            name: 'フライムーブ',
            desc: 'ロケット噴射で跳び上がる。',
          },
          'fire ball': {
            name: 'ファイアボール',
            desc: '高い山なりの弾道で投げる。空中でも出せる。',
          },
          'twis att': {
            name: 'ツイストアタック',
            desc: '回転しながら突進する。超必殺技でキャンセルできる。',
          },
          'ball fire': {
            name: 'ボールファイア',
            desc: 'まっすぐ飛ぶ飛び道具。空中でも出せる。',
          },
        },
        'Supers & system': {
          'SUPER CHUCK': { name: '超投げ', desc: 'つかんで袋叩きにする。' },
          'super ball': {
            name: 'スーパーボール',
            desc: 'ビームを撃つ球を放つ。',
          },
          en300: { name: 'EN300', desc: '飛び道具を乱射する。' },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ガードの姿がメカスーツから翼のある鳥の着ぐるみになり、キック、投げ、ツイストアタックも別バージョンになる。',
          },
        },
      },
    },
    giant: {
      role: 'ロケットパンチと投球',
      tag: 'チェーンは Chung と同じ。カウンターは 2 倍のダメージを受けてから反撃し、投げは爆発する歌で締める。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。3 段目のパンチは相手を吹き飛ばす。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。3 段目のキックは相手をつかんでひねり飛ばすが、自分もダウンする。',
          },
          Crouch: { name: 'しゃがみ攻撃', desc: 'アッパーか足払い。' },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: {
            name: '投げ',
            desc: 'つかんだ後、歌で相手をくらくらさせ、最後に音楽が爆発して両者とも吹き飛ぶ。',
          },
        },
        Specials: {
          'Rock punch': {
            name: 'ロックパンチ',
            desc: '離れた間合いまで飛んでいくロケットパンチ。',
          },
          'base ball': {
            name: 'ベースボール',
            desc: '球種ランダムの投球。空中では急降下パンチになる。',
          },
          'H PUNCH': {
            name: 'ハンマーパンチ',
            desc: '相手を画面端まで吹き飛ばすハンマーパンチ。超必殺技でキャンセルできる。',
          },
          counter: {
            name: 'カウンター',
            desc: '当て身の構え。構え中に攻撃されると、2 倍のダメージを受けた後に反撃する。突進して、土煙の中で相手を袋叩きにする。',
          },
        },
        'Supers & system': {
          fire: {
            name: 'ファイア',
            desc: '炎のビーム。空中でも出せる。体力 30% 未満では<b>イービルファイア</b>。',
          },
          HARIKEN: { name: 'ハリケーン', desc: '旋風を起こす。' },
          en300: { name: 'EN300', desc: '仲間を呼び、画面全体に弾幕を張る。' },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。3 段目のパンチとキック、打ち上げ、必殺技、超必殺技が別バージョンに入れ替わる。',
          },
        },
      },
    },
    suneo: {
      role: '獅子乗り',
      tag: 'チェーンは Chung と同じ。バイクは金の獅子に乗って跳ぶ。体力 30% 未満では、hh が 3 ストックで画面全体に電撃を放つ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。3 段目のパンチは相手を画面端まで吹き飛ばす。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。3 段目のキックは何度もヒットする跳び蹴り。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '上昇パンチか、滑り込む足払い。',
          },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: {
            name: '投げ',
            desc: 'つかんで一度後ろに跳び、跳びかかって相手を回しながら投げ飛ばす。',
          },
        },
        Specials: {
          'DRILL KNIEE': {
            name: 'ドリルニー',
            desc: '上昇する膝蹴り。空中でも出せる。',
          },
          'FIRE BALL': {
            name: 'ファイアボール',
            desc: '加速する飛び道具。超必殺技でキャンセルできる。',
          },
          'G DRIVER': {
            name: 'G ドライバー',
            desc: 'ドリルランスの突きで、相手を画面端まで吹き飛ばす。EX モードでは電撃の打撃になる。',
          },
          BIKE: {
            name: 'バイク',
            desc: '金の獅子に乗って跳ぶ。空中でも出せる。EX モードでは何度もヒットする車輪になる。',
          },
        },
        'Supers & system': {
          hh: {
            name: 'hh',
            desc: '体力 30% 未満でのみ使用可能。画面全体の電撃から、長い袋叩きにつなぐ。',
          },
          GP: { name: 'GP', desc: 'つかんで画面外で袋叩きにする。' },
          en300: { name: 'EN300', desc: '電撃の後、ハンマーを叩き込む。' },
          BP: {
            name: 'BP',
            desc: '3 回ヒットする飛ぶ拳。体力 30% 未満ではリングになる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。2 段目のキック、しゃがみ攻撃と空中攻撃、打ち上げ、投げ、必殺技が別バージョンに入れ替わる。',
          },
        },
      },
    },
    yo: {
      role: '怪物の着ぐるみ',
      tag: 'ほとんどの技は着ぐるみ姿で出す。ゾンビウォークは噛みついて体力を回復し、体力 30% 未満ではヒドゥンが現れる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。3 段目のパンチは拳銃の射撃。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。3 段目のキックはロングコート姿の蹴り。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'リッカーの舌の一撃か、ダウンを奪う植物のつるの一撃。',
          },
          'Hit Up': { name: '打ち上げ', desc: '床から怪物がせり上がる。' },
          Chuck: {
            name: '投げ',
            desc: '床から飛び出したゾンビの手が相手を押さえ込み、そこに蹴りを入れる。',
          },
        },
        Specials: {
          Dragon: {
            name: 'ドラゴン',
            desc: 'トランクから男が飛び出し、相手ごと跳び上がる。',
          },
          TOFU: { name: '豆腐', desc: 'ガトリングを連射する。' },
          'ZOMBI WALK': {
            name: 'ゾンビウォーク',
            desc: 'ゾンビのようによろよろ歩き、相手をつかんで噛みついて体力を回復する。超必殺技でキャンセルできる。',
          },
          'Run in': { name: 'ランイン', desc: '怪物が突進して爪で引っかく。' },
          'Fire ball': {
            name: 'ファイアボール',
            desc: '空中専用。ロケット弾を撃つ。',
          },
        },
        'Supers & system': {
          'GIGA PRESS': {
            name: 'ギガプレス',
            desc: '突進で相手を画面端まで運び、叩きつける。',
          },
          HIDDEN: {
            name: 'ヒドゥン',
            desc: '体力 30% 未満でのみ使用可能。隠れていた大男が突進して袋叩きにする。',
          },
          snake: { name: 'スネーク', desc: '床から大蛇がせり上がる。' },
          en300: { name: 'EN300', desc: '画面を横切る大砲を撃つ。' },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    sin: {
      role: '変身使い',
      tag: 'ほとんどの技で別の姿になる。走り投げとクラック投げは体力 30% 未満で威力が上がり、その状態では赤い炎をまとって立つ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。2 段目のパンチは角の生えた鬼の突進斬り、3 段目は金の大蛇の突進。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。2 段目のキックは足払いから蹴り上げ、3 段目は狼の跳びかかり。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'チェーンソーの突きか、ダウンを奪う下段の刃。',
          },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: { name: '投げ', desc: '覆面の男がつかんで投げる。' },
        },
        Specials: {
          'S PUNCH': {
            name: 'S パンチ',
            desc: '突進しながら爆発を連発する。2 ストック消費でバクか超走り投げにキャンセルできる。',
          },
          'low chuck': {
            name: '下段投げ',
            desc: '鉤の付いた棒で相手の足をすくい、ひっくり返す。',
          },
          'RUN CHUCK': {
            name: '走り投げ',
            desc: '突進してつかみ、跳び上がって相手を頭から落とす。空中でも出せる。体力 30% 未満では威力が上がる。',
          },
          'Clack chuck': {
            name: 'クラック投げ',
            desc: 'つかんで跳び、叩きつける。体力 30% 未満では威力が上がる。',
          },
          'WOLF att': { name: 'ウルフアタック', desc: '狼が跳びかかる。' },
        },
        'Supers & system': {
          BAKU: { name: 'バク', desc: '覆面の大男が突進する。' },
          'SUP RUN C': {
            name: '超走り投げ',
            desc: '走り投げから、鉤爪の人物の斬撃につなぐ。空中でも出せる。',
          },
          EN300: {
            name: 'EN300',
            desc: 'つかんでマチェーテで斬りつける。EX モードでは獅子頭の柱が 3 本立つ。',
          },
          NOZAN: {
            name: 'ノザン',
            desc: '体力 30% 未満でのみ使用可能。つかんで画面外で長時間袋叩きにする。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。構えとつかみ技が別バージョンに入れ替わる。体力 30% 未満では赤い炎をまとって立つ。',
          },
        },
      },
    },
    lizard: {
      role: 'メカ換装の使い手',
      tag: '黄色いスーツの男。ほとんどの技で別のメカや鎧に姿を変える。EX モードはなく、体力 30% 未満でヒドゥンが使えるようになる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '出し方は Chung と同じ。2 段目のパンチは紫のメカの刃の斬撃、3 段目はオレンジの鎧の盾打ち。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '出し方は Chung と同じ。2 段目のキックは赤いメカの回転蹴り、3 段目は翼のある白いメカの刃。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '伏せ撃ちのライフルか、ダウンを奪う下段のなぎ払い。',
          },
          'Hit Up': { name: '打ち上げ', desc: '黒いメカが槍を突き上げる。' },
          Chuck: {
            name: '投げ',
            desc: '青い鎧でつかみ、回しながら投げ飛ばす。',
          },
        },
        Specials: {
          Cross: { name: 'クロス', desc: '赤いメカが赤い光の柱を立てる。' },
          FIRE: { name: 'ファイア', desc: '赤い稲妻を放つ。' },
          'jump att': {
            name: 'ジャンプアタック',
            desc: '紫のメカが跳びかかってつかみ、投げる。空中でも出せる。',
          },
        },
        'Supers & system': {
          HIDDEN: {
            name: 'ヒドゥン',
            desc: '体力 30% 未満でのみ使用可能。突進し、牙の並んだ大口で噛みつく。',
          },
          'chuck sup': {
            name: '超投げ',
            desc: '跳び上がって空中の相手を捕らえ、縞模様の巨大な球に飲み込んで落とす。',
          },
          'dragon sp': {
            name: 'ドラゴン SP',
            desc: '黒い石板に化けて跳び、当たると白い翼の獣の群れが相手に襲いかかる。',
          },
          en300: {
            name: 'EN300',
            desc: '青白い霊の球を放ち、はじけて光のドームになる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    kay: {
      role: '猿顔の少年',
      tag: 'ほとんどの技でさまざまな天使やメカに扮する。EX ではその大半が変わる。空中ガードは 6 ティックで解ける。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '巻き毛の一撃、ピンク髪の人物のリボンの連打、金の襟の人物の紙の刃の順。EX モードでは赤い十字架から槍を投げる。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、縞模様の球の丸飲み、金の仮面の人物の打撃の順。EX モードでは伸びるパンチ。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '青い結晶の突きか、黒い人物の足払い。',
          },
          Guard: { name: 'ガード', desc: '空中ガードは 6 ティックで解ける。' },
          'Hit Up': { name: '打ち上げ', desc: '釣り竿を振って投げる。' },
          Chuck: { name: '投げ', desc: 'ナースの注射器。' },
        },
        Specials: {
          'air chuck': {
            name: '空中投げ',
            desc: '蜘蛛が跳びかかる。空中の相手だけをつかんで一緒に落下し、自分もダウンする。空中でも出せる。',
          },
          Fire: {
            name: 'ファイア',
            desc: '十字架から回転する赤い槍を放つ。EX モードでは構えになり、<kbd>J</kbd> で突進つかみ、<kbd>K</kbd> で爪からのビームに派生する。',
          },
          Counter: {
            name: 'カウンター',
            desc: '2 色の構え。攻撃してきた相手に、2 つに分かれて斬りかかる。斬撃の後は、2 ストック消費でカヲルかスーパー P にキャンセルできる。',
          },
          'Comment chuck': {
            name: 'コマンド投げ',
            desc: '鉤爪の黒い人物がつかむ。体力 30% 未満では威力が上がる。EX モードではピンクの人物のムチになる。',
          },
          '12P / 12K': {
            name: '12P / 12K',
            desc: '地面から黒い腕が飛び出す（2 種類の距離）。EX モードでは、一方が光の柱、もう一方がおとりになる。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'EN300',
            desc: '紫のメカがつかみ、暴走してめった打ちにする。EX モードではメカの爪の衝撃波になる。',
          },
          KAORU: {
            name: 'カヲル',
            desc: '銀髪の少年の下段つかみから、巨大な紫の手が現れる長い演出に入る。EX モードではリボンの腕を持つ人物の斬撃。',
          },
          'SUPER P': {
            name: 'スーパー P',
            desc: '大きく振りかぶって伸びるパンチ。EX モードでは青い結晶のビームになる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ほとんどの技が別バージョンに入れ替わる。',
          },
        },
      },
    },
    dido: {
      role: 'コスプレファイター',
      tag: '黒いドレスの金髪の少女。さまざまな鎧の戦士やメカに扮する。前ダッシュ中の ↑ はロングジャンプ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '斧の一振り、赤い鎧の戦士の飛び蹴り、青いメカの槍の突進の順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、青いホバースクーターの体当たり、オレンジの鎧の戦士の三叉槍の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '羊の着ぐるみで這うか、青い尻尾の足払い。',
          },
          'Forward H': {
            name: '前入れ H',
            desc: '虎縞の人物の突進打撃。前ダッシュ中の ↑ はロングジャンプ。',
          },
          'Hit Up': { name: '打ち上げ', desc: 'メイドが振り上げる。' },
          Chuck: { name: '投げ', desc: '緑の腕部キャノンでつかむ。' },
        },
        Specials: {
          slid: { name: 'スライド', desc: '白いジェットそりで低く突っ込む。' },
          fire: {
            name: 'ファイア',
            desc: '金の翼の人物の青い炎。空中では紫の翼の人物の炎になり、体力 30% 未満では威力が上がる。',
          },
          RAiden: {
            name: 'ライデン',
            desc: '灰色のメカの爪攻撃。<kbd>H</kbd> で攻撃を続ける。',
          },
          doge: {
            name: 'ドッジ',
            desc: 'ピンクのハートの鎧の人物がダッシュする。姿勢が低く、ほとんどの打撃をくぐれる。相手の横で 1 回攻撃する。',
          },
        },
        'Supers & system': {
          'Hidden En300': {
            name: '隠し EN300',
            desc: '体力 30% 未満で使用可能。白い衣の少女の魔法陣で、捕らえると翼と水の長い演出に入る（それ以外はスライドになる）。',
          },
          'Temjin fly': {
            name: 'テムジンフライ',
            desc: '白いスーツの少女が巨大な刃に乗って滑空する。空中でも出せる。',
          },
          'dragon super': {
            name: 'ドラゴンスーパー',
            desc: 'フードの人物の青い雷の龍が、自分の周りにとぐろを巻く。',
          },
          Raiden: { name: '雷電', desc: '赤いメカが斜め上へ弾幕を撃つ。' },
          EN300: {
            name: 'EN300',
            desc: '紫の翼のメカが突進する。捕らえると、背後で巨大な手がステージをなぎ払う。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    sakuya: {
      role: '女剣士',
      tag: '紫の服を着た茶髪の少女。さまざまな女剣士、鎧の戦士、メカに扮する。7 種の必殺技をコマンド入力で出す。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '自分の剣の斬撃、ピンクの着物の女剣士の斬撃、銀の鎧の戦士の赤い刃の順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、赤いドレスの少女のクロスボウ、赤い鎧の戦士の鎖爪の順。鎖爪は遠くの相手を捕らえ、引き戻して持ち上げる。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '赤い服の少女の突きか、紫のメイドの大鎌の足払い。',
          },
          'Hit Up': { name: '打ち上げ', desc: '巨大なテディベア。' },
          Chuck: { name: '投げ', desc: '大鎌で引っかけてつかむ。' },
        },
        Specials: {
          'Dragon punch': {
            name: 'ドラゴンパンチ',
            desc: '白い翼で舞い上がる。',
          },
          FIRE: { name: 'ファイア', desc: '火球を放つ。空中でも出せる。' },
          iori: {
            name: 'IORI',
            desc: '突進斬り。<span class="motion">↓←</span><kbd>G</kbd> で 2 回追撃できる。',
          },
          counter: {
            name: 'カウンター',
            desc: '攻撃してきた相手をつかんで投げる当て身の構え。',
          },
          'DRAGON KICK': {
            name: 'ドラゴンキック',
            desc: '赤い刃を構えて突進する。',
          },
          'LOW FIRE': { name: '下段ファイア', desc: '杖で足元をなぎ払う。' },
          'C C': {
            name: 'C C',
            desc: '刃を構えて突進する。<span class="motion">↓→</span><kbd>H</kbd> か <kbd>G</kbd> で騎乗者の突撃に派生する。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'EN300',
            desc: '女剣士が突進し、捕らえるとメカ娘の刃の連撃になる。',
          },
          'super HIT UP': {
            name: '超打ち上げ',
            desc: '一振りで飛行船を呼ぶ。空中ではメカが急降下突進する。',
          },
          SPARK: {
            name: 'スパーク',
            desc: '角のあるメカ娘が刃を構えて突進する。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ほとんどの技が別バージョンになる。',
          },
        },
      },
    },
    alex: {
      role: '鎧のヒーロー',
      tag: '帽子をかぶった少年。ほとんどの技でさまざまな鎧のヒーローやメカに扮する。リフレクトは飛び道具を跳ね返し、EN300 は白いメカの竜を呼ぶ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、赤い鎧の戦士の剣のなぎ払い、灰色の鎧の戦士のランスガンの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、黄色い鎧の戦士の二刀の短剣、青い鎧の戦士の弓の順。',
          },
          Crouch: { name: 'しゃがみ攻撃', desc: '赤い槍の突きか足払い。' },
          'Hit Up': { name: '打ち上げ', desc: 'アッパーカット。' },
          Chuck: { name: '投げ', desc: 'ドリルランスでつかむ。' },
        },
        Specials: {
          dragon: { name: 'ドラゴン', desc: 'ドリルランスを突き上げる。' },
          Arrow: {
            name: 'アロー',
            desc: '空中専用。ピンクの鎧の弓使いが矢を放つ。',
          },
          REFLACT: {
            name: 'リフレクト',
            desc: '腕の盾で、飛んできた飛び道具を跳ね返す。',
          },
          counter: {
            name: 'カウンター',
            desc: '攻撃してきた相手を斬り返す当て身の構え。',
          },
          HAOU: { name: '覇王', desc: '合体ブラスターを撃つ。' },
        },
        'Supers & system': {
          en300: { name: 'EN300', desc: '白いメカの竜を呼び出す。' },
          GYSA: { name: 'ゲイザー', desc: '赤い角のメカが剣で 3 回斬る。' },
          'super fire': {
            name: 'スーパーファイア',
            desc: '赤い恐竜戦車が大砲を撃つ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ほとんどの技が別バージョンに入れ替わる。',
          },
        },
      },
    },
    sou: {
      role: 'メカのパイロット',
      tag: '白いハチマキの少年。黒い装甲のメカやヘルメットのパイロットに扮する。EX モードでは黒豹、獅子、鷲型ジェット、マンモスの獣型メカを呼ぶ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、兵士のパンチ、メカの腕のパンチの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '短剣の斬撃、メカの大鎌のなぎ払い、ガンマンの銃撃の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '赤いヘルメットの人物か、黄色いヘルメットの人物のパンチ。',
          },
          'Hit Up': { name: '打ち上げ', desc: 'パイロットのアッパー。' },
          Chuck: { name: '投げ', desc: 'メカがつかむ。' },
        },
        Specials: {
          'AKUMA jump': {
            name: '悪魔ジャンプ',
            desc: '跳び上がり、<kbd>G</kbd> で急降下パンチ、<kbd>H</kbd> で飛び蹴りに派生する。EX モードではメカの上昇アッパーになる。',
          },
          'Fire Kick': {
            name: 'ファイアキック',
            desc: 'メカがライフルで下段を撃つ。空中では飛び蹴り。EX モードでは黒豹を呼ぶ。',
          },
          IORI: {
            name: 'IORI',
            desc: 'メカの剣撃。<span class="motion">↓←</span><kbd>G</kbd> で連続して斬る。',
          },
          BK: {
            name: 'BK',
            desc: 'メカの突進パンチ。EX モードでは黄色い獅子を呼ぶ。EX モードの空中では鷲型ジェットを呼んでパイロットがぶら下がり、最長 5 秒間、方向キーで操縦できる。<kbd>G</kbd>、<kbd>H</kbd>、<kbd>J</kbd> で手を離す。',
          },
          'MID SLASS': {
            name: 'ミドルスラッシュ',
            desc: 'メカの剣撃。EX モードでは跳び上がって地面に叩きつける。',
          },
          'HIDDEN A': {
            name: 'ヒドゥン A',
            desc: '素早いステップ。EX モードでは白いマンモスを呼ぶ。',
          },
        },
        'Supers & system': {
          KOKAKEN: {
            name: '光牙剣',
            desc: '体力 30% 未満でのみ使用可能。パイロットが剣を構えて突進する。',
          },
          'Command 1': { name: 'コマンド 1', desc: 'メカのパンチラッシュ。' },
          'Beast att': {
            name: 'ビーストアタック',
            desc: '獅子、黒豹、マンモスが順番に突撃する。',
          },
          SPARK: {
            name: 'スパーク',
            desc: '黒いジェットになって急降下する。空中でも出せる。',
          },
          'DANKU SHOT': {
            name: '断空砲',
            desc: 'メカが肩のキャノンを撃つ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ほとんどの技が別バージョンになり、獣型メカを呼ぶ技もある。',
          },
        },
      },
    },
    hiso: {
      role: '赤いノースリーブの少年',
      tag: 'ほとんどの技でさまざまなキャラに扮する。当て身の構えではマシンガンの男が撃ち返し、EN300 は 3 ストックで闇の巨人を呼ぶ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、スーツの男の指を突き出すジャブ、眼鏡の少女が掃除機の歯付きホースを振り回す攻撃の順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、ピエロ顔の少年の投石、筋肉質の喧嘩屋のパンチの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '侍の斬撃か、喧嘩屋のパンチ。',
          },
          'Hit Up': { name: '打ち上げ', desc: 'アッパーカット。' },
          Chuck: {
            name: '投げ',
            desc: 'ピエロ顔の少年がつかんで、滑り込み蹴りを入れる。',
          },
        },
        Specials: {
          'Dragon p': {
            name: 'ドラゴン P',
            desc: '侍が斬り上げながら上昇する。空中でも出せる。',
          },
          FIRE: { name: 'ファイア', desc: 'ピエロ顔の少年がカードを投げる。' },
          bannaku: {
            name: 'バンナク',
            desc: 'ハチマキのナイフ使いの突進斬り。超必殺技でキャンセルできる（2 ストック消費）。',
          },
          counter: {
            name: 'カウンター',
            desc: '電話を持って構える。構え中に攻撃されると、マシンガンの男が撃ち返す。',
          },
          striker: {
            name: 'ストライカー',
            desc: '背後の女ガンマンが撃つ。弾に当たった相手は動けなくなる。',
          },
        },
        'Supers & system': {
          FISH: {
            name: 'フィッシュ',
            desc: 'スーツの男の赤い本から魚の霊が現れ、近くの相手を捕らえる。',
          },
          en300: {
            name: 'EN300',
            desc: '3 ストック消費。上半身裸で刺青の男が闇の巨人を呼ぶ。',
          },
          'fly arm': {
            name: 'フライアーム',
            desc: '近距離で、ピエロ顔の少年の拳が飛ぶ。',
          },
          'S Shoot': {
            name: 'S シュート',
            desc: '青いコートの少年が掌から衝撃波を放つ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    erus: {
      role: '黒いコートを着た金髪の人物',
      tag: 'ほとんどの技でさまざまなキャラに扮する。コインは 7 回投げると、以降は 1 回おきに不発になる。EX モードの切り替えには丸 1 ストックかかる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '鎖の一振り、青いローブの人物の鎖鞭、スーツの男のナイフの突きの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、ツンツン頭の少年の滑り込み蹴り、スーツの男の鞄の振り回しの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '緑の服の少年の石板の一撃か、帽子の人物の斬撃。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '赤いドレスの少女の上昇パンチ。',
          },
          Chuck: { name: '投げ', desc: '青いローブの人物の鎖。' },
        },
        Specials: {
          INATUMA: { name: '稲妻', desc: 'ツンツン頭の少年の電撃。' },
          VO5: {
            name: 'VO5',
            desc: '緑の服の少年のパンチ。空中では岩を投げる。EX モードではハチマキの少年 2 人を呼び、上から降ってきて突撃させる。',
          },
          Coin: {
            name: 'コイン',
            desc: 'スーツの男がコインを指で弾く。7 回投げると、以降は 1 回おきに不発になる。EX モードではポータルから白髪の大鎌使いを呼ぶ。',
          },
          COUNTER: {
            name: 'カウンター',
            desc: '少女の当て身の構え。構え中に攻撃されると反撃する。EX モードでは、必殺技にも反応する本になる。',
          },
          TELP: {
            name: 'テレポート',
            desc: 'ツンツン頭の少年が残像を残して瞬間移動する。',
          },
        },
        'Supers & system': {
          'コマンド 3': {
            name: 'コマンド 3',
            desc: '体力 30% 未満でのみ使用可能。カードで自分を回復するか、相手の上に板を落とす。',
          },
          'lizard fly': {
            name: 'リザードフライ',
            desc: 'ツンツン頭の少年の飛びつき投げ。空中の相手だけをつかめる。',
          },
          SCC: { name: 'SCC', desc: '近距離で連撃を叩き込む。' },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。ハチマキの少年がパンチラッシュを叩き込む。',
          },
          'Super slash': {
            name: 'スーパースラッシュ',
            desc: '帽子の人物が大鎌で斬る。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回 1 ストック消費。ほとんどの技が別バージョンになる。',
          },
        },
      },
    },
    feng: {
      role: '眼鏡をかけた青髪の少年',
      tag: 'ほとんどの技でさまざまなキャラに扮する。前ダッシュ中の ↑ はハイジャンプ。体力 30% 未満では、しゃがみパンチ、IORI の剣、bp がイービル版になる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、白いシャツの戦士の三日月斬り、白いコートの男の銃撃の順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、緑の帽子の人物のハイキック、赤いバンダナの戦士の連続蹴りの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'ハチマキの人物の二段突き（体力 30% 未満では<b>イービル</b>版）か、白い服の人物が黒い猟犬を連れて滑り込む。',
          },
          'High Jump': { name: 'ハイジャンプ', desc: '—' },
          'Hit Up': {
            name: '打ち上げ',
            desc: '白い着物の金髪の少女の上昇パンチ。',
          },
          Chuck: {
            name: '投げ',
            desc: '上半身裸でサングラスの男が、相手をいちごのショートケーキに変えてしまう。',
          },
        },
        Specials: {
          dragon: { name: 'ドラゴン', desc: '黒いリーゼントの男のパンチ。' },
          Fire: {
            name: 'ファイア',
            desc: '翼のある少女が矢を放つ。空中ではオレンジのハチマキの少年が黄色い霊を投げる。',
          },
          iori: {
            name: 'IORI',
            desc: '黒服の戦士の槍の突き。さらに <span class="motion">↓←</span><kbd>G</kbd> で鉤刃、剣へとつながる（体力 30% 未満では剣が<b>イービル</b>版）。超必殺技でキャンセルできる（2 ストック消費）。',
          },
          bp: {
            name: 'bp',
            desc: 'サングラスの男が爪を立てて突っ込む。体力 30% 未満では<b>イービル</b>版になる。',
          },
          SUCK: {
            name: '吸い寄せ',
            desc: '白い衣の弓使いが糸を放ち、相手を手繰り寄せる。',
          },
        },
        'Supers & system': {
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。赤い鎧のオレンジ髪の剣士が現れる。',
          },
          'ICE punch': {
            name: 'アイスパンチ',
            desc: '黒い衣の戦士が突進パンチを打ち、氷の狼を放つ。',
          },
          sshoot: {
            name: 'S シュート',
            desc: '金髪ツインテールの少女が大砲を撃つ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。ドラゴン、アイスパンチ、S シュート、投げが別バージョンになる。',
          },
        },
      },
    },
    sean: {
      role: '緑の法衣をまとった禿頭の老僧',
      tag: 'ほとんどの技でさまざまなキャラを呼び出す。前ダッシュ中の ↑ はハイジャンプ。体力 30% 未満では、S シュートがイービル版になる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、青髪の少女の 3 連撃、赤髪の戦士の突っ込みの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、白い鎧の人物の爆発する札、黒装束の剣士の渦を巻く突進の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'マントの人物の足払いか、角のある人物の下段蹴り。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: 'ツンツン頭の剣士の急降下か、白いフードの人物の蹴り。',
          },
          'High Jump': { name: 'ハイジャンプ', desc: '—' },
          'Hit Up': { name: '打ち上げ', desc: '—' },
          Chuck: {
            name: '投げ',
            desc: '太っちょのおさげの人物が長い舌で捕らえる。',
          },
        },
        Specials: {
          Dragon: {
            name: 'ドラゴン',
            desc: '赤い衣の小柄な男の三日月斬り。超必殺技でキャンセルできる（2 ストック消費）。',
          },
          'whip attack': {
            name: 'ウィップアタック',
            desc: '眼帯の男が 5 本のムチを振るう。<kbd>F</kbd> か <span class="motion">↓→</span><kbd>H</kbd> なら、より遠くを打つ。',
          },
          CC: {
            name: 'CC',
            desc: '尖った耳のフードの人物の赤いカード。空中でも使えるつかみ技。',
          },
        },
        'Supers & system': {
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。黄色い獣に乗った戦士が雷を呼び落とす。',
          },
          SCC: {
            name: 'SCC',
            desc: '黄色い衣の老人が、画面の端まで届くつかみを繰り出す。',
          },
          'S Shoot': {
            name: 'S シュート',
            desc: '剣士が三日月形の波動を放つ。体力 30% 未満では<b>イービル</b>版になる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    gon: {
      role: 'ゴーグルをつけた茶髪の少年',
      tag: 'ほとんどの技でさまざまな生き物の着ぐるみをまとう。前ダッシュ中の ↑ はハイジャンプ。隠し EN300 が白いマントの騎士を呼んで共に戦うのは、体力 30% 未満の時だけ。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、黄色い装甲獣の爪の突進、緑のロボの下段つかみの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、黄色い狐の尻尾の回転（体力 30% 未満では<b>イービル</b>版）、青い恐竜の突進パンチの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '青い狼の回転アッパーか、青いフードの竜の下段蹴り。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '青い恐竜の急降下の爪か、緑の昆虫の蹴り。',
          },
          'High Jump': { name: 'ハイジャンプ', desc: '—' },
          'Hit Up': { name: '打ち上げ', desc: '黒い翼の悪魔の爪。' },
          Chuck: { name: '投げ', desc: '青い金属の恐竜が噛みつく。' },
        },
        Specials: {
          DRAGON: {
            name: 'ドラゴン',
            desc: '獅子のたてがみの人物の昇り斬り。もう一度 <span class="motion">→↓↘</span><kbd>G</kbd> で<b>イービルドラゴン</b>につながる。',
          },
          'fire ball': {
            name: 'ファイアボール',
            desc: 'オレンジの装甲竜が闇の三日月を放つ。空中では翼のある銃使いが雷の球を放つ。',
          },
          DRILL: {
            name: 'ドリル',
            desc: '黄色い獣が回転しながら急降下する。空中でも出せる。2 ストック消費でスーパーハートかクレンカウンターにキャンセルできる。',
          },
          COUNTER: {
            name: 'カウンター',
            desc: '0.4 秒の当て身の構え。構え中に攻撃されると、2 倍のダメージを受けた後、3 種類の着ぐるみで反撃する。',
          },
          'dash move': { name: 'ダッシュムーブ', desc: '黄色い獣が突進する。' },
        },
        'Supers & system': {
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。金色の装甲獣が太陽を爆発させる。',
          },
          KURENCOUNTER: {
            name: 'クレンカウンター',
            desc: 'マントの槍使いが、攻撃に反撃する当て身の構えをとる。',
          },
          'Super heart': {
            name: 'スーパーハート',
            desc: '黄色いテディベアのハートが砕け散る。',
          },
          'Hidden en300': {
            name: '隠し EN300',
            desc: '体力 30% 未満でのみ使用可能。オレンジ髪の少女が、Gon と共に戦う白いマントの騎士を呼ぶ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。P2、P3、K1、しゃがみパンチと空中パンチ、打ち上げ、必殺技、超必殺技が別バージョンになる。',
          },
        },
      },
    },
    kate: {
      role: 'ピンクの服を着た青髪の少女',
      tag: 'ほとんどの技で違う衣装をまとう。エアファイアは青い星を浮かべたままにし、地上の追撃で落とせる。体力 30% 未満では、超スラッシュがイービル版になる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、青い法衣の僧侶の杖の突き、紫の耳の女剣士の三日月斬りの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、緑の仮面の剣士の斬撃、白い翼の騎士の下段への槍の突き（相手をその場に縫い止める）の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'ピンクのヘルメットの少女のペットが吐きかけるか、緑の衣の槍使いの下段突き。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '大剣の振り下ろしか、赤い服の戦士の蹴り。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '白い衣の人物の三叉槍。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: '白いスーツの人物の赤い照準。' },
        },
        Specials: {
          'neko punch': {
            name: 'ねこパンチ',
            desc: '猫娘が肉球を突き上げる。',
          },
          'Air fire': {
            name: 'エアファイア',
            desc: '空中では、青緑の魔法使いが青い星を 6 秒間浮かべる。地上ではエアファイア追撃で星を打ち、真下にいる相手へ落とす（<span class="motion">↓→</span><kbd>H</kbd> なら斜めに落とす）。追撃は 2 ストック消費でビームか超スラッシュにキャンセルできる。',
          },
          'DASH ATTACK': {
            name: 'ダッシュアタック',
            desc: '忍者が短刀を構えて相手を突き抜け、すり抜けた後ろで相手をさらに 5 回斬りつける。空中では急降下蹴り。',
          },
          Counter: {
            name: 'カウンター',
            desc: '翼の少女の斧を構える 0.3 秒の当て身。構え中に攻撃されると、ダメージを 30% に抑えて斧を振るう。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'EN300',
            desc: '3 ストック消費。ゴーグルの魔術師が黄色い霊を放つ。',
          },
          'SLASH SUPER': {
            name: '超スラッシュ',
            desc: '弓使いが矢を放ち、当たると斧槍を構えて飛び込む。体力 30% 未満では<b>イービル</b>版になる。',
          },
          BEAM: { name: 'ビーム', desc: '赤い服の戦士の長いビーム。' },
          'Counter ATT': {
            name: 'カウンターアタック',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    remu: {
      role: '青緑のジャケットを着た金髪ファイター',
      tag: 'ほとんどの技で違う衣装をまとう。ミナミは体力 155 以下でしか使えず、3 ストックのゴールドハンドはかなり前方に落ちる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、青いヘルメットと赤白の装甲のヒーローの踏み込みパンチ、そのヒーローが跳びかかって相手を打ちのめすつかみの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、ヒーローの 2 連蹴り、飛び蹴りの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '青い鎧の剣士の下段斬りか、ヒーローの滑り込み蹴り。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '剣士の斬撃か、ヒーローの蹴り。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: 'ヒーローのアッパー。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: '角のある白と赤のロボがパンチを叩き込む。',
          },
        },
        Specials: {
          tatsumaki: {
            name: '竜巻',
            desc: '剣士の一振りで灰色の旋風を起こす。2 ストック消費でサンダー P、サイ・ドライバー、ミナミにキャンセルできる。',
          },
          slash: {
            name: 'スラッシュ',
            desc: '剣士の突進斬り。空中では急降下斬りになり、ヒット後の着地時にもう一度スラッシュを入力すると、素早い斬撃で追撃する。',
          },
          JET: {
            name: 'ジェット',
            desc: 'ヒーローがジェットを背負ったロボを呼び、刃を構えて突撃させる。',
          },
          Drill: { name: 'ドリル', desc: '地面から飛び出すドリルを呼ぶ。' },
          BAKURETU: {
            name: '爆裂',
            desc: '剣士が突きから黄色いビームを放つ。',
          },
        },
        'Supers & system': {
          'GOLD HAND': {
            name: 'ゴールドハンド',
            desc: '3 ストック消費。ロボが上昇してから黄金の手で急降下し（かなり前方に着地）、長い袋叩きにつなぐ。',
          },
          MINAMI: {
            name: 'ミナミ',
            desc: '体力 155 以下でのみ使用可能（それ以外はドリルになる）。ヒーロー姿の 1 秒の当て身で、攻撃されるとダメージを 30% に抑えて反撃する。',
          },
          'Phsy driver': {
            name: 'サイ・ドライバー',
            desc: 'ロボが飛び蹴りからパイルドライバーにつなぐ。',
          },
          'Thander p': {
            name: 'サンダー P',
            desc: 'ロボが雷をまとって突進パンチを放つ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    rear: {
      role: '灰色の道着を着た覆面の金髪ファイター',
      tag: 'ほとんどの技で違う衣装をまとう。超必殺技のゲイザーはピンクの結晶を生やす（体力 30% 未満では 3 本）。イービル EN3 には、体力 30% 未満であることと 3 ストックすべてが必要。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、角のある赤いロボのドリル腕の突き、その回転攻撃の順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、紫と青のロボの下段蹴り、そのロボが地面に緑の旋風を走らせる蹴りの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '赤いロボの突きか、紫のロボの獣の頭のパンチ。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '緑の胸のロボのパンチか、紫のロボの蹴り。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '青い馬の角で突き上げる。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: '紫の大蛇がつかむ。' },
        },
        Specials: {
          SAMA: {
            name: 'サマー',
            desc: '紫のロボが盾を構えて上昇パンチを放つ。空中でも出せる。',
          },
          'Fire ball': {
            name: 'ファイアボール',
            desc: '赤いロボの火球。2 ストック消費でゲイザーかバイパーファイナルにキャンセルできる。',
          },
          'DOWN ATTACK': {
            name: 'ダウンアタック',
            desc: '大きく跳び、着地と同時に攻撃する。近くの相手なら頭上を飛び越える。',
          },
          'VIPER WHIP': { name: 'バイパーウィップ', desc: '赤いロボのムチ。' },
        },
        'Supers & system': {
          GYSA: {
            name: 'ゲイザー',
            desc: '赤いロボのハンマーで、前方にピンクの結晶を生やす。体力 30% 未満では<b>イービル</b>版になり、結晶が 3 本になる。',
          },
          'VIPER FINAL': {
            name: 'バイパーファイナル',
            desc: '長いムチで相手を捕らえ、紫の爆発を浴びせる。',
          },
          en300: {
            name: 'EN300',
            desc: '3 ストック消費。巨大な剣で斬りつける。近くに立つ相手には当たらない。',
          },
          'evil en3': {
            name: 'イービル EN3',
            desc: '体力 30% 未満で 3 ストックある時のみ使用可能。まず 1 ストックで緑の時計の弾を撃ち、当たると残りの 2 ストックを消費して翼のある姿になり、7 本のビームを放つ。',
          },
          'Counter ATT': {
            name: 'カウンターアタック',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    gigi: {
      role: '黒い覆面をかぶった大頭の戦闘員',
      tag: 'FK の紋章と骸骨柄のスーツが目印。半ストックのチェンジフォームで必殺技と超必殺技 2 つが入れ替わり、ダイブは床に潜る。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、踏み込みパンチ、相手の横を駆け抜けて背後からつかみ、ひっくり返すダッシュの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、ハイキック、跳ね蹴りの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '跳びパンチか、低いドロップキック。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '回転頭突き。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: '相手をつかんで跳び上がり、叩き落とす。',
          },
        },
        Specials: {
          Dragon: {
            name: 'ドラゴン',
            desc: '回転しながら上昇する。空中でも出せる。チェンジフォーム中はジャンプアタックになり、跳んで相手の頭をつかむ。',
          },
          "K'": {
            name: "K'",
            desc: 'ライフルの銃床で打つ。<span class="motion">→</span><kbd>G</kbd> で射撃、<span class="motion">→</span><kbd>H</kbd> で振り回しに派生する。チェンジフォーム中はチャック ECC になり、転がるおもちゃのロボが破裂する。',
          },
          DIVE: {
            name: 'ダイブ',
            desc: '床に潜り、← と → で移動して、<kbd>G</kbd> か <kbd>H</kbd> で飛び出しながら攻撃する。チェンジフォーム中は GIGI P（突進パンチ）になり、<span class="motion">↓←</span><kbd>G</kbd> か <kbd>H</kbd> で続けて出せる。GIGI P は 2 ストック消費でビームかカウンターにキャンセルできる。',
          },
          'Bike Doge D': {
            name: 'バイクドッジ D',
            desc: 'オレンジのバイクで突撃または跳躍する。空中でも出せる。チェンジフォーム中はドッジ D になり、床に潜って前方かその場に現れる。バイクドッジ D P は 2 ストック消費で乱舞か S 投げにキャンセルできる。',
          },
        },
        'Supers & system': {
          Ranbu: {
            name: '乱舞',
            desc: 'パンチの乱打。最後の一撃は ↑ で上昇打撃、↓ で下段打撃に変わる。チェンジフォーム中はビームになり、光線銃のビームが画面を横切る（近くに立つ相手には当たらない）。',
          },
          'S chuck': {
            name: 'S 投げ',
            desc: 'つかんで袋叩きにする。チェンジフォーム中はカウンターになり、構え中に攻撃されると蹴り返す。',
          },
          EN3: {
            name: 'EN3',
            desc: '3 ストック消費。覆面の金髪女性が率いる GIGI の大群が突進する。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。強攻撃を立ちガードした後は、<kbd>G</kbd> と <kbd>H</kbd> の同時押し。',
          },
          'Change form': {
            name: 'チェンジフォーム',
            desc: '切り替えは毎回半ストック消費。必殺技と超必殺技 2 つが入れ替わる。',
          },
        },
      },
    },
    sww: {
      role: '赤いシャツを着た赤髪の少年',
      tag: '技ごとに違う鎧に着替え、体力 30% 以下では黄金の鎧になる。この状態では、2 ストックのロールクラッシュで両者を KO でき、ヒーリングで体力を 160 回復できる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ジャブ、踏み込みパンチ、相手をすり抜けて背後に乱打を残すダッシュの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、ハイキック、長い鎖の一撃の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '炎のパンチか、滑り込む足払い。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '上昇パンチ。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで投げる。' },
        },
        Specials: {
          'Dragon P': {
            name: 'ドラゴン P',
            desc: '上昇アッパー（EX: 飛び膝蹴り）。',
          },
          'ICE Punch': {
            name: 'アイスパンチ',
            desc: '氷の火花を散らすパンチ（EX: 相手をすり抜けるダッシュ）。',
          },
          'Chain att': {
            name: 'チェーンアタック',
            desc: '画面を横切る鎖の一撃。ヒット直後にもう一度入力すると、さらにもう一撃打つ（EX: EX チェーン。鎖を回転させて構え、攻撃されると打ち返す）。',
          },
          Ryuseiken: {
            name: '流星拳',
            desc: 'パンチの乱打。<span class="motion">↓→</span><kbd>G</kbd> で突進しながらの乱打につながる。空中では炎の鳥になる（EX: 画面を飛び交う光の拳）。2 ストック消費で超流星拳、ゴッドドラゴン、カウンターチェーンにキャンセルできる。',
          },
        },
        'Supers & system': {
          'SUPER RSK': {
            name: '超流星拳',
            desc: '天馬を背に乱打する（EX: ゲイザー。氷の爆発を放つが、近くに立つ相手は通り越してしまう）。',
          },
          'GOD DRAGON': {
            name: 'ゴッドドラゴン',
            desc: '突進アッパー（EX: 昇る龍）。',
          },
          'COUNTER CHAIN': {
            name: 'カウンターチェーン',
            desc: '当て身の構え。構え中に攻撃されると鎖で打ち返す（EX: 突進しながらの鎖打ち）。',
          },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。翼を広げて画面全体を突き抜ける。',
          },
          Healing: {
            name: 'ヒーリング',
            desc: '体力 30% 以下で使用可能。体力を 160 回復する。',
          },
          'ROLL CRASH': {
            name: 'ロールクラッシュ',
            desc: 'これも体力 30% 以下で使用可能。つかんで跳び上がり、急降下して叩きつけ、両者を KO する。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。必殺技と超必殺技 3 つが入れ替わる。',
          },
        },
      },
    },
    ogi: {
      role: '緑の腕を持つ白髪の怪力男',
      tag: 'ほとんどの技でさまざまなロボの装甲や、マント付きの赤いコートをまとう。ローズアタックは遠くに落ちて相手のパワーを 35 奪い、体力 30% 以下では 3 段目のキックが長い袋叩きになる。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '3 連打のパンチ、鉤の投げ打ち、鎖鞭を振るうダッシュの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、突進斬り、つかんで袋叩き（体力 30% 以下ではより長くなる）の順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '盾を長く突き出すか、爆発を連発する。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '細剣の踏み込み突き。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで投げる。' },
        },
        Specials: {
          Dragon: { name: 'ドラゴン', desc: '爪を突き上げながら上昇する。' },
          'Crush attack': {
            name: 'クラッシュアタック',
            desc: '盾を構えた突進。空中では急降下になる。',
          },
          'Rose attack': {
            name: 'ローズアタック',
            desc: 'バラを高い山なりに投げ、遠くに落とす。当たると相手のパワーを 35 奪う。',
          },
          'fire p': {
            name: 'ファイア P',
            desc: 'まっすぐ飛ぶ砲撃。2 ストック消費で S シュート、SCC、S クラッシュにキャンセルできる。',
          },
          'FIRE K': { name: 'ファイア K', desc: '跳ねながら進む砲弾。' },
        },
        'Supers & system': {
          's shoot': {
            name: 'S シュート',
            desc: '巨大な砲撃。空中でも出せる。',
          },
          SCC: {
            name: 'SCC',
            desc: '近距離: つかんでビームサーベルで突き刺す。<span class="motion">↓→</span><kbd>H</kbd> でアッパー、<span class="motion">→↓←</span><kbd>H</kbd> で投げに派生する。遠距離: 跳びかかって袋叩きにする。',
          },
          'S Crush': {
            name: 'S クラッシュ',
            desc: '盾を構えた突進に、さらに 4 回の突進が続く。',
          },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。爆弾を高い山なりに投げる。近くの相手は飛び越え、壁際では手前に落ちる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    ziro: {
      role: '青緑色の髪の青年',
      tag: 'ほとんどの技でさまざまなロボスーツを呼び出す。ファイアボールは体力 30% 以下で 2 発になり、体力 30% 未満ではツインショットが 2 本のビームで画面全体をなぎ払う。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'パンチ、マントのロボの大鎌の一振り、龍の腕を持つロボの三叉槍の乱れ突きの順。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '蹴り、砲撃型ロボの回転斉射、角のあるロボのムチの順。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: 'ガトリングの斉射か、下段のムチ。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '少女の蹴り上げ。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで投げる。' },
        },
        Specials: {
          'Fire Ball': {
            name: 'ファイアボール',
            desc: '飛びながら加速する砲弾。体力 30% 以下では 2 発になる（EX: 翼のあるロボの斬り上げ）。',
          },
          'nataku p': {
            name: 'ナタク P',
            desc: '龍の腕を斜め上へ突き出す。<span class="motion">←↓↙</span><kbd>H</kbd> ならまっすぐ突き出す（EX: マントのロボの突進）。2 ストック消費で全弾発射か乱舞にキャンセルできる。',
          },
          telepot: {
            name: 'テレポート',
            desc: '黒いマントに隠れて消え、相手の位置に現れる。<span class="motion">↓←</span><kbd>G</kbd> なら空中に現れる。',
          },
          IORI3HIT: {
            name: 'IORI 3 ヒット',
            desc: '翼のあるロボの突進斬り。<span class="motion">↓→</span><kbd>G</kbd> でさらに 2 回追撃できる。空中では地面に向けて射撃する（EX: 火球。空中では回転攻撃）。',
          },
          CC: {
            name: 'CC',
            desc: 'つかんで打撃を浴びせ、跳び上がって叩きつける（EX: 三叉槍の乱れ突き）。',
          },
        },
        'Supers & system': {
          'MISS ALL': {
            name: '全弾発射',
            desc: '砲撃型ロボが弾丸とミサイルを一斉に撃つ（EX: 翼のあるロボのビーム）。',
          },
          RAMBU: {
            name: '乱舞',
            desc: '突進から、各ロボが次々に打撃を叩き込む（EX: つかんでから乱打する）。',
          },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。翼のあるロボが上昇してビームの雨を降らせる。空中でも出せる（EX: 急降下斬り）。',
          },
          'TWIN SHOT': {
            name: 'ツインショット',
            desc: '体力 30% 未満でのみ使用可能。2 本のビームで画面全体をなぎ払う（それ以外は CC になる）。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '切り替えは毎回半ストック消費。必殺技と超必殺技が入れ替わる。',
          },
        },
      },
    },
    masa: {
      role: '赤い鎧の金髪パイロット',
      tag: '紫の斧を振るい、重い攻撃では大型ロボに膨れ上がる。超必殺技の SCC は、つかんで大型ロボの打撃を叩き込み、壁へ投げる。',
      sections: {
        'Movement & basics': {
          'Axe swing': {
            name: '斧振り',
            desc: '斧を振る。すぐに <kbd>G</kbd> か <kbd>H</kbd> をもう一度押すと 2 回目を振り、続けて <kbd>G</kbd> で 3 回目、<kbd>H</kbd> で跳びかかって叩き割る。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '地面を跳ねる手榴弾か、斧の足払い。',
          },
          'Air attack': { name: '空中攻撃', desc: '斧の一振りか、銃撃。' },
          'Hit Up': {
            name: '打ち上げ',
            desc: '斧の斬り上げ。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで大型ロボの打撃を叩き込む。' },
        },
        Specials: {
          SHORYU: {
            name: '昇龍',
            desc: '上昇アッパー。<span class="motion">→↓↘</span><kbd>G</kbd> でさらに 2 回追撃できる。空中でも出せる。',
          },
          '3Fire': {
            name: '3 ファイア',
            desc: 'ミサイルを撃つ蹴り。→ と <kbd>H</kbd> で 2 発目、3 発目を撃つ。',
          },
          '3HIT': {
            name: '3 ヒット',
            desc: '斧の突進攻撃。<span class="motion">↓←</span><kbd>G</kbd> でさらに 2 回追撃できる。2 ストック消費で SCC か超乱舞にキャンセルできる。',
          },
          'BANDO BOX': {
            name: 'バンドボックス',
            desc: 'バズーカの弾が山なりに飛んで炸裂する。<span class="motion">↓←</span><kbd>H</kbd> でさらに 2 発撃てる。',
          },
        },
        'Supers & system': {
          'RAMBU SUP': {
            name: '超乱舞',
            desc: '突進から、ほかのキャラクターの影が次々に打撃を叩き込む。',
          },
          SCC: {
            name: 'SCC',
            desc: 'つかんで大型ロボの打撃を叩き込み、壁へ投げる。',
          },
          MESATSU: {
            name: '滅殺',
            desc: '3 ストック消費。突進してつかみ、閃光の乱打を浴びせる。',
          },
          'Counter Attack': {
            name: 'カウンターアタック',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    times: {
      role: '2 つの影を連れた金髪パイロット',
      tag: 'MASA と同じような赤い鎧の金髪パイロットで、紫の斧を振るう。自分の分身 2 体と共に突進する。打ち上げ、投げ、二段ジャンプ、空中ダッシュ、カウンターアタックはない。',
      sections: {
        'Movement & basics': {
          'Dashing axe swing': {
            name: '突進斧振り',
            desc: '3 回攻撃する。<kbd>J</kbd> か必殺技でキャンセルできる。',
          },
          Grenade: { name: 'グレネード', desc: '投げると地面を跳ねていく。' },
          'Heavy axe swing': {
            name: '強斧振り',
            desc: '立ちでもしゃがみでも出せ、画面を揺らす。必殺技でキャンセルできる。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> か <kbd>J</kbd> で斧を振り、<kbd>H</kbd> で斜め下に 2 発撃つ。',
          },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続ける。↑ でハイジャンプ。打ち上げ、投げ、二段ジャンプ、空中ダッシュはない。',
          },
        },
        Specials: {
          SHORYU: { name: '昇龍', desc: '前方へ上昇する三日月斬り。' },
          FIRE: {
            name: 'ファイア',
            desc: 'ピンクの三日月の刃が画面を飛んでいく。',
          },
          'DASH P': {
            name: 'ダッシュ P',
            desc: '自分の分身 2 体と共に突進して斬る。超必殺技でキャンセルできる。',
          },
        },
        'Supers & system': {
          Rambu: {
            name: '乱舞',
            desc: '鎧をはじけ飛ばして突進し、ほかのキャラクターの影による乱打につなぐ。',
          },
          SB: { name: 'SB', desc: '手榴弾 15 発をばらまくように投げる。' },
          MESATSU: {
            name: '滅殺',
            desc: '3 ストック消費。カットインの後、突進してつかみ、乱打を浴びせる。',
          },
        },
      },
    },
    fivetimes: {
      role: '3-TIMES の指揮官型',
      tag: '3-TIMES と同じマスの奥にいる指揮官（EX で切り替え）。体力 400、5 ストック（メニューの Vs. CPU ではラウンド開始時に 4 本たまっている）、削り 30%。足が速くなり、地上の G、H、J は、ヒットしてもガードされても必殺技か超必殺技でキャンセルできる。',
      sections: {
        'Movement & basics': {
          'Dashing axe swing': {
            name: '突進斧振り',
            desc: '斧を 5 回振り、1 発につき 15 ダメージ。ヒットかガードで <kbd>J</kbd>、必殺技、超必殺技にキャンセルできる。',
          },
          Grenade: {
            name: 'グレネード',
            desc: '地面を跳ねる手榴弾を 5 個連続で投げる。1 個につき 15 ダメージ。硬直が終わる前にヒットかガードで必殺技か超必殺技にキャンセルできる。',
          },
          'Heavy axe swing': {
            name: '強斧振り',
            desc: '立ちでもしゃがみでも画面を揺らす 5 ヒットの斬撃。ヒットかガードで必殺技か超必殺技にキャンセルできる。',
          },
          'SKY CLEAVER': {
            name: '天割り斬り',
            desc: '斧を振り上げて相手を打ち上げ、35 ダメージ。ヒット時に ↑ で追いかけ、空中で <kbd>G</kbd> を押すとさらに 5 ヒット。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> か <kbd>J</kbd> で斧を振って 5 ヒット。<kbd>H</kbd> で斜め下に 2 発撃ち、順に 2 ヒット、3 ヒット。',
          },
          Run: {
            name: '走り',
            desc: '歩きと走りは 3-TIMES より 30% 速い。→ を押している間は走り続け、↑ でハイジャンプ。投げ、二段ジャンプ、空中ダッシュはない。',
          },
          'THE WAKE': {
            name: '残像',
            desc: '動かない赤い分身をその場に残す（走りとバックステップは合わせて 1 秒に 1 体まで）。赤の航跡、昇り彗星、ワンからフォーの各段でも 1 体残り、五倍速の間はほかの攻撃やダッシュでも残る。「集結」と「ファイブ！」は分身を呼び戻すだけで、新たな分身は残さない。ストック不足で超必殺技が出せないとき（NO SUPER）も同じ。最大 4 体で各 4 秒。攻撃は当たらず、呼ぶまで何もしない。4 体そろうと ×5 が点灯する。',
          },
        },
        Specials: {
          'RED WAKE': {
            name: '赤の航跡',
            desc: '突進しながら斧で 5 ヒット。出した場所に分身を残す。ヒット時のみ超必殺技にキャンセルできる。斧を振り始める瞬間まで無敵。合計 50 ダメージ。ガードされると 15 削り、隙が大きくなる。',
          },
          'COMET RISE': {
            name: '昇り彗星',
            desc: '地上で分身を残し、上昇する三日月を 5 発放つ。1 発につき 20 ダメージで、最後の 1 発で打ち上げる。出始めは無敵。1 発目を放った後は超必殺技にキャンセルできる。',
          },
          FIRE: {
            name: 'ファイア',
            desc: 'ピンクの三日月を 5 発連射する。1 発につき 20 ダメージ。弾速は 3-TIMES より 15% 速い。',
          },
          'CATCH UP': {
            name: '集結',
            desc: '分身が本体に向かって直進し、計 5 ヒットを分担する。外れた分身の分は当たらない。4 体なら最後に当たった分身がダウンを奪う。本体から離れる方向でガード。分身 1 体につき計 50 ダメージ。',
          },
          'ONE · TWO · THREE · FOUR · FIVE!': {
            name: 'ワン・ツー・スリー・フォー・ファイブ！',
            desc: 'ヒットかガードのたびに <kbd>H</kbd> で次の段へ。振り下ろし、回転斬り、下段なぎ払い、飛び越し斬り、分身での打ち上げ。各段 5 ヒットで計 25 ヒット。途中で止めると分身が残る。',
          },
        },
        'Supers & system': {
          'FIVE TIMES FASTER': {
            name: '五倍速',
            desc: '5 秒間、歩きと走りの速さが 1.5 倍になり、バイザーと装飾が輝き、赤い尾を引く。攻撃、ダッシュ、必殺技、超必殺技を出した場所に分身を残す。ただし「集結」「ファイブ！」「五重再生」とストック不足の超必殺技（NO SUPER）は除く。この 5 秒間だけ、「集結」の硬直は「ファイブ！」と同じ長さになる。',
          },
          'FIVEFOLD REBIRTH': {
            name: '五重再生',
            desc: '待機中の分身をすべて吸収する。発動演出のあと、入力から 0.9 秒で 5 回目まで回復する。1 回につき HP が 6、分身 1 体ごとにさらに 1 回復する（合計 30～50）。最初の 0.3 秒は無敵。その後は攻撃を受けると回復が止まる。',
          },
          'PIN 5': {
            name: '五連起爆',
            desc: '残った分身を手榴弾に変え、足りない分を本体の周りに置く。必ず 5 発が一斉に広範囲で爆発し、1 発につき 120 ダメージ。同じ相手に当たるのは 1 回の発動につき最大 2 発までで、合計 240 まで。本体と逆の方向に入れてガード。',
          },
          SB: {
            name: 'SB',
            desc: '手榴弾を 15 発ずつ 5 回、計 75 発ばらまく。中距離以上で狙うと当てやすい。',
          },
          'FIVE-POINT COMET': {
            name: '五芒彗星',
            desc: '3 ストック消費。ガード不能の突進でつかむ。つかむと出ていた分身は消え、相手を囲む星の各頂点に新たな 4 体が現れ、本体と順に相手を駆け抜け、最後の三日月でダウンさせる。合計約 200 ダメージ。最後の衝撃波は本体の左右に画面幅の半分ずつ広がり、つかんだ相手以外の敵にそれぞれ 5 回ヒット。1 ヒットにつき 48 ダメージ（合計 240）。',
          },
        },
      },
    },
    zenka: {
      role: '赤いコートを着た銀髪の女性',
      tag: 'ナイフで戦い、ロボ（青いドリルロボ、赤いロボ、自分の紫の装甲）を呼び出す。EN300 のつかみは相手の服をはぎ取り、260 ダメージを与える。',
      sections: {
        'Movement & basics': {
          'Knife slash': {
            name: 'ナイフ斬り',
            desc: '<kbd>G</kbd> は突進斬り、<kbd>H</kbd> は踏み込み斬り。ヒット後、<kbd>G</kbd> で青いロボの剣の突き、<kbd>H</kbd> で赤いロボのドリル連打が出て、さらに <kbd>G</kbd> で青いロボの振り下ろし、<kbd>H</kbd> で赤いロボの剣の一振りにつながる。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '<kbd>G</kbd> は青いロボの下段突き、<kbd>H</kbd> は赤いロボの地面を転がるドリル。',
          },
          'Air attack': { name: '空中攻撃', desc: 'ロボの一振り。' },
          'Double jump / air dash': {
            name: '二段ジャンプ / 空中ダッシュ',
            desc: '二段ジャンプと空中ダッシュができる。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '赤いロボの斬り上げ。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: '青いロボの剣で相手を串刺しにする。<span class="motion">↓↘→</span><kbd>H</kbd> で赤いロボの跳び回転攻撃につながる。',
          },
        },
        Specials: {
          'Dragon P': {
            name: 'ドラゴン P',
            desc: '赤いロボの斬り上げ。空中でも出せる。',
          },
          'FIRE BALL': {
            name: 'ファイアボール',
            desc: '紫の装甲の斬撃が画面を横切る。2 ストック消費で乱舞か大車輪にキャンセルできる。',
          },
          'the new move': { name: '新技', desc: '突進から巨大な剣で突く。' },
        },
        'Supers & system': {
          Ranbu: {
            name: '乱舞',
            desc: 'つかんで 2 体のロボが打撃を加え、最後に自分で斬りつける。',
          },
          DAISHARIN: {
            name: '大車輪',
            desc: '巨大な剣を投げ、回転させながら飛ばして手元に戻す。',
          },
          En300: {
            name: 'EN300',
            desc: '3 ストック消費。警告表示の後、跳び上がって巨大な剣と共に落下する。そのつかみは相手の服をはぎ取って 260 ダメージを与え、放り投げる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    zmega: {
      role: '黒いベストを着た口ひげの喧嘩屋',
      tag: 'キー 1 つで Shin Z に変身し、体力と引き換えにパワーを得る。二段ジャンプと空中ダッシュができるが、打ち上げとカウンターアタックはない。',
      sections: {
        'Movement & basics': {
          'Palm / spin kick': {
            name: '掌底 / 回し蹴り',
            desc: '2 回ヒットする踏み込み掌底と、踏み込み回し蹴り。立ちでもしゃがみでも出せる。',
          },
          'Air attack': { name: '空中攻撃', desc: 'パンチと蹴り。' },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプと空中ダッシュができる。打ち上げとカウンターアタックはない。',
          },
          Chuck: {
            name: '投げ',
            desc: 'つかんで袋叩きにし、最後の一撃で吹き飛ばす。',
          },
        },
        Specials: {
          SAMA: {
            name: 'サマー',
            desc: '上昇するサマーソルトキック。空中でも出せる。',
          },
          'Fire BALL': {
            name: 'ファイアボール',
            desc: '2 回跳ねてから地面を転がる火球。',
          },
          GIGA: {
            name: 'ギガ',
            desc: '光る掌を前に出して突進し、相手を画面端まで運ぶ。',
          },
          REFLACT: {
            name: 'リフレクト',
            desc: '丸い盾で突き押す。このキャラクターでは飛び道具を反射しない。',
          },
        },
        'Supers & system': {
          GAISA: {
            name: 'ガイザー',
            desc: '3 段階の溜め技。倒れ込む前に <kbd>G</kbd> を押すと、到達した段階の波動を放つ。',
          },
          SGIGA: { name: 'S ギガ', desc: 'より大型のギガ。' },
          'AKUMA SP': {
            name: '悪魔 SP',
            desc: '3 ストック消費。突進してつかみ、閃光の嵐で 250 ダメージを与える。Shin Z はストックが足りなくても出せる。',
          },
          'TYPE CHANGE': {
            name: 'タイプチェンジ',
            desc: 'Shin Z に変身し、体力をパワーに換える。0.1 秒ごとに体力を 1 失い、その間にパワーが 15 増える。技は Shin 版になる。もう一度入力すると元に戻り、次に変身するまでパワーは 0 のままになる。',
          },
        },
      },
    },
    alpha: {
      role: '鎖を巻いた白い服の少年',
      tag: '4 つの鎧（白虎、緑の騎士、蛇をまとう赤、翼のある青）で戦う。NC がヒットすると、2 ストック消費でスネークファイア、乱舞、SCC にキャンセルできる。',
      sections: {
        'Movement & basics': {
          'Chained punch / kick': {
            name: '連続パンチ / キック',
            desc: 'つながるパンチとキック。ヒット後、<kbd>G</kbd> で虎のパンチ、<kbd>H</kbd> で赤い鎧の蹴りが出て、さらに <kbd>G</kbd> で青い鎧の翼の斬撃、<kbd>H</kbd> で騎士の盾につながる。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '↓ を入れながら <kbd>G</kbd> は虎のなぎ払い、<kbd>H</kbd> は騎士の盾。<span class="motion">↘</span><kbd>G</kbd> は騎士の突き上げ。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> は青い鎧の斬撃、<kbd>H</kbd> は赤い鎧の蹴り、<span class="motion">↘</span><kbd>H</kbd> は赤い鎧の急降下蹴り。',
          },
          'Double jump / air dash': {
            name: '二段ジャンプ / 空中ダッシュ',
            desc: '二段ジャンプと空中ダッシュができる。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '赤い鎧の蛇で打ち上げる。ヒット後に ↑ で空中へ追撃する。',
          },
          Chuck: { name: '投げ', desc: '青い鎧がつかみ、ビームを浴びせる。' },
        },
        Specials: {
          CC: { name: 'CC', desc: '騎士が踏み込んでつかみ、投げる。' },
          Munt: {
            name: 'ムント',
            desc: 'かなり前方の地面から岩の柱を突き上げる。',
          },
          NC: {
            name: 'NC',
            desc: '虎の連続打撃。<span class="motion">↓←</span><kbd>G</kbd> でさらに 2 回追撃できる。NC がヒットすると、2 ストック消費でスネークファイア、乱舞、SCC にキャンセルできる。',
          },
        },
        'Supers & system': {
          'SNAKE FIRE': {
            name: 'スネークファイア',
            desc: '大蛇が襲いかかる。',
          },
          'RYUON HASANKEN': {
            name: '龍王破山剣',
            desc: '3 ストック消費。青い鎧が炎の龍に続いて飛翔する。',
          },
          Rambu: { name: '乱舞', desc: '虎が跳びかかり、長い乱打に入る。' },
          'NEW EN3': { name: '新 EN3', desc: '3 ストック消費。火柱を立てる。' },
          SCC: { name: 'SCC', desc: '騎士がつかんで打ち上げ、叩きつける。' },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    shinz: {
      role: '黒いベストを着た口ひげの喧嘩屋',
      tag: '常に Shin Z の姿の Z-MEGA。通常技がヒットすれば H、必殺技、超必殺技につながり、サマー、ファイアボール、リフレクト、ガイザーはヒット時に超必殺技でキャンセルできる。二段ジャンプと空中ダッシュができる。',
      sections: {
        'Movement & basics': {
          'Palm / spin kick': {
            name: '掌底 / 回し蹴り',
            desc: '2 回ヒットする踏み込み掌底と、踏み込み回し蹴り。立ちでもしゃがみでも出せる。ヒット時は <kbd>H</kbd>、必殺技、超必殺技につながる。',
          },
          'Air attack': { name: '空中攻撃', desc: 'パンチと蹴り。' },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプと空中ダッシュができる。打ち上げとカウンターアタックはない。',
          },
          Chuck: {
            name: '投げ',
            desc: 'つかんで袋叩きにし、最後の一撃で吹き飛ばす。',
          },
        },
        Specials: {
          SAMA: {
            name: 'サマー',
            desc: '上昇するサマーソルトキック。空中でも出せ、空中では <span class="motion">→↓↘</span><kbd>H</kbd> でもう一度蹴る。ヒット時は超必殺技でキャンセルできる。',
          },
          'Fire BALL': {
            name: 'ファイアボール',
            desc: 'まっすぐ飛ぶ高速の火球。ヒット時は超必殺技でキャンセルできる。',
          },
          GIGA: {
            name: 'ギガ',
            desc: '光る掌を前に出して突進し、相手を画面端まで運ぶ。',
          },
          REFLACT: {
            name: 'リフレクト',
            desc: '丸い盾で突き押し、飛び道具に当たると盾を投げ返す。ヒット時は超必殺技でキャンセルできる。',
          },
          GAISA: {
            name: 'ガイザー',
            desc: '青い波動を放つ。ヒット時は超必殺技でキャンセルできる。',
          },
        },
        'Supers & system': {
          'KAISA SUPER': {
            name: 'カイザースーパー',
            desc: '自分の顔をした巨大な亡霊の頭が、画面を突っ切る。',
          },
          SGIGA: { name: 'S ギガ', desc: 'より大型のギガ。' },
          'AKUMA SP': {
            name: '悪魔 SP',
            desc: '3 ストック消費。突進してつかみ、閃光の嵐で 250 ダメージを与える。',
          },
        },
      },
    },
    zaku: {
      role: '体力 200 のずんぐりした緑の兵士',
      tag: '体力がわずか 200 の兵士。紫の斧を振り、手榴弾を投げる。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
      sections: {
        'Movement & basics': {
          'Axe swing': {
            name: '斧振り',
            desc: '紫の斧を振る。立ちでもしゃがみでも出せる。ヒット時はダッシュ P か超必殺技でキャンセルできる。',
          },
          Grenade: {
            name: 'グレネード',
            desc: '投げると跳ねるたびに低くなり、落ちた場所で爆発する。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> で斧を振り、<kbd>H</kbd> で銃を撃つ。',
          },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
          },
        },
        Specials: {
          'DASH P': {
            name: 'ダッシュ P',
            desc: '斧を振りながら突進する。ヒット時は超必殺技でキャンセルできる。',
          },
        },
        'Supers & system': {
          'Super P': {
            name: 'スーパー P',
            desc: '突進しながら斧を 4 回振り、5 回目は強い一撃。',
          },
          'Super K': { name: 'スーパー K', desc: '手榴弾を 5 発投げる。' },
        },
      },
    },
    pachelo: {
      role: '体力 200 の黄色いパックマンロボ',
      tag: '体力がわずか 200 のパックマンロボで、走る代わりに転がる。ローリングの突進はヒットやガードで跳ね返り、ヒット時の G と H は必殺技か超必殺技でキャンセルできる。',
      sections: {
        'Movement & basics': {
          'Spiked fist / kick': {
            name: 'トゲ拳 / キック',
            desc: '立ちかしゃがみで、トゲ付きの拳で殴るか、蹴る。どちらもヒット時は必殺技か超必殺技でキャンセルできる。',
          },
          'Air attack': { name: '空中攻撃', desc: 'どちらも踏みつけ。' },
          'Shift roll': {
            name: 'Shift ローリング',
            desc: '→ を押している間は転がり続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
          },
        },
        Specials: {
          Roll: {
            name: 'ローリング',
            desc: '転がって突進する。空中でも出せる。ヒットやガードで跳ね返る。',
          },
          Electric: {
            name: 'エレクトリック',
            desc: '火花を散らす電撃の球。0.2 秒以内の間隔で <kbd>G</kbd> を連打している限り、放電が続く。',
          },
        },
        'Supers & system': {
          'Super roll': {
            name: 'スーパーローリング',
            desc: '発動時に入力していた方向へ転がる（地上では下は指定できない）。',
          },
        },
      },
    },
    golf: {
      role: '体力 300 のずんぐりした青の兵士',
      tag: '体力 300 の兵士。光る剣で斬り、ムチを振るう。ヒット時の G は H、必殺技、超必殺技でキャンセルできる。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
      sections: {
        'Movement & basics': {
          'Sword slash': {
            name: '剣斬り',
            desc: '光る剣で 2 回斬る。立ちでもしゃがみでも出せる。ヒット時は <kbd>H</kbd>、必殺技、超必殺技でキャンセルできる。',
          },
          Whip: {
            name: 'ムチ',
            desc: 'ムチを打ち出す。ヒット時は必殺技か超必殺技でキャンセルできる。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> で斬り、<kbd>H</kbd> で指鉄砲を撃つ。空中の <kbd>G</kbd> はヒット時に <kbd>H</kbd> でキャンセルできる。',
          },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
          },
        },
        Specials: {
          'Sp P': {
            name: 'スペシャル P',
            desc: '突進斬りを 4 回繰り出す。ヒット時は超必殺技でキャンセルできる。',
          },
          'Sp K': {
            name: 'スペシャル K',
            desc: '下段と高い位置へのムチ打ち。ヒット時は超必殺技でキャンセルできる。',
          },
        },
        'Supers & system': {
          'Super P': {
            name: 'スーパー P',
            desc: 'ムチを 6 回振るい、最後に長い突きを放つ。',
          },
        },
      },
    },
    asura: {
      role: '体力がわずか 300 のフードの喧嘩屋',
      tag: '体力がわずか 300 のフードの喧嘩屋。パンチもキックも 3 連続で出る。竜巻は上昇しながら前へ流れる。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
      sections: {
        'Movement & basics': {
          'Triple jab / triple kick': {
            name: '3 連ジャブ / 3 連キック',
            desc: '<kbd>G</kbd> で 3 回ジャブ、<kbd>H</kbd> で 3 回蹴る。ヒット時、<kbd>G</kbd> は <kbd>H</kbd>、必殺技、超必殺技で、<kbd>H</kbd> は必殺技か超必殺技でキャンセルできる。',
          },
          Crouch: {
            name: 'しゃがみ攻撃',
            desc: '跳びアッパーと、前へ踏み込む跳び蹴り。ヒット時はどちらも必殺技か超必殺技（空中版）でキャンセルできる。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: 'パンチと蹴り。ヒット時はどちらも必殺技か超必殺技（空中版）でキャンセルできる。',
          },
          Run: {
            name: '走り',
            desc: '→ を押している間は走り続け、↑ でハイジャンプする。Shift と ← で後ろに跳ぶ。二段ジャンプ、空中ダッシュ、打ち上げ、投げはない。',
          },
        },
        Specials: {
          Tatumaki: {
            name: '竜巻',
            desc: '上昇しながら前へ流れる回転蹴り。空中でも出せる。ヒット時は超必殺技でキャンセルできる。',
          },
        },
        'Supers & system': {
          'Shinku TATU': {
            name: '真空竜巻',
            desc: '相手を自分の周りに巻き込みながら上昇する蹴りの旋風。空中でも出せる。',
          },
        },
      },
    },
    ttro: {
      role: '体力 820 の巨大な灰色のトトロ',
      tag: '体力 820 の巨大なトトロで、歩くたびに画面が揺れる。傘を使って二段ジャンプと空中ダッシュができるが、打ち上げとカウンターアタックはない。',
      sections: {
        'Movement & basics': {
          'Arm swipe / claw': {
            name: '腕なぎ払い / 爪',
            desc: '腕の大振りと爪のなぎ払い。立ちでもしゃがみでも出せる。ヒット時はどちらも必殺技（CC は遠距離からのみ）かスーパーファイアでキャンセルできる。',
          },
          'Belly bounce': {
            name: 'おなかバウンド',
            desc: '↓ を入れながら <kbd>G</kbd>: 前へ跳ねるおなかのバウンド。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: '<kbd>G</kbd> で胸の高さをなぎ払い、<kbd>H</kbd> で急降下して噛みつく。ヒット時はどちらも二段ジャンプか空中ダッシュでキャンセルできる。',
          },
          Hop: {
            name: 'ホップ',
            desc: 'Shift で前に跳び、Shift と ← で後ろに跳ぶ。傘を使って二段ジャンプと空中ダッシュができる。打ち上げとカウンターアタックはない。',
          },
          Chuck: { name: '投げ', desc: 'つかんで投げる。' },
        },
        Specials: {
          'DASH P': {
            name: 'ダッシュ P',
            desc: '突進しながら腕でなぎ払う。ヒット時はダッシュ K でキャンセルできる。',
          },
          Fire: {
            name: 'ファイア',
            desc: '口の中の少女が燃える球を撃つ。かなり前方を攻撃する。',
          },
          'DASH K': { name: 'ダッシュ K', desc: '突進して爪で引っかく。' },
          CC: { name: 'CC', desc: '近距離でつかみ、跳び上がって叩きつける。' },
        },
        'Supers & system': {
          SCC: {
            name: 'SCC',
            desc: '近距離でつかみ、2 回の跳び叩きつけと、さらに高く跳んでの叩きつけで 200 ダメージ。',
          },
          'SUPER FIRE': {
            name: 'スーパーファイア',
            desc: '燃える球を 5 発放つ。',
          },
          EN300: {
            name: 'EN300',
            desc: '3 ストック消費。電話をかけると、黄色い車がステージを突っ切って突進する。',
          },
        },
      },
    },
    astroman: {
      role: '体力 780 の大柄な少年ロボ',
      tag: '体力 780 の筋肉質な少年ロボで、歩くたびに画面が揺れる。Shift は浮いたまま進み続けるロケットダッシュ。打ち上げとカウンターアタックはない。',
      sections: {
        'Movement & basics': {
          'Jab / stepping kicks': {
            name: 'ジャブ / 踏み込みキック',
            desc: 'ジャブと、踏み込み蹴り 2 発。ヒット時はどちらも必殺技（C 投げを除く）か超必殺技（S CC を除く）でキャンセルできる。',
          },
          'Rushing punch / leaping kick': {
            name: '突進パンチ / 跳び蹴り',
            desc: '↓ を入れながら <kbd>G</kbd> は突進パンチ、<kbd>H</kbd> は跳び蹴り。',
          },
          'Air attack': {
            name: '空中攻撃',
            desc: 'どちらも前方を攻撃する。二段ジャンプ、空中ダッシュ、ダッシュの後は別の性能になる。ヒット時はどちらも二段ジャンプ、空中ダッシュ、ジャンプアタックでキャンセルできる。',
          },
          'Rocket dash': {
            name: 'ロケットダッシュ',
            desc: '→ を押している間、浮いたまま進み続けるロケットダッシュ。Shift と ← で後ろにダッシュする。二段ジャンプと空中ダッシュができる。打ち上げとカウンターアタックはない。',
          },
          Chuck: {
            name: '投げ',
            desc: 'つかんでロケットで跳び上がり、叩きつける。',
          },
        },
        Specials: {
          'Jump att': {
            name: 'ジャンプアタック',
            desc: 'ロケットで跳び、着地と同時に爆発を起こす。空中でも出せる。',
          },
          Punch: { name: 'パンチ', desc: 'ロケットパンチ。' },
          'ASS GUN': { name: 'お尻ガン', desc: 'お尻の銃から弾を 5 発撃つ。' },
          'C Chuck': {
            name: 'C 投げ',
            desc: '近距離でつかんでキスを浴びせ、体力を 60 回復する。',
          },
        },
        'Supers & system': {
          'S CC': {
            name: 'S CC',
            desc: '3 ストック消費。近距離でつかみ、膝蹴り、爆発、キスで 300 ダメージを与え、体力を 50 回復する。',
          },
          'SUPER P': { name: 'スーパー P', desc: '巨大な黒いロケットパンチ。' },
          'ASS GUN SUPER': {
            name: '超お尻ガン',
            desc: 'お尻から放つビーム。少し前方から 20 回ヒットする。',
          },
        },
      },
    },
    yinan: {
      role: '体力 450 の狼少女',
      tag: '鎧、メカ、着ぐるみを借りて戦う狼少女で、半ストックでノーマルタイプと EX タイプを切り替える。体力 150 未満では、捕食で跳んでいる相手を捕まえ、体力を回復する。',
      sections: {
        'Movement & basics': {
          'Punch / kick chain': {
            name: 'パンチ / キックチェーン',
            desc: 'パンチとキック。どちらもヒット時に <kbd>G</kbd> か <kbd>H</kbd> で 2 段目、3 段目へとつながる。通常技はヒット時に必殺技か超必殺技でキャンセルできる。',
          },
          Crouch: { name: 'しゃがみ攻撃', desc: 'どちらも下段を攻撃する。' },
          'Air attack': {
            name: '空中攻撃',
            desc: 'どちらも攻撃する。二段ジャンプや空中ダッシュの後は別の性能になる。',
          },
          'Double jump / air dash': {
            name: '二段ジャンプ / 空中ダッシュ',
            desc: '二段ジャンプと空中ダッシュができる。',
          },
          Run: {
            name: '走り',
            desc: '→ を押している間は走る。↑ でジャンプに、→ と <kbd>H</kbd> でサベージに移行する。Shift と ← で後ろにダッシュする。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '打ち上げ技。↑ でジャンプして追撃する。',
          },
          Chuck: { name: '投げ', desc: '—' },
        },
        Specials: {
          Driver: {
            name: 'ドライバー',
            desc: '打撃の後、← か → と <kbd>G</kbd> か <kbd>H</kbd> で、鎧をまとった 4 種類の攻撃に派生する（EX: 突進パンチ）。ヒット時は 2 ストック消費で超必殺技の SC 版にキャンセルできる。',
          },
          Assault: {
            name: 'アサルト',
            desc: '長い突進（EX: 高速の拳の連打。<kbd>G</kbd> を追加すると伸びる）。',
          },
          DogeAttack: {
            name: 'ドッジアタック',
            desc: '後ろに避けて、<kbd>G</kbd>、<kbd>H</kbd>、<kbd>J</kbd>、<kbd>K</kbd>（上昇するドラゴン）に派生する。空中では急降下にもなる（EX: ボン太くんの着ぐるみでの当て身。空中では P90 の連射）。',
          },
          ECS: {
            name: 'ECS',
            desc: '姿を消して相手をすり抜けるダッシュ（EX: 閃光弾）。',
          },
        },
        'Supers & system': {
          SS: {
            name: 'SS',
            desc: '狙撃の構え。<kbd>G</kbd> で最大 4 回撃ち、<kbd>H</kbd> で銃を下ろす（EX: クレイモア地雷の罠）。',
          },
          'EN Driver': {
            name: 'EN ドライバー',
            desc: '近くの相手を攻撃し、飛び道具にも反撃する盾（EX: バッターのスイング）。',
          },
          Eat: {
            name: '捕食',
            desc: '体力 150 未満でのみ使用可能。跳び上がってジャンプ中の相手を捕まえ、体力を回復する。',
          },
          'EN Chuck': {
            name: 'EN 投げ',
            desc: 'ヴェノムの人形がつかむ（EX: リンが突撃する）。',
          },
          R300: {
            name: 'R300',
            desc: '体力 150 未満でのみ使用可能。3 ストック消費。砲弾を撃って仲間を呼ぶ。',
          },
          EN3: {
            name: 'EN3',
            desc: '3 ストック消費。アーバレストがヴェノムに立ち向かう（EX: 無式）。',
          },
          'EX Mode': {
            name: 'EX モード',
            desc: '半ストックでタイプを切り替え、すべての必殺技と超必殺技が変わる。',
          },
        },
      },
    },
    aya: {
      role: '体力 500 のウサ耳少女',
      tag: '体力 500 のウサ耳少女で、技を出すときはほかのキャラクターに扮する。SHO は紫の柱を立て、ヒット時は 2 ストック消費でスラッシュとロケットの SC 版にキャンセルできる。',
      sections: {
        'Movement & basics': {
          'Punch / kick chain': {
            name: 'パンチ / キックチェーン',
            desc: 'パンチとキック。どちらもヒット時に <kbd>G</kbd> か <kbd>H</kbd> で 2 段目、3 段目へとつながる。通常技はヒット時に必殺技か超必殺技でキャンセルできる。',
          },
          Crouch: { name: 'しゃがみ攻撃', desc: 'どちらも下段を攻撃する。' },
          'Air attack': {
            name: '空中攻撃',
            desc: 'どちらも攻撃する。二段ジャンプや空中ダッシュの後は別の性能になる。',
          },
          'Double jump / air dash': {
            name: '二段ジャンプ / 空中ダッシュ',
            desc: '二段ジャンプと空中ダッシュができる。',
          },
          Dash: {
            name: 'ダッシュ',
            desc: 'Shift で前にダッシュし、Shift と ← で後ろに跳ぶ。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '打ち上げ技。↑ でジャンプして追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで電撃を浴びせる。' },
        },
        Specials: {
          FB: {
            name: 'FB',
            desc: '黒魔道士の火球。空中ではエアクラッシュ（急降下）になる。',
          },
          DH: {
            name: 'DH',
            desc: 'マントをまとった突進。空中ではエアキック（急降下蹴り）になる。',
          },
          SHO: {
            name: 'SHO',
            desc: '剣を振って紫の柱を立てる。ヒット時は 2 ストック消費でスラッシュとロケットの SC 版にキャンセルできる。',
          },
          'TE P / TE K': {
            name: 'TE P / TE K',
            desc: '姿を消して長距離を駆け、相手の横で止まって跳び斬りにつなぐ（<kbd>E</kbd> か <span class="motion">↓←</span><kbd>H</kbd>: TE K）。',
          },
        },
        'Supers & system': {
          Slash: { name: 'スラッシュ', desc: '盾から三日月の刃を放つ。' },
          Rocket: {
            name: 'ロケット',
            desc: '急降下蹴りで相手を押さえ込み、四方八方から打ちのめす。空中でも出せる。',
          },
          EN3: {
            name: 'EN3',
            desc: '3 ストック消費。剣のなぎ払いから聖なる爆発につなぐ。',
          },
        },
      },
    },
    shuwa: {
      role: '体力 480 の新キャラクター',
      tag: 'ウルトラスラッシュを追って間合いを詰め、ウルトラキャッチでガードを崩そう。通常投げで胸のタイマーを延ばすか、赤く光る間に強力な光線を撃とう。STORY と B.R. では TOPPA と組む。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '歩き / しゃがみ',
            desc: '1 人プレイでは矢印キーでも移動できる。2 人の VS では、矢印キーは 2P の方向キーになる。<kbd>S</kbd> か ↓ を押し続けるとしゃがむ。',
          },
          Guard: {
            name: 'ガード',
            desc: 'ジャンプ攻撃はしゃがみガードを崩す。',
          },
          'Jump / Double Jump': {
            name: 'ジャンプ / 二段ジャンプ',
            desc: '空中で方向キーをすべて離してから、もう一度ジャンプを押す。左右で軌道を操作できる。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: '同じ方向を一度離してから素早く 2 回入力する。後ろ入れしながら <kbd>⇧</kbd> でバックステップ。',
          },
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'ランタンジャブ、ウルトラチョップ、フライングラムの順。フライングラムは相手へ飛びかかってダウンを奪う。立ちパンチがヒットするかガードされたら、もう一度押すと次が出る（最大 3 段）。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: 'ブーツキック、ニーリフト、ドロップキックの順。ドロップキックは相手へ飛びかかって吹き飛ばす。立ちキックがヒットするかガードされたら、もう一度押すと次が出る（最大 3 段）。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: '上方向への蹴り。ヒットストップの終わり際にジャンプを押すと、空中へ追撃する。',
          },
        },
        Specials: {
          'Three-minute clock': {
            name: '3 分タイマー',
            desc: '最初の必殺技か超必殺技でタイマーが動き出す。名前の下のランプが約 4 秒ごとに 1 個ずつ消える。最後の 4 秒は赤く点滅し、ビームの威力が上がる。すべて消えても必殺技と超必殺技は使えるが、ダメージは通常の約 80% になる。通常攻撃、打ち上げ、通常投げの威力は変わらない。体力 30% 以下ではランプが赤いままになる。',
          },
          'ULTRA SLASH': {
            name: 'ウルトラスラッシュ',
            desc: '胸の高さをゆっくり進むノコ刃の光輪。触れたものに小さな 5 ヒットを刻み、1 ヒットずつガードが必要。画面の約 3 分の 2 を進むと消える。後ろから歩いて攻め込むか、光輪越しにスペシウムを撃つ。かわすにはジャンプで飛び越える。同時に出せる光輪は 1 つ。',
          },
          SPECIUM: {
            name: 'スペシウム',
            desc: '腕を交差させて撃つエネルギー弾。赤い「分」の間は威力が約 30% 上がる。',
          },
          'FLASH BEAM': {
            name: 'フラッシュビーム',
            desc: '地上で放つ 3 ヒットのビーム。スペシウムより出が遅いが、画面端まで届き、ストック消費はない。合計ダメージは通常 60、赤点滅中は 78、消灯中は 48。',
          },
          RECHARGE: {
            name: 'リチャージ',
            desc: 'ランプを点け直し、満タンでタイマーが止まった状態に戻す。使い切る前に使うとタイマーがリセットされ、赤い「分」を捨てることになる。リチャージ中は無防備。',
          },
          SHUWATCH: {
            name: 'シュワッチ',
            desc: '前上方へ上昇するパンチ。空中でも出せる。',
          },
          'ULTRA CATCH': {
            name: 'ウルトラキャッチ',
            desc: '踏み込んで地上の相手をガードごとつかみ、頭上に持ち上げて地面に叩きつける。ダメージは 40（消灯時は 32）。通常投げより遠くまで届く。ジャンプでかわすと反撃のチャンス。',
          },
          Chuck: {
            name: '投げ',
            desc: 'ガードを無視してつかんで投げる。決まるとタイマーが 1「分」戻る。',
          },
        },
        'Supers & system': {
          'SPECIUM RAY': {
            name: 'スペシウム光線',
            desc: 'アリーナを貫くビーム。空中でも出せる。赤い「分」の間、または体力 30% 以下では強化版になる。',
          },
          'GIANT STEP': {
            name: 'ジャイアントステップ',
            desc: '画面外へ跳び上がると、巨大な足が前方を踏みつけ、相手を叩き伏せる。',
          },
          'THREE MINUTES': {
            name: '3 分間',
            desc: 'ランプのタイマー 1 回分の間、巨大化する。歩き、G でチョップ、H で踏みつけができるが、ジャンプ、ガード、必殺技は使えない。攻撃を受けてものけぞらないが、超必殺技を受けると元の大きさに戻る。3 ストックすべてが必要。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    toppa: {
      role: '体力 440 の新キャラクター',
      tag: 'レンチでチェーンを始め、穴を掘ってモグラ走りに備えるか、スクリューインで相手を床に埋め込む。最後の突破で響く TOPPA の掛け声に注目。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '歩き / しゃがみ',
            desc: '1 人プレイでは矢印キーでも移動できる。2 人の VS では、矢印キーは 2P の方向キーになる。<kbd>S</kbd> か ↓ を押し続けるとしゃがむ。',
          },
          Guard: {
            name: 'ガード',
            desc: 'ジャンプ攻撃はしゃがみガードを崩す。',
          },
          'Jump / Double Jump': {
            name: 'ジャンプ / 二段ジャンプ',
            desc: '空中で方向キーをすべて離してから、もう一度ジャンプを押す。左右で軌道を操作できる。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: '同じ方向を一度離してから素早く 2 回入力する。後ろ入れしながら <kbd>⇧</kbd> でバックステップ。',
          },
          'Punch chain': {
            name: 'パンチチェーン',
            desc: 'レンチタップ、レンチバックハンド、ハンドドリルジャブの順。ハンドドリルジャブは素早いドリル 3 ヒットで、チェーンを締める。レンチタップがヒットするかガードされたらもう一度押し、次はレンチバックハンドが振られた瞬間にもう一度押す（当たっても外れてもよい）。代わりに <kbd>H</kbd> を押すと、キックチェーンの次の段に移る。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: 'すね蹴り、つま先踏み、トップスピンの順。トップスピンは 2 ヒットの回転攻撃でダウンを奪う。すね蹴りがヒットするかガードされたらもう一度押し、次はつま先踏みが出た瞬間にもう一度押す（当たっても外れてもよい）。',
          },
          'Crouch punch / kick': {
            name: 'しゃがみパンチ / キック',
            desc: 'アンクルドリルは重い下段攻撃。スライディングタックルは地面を滑って前進し、ダウンを奪う。',
          },
          'Air punch / kick': {
            name: '空中パンチ / キック',
            desc: 'レンチ振り下ろしは、前方へレンチを振り下ろす。ブーツバウンスは上から踏みつけ、ヒットすると跳ね上がるので、着地前にもう一度攻撃できる。空中ダッシュや二段ジャンプの後は、どちらも性能が変わる。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: 'ハードハット。頭から突き上がる打ち上げ技。ヒットストップの終わり際にジャンプを押すと、空中へ追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: 'スクリューイン: ガードを無視してつかみ、相手をぐるぐる回して床にねじ込む。',
          },
        },
        Specials: {
          BORE: {
            name: '穴掘り',
            desc: 'その場の床に穴を掘る。約 0.5 秒かかり、掘っている間は攻撃を受ける。穴はファイア・イン・ザ・ホールの発動、ヘブン・ピアサー命中、またはラウンド終了まで残る。',
          },
          'MOLE RUN': {
            name: 'モグラ走り',
            desc: '潜って相手に一番近い穴から飛び出し、出た先で一撃を加える。ヒットするたびに <kbd>H</kbd> を押すと、もう一方の穴から飛び出し、次は最初の穴に戻って、打ち上げる最後の一撃を出す。出口には 0.25 秒前に土煙が立つ。穴が 1 つの場合は 2 回目の入力が床を叩くだけになり、穴がない場合は 1 回目がそうなる。',
          },
          'DRILL TOSS': {
            name: 'ドリル投げ',
            desc: '回転するドリルを正面に投げる。画面の反対端近くまで届く単発技で、威力は 18、ガード時は 3。すでに相手に刺さっているビットはそのままブラストで起爆できる。',
          },
          'DRILL · PACK · BLAST': {
            name: 'ドリル・パック・ブラスト',
            desc: 'ドリルは回転するビットを相手に刺し、パックはそれを奥まで叩き込み、ブラストはどこからでも起爆する。威力は 18、パック済みなら 32 で打ち上げる。ヒットするたびにもう一度押す。ビットが刺さっていれば、↓→ <kbd>G</kbd> はすぐにブラストになる。ドリルをガードされるとビットは刺さらない。',
          },
          'DIG · DIG · TOPPA!': {
            name: 'ディグ・ディグ・突破！',
            desc: '低いドリルの突き、ヘルメットの頭突き、そして突破！の順。突破！は相手の足元の床をくり抜き、新しい穴の上に埋め込む。2 回のディグはどちらも前進し（突破！は前進しない）、どの段もガードされうる。突破！をガードされると何も埋め込めず、ドリルが床に刺さったまま隙をさらす。',
          },
          Holes: {
            name: '穴',
            desc: '穴掘りと、ヒットした突破！は、床に穴を残す。穴は最大 2 つ（3 つ目を掘ると一番古い穴がふさがる）。ファイア・イン・ザ・ホールを使うか、ヘブン・ピアサーを決めるか、ラウンドが終わるとふさがる。相手が何をしてもふさがらない。モグラ走りはこの穴から飛び出す。',
          },
          'Stuck bit': {
            name: '刺さったビット',
            desc: 'ドリルで刺したビットは、相手がどこへ行っても 3 秒間刺さったまま付いていき、先にブラストで起爆しなければ、何も起こさず抜け落ちる。同時に刺せるのは 1 本。',
          },
          Planted: {
            name: '埋まり状態',
            desc: '埋め込まれた相手は 1 秒間腰まで沈み、操作もガードもできず、床の上で押して動かすこともできない。最初の 1 発は確実に当たり、その一撃で解放される。3 秒以内に 2 回は埋め込めず、空中の相手も埋め込めない。',
          },
        },
        'Supers & system': {
          'GIGA DRILL': {
            name: 'ギガドリル',
            desc: '持っているストックをすべて消費する（最低 1）。ドリルを掲げ、前方で回転させながら突進し、数ティックごとにヒットした後、最後の一撃で打ち上げる。ドリルはストック数に応じて大きくなる。1 なら自分の身長ほど、2 ならその 2 倍で相手を壁まで運び、3 なら画面の高さいっぱいのギガドリルブレイクになる。',
          },
          'FIRE IN THE HOLE': {
            name: 'ファイア・イン・ザ・ホール',
            desc: '一番近い穴にダイナマイトを落とし、爆発を待たずに、入力の 0.7 秒後には動けるようになる。入力の 1 秒後、開いているすべての穴から火柱が上がり（90 ダメージ、打ち上げ）、穴はふさがる。導火線は、何をしていても燃え続ける。穴がなければ、代わりにダイナマイトを前方へ放り投げる。',
          },
          'SPIRAL ON': {
            name: 'スパイラルオン',
            desc: '8 秒間、赤いゴーグルと緑のオーラをまとう。ブラストはパックなしでも打ち上げ、突破！は 1.6 秒間埋め込み、モグラ走りは 5 回飛び出し、穴掘りは半分の時間で済む。体力 30% 以下ではストックを消費せず、ラウンド終了まで続く。',
          },
          'HEAVEN PIERCER': {
            name: 'ヘブン・ピアサー',
            desc: '近距離でガード中の相手もつかむ投げ技。穴がなければ 180 ダメージ。穴があれば相手に一番近い穴から飛び出す。砂ぼこりが上がったらジャンプするか、穴から離れよう！ 投げが決まるとすべての穴がふさがり、穴が 1 つなら 200、2 つなら 230 ダメージ。空振りすると 0.8 秒間動けない。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
      },
    },
    delta: {
      role: '体力 550 の新キャラクター',
      tag: '体力 550、5 ストックの新ボス。槍使いで、ヘルメットと鎧は攻撃かガードの間だけ現れる。ランスウォールを盾に歩み寄り、自分への始動技を覚えて見切る。体力が 30% まで減ると、鎧が割れてブラスターに変わる。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '歩き / しゃがみ',
            desc: '1 人プレイでは矢印キーでも移動できる。2 人の VS では、矢印キーは 2P の方向キーになる。<kbd>S</kbd> か ↓ を押し続けるとしゃがむ。',
          },
          Guard: {
            name: 'ガード',
            desc: 'ジャンプ攻撃はしゃがみガードを崩す。ガードすると鎧が現れる。通常攻撃はガードされると削りダメージがない。槍の必殺技、ボルテッカ、フラッシュバック、ペイバック、ブラスターボルテッカは、ガードされてもダメージの 40% を削りとして与える。エコーの削りは、繰り返す技に準じる。',
          },
          'Jump / Double Jump': {
            name: 'ジャンプ / 二段ジャンプ',
            desc: '空中で方向キーをすべて離してから、もう一度ジャンプを押す。左右で軌道を操作できる。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: '同じ方向を一度離してから素早く 2 回入力する。後ろ入れしながら <kbd>⇧</kbd> でバックステップ。空中では空中ダッシュになる。',
          },
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '槍全体で突くスラスト、逆穂先、そしてオーバーヘッドスラムの順。オーバーヘッドスラムはチェーンを締めてダウンを奪い、しゃがみガードでは防げない。スラストがヒットするかガードされたらもう一度押し、次は逆穂先が出た瞬間にもう一度押す。代わりに <kbd>H</kbd> を押すと、キックチェーンの次の段に移る。最初の 2 段はそれぞれ出始めの 0.1 秒が無敵。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '下段斬り、2 本に分けた槍での上段斬り、そしてチェーンを締めるスモールジョインの順。斬りは速いがリーチが短い。下段斬りがヒットするかガードされたらもう一度押し、次は上段斬りがヒットするかガードされた瞬間にもう一度押す。',
          },
          'Crouch punch / kick': {
            name: 'しゃがみパンチ / キック',
            desc: '石突きは重い下段攻撃。ロースイープはダウンを奪う。',
          },
          'Air punch / kick': {
            name: '空中パンチ / キック',
            desc: '下突きは槍を真下へ突き下ろす。シザーは槍の両半分が見えるが、当たるのは前の刃だけ。空中ダッシュや二段ジャンプの後は、どちらも性能が変わる。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: 'ヴォールト。地面に突き立てた槍を支点に跳び上がる打ち上げ技。ヒットストップの終わり際にジャンプを押すと、空中へ追撃する。',
          },
          Chuck: {
            name: '投げ',
            desc: 'てこ投げ: ガードを無視してつかみ、てこの要領で頭越しに投げて背後に落とす。',
          },
        },
        Specials: {
          'LUNGE · SPLIT · JOIN': {
            name: 'ランジ・スプリット・ジョイン',
            desc: '踏み込みながら突き、2 本に分けた槍で十字に斬り、最後に槍を合体させた突きでダウンを奪う。ヒットかガードのたびにもう一度押す。空振りするとチェーンは途切れる。ジョインをガードされると槍が突き刺さり、0.6 秒の隙をさらす。3 段すべてがガードを削る。',
          },
          REAP: {
            name: 'リープ',
            desc: '後ろを押したままHを押すと、滑り込みながら分割した槍で足を払う。立ちガードではダウンする。しゃがみガードなら削りダメージで済む。ガード後は間合いが離れ、ジャブは届かない。',
          },
          ROUND: {
            name: 'ラウンド',
            desc: '下を2回押し、2回目の下を押したままGを押すと、その場で槍を回し、両側の相手をダウンさせる。ガードされると0.5秒の隙ができる。',
          },
          'PASS · BACK · ROUND': {
            name: 'パス・バック・ラウンド',
            desc: '踏み込みながら下段を突き、続くバックで相手をすり抜けて背後へ突く。それまでの向きのガードでは防げない。ラウンドは回転して両側を攻撃し、ダウンを奪う。ヒットかガードのたびにもう一度押す。空振りするとチェーンは途切れる。ラウンドをガードされると、0.5 秒の隙をさらす。',
          },
          'CRASH INTRUDE': {
            name: 'クラッシュイントルード',
            desc: '画面外へ跳び上がる。各突進の 0.5 秒前に緑の予告線が出る。順に、立ちの高さで画面を横切る突進（しゃがむと当たらない）、地面を走る突進（ジャンプで当たらない）、相手がいた場所への急降下（ダウンを奪う）。次の突進は H を押すたびに出る。画面外では攻撃を受けず、着地後は 0.33 秒の隙がある。',
          },
          FLASHBACK: {
            name: 'フラッシュバック',
            desc: 'ストック消費なし。習得した欠片が 1 つ以上必要。0.4 秒の構えの後、欠片の数だけ相手に向き直って斬り抜ける。最大 3 回で、1 回につき 50 ダメージ、ガード時は 20。技の終了時に欠片をすべて焼却する。',
          },
          'CROSS GUARD': {
            name: 'クロスガード',
            desc: '双槍を交差させ、0.24 秒以内に打撃を受けたときだけ即座に突き返す。45 ダメージを与えてダウンを奪う。ストックも記憶の欠片も不要。投げと飛び道具は防げない。空振りすると 0.28 秒の隙ができる。',
          },
          'LANCE WALL': {
            name: 'ランスウォール',
            desc: '体の前で槍を回転させる。0.1 秒で完成する。回している間は半分の速さで前進できるが、下ろすまではジャンプ、攻撃、後退ができない。正面からのガード可能な打撃や飛び道具は、上段も下段も防ぎ、のけぞりもしない。投げは防げず、背後からの攻撃も通り、そこで防御が解ける。フルリコール中とブラスター中は使えない。',
          },
        },
        'Supers & system': {
          'SKY BREAK': {
            name: 'スカイブレイク',
            desc: '最後の → と同時か直後に H を押すと、1 ストックを消費して槍を構える。0.6 秒以内に打撃を受けたときだけ、約 5 秒間無敵の反撃が発動する。突き、打ち上げ、空中 3 連斬り、結晶による 2 連撃から急降下し、ダウンを奪う。投げと飛び道具は防げない。空振りすると 0.32 秒の隙ができる。',
          },
          VOLTEKKA: {
            name: 'ボルテッカ',
            desc: '即座に画面の端までビームを放つ。最終段でダウンを奪う。立ち・しゃがみのどちらでもガードでき、削りは 1 ヒットにつき 4。発射中とビームが消えてから 0.15 秒間は無敵。',
          },
          'FULL RECALL': {
            name: 'フルリコール',
            desc: '体力が 30% より多いときに使える。5 秒間、地上で自由に動ける間はリーチの長い打撃にも反撃し、飛び道具を斬る。投げは受ける。ガード、ランスウォール、フラッシュバック、ほかの超必殺技は使えない。打撃への反撃は 1 回につき 45 ダメージ。最後のペイバックは基本 150 で、反撃のたびに 50 ずつ増え、最大 400 になる。再入力で早めに出せる。時間切れで相手がダウン中なら起き上がりを待つ。鎧が割れると中断する。',
          },
          'BLASTER VOLTEKKA': {
            name: 'ブラスターボルテッカ',
            desc: 'ブラスター専用で、それ以外ではコマンドを入力しても何も起こらない。1.2 秒かけて上昇した後、全方向にビームを放つ。当たらないのは、真下の足元にいる相手だけ。ガードした場合は 1 ヒットあたり 4 ダメージ。上昇中と発射中は攻撃を受けず、着地後は 0.8 秒の隙がある。',
          },
          ECHO: {
            name: 'エコー',
            desc: '鎧が、直前の技を出し始めた位置から、70% のダメージで繰り返す。対象は槍のチェーンか分割した槍のチェーン、ランジ、パス、ラウンド、クラッシュイントルードで、その技の最中（クラッシュイントルードは着地以降のみで、画面外では不可）か、終了後 1.0 秒以内に入力する。繰り返す技がないかストックがない場合は、何も起こらず、消費もしない。残像は同時に 1 体まで。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
        'Memory, the burn & BLASTER': {
          Shards: {
            name: '記憶の欠片',
            desc: '始動技をまともに食らうと、その技は「見た」状態になり、2 度目で学習する。覚えた技は 3 つの欠片に保持され、新しい技は、最も長く出会っていない技と入れ替わる。',
          },
          'The catch': {
            name: '見切り',
            desc: '自由に動ける間に、槍の間合い内から学習済みの打撃を受けると、ダメージを受けずに相手を硬直させ、リポストを叩き込む（45 ダメージ、ガード不能のダウン）。学習した飛び道具やビームは斬り払い、より遠くからの打撃は受け流す。',
          },
          'The burn': {
            name: '焼却',
            desc: 'フラッシュバックとすべての超必殺技は、欠片をすべて焼却する。フラッシュバックとフルリコールでは技の終了時に、それ以外の超必殺技では発動時に焼却する。欠片は 1 秒間ひび割れて表示され、その後は記憶が空になる。',
          },
          BLASTER: {
            name: 'ブラスター',
            desc: '体力が初めて 30% 以下になった一撃で鎧が割れる（1 ラウンドに 1 回）。衝撃波が、近くの地上にいてガードしていない相手を気絶させ（ジャンプでかわせる）、ストックは 3 まで満たされる。その後はラウンド終了まで、緑色になって排気口が光る。一切ガードできなくなる代わりに、歩きが速くなり、欠片は 5 つになって最初に食らった時点で学習し、ブラスターボルテッカが使える。',
          },
        },
      },
    },
    saiba: {
      role: '体力 520 の新キャラクター',
      tag: '体力520、5ストックの女剣士。必殺技と超必殺技の間は6枚の翼が現れる。攻める前に矢印で風向きを確認しよう。地上の斬撃はガードされても体力を削る。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '歩き / しゃがみ',
            desc: '1 人プレイでは矢印キーでも移動できる。2 人の VS では、矢印キーは 2P の方向キーになる。<kbd>S</kbd> か ↓ を押し続けるとしゃがむ。',
          },
          Guard: {
            name: 'ガード',
            desc: 'ジャンプ攻撃はしゃがみガードを崩す。',
          },
          'Jump / Double Jump': {
            name: 'ジャンプ / 二段ジャンプ',
            desc: '空中で方向キーをすべて離してから、もう一度ジャンプを押す。左右で軌道を操作できる。',
          },
          'Dash / Backdash': {
            name: 'ダッシュ / バックステップ',
            desc: '同じ方向を一度離してから素早く 2 回入力する。後ろ入れしながら <kbd>⇧</kbd> でバックステップ。空中では空中ダッシュになる。',
          },
          'Punch chain': {
            name: 'パンチチェーン',
            desc: '剣の連撃。斬り、返し斬り、そしてチェーンを締めてダウンを奪う突きの順。斬りがヒットするかガードされたらもう一度押し、次は返し斬りが出た瞬間にもう一度押す（空振りでもよい）。代わりに <kbd>H</kbd> を押すと、キックチェーンの次の段に移る。初段で踏み込み、最初の 2 段は出始めが無敵。全 3 段で合計 114 ダメージ。突きをガードされると隙ができる。',
          },
          'Kick chain': {
            name: 'キックチェーン',
            desc: '膝蹴り、かかと蹴り、そしてチェーンを締める回し蹴りの順。膝蹴りがヒットするかガードされたらもう一度押し、次はかかと蹴りが出た瞬間にもう一度押す（空振りでもよい）。代わりに <kbd>G</kbd> を押すと、剣のチェーンの次の段に移る。',
          },
          'Crouch punch / kick': {
            name: 'しゃがみパンチ / キック',
            desc: '下段斬りはリーチの長い下段の斬り。足払いはダウンを奪う。',
          },
          'Air punch / kick': {
            name: '空中パンチ / キック',
            desc: '下斬りは剣を振り下ろす。かかと落としはかかとを振り下ろす。空中ダッシュや二段ジャンプの後は、どちらも性能が変わる。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '打ち上げ <em>+ 追撃</em>',
            desc: 'アップドラフト。斬り上げて打ち上げる。ヒットストップの終わり際にジャンプを押すと、空中へ追撃する。出始めの 0.2 秒は無敵。',
          },
          Chuck: {
            name: '投げ',
            desc: 'ゴー・イン・ピース: ガードを無視してつかむ。片手で相手を頭上に持ち上げて手を開くと、どちら側からつかんでも、相手は風下へ投げ飛ばされる。',
          },
        },
        Specials: {
          'BE STILL': {
            name: 'BE STILL',
            desc: '風を0.6秒止めてから風向きを逆にする。途中で攻撃を受けると失敗する。',
          },
          'CUT · CUT · GONE': {
            name: 'CUT · CUT · GONE',
            desc: '2回斬ってから風下の画面端まで突き抜ける。ガードされると端で0.5秒の隙ができる。',
          },
          'KURO · SHIRO · BOTH': {
            name: 'KURO · SHIRO · BOTH',
            desc: '風下へ猫を放つ。黒猫は下段、白猫は中段。どちらかが当たれば最後の入力で2匹が0.7秒間しがみつく。',
          },
          ADVENT: {
            name: 'ADVENT',
            desc: '風下へ飛び去るときに翼で12ダメージ。反対の画面端から剣を下に向けて急降下し、26ダメージを与える。光の柱が着地点の目印。',
          },
          OVERSHADOW: {
            name: 'OVERSHADOW',
            desc: '0.4秒以内に打撃を受けると相手の背後に飛び越えて斬り倒す。投げと飛び道具には無防備。',
          },
        },
        'Supers & system': {
          CYFLASH: {
            name: 'CYFLASH',
            desc: '風下を光の輪で薙ぎ払い、ガード時は 42 ダメージ。風上へのリーチは70 px。出がかりは無防備。',
          },
          'AKASHIC BUSTER': {
            name: 'AKASHIC BUSTER',
            desc: '円を斬り、風下へ火の鳥を放ち、そこへ飛び込む。追加入力で次の段へ進み、何もしなくても1.5秒ごとに進む。',
          },
          'FEAR NOT': {
            name: 'FEAR NOT',
            desc: '0.6秒後、風下300 px、風上150 px以内の地上の相手を1.2秒気絶させる。ガード不能。ジャンプで回避できる。',
          },
          'COSMO NOVA': {
            name: 'COSMO NOVA',
            desc: '無敵で上昇し、風下へ光球を放つ。260ダメージ、ガード時も90削る。着地後に0.8秒の隙がある。',
          },
          SANCTUS: {
            name: 'SANCTUS',
            desc: '画面内の風上か風下100 px以内にいる地上の相手を引き寄せる。光の柱3本と投げで250ダメージ。ジャンプで回避できる。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: 'ガード中に 1 ストックを消費して出す。',
          },
        },
        'The wind': {
          'Her wind': {
            name: '彼女の風',
            desc: '練習、Vs. CPU、Vs. 2P では、彼女がいるラウンドは毎回、彼女の背後から相手に向かって吹く風で始まる（両方が彼女なら 1P の背後から）。立ち位置が入れ替わっても向きは変わらない。歩きとダッシュは追い風で速く、向かい風で遅くなり、空中のキャラクターは風下へ流され、飛び道具の速さも同じように変わる。練習では、メニューで選んだ風が優先される。',
          },
          'Two forms': {
            name: '2つの姿',
            desc: 'ふだんは街の服で戦う。必殺技と超必殺技の間は6枚の翼が現れ、技が終わるか攻撃を受けると消える。攻撃が当たるのは体だけで、翼には当たらない。',
          },
          'The gale': {
            name: '強風',
            desc: '攻撃を受けて体力が最大値の30%（通常は156）以下になると、ラウンド終了まで強風が吹く。BE STILL は0.2秒で発動し、猫はステージの端まで届く。',
          },
        },
      },
    },
    dora: {
      role: '体力 600 の青いネコ型ロボット',
      tag: '筋肉質な青いネコ型ロボット。G はパンチ、H はキック、J は投げ、K は打ち上げ。超必殺技はコマンド入力で出し、ストックは 1 つにつきパワー 90。',
      sections: {
        'Movement & basics': {
          'Punch / kick': {
            name: 'パンチ / キック',
            desc: 'G でパンチ、H でキック。↓ を入れると下段になり、空中でも出せる。空中ダッシュや二段ジャンプの後は、空中攻撃が変わる。',
          },
          'Dash-in punch / kick': {
            name: '踏み込みパンチ / キック',
            desc: '→ を入れながら <kbd>G</kbd> か <kbd>H</kbd> で、踏み込んでパンチかキックを出す。',
          },
          'Hit Up': {
            name: '打ち上げ',
            desc: '打ち上げ技。↑ でジャンプして追撃する。',
          },
          Chuck: { name: '投げ', desc: 'つかんで袋叩きにする。' },
          'Dash / Hop back': {
            name: 'ダッシュ / 後ろ跳び',
            desc: 'Shift か → の 2 回入力で前にダッシュ。Shift と ← か、←← で後ろに跳ぶ。空中では空中ダッシュになる。',
          },
        },
        Specials: {
          'Air Cannon': {
            name: '機猫神空砲',
            desc: '腕の大砲から衝撃波を撃つ。かなり前方から出るため、近くの相手には当たらない。',
          },
          'Sky Rise': {
            name: '機猫神天翔',
            desc: '上昇する飛びパンチ。空中でも出せる。',
          },
          Charge: { name: '機猫神突進', desc: '飛んで突進する。' },
          'Twin Hammer': {
            name: '機猫神双槌',
            desc: '突進パンチからアッパーにつなぐ。発動中は守られるが、ヒット後の追撃中は無防備。',
          },
          'Anywhere Door <em>forward</em>': {
            name: '機猫神瞬移 <em>前方</em>',
            desc: 'どこでもドアで前方へワープする。ショートカットキーはなく、コマンド入力のみ。',
          },
          'Anywhere Door <em>back</em>': {
            name: '機猫神瞬移 <em>後方</em>',
            desc: 'どこでもドアで後方へワープする。ショートカットキーはなく、コマンド入力のみ。',
          },
        },
        'Supers & system': {
          Cannon: {
            name: '魔神空大砲',
            desc: '画面を横切る衝撃波。発動中は無敵。',
          },
          Gadgets: {
            name: '秘神具騒嵐',
            desc: '緑の甲羅とひみつ道具で相手を打ちのめす。発動中は無敵。',
          },
          Fists: {
            name: '鬼神双乱槌',
            desc: 'パンチの乱打から、突進アッパーにつなぐ。出ているパンチは正面の打撃と相殺するが、本体は無防備のまま。',
          },
          Pierce: {
            name: '覇神極突貫',
            desc: '飛びながらの多段ヒット突進。打撃と投げを受け付けないのは、技の最初の 1 秒だけ。',
          },
          Hug: {
            name: '激神超抱擁',
            desc: '3 ストック消費。相手を抱えたまま、どこでもドアをくぐる。',
          },
          FK之意思: {
            name: 'FK之意思',
            desc: '跳び上がって閃光の弾幕を浴びせる。3 ストックが必要で、発動の閃光が始まった時点で消費するため、予備動作を潰されても何も失わない。',
          },
          EN: {
            name: 'EN',
            desc: 'ゲージを溜める。ストックは 1 つにつきパワー 90 で、最大 5 ストック。満タンになると挑発し、相手にパワー 20 を与える。プレイヤーはどのモードでも使えない。B.R. のルートではどの DoraEmon も使えず、溜めるのはそれ以外の場面の CPU の DoraEmon だけ。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: '立ちかしゃがみのガード中に K を押すと、1 ストックを消費して反撃する。',
          },
        },
      },
    },
    rario: {
      role: '体力 450 の裸足の配管工',
      tag: '体力 450 の配管工で、リュウの構えで戦う。昇龍が ? ブロックを叩き出し、コインかキノコが出る。KO されると真上に跳び、床をすり抜けて落ちる。',
      sections: {
        'Movement & basics': {
          'Punch / kick': {
            name: 'パンチ / キック',
            desc: 'パンチは <kbd>H</kbd> のキックか必殺技につながる。パンチもキックも空中で出せる。二段ジャンプはない。',
          },
          Dash: {
            name: 'ダッシュ',
            desc: 'Shift で前にダッシュし、Shift と ← で後ろに跳ぶ。',
          },
        },
        Specials: {
          Hado: {
            name: '波動',
            desc: '地面を跳ねて進む闇の火球。同時に 1 発まで。',
          },
          Shoryu: {
            name: '昇龍',
            desc: '上昇アッパーで ? ブロックを叩き出す。出るのはコイン（自分の体力とパワーが増える）か、地面を跳ねていくキノコ。キノコは相手に触れると相手の体力を変化させる。普通のキノコは 31 回復、毒キノコは 29 ダメージ、1UP は 50 回復して 1 ストックを与える。',
          },
          Tatumaki: { name: '竜巻', desc: '跳び上がる回転蹴り。' },
        },
        'Supers & system': {
          Shinku: {
            name: '真空',
            desc: '跳び上がり、地面を走る赤い甲羅を投げつける。',
          },
          'Shin Shoryu': {
            name: '真・昇龍',
            desc: '2 ストック消費。つかんで相手の頭を連続で踏みつけ、最後は旗のポールで締める。',
          },
          'Knocked out': {
            name: 'KO 時',
            desc: '真上に跳び、床をすり抜けて落ちる。',
          },
        },
      },
    },
    training: {
      role: '体力 500 の RARIO の練習用コピー',
      tag: '体力 500 の RARIO の練習用コピーで、ボタンで練習の操作をする。立ち止まっていると、自分の体力と相手のパワーが回復し、自分のパワーは空になる。超必殺技と空中攻撃はない。',
      sections: {
        'Movement & basics': {
          Dash: {
            name: 'ダッシュ',
            desc: 'Shift で前にダッシュし、Shift と ← で後ろに跳ぶ。空中攻撃と二段ジャンプはない。',
          },
        },
        'Training buttons': {
          Drain: {
            name: '体力を削る',
            desc: '相手がどこにいても、体力を 100 減らす。',
          },
          Refill: { name: '体力回復', desc: '相手の体力を回復する。' },
          'Self KO': { name: '自分を KO', desc: '自分が KO される。' },
          'Standing still': {
            name: '棒立ち',
            desc: '自分の体力と相手のパワーを回復し、自分のパワーを空にする。',
          },
          Uppercut: {
            name: 'アッパー',
            desc: '3 秒のカウントダウンの後に出る。',
          },
          Hado: {
            name: '波動',
            desc: '3 秒のカウントダウンの後、RARIO の跳ねる波動を撃つ。',
          },
        },
      },
    },
  },
};

export default text;
