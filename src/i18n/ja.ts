// 日本語. Concise arcade UI wording; sentences use the plain dictionary form
// ("〜する。"), as the guide mockup does.
//
// Glossary, shared with zh-hant.ts and the guide's moves.ja.ts:
//   Match 対戦 (a played match in prose: 試合; a battle: バトル)
//   Cheats チート · Controls 操作設定 · Move list 技表 · Profile プロフィール
//   Opponent 対戦相手 · practice partner 練習相手 · Stage ステージ
//   Music BGM · Character select キャラクター選択 · fighter キャラクター
//   Pause ポーズ · Resume 再開 · Achievement 実績 · Stock ストック
//   Special 必殺技 · Super 超必殺技 · Hit Up 打ち上げ · Throw 投げ
// Kept in English everywhere (the canvas shows them so): fighter and stage
// names, VS, TEAM VS, STORY, B.R. ZERO / ANOTHER / LONG / CHAOS, GATE LOCK,
// EX, IORI, COUNTER HIT, key caps and pad buttons, "Vs. CPU", "Vs. 2P".
import type { Dictionary } from './en';
import type { WindSetting } from '../game/wind';

const windValues: Record<WindSetting, string> = {
  off: 'なし',
  right: '右',
  left: '左',
  galeRight: '右の強風',
  galeLeft: '左の強風',
};
const windNotes: Record<WindSetting, string> = {
  off: '風はなし（対戦する2人のどちらかが風を呼ぶ場合を除く）。',
  right:
    '右へ吹く。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}、向かい風で ×{intoIt}。',
  left: '左へ吹く。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}、向かい風で ×{intoIt}。',
  galeRight:
    '右の強風。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}。向かい風に放った飛び道具は {stall}\u00a0px 先で失速する。',
  galeLeft:
    '左の強風。歩きとダッシュは ±{walk}%、空中のキャラクターは毎秒 {drift}\u00a0px 流され、飛び道具は追い風で ×{withIt}。向かい風に放った飛び道具は {stall}\u00a0px 先で失速する。',
};

export const ja: Dictionary = {
  app: {
    title: 'SCWU — トレーニング',
    cabinet: 'SCWU トレーニング試合',
    roleDescription: '格闘ゲーム',
    touchControls: 'タッチ操作',
    menuButton: 'メニュー',
    // The touch button that flips a two-form cell on a select screen.
    touchForm: 'フォーム',
    loadingTitle: 'SCWU を読み込み中…',
    loadingStage: '{stage} を読み込み中…',
    errorTitle: 'アリーナに入れなかった。',
    retry: '再試行',
    pause: 'ポーズ',
    resume: '試合を再開',
    achievementUnlocked: '実績解除',
    status: {
      matchHealth: '試合の体力',
      playerHealth: 'プレイヤーの体力',
      opponentHealth: '相手の体力',
      time: '時間: {value}',
      unlimited: '無制限',
      round: 'ラウンド: {state}',
      roundOver: '終了',
      roundLive: '進行中',
      roundIdle: '開始前',
      action: 'アクション: {action}',
      versus: '対戦: 2P',
      cheated: 'このプレイではチートモードが有効。',
      enemiesLeft: '残りの敵: {count}',
    },
    result: {
      draw: '引き分け。',
      player1: '1P の勝ち。',
      player2: '2P の勝ち。',
      timeUp: 'タイムアップ。',
      ko: 'KO。',
      matchOver: '試合終了: {result}',
    },
  },
  arena: {
    unbound: '未割り当て',
    solo: 'トレーニングアリーナ。{keys} ポーズは P。',
    versus: '{solo} 2P の操作は {keys}',
    fivetimes:
      '{left} と {right} で移動、{jump} でジャンプ、{crouch} でしゃがみ、後ろ入れでガード、{dash} または左か右の二度押しでダッシュ、{punch} で突進斧振り、{kick} でグレネード、{throw} で強斧振り、{hitUp} で天割り斬り、ヒット時に {jump} で追撃、{iori} で赤の航跡、{ex} で「集結」（分身を呼び戻す）。必殺技と超必殺技はコマンド入力。',
    keys: '{left} と {right} で移動、{jump} でジャンプ・二段ジャンプ、{crouch} でしゃがみ、後ろ入れでガード、{punch} でパンチ、{kick} でキック、{hitUp} で打ち上げ、ヒット後に {jump} で追撃、{iori} で IORI（続けて押すと各追加技）、{dash} でダッシュ、左右の二度押しで地上・空中ダッシュ、{throw} でつかみ・投げ、{ex} で EX モード切り替え、コマンド入力で必殺技・超必殺技。',
    keysLast:
      '{left} と {right} で移動、{jump} でジャンプ・二段ジャンプ、{crouch} でしゃがみ、後ろ入れでガード、{punch} でパンチ、{kick} でキック、{hitUp} で打ち上げ、ヒット後に {jump} で追撃、{iori} で IORI（続けて押すと各追加技）、{dash} でダッシュ、左右の二度押しで地上・空中ダッシュ、{throw} でつかみ・投げ、{ex} で EX モード切り替え、そしてコマンド入力で必殺技・超必殺技。',
  },
  touchMove: '{direction}へ移動',
  touch: {
    left: '左',
    right: '右',
    jump: 'ジャンプ',
    crouch: 'しゃがみ',
    punch: 'パンチ',
    kick: 'キック',
    throw: '投げ',
    hitUp: '打ち上げ',
    iori: 'IORI',
    ex: 'EX モード',
    dash: 'ダッシュ',
  },
  achievements: {
    'first-win': {
      name: 'ファーストブラッド',
      criterion:
        '練習以外の VS / TEAM VS の試合、または STORY のバトルに勝利する',
    },
    'cpu-win': {
      name: 'CPU スレイヤー',
      criterion: 'チーム戦以外の Vs. CPU の試合に勝利する',
    },
    'team-win': {
      name: 'チームプレイヤー',
      criterion: 'TEAM VS の試合に最後まで勝ち抜く',
    },
    perfect: {
      name: 'パーフェクト',
      criterion: 'ダメージを受けずにラウンドに勝利する',
    },
    'story-easy': {
      name: 'ストーリークリア',
      criterion: 'STORY をイージーでクリアする',
    },
    'story-hard': {
      name: 'いばらの道',
      criterion: 'STORY をハードでクリアする',
    },
    'br-zero': {
      name: 'ゼロアワー',
      criterion: 'B.R. ZERO をクリアする',
    },
    'br-another': {
      name: 'アナザーウェイ',
      criterion: 'B.R. ANOTHER をクリアする',
    },
    'dora-down': {
      name: 'ポケットを空っぽに',
      criterion: '勝利した ANOTHER のバトルで DoraEmon を倒す',
    },
    'br-chaos': {
      name: '最後の一人',
      criterion: 'B.R. CHAOS をクリアする',
    },
    'roster-10': {
      name: '常連',
      criterion: '異なる 10 人のキャラクターで、それぞれ対象ルートをクリアする',
    },
    'all-routes': {
      name: 'コンプリート',
      criterion: '1 人のキャラクターで 5 つのルートをすべてクリアする',
    },
  },
  partners: {
    stand: '棒立ち',
    guard: '上段ガード',
    crouchGuard: 'しゃがみガード',
    airGuard: '空中ガード',
    attack: '攻撃',
    jumpIn: '飛び込み',
    cpu: 'CPU 操作',
  },
  actions: {
    left: '左',
    right: '右',
    jump: '上',
    crouch: '下',
    punch: 'パンチ',
    kick: 'キック',
    throw: '投げ',
    hitUp: '打ち上げ',
    iori: '必殺技',
    ex: 'EX モード',
    dash: 'ダッシュ',
  },
  menu: {
    dialog: 'メニュー',
    title: 'メニュー',
    back: '◂ ゲームに戻る',
    sections: 'メニューの項目',
    tabs: {
      match: '対戦',
      cheats: 'チート',
      controls: '操作設定',
      moves: '技表 ↗',
      profile: 'プロフィール ↗',
    },
    identity: {
      checking: '確認中…',
      failed: 'サインインを確認できない',
      signedOut: '未サインイン',
      achievements: '実績 {count} / {total}',
    },
    legend:
      'Q / E タブ · ↑ ↓ 移動 · ← → 変更 · Enter 決定 · Esc 閉じる · パッド: LB / RB タブ · A 決定 · B 戻る',
    summonLegend:
      'WASD / 矢印 移動 · Tab 敵 / パートナー · G か Enter 召喚 · Esc 閉じる',
  },
  match: {
    heading: '対戦',
    opponent: '対戦相手',
    previousOpponent: '前の対戦相手',
    nextOpponent: '次の対戦相手',
    story: 'STORY モード',
    versus: 'Vs. 2P',
    vsCpu: 'Vs. CPU',
    openSelect: '{seat} {name} — キャラクター選択を開く',
    previousFighter: '前の {seat} キャラクター',
    nextFighter: '次の {seat} キャラクター',
    stage: 'ステージ',
    previousStage: '前のステージ',
    nextStage: '次のステージ',
    music: 'BGM',
    language: '言語 · Language',
    previousLanguage: '前の言語',
    nextLanguage: '次の言語',
    enemyBars: '敵の体力ゲージ',
    maxStock: 'ストック最大',
    lowHealth: '体力低下',
    wind: '風',
    previousWind: '前の風',
    nextWind: '次の風',
    windHelp:
      'この設定は練習専用で、初期状態はなし。対戦する2人のどちらかが風を呼ぶキャラクターなら、Vs. CPU と Vs. 2P、そして設定が「なし」の練習では、ラウンド開始時にそのキャラクターの背後から吹く向きに決まる（2人ともなら 1P の背後から）。STORY には風がない。試合中は HUD の矢印で表示され、風の筋がステージを流れる。',
    windValues,
    windNotes,
    select: 'キャラクター選択',
  },
  cheats: {
    heading: 'チート',
    changed: '{count} 件変更',
    master: 'チートモード',
    reset: 'すべてリセット',
    decrease: '{label} を減らす',
    increase: '{label} を増やす',
    blank: '既定',
    stocks: 'ストック',
    hint: '変更は次の試合またはバトルから反映される。召喚はその場でキャラクターが参戦する（試合中に Ctrl+`）。',
    groups: {
      player: '自分 · 1P',
      lowHp: '低体力',
      partners: 'パートナーと敵',
      br: 'B.R. モード',
    },
    rows: {
      playerHpMultiplier: {
        label: 'HP ×',
        help: '1P の最大体力と開始時の体力に倍率をかける（1〜100）。',
      },
      playerDamageMultiplier: {
        label: 'ダメージ ×',
        help: '1P が敵に与える攻撃ダメージだけに倍率をかける（1〜100）。',
      },
      playerMaxEn: {
        label: '最大 EN',
        help: '1P の EN 上限を 100 単位で設定する（1〜10 ストック）。ゲージにはゲーム本来の数字が表示される。',
      },
      unlimitedEn: {
        label: '無限 EN',
        help: '毎ティック、1P の EN を上限まで回復する。',
      },
      lowHpLine: {
        label: '低体力ライン',
        help: '全キャラクターの低体力状態が始まる、最大 HP に対する割合。',
      },
      playerDamageCutMultiplier: {
        label: 'プレイヤー被ダメージ軽減 ×',
        help: '1P と味方側パートナー（B.R. のパートナーを含む）の、低体力時のダメージ軽減に倍率をかける（0〜5）。×0 で軽減なし。',
      },
      playerDamageCutCap: {
        label: 'プレイヤー被ダメージ軽減上限',
        help: '1P と味方側パートナーの、低体力時のダメージ軽減に上限を設ける（0〜99.9%）。矢印は 1% 刻みで、入力した値は 0.1% 単位に丸められる。最大にしても、ヒット時のダメージは最低 1 HP が残る。',
      },
      enemyDamageCutMultiplier: {
        label: '敵被ダメージ軽減 ×',
        help: '敵の低体力時のダメージ軽減に倍率をかける（0〜5）。×0 で軽減なし。',
      },
      enemyDamageCutCap: {
        label: '敵被ダメージ軽減上限',
        help: '敵の低体力時のダメージ軽減に上限を設ける（0〜99.9%）。矢印は 1% 刻みで、入力した値は 0.1% 単位に丸められる。最大にしても、ヒット時のダメージは最低 1 HP が残る。',
      },
      lowHpSupers: {
        label: 'どの HP でも超必殺技 · 1P のみ',
        help: '原作で低体力でないと出せない超必殺技を、どの HP でも 1P が出せるようにする。',
      },
      partnerHpMultiplier: {
        label: 'パートナー HP ×',
        help: 'STORY・B.R.・召喚したパートナーなど、味方すべての体力に倍率をかける。',
      },
      enemyHpMultiplier: {
        label: '敵 HP ×',
        help: '召喚した敵を含め、敵の CPU すべての体力に倍率をかける。',
      },
      enemyStocksMultiplier: {
        label: '敵 EN ストック ×',
        help: '敵の EN ストック上限に倍率をかける（最大 10 ストック）。',
      },
      brNoPartner: {
        label: 'パートナーなし',
        help: '次のバトルから、B.R. では本来の味方が参戦しなくなる。',
      },
      brHpPerKill: {
        label: '撃破ごとの HP',
        help: 'B.R. で敵を倒したときに 1P へ与えられる体力を置き換える（0〜1000）。空欄ならゲーム本来の値。',
      },
      brEnPerKill: {
        label: '撃破ごとの EN',
        help: 'B.R. で敵を倒したときに 1P へ与えられる EN を置き換える（0〜1000）。空欄ならゲーム本来の値。',
      },
    },
  },
  summon: {
    heading: '召喚',
    section: 'キャラクターを召喚',
    side: '召喚する側',
    enemy: '敵',
    partner: 'パートナー',
    fighters: 'キャラクター',
    pickEnemy: '敵側に加わるキャラクターを選ぶ。',
    pickPartner: '1P と並んで戦うキャラクターを選ぶ。',
    loading: '{name} を読み込み中…',
    joined: '{name} が参戦した。',
  },
  controls: {
    heading: '操作設定',
    player: 'プレイヤー',
    reset: '{player} を初期設定に戻す',
    controller: 'コントローラー',
    none: 'なし',
    pad: 'パッド {slot}',
    notConnected: '未接続',
    standardGamepad: '標準ゲームパッド',
    previousPad: '前のパッド',
    nextPad: '次のパッド',
    padNone:
      '{player} を操作するパッドはない。◀ ▶ でパッド 1、パッド 2、なしを選ぶ。',
    padConnected:
      'パッド {slot} とキーボードのどちらでも {player} を操作できる。',
    padWakeFirst:
      '1 台目のパッドのボタンを押すと有効になる。◀ ▶ でパッド 1、パッド 2、なしを選ぶ。',
    padWakeSecond:
      '2 台目のパッドのボタンを押すと有効になる。◀ ▶ でパッド 1、パッド 2、なしを選ぶ。',
    action: 'アクション',
    keyboard: 'キーボード',
    move: '移動',
    attack: '攻撃',
    padMove: 'D-pad · L stick',
    pressKey: 'キーを押す…',
    pressButton: 'ボタンを押す…',
    notSet: '未設定',
    cellPressKey: '{player} {action} キーボード: キー入力待ち',
    cellKeyNotSet: '{player} {action} キーボード: 未設定',
    cellKey: '{player} {action} キーボード: {key}',
    cellPressButton: '{player} {action} コントローラー: ボタン入力待ち',
    cellButtonNotSet: '{player} {action} コントローラー: 未設定',
    cellButton: '{player} {action} コントローラー: {button}',
    hint: 'キーボードとパッドは同時に同じプレイヤーを操作でき、パッドは同時に 1 人のプレイヤーにしか割り当てられない。パッドでは D-pad と左スティックが常に移動になり、Start でこのメニューを開閉し、View は Esc と同じ働きをする。メニュー内では A で決定、B で閉じる、LB / RB でタブを切り替える。Esc、Enter、Tab、P、R、Backquote、Ctrl+`、Backspace、Delete と、単独の Ctrl / Alt / Meta 修飾キーはシステムキーのままで、割り当てられない。2P が参加するまでは、2P のキーと割り当て済みのパッドでも 1P を操作できる。VS のキャラクター選択では、2P のキーまたは割り当て済みのパッドで 2P の攻撃ボタンを押すと 2P が参加する。この端末に保存される。',
    actionHints: {
      jump: 'ジャンプ · 二段ジャンプ',
      crouch: 'しゃがみ · 下段ガード',
      hitUp: 'ガード中に COUNTER HIT',
      iori: 'IORI とキャラクター固有技',
      dash: '後ろ入れでバックステップ',
    },
    notes: {
      noPad:
        '{player} に割り当てられたパッドがないため、{action} のコントローラー入力待ちを取り消した。',
      padGone:
        'パッド {slot} の接続が切れたため、{player} {action} のコントローラー入力待ちを取り消した。',
      unknownKey: 'そのキーは割り当てられない。',
      cantBind: '{name} は割り当てられない。',
      cantBindAttack: '{name} は攻撃に割り当てられない。',
      systemKey: '{key} はシステムキーなので割り当てられない。',
      keyMoved:
        '「{value}」を {player} {action} から {dest} に移した。{player} {action} のキーは未設定になった。',
      buttonMoved:
        '「{value}」を {player} {action} から {dest} に移した。{player} {action} のボタンは未設定になった。',
      padMoved:
        'パッド {slot} を {to} に割り当てた。{player} のパッドはなくなった。',
      lostKey: '{player} {action} のキーは未設定になった。',
      lostButton: '{player} {action} のボタンは未設定になった。',
      lostPad: '{player} のパッドはなくなった。',
      keyIs: '{player} {action} のキーボードを {key} にした。',
      keyCleared: '{player} {action} のキーボード設定を消した。',
      buttonIs: '{player} {action} のコントローラーを {button} にした。',
      slotIs: '{player} のコントローラーを {slot} にした。',
      resetDone: '{player} を初期設定に戻した。',
      resetLost: '{player} を初期設定に戻した。{lost}',
    },
  },
  page: {
    back: '◂ ゲームに戻る',
  },
  guide: {
    title: 'SCWU — 遊び方',
    fighter: 'キャラクター: {name}',
    fighters: 'キャラクター',
    exMode: 'EX モード',
    // The switch between a two-form cell's pages (HPA-1082).
    form: 'フォーム',
    motionNote:
      'コマンドは相手の方向を前として読み取る。ボタンを押す前に、最後の方向を一瞬入れておくこと。',
    columns: {
      move: '技',
      input: '入力',
      cost: '消費',
      description: '説明',
    },
    stock: '{count} ストック',
    stocks: '{count} ストック',
    damage: 'ダメージ',
    halfStock: '½ ストック',
    halfStockLabel: '半ストック',
    stockOf: '{cap} ストック中 {cost} ストック',
    gauge: 'パワーゲージ: {stocks}',
    footnote: 'SCWU 原作アート · Web 版トレーニングルール',
  },
  profile: {
    title: 'SCWU — プロフィール',
    profile: 'プロフィール',
    achievements: '実績',
    notSignedIn: '未サインイン',
    signedInWithGoogle: 'Google でサインイン中',
    unavailable: 'サインインは利用できない',
    checking: 'サインインを確認中…',
    signOut: 'サインアウト',
    signOutFailed: 'サインアウトに失敗した。もう一度試すこと。',
    gisFailed: 'Google サインインを読み込めなかった。',
    signInFailed: 'サインインに失敗した。もう一度試すこと。',
    refreshFailed: 'サインイン状態を更新できなかった。もう一度試すこと。',
    cheatBanner:
      'チートモードが有効。チートを有効にして始めたプレイでは実績を獲得できない。',
    rows: {
      name: '名前',
      signedInWith: 'サインイン方法',
      playingSince: 'プレイ開始日',
    },
    earned: '{total} 件中 {count} 件獲得',
    unlocked: '{total} 件中 {count} 件解除',
    earnedLabel: '獲得した実績',
    locked: '未解除',
    firstAchievement:
      '試合または STORY のバトルに勝つと、最初の実績を獲得できる。',
    seeAll: 'すべての実績を見る',
    signInPrompt:
      'Google でサインインすると、名前・サインイン方法・プレイを始めた日が表示される。',
    notConfigured:
      'サインインは利用できない — この環境には Google サインインが設定されていない。',
    signInToEarn: 'サインインで獲得',
    signInToStart: 'サインインすると実績を獲得できる。',
    appearWhenConfigured: 'サインインが設定されると、ここに実績が表示される。',
  },
};
