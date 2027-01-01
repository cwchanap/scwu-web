// 繁體中文 (Taiwan wording). Concise arcade UI wording; full-width punctuation
// in sentences, a space between Latin and Han text as in the guide mockup.
//
// Glossary, shared with ja.ts and the guide's moves.zh-hant.ts:
//   Match 對戰 (a played match in prose: 對局; a battle: 戰鬥)
//   Cheats 作弊 · Controls 操作設定 · Move list 招式表 · Profile 個人檔案
//   Opponent 對手 · practice partner 練習對手 · Stage 場景
//   Music 音樂 · Character select 角色選擇 · fighter 角色
//   Pause 暫停 · Resume 繼續 · Achievement 成就 · Stock 格 (Max stock 能量全滿)
//   Special 必殺技 · Super 超必殺技 · Hit Up 挑空 · Throw 投技 · Pad 手把
// Kept in English everywhere (the canvas shows them so): fighter and stage
// names, VS, TEAM VS, STORY, B.R. ZERO / ANOTHER / LONG / CHAOS, GATE LOCK,
// EX, IORI, COUNTER HIT, key caps and pad buttons, "Vs. CPU", "Vs. 2P".
import type { Dictionary } from './en';
import type { WindSetting } from '../game/wind';

const windValues: Record<WindSetting, string> = {
  off: '關閉',
  right: '右',
  left: '左',
  galeRight: '右強風',
  galeLeft: '左強風',
};
const windNotes: Record<WindSetting, string> = {
  off: '沒有風（對戰雙方有自帶風的角色時除外）。',
  right:
    '吹向右邊。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}、逆風 ×{intoIt}。',
  left: '吹向左邊。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}、逆風 ×{intoIt}。',
  galeRight:
    '右強風。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}；逆風發射的飛行道具在 {stall}\u00a0px 後失速。',
  galeLeft:
    '左強風。步行與衝刺 ±{walk}%，空中的角色每秒飄移 {drift}\u00a0px，飛行道具順風 ×{withIt}；逆風發射的飛行道具在 {stall}\u00a0px 後失速。',
};

export const zhHant: Dictionary = {
  app: {
    title: 'SCWU — 訓練',
    cabinet: 'SCWU 訓練對局',
    roleDescription: '格鬥遊戲',
    touchControls: '觸控操作',
    menuButton: '選單',
    // The touch button that flips a two-form cell on a select screen.
    touchForm: '型態',
    loadingTitle: '正在載入 SCWU…',
    loadingStage: '正在載入 {stage}…',
    errorTitle: '無法進入競技場。',
    retry: '重試',
    pause: '暫停',
    resume: '繼續對戰',
    achievementUnlocked: '成就解鎖',
    status: {
      matchHealth: '對局血量',
      playerHealth: '玩家血量',
      opponentHealth: '對手血量',
      time: '時間：{value}',
      unlimited: '無限制',
      round: '回合：{state}',
      roundOver: '已結束',
      roundLive: '進行中',
      roundIdle: '尚未開始',
      action: '動作：{action}',
      versus: '對戰：2P',
      cheated: '本次遊玩已啟用作弊模式。',
      enemiesLeft: '剩餘敵人：{count}',
    },
    result: {
      draw: '平手。',
      player1: '1P 獲勝。',
      player2: '2P 獲勝。',
      timeUp: '時間到。',
      ko: 'KO。',
      matchOver: '對局結束：{result}',
    },
  },
  arena: {
    unbound: '未設定',
    solo: '訓練場。{keys} 按 P 暫停。',
    versus: '{solo} 2P 使用：{keys}',
    fivetimes:
      '{left} 與 {right} 移動，{jump} 跳躍，{crouch} 蹲下，按住後方防禦，按 {dash} 或連按兩下左或右方向鍵即可衝刺，{punch} 衝刺揮斧，{kick} 投擲手榴彈，{throw} 重揮斧，{hitUp} 裂空斧，命中後按 {jump} 跳起追擊，{iori} 赤色航跡，{ex} 集結（召回分身）。輸入指令可使出必殺技與超必殺技。',
    keys: '{left} 與 {right} 移動，{jump} 跳躍或二段跳，{crouch} 蹲下，按住後方防禦，{punch} 出拳，{kick} 出腳，{hitUp} 挑空後按 {jump} 追擊，{iori} 發動 IORI、再按一次接續各追加招式，{dash} 衝刺，左或右連按兩下可在地面或空中衝刺，{throw} 抓取與投擲，{ex} 切換 EX 模式，指令輸入可使出必殺技與超必殺技。',
    keysLast:
      '{left} 與 {right} 移動，{jump} 跳躍或二段跳，{crouch} 蹲下，按住後方防禦，{punch} 出拳，{kick} 出腳，{hitUp} 挑空後按 {jump} 追擊，{iori} 發動 IORI、再按一次接續各追加招式，{dash} 衝刺，左或右連按兩下可在地面或空中衝刺，{throw} 抓取與投擲，{ex} 切換 EX 模式，以及指令輸入可使出必殺技與超必殺技。',
  },
  touchMove: '向{direction}移動',
  touch: {
    left: '左',
    right: '右',
    jump: '跳躍',
    crouch: '蹲下',
    punch: '出拳',
    kick: '出腳',
    throw: '投技',
    hitUp: '挑空',
    iori: 'IORI',
    ex: 'EX 模式',
    dash: '衝刺',
  },
  achievements: {
    'first-win': {
      name: '第一滴血',
      criterion: '贏得一場非練習的 VS / TEAM VS 對戰，或一場 STORY 戰鬥',
    },
    'cpu-win': {
      name: 'CPU 終結者',
      criterion: '贏得一場非團隊的 Vs. CPU 對戰',
    },
    'team-win': {
      name: '團隊合作',
      criterion: '贏得整場 TEAM VS 對戰',
    },
    perfect: {
      name: '完美',
      criterion: '不受任何傷害贏得一個回合',
    },
    'story-easy': {
      name: '劇情通關',
      criterion: '以簡單難度通關 STORY',
    },
    'story-hard': {
      name: '艱難之路',
      criterion: '以困難難度通關 STORY',
    },
    'br-zero': {
      name: '零時',
      criterion: '通關 B.R. ZERO',
    },
    'br-another': {
      name: '另一條路',
      criterion: '通關 B.R. ANOTHER',
    },
    'dora-down': {
      name: '口袋被掏空',
      criterion: '在獲勝的 ANOTHER 戰鬥中擊敗 DoraEmon',
    },
    'br-chaos': {
      name: '最後的倖存者',
      criterion: '通關 B.R. CHAOS',
    },
    'roster-10': {
      name: '常客',
      criterion: '以十位不同的角色各自通關符合條件的路線',
    },
    'all-routes': {
      name: '全制霸',
      criterion: '以同一位角色通關全部五條路線',
    },
  },
  partners: {
    stand: '站立',
    guard: '上段防禦',
    crouchGuard: '蹲防',
    airGuard: '空中防禦',
    attack: '攻擊',
    jumpIn: '跳入',
    cpu: 'CPU 操作',
  },
  actions: {
    left: '左',
    right: '右',
    jump: '上',
    crouch: '下',
    punch: '出拳',
    kick: '出腳',
    throw: '投技',
    hitUp: '挑空',
    iori: '必殺技',
    ex: 'EX 模式',
    dash: '衝刺',
  },
  menu: {
    dialog: '選單',
    title: '選單',
    back: '◂ 返回遊戲',
    sections: '選單分頁',
    tabs: {
      match: '對戰',
      cheats: '作弊',
      controls: '操作設定',
      moves: '招式表 ↗',
      profile: '個人檔案 ↗',
    },
    identity: {
      checking: '確認中…',
      failed: '無法確認登入狀態',
      signedOut: '尚未登入',
      achievements: '成就 {count} / {total}',
    },
    legend:
      'Q / E 分頁 · ↑ ↓ 移動 · ← → 調整 · Enter 確定 · Esc 關閉 · 手把：LB / RB 分頁 · A 確定 · B 返回',
    summonLegend:
      'WASD / 方向鍵 移動 · Tab 敵人 / 夥伴 · G 或 Enter 召喚 · Esc 關閉',
  },
  match: {
    heading: '對戰',
    opponent: '對手',
    previousOpponent: '上一個對手',
    nextOpponent: '下一個對手',
    story: 'STORY 模式',
    versus: 'Vs. 2P',
    vsCpu: 'Vs. CPU',
    openSelect: '{seat} {name} — 開啟角色選擇',
    previousFighter: '上一個 {seat} 角色',
    nextFighter: '下一個 {seat} 角色',
    stage: '場景',
    previousStage: '上一個場景',
    nextStage: '下一個場景',
    music: '音樂',
    language: '語言 · Language',
    previousLanguage: '上一個語言',
    nextLanguage: '下一個語言',
    enemyBars: '敵人血條',
    maxStock: '能量全滿',
    lowHealth: '低血量',
    wind: '風',
    previousWind: '上一個風向',
    nextWind: '下一個風向',
    windHelp:
      '此設定僅限練習，預設關閉。對戰雙方有自帶風的角色時，Vs. CPU、Vs. 2P 以及設定為「關閉」的練習中，每回合開始時風向定為從該角色背後吹來（雙方都是時從 1P 背後吹來）；STORY 沒有風。對局中以 HUD 箭頭顯示，風的線條會飄過場景。',
    windValues,
    windNotes,
    select: '角色選擇',
  },
  cheats: {
    heading: '作弊',
    changed: '已變更 {count} 項',
    master: '作弊模式',
    reset: '全部重設',
    decrease: '減少{label}',
    increase: '增加{label}',
    blank: '原值',
    stocks: '格',
    hint: '變更會從下一場對局或戰鬥起生效。召喚會立即讓角色加入（對局中按 Ctrl+`）。',
    groups: {
      player: '你 · 1P',
      lowHp: '低血量',
      partners: '夥伴與敵人',
      br: 'B.R. 模式',
    },
    rows: {
      playerHpMultiplier: {
        label: 'HP ×',
        help: '將 1P 的最大與初始生命乘上倍率，1–100。',
      },
      playerDamageMultiplier: {
        label: '傷害 ×',
        help: '僅將 1P 對敵方的攻擊傷害乘上倍率，1–100。',
      },
      playerMaxEn: {
        label: '最大 EN',
        help: '以百為單位設定 1P 的 EN 上限：1–10 格。能量條顯示遊戲原有的數字。',
      },
      unlimitedEn: {
        label: '無限 EN',
        help: '每一幀都將 1P 的 EN 補滿至上限。',
      },
      lowHpLine: {
        label: '低血量門檻',
        help: '所有角色進入低血量狀態時，佔最大 HP 的比例。',
      },
      playerDamageCutMultiplier: {
        label: '玩家減傷 ×',
        help: '調整 1P 與玩家方夥伴（含 B.R. 夥伴）低血量時的減傷倍率，0–5；×0 表示取消減傷。',
      },
      playerDamageCutCap: {
        label: '玩家減傷上限',
        help: '限制 1P 與玩家方夥伴低血量時的減傷上限，0–99.9%。箭頭每次調整 1%；輸入值會四捨五入至 0.1%。即使設為最大，每次命中仍至少造成 1 點 HP 傷害。',
      },
      enemyDamageCutMultiplier: {
        label: '敵方減傷 ×',
        help: '調整敵方低血量時的減傷倍率，0–5；×0 表示取消減傷。',
      },
      enemyDamageCutCap: {
        label: '敵方減傷上限',
        help: '限制敵方低血量時的減傷上限，0–99.9%。箭頭每次調整 1%；輸入值會四捨五入至 0.1%。即使設為最大，每次命中仍至少造成 1 點 HP 傷害。',
      },
      lowHpSupers: {
        label: '任何血量都能放超必殺 · 僅 1P',
        help: '讓 1P 在任何血量下，都能施放原作限定低血量才能使用的超必殺技。',
      },
      partnerHpMultiplier: {
        label: '夥伴 HP ×',
        help: '所有友方的生命倍率：STORY、B.R. 與召喚的夥伴。',
      },
      enemyHpMultiplier: {
        label: '敵人 HP ×',
        help: '所有敵方 CPU 的生命倍率，含召喚的敵人。',
      },
      enemyStocksMultiplier: {
        label: '敵人 EN 格數 ×',
        help: '敵方 EN 格數上限的倍率，最多 10 格。',
      },
      brNoPartner: {
        label: '無夥伴',
        help: '從下一場戰鬥起，B.R. 不再安排原本的友軍。',
      },
      brHpPerKill: {
        label: '每次擊敗的 HP',
        help: '取代 B.R. 擊敗敵人時 1P 獲得的生命，0–1000；留空則使用遊戲原值。',
      },
      brEnPerKill: {
        label: '每次擊敗的 EN',
        help: '取代 B.R. 擊敗敵人時 1P 獲得的 EN，0–1000；留空則使用遊戲原值。',
      },
    },
  },
  summon: {
    heading: '召喚',
    section: '召喚角色',
    side: '召喚陣營',
    enemy: '敵人',
    partner: '夥伴',
    fighters: '角色',
    pickEnemy: '選擇要加入敵方的角色。',
    pickPartner: '選擇要與 1P 並肩作戰的角色。',
    loading: '正在載入 {name}…',
    joined: '{name} 加入了戰鬥。',
  },
  controls: {
    heading: '操作設定',
    player: '玩家',
    reset: '將 {player} 重設為預設值',
    controller: '手把',
    none: '無',
    pad: '手把 {slot}',
    notConnected: '未連線',
    standardGamepad: '標準遊戲手把',
    previousPad: '上一個手把',
    nextPad: '下一個手把',
    padNone: '沒有手把操作 {player}。◀ ▶ 可選擇手把 1、手把 2 或無。',
    padConnected: '手把 {slot} 與鍵盤都能操作 {player}。',
    padWakeFirst:
      '按下第一支手把的任一按鈕即可喚醒。◀ ▶ 可選擇手把 1、手把 2 或無。',
    padWakeSecond:
      '按下第二支手把的任一按鈕即可喚醒。◀ ▶ 可選擇手把 1、手把 2 或無。',
    action: '動作',
    keyboard: '鍵盤',
    move: '移動',
    attack: '攻擊',
    padMove: 'D-pad · L stick',
    pressKey: '請按下按鍵…',
    pressButton: '請按下按鈕…',
    notSet: '未設定',
    cellPressKey: '{player} {action} 鍵盤：請按下按鍵',
    cellKeyNotSet: '{player} {action} 鍵盤：未設定',
    cellKey: '{player} {action} 鍵盤：{key}',
    cellPressButton: '{player} {action} 手把：請按下按鈕',
    cellButtonNotSet: '{player} {action} 手把：未設定',
    cellButton: '{player} {action} 手把：{button}',
    hint: '鍵盤與手把會同時操作同一位玩家，且一支手把同一時間只屬於一位玩家。使用手把時，D-pad 與左搖桿永遠負責移動；Start 開啟與關閉此選單，View 的功能等同 Esc。在選單中：A 確定、B 關閉、LB / RB 切換分頁。Esc、Enter、Tab、P、R、Backquote、Ctrl+`、Backspace、Delete，以及單獨的 Ctrl / Alt / Meta 修飾鍵仍是系統按鍵，無法綁定。2P 加入之前，2P 的按鍵與指定的手把也會操作 1P。在 VS 角色選擇畫面，2P 以其按鍵或指定的手把按下 2P 的攻擊鍵即可加入。已儲存在此裝置上。',
    actionHints: {
      jump: '跳躍 · 二段跳',
      crouch: '蹲下 · 下段防禦',
      hitUp: '防禦中發動 COUNTER HIT',
      iori: 'IORI 與各角色專屬招式',
      dash: '按住後方可後撤步',
    },
    notes: {
      noPad: '沒有手把指定給 {player}；已取消 {action} 的手把輸入。',
      padGone: '手把 {slot} 已中斷連線；已取消 {player} {action} 的手把輸入。',
      unknownKey: '該按鍵無法綁定。',
      cantBind: '{name} 無法綁定。',
      cantBindAttack: '{name} 無法綁定為攻擊。',
      systemKey: '{key} 是系統按鍵，無法綁定。',
      keyMoved:
        '「{value}」已從 {player} {action} 移至 {dest}。{player} {action} 目前沒有按鍵。',
      buttonMoved:
        '「{value}」已從 {player} {action} 移至 {dest}。{player} {action} 目前沒有按鈕。',
      padMoved: '手把 {slot} 現在屬於 {to}。{player} 目前沒有手把。',
      lostKey: '{player} {action} 目前沒有按鍵。',
      lostButton: '{player} {action} 目前沒有按鈕。',
      lostPad: '{player} 目前沒有手把。',
      keyIs: '{player} {action} 的鍵盤按鍵現在是 {key}。',
      keyCleared: '已清除 {player} {action} 的鍵盤按鍵。',
      buttonIs: '{player} {action} 的手把按鈕現在是 {button}。',
      slotIs: '{player} 的手把現在是 {slot}。',
      resetDone: '已將 {player} 重設為預設值。',
      resetLost: '已將 {player} 重設為預設值。{lost}',
    },
  },
  page: {
    back: '◂ 返回遊戲',
  },
  guide: {
    title: 'SCWU — 玩法',
    fighter: '角色：{name}',
    fighters: '角色',
    exMode: 'EX 模式',
    // The switch between a two-form cell's pages (HPA-1082).
    form: '型態',
    motionNote:
      '指令以對手所在方向為「前」；按下按鍵前，最後一個方向請稍微按住。',
    columns: {
      move: '招式',
      input: '輸入',
      cost: '消耗',
      description: '說明',
    },
    stock: '{count} 格',
    stocks: '{count} 格',
    damage: '傷害',
    halfStock: '½ 格',
    halfStockLabel: '半格',
    stockOf: '{cap} 格中的 {cost} 格',
    gauge: '能量條：{stocks}',
    footnote: 'SCWU 原作美術 · 網頁版訓練規則',
  },
  profile: {
    title: 'SCWU — 個人檔案',
    profile: '個人檔案',
    achievements: '成就',
    notSignedIn: '尚未登入',
    signedInWithGoogle: '已使用 Google 登入',
    unavailable: '登入功能未啟用',
    checking: '正在確認登入狀態…',
    signOut: '登出',
    signOutFailed: '登出失敗，請再試一次。',
    gisFailed: '無法載入 Google 登入。',
    signInFailed: '登入失敗，請再試一次。',
    refreshFailed: '無法更新登入狀態，請再試一次。',
    cheatBanner: '作弊模式已開啟。開啟作弊後開始的遊玩不會獲得成就。',
    rows: {
      name: '名稱',
      signedInWith: '登入方式',
      playingSince: '開始遊玩日期',
    },
    earned: '{total} 項中已獲得 {count} 項',
    unlocked: '{total} 項中已解鎖 {count} 項',
    earnedLabel: '已獲得的成就',
    locked: '未解鎖',
    firstAchievement: '贏得一場對戰或 STORY 戰鬥，即可獲得第一個成就。',
    seeAll: '查看所有成就',
    signInPrompt:
      '使用 Google 登入後，即可查看名稱、登入方式與開始遊玩的日期。',
    notConfigured: '登入功能未啟用 — 此部署環境尚未設定 Google 登入。',
    signInToEarn: '登入後可獲得',
    signInToStart: '登入後即可開始獲得成就。',
    appearWhenConfigured: '設定登入後，成就會顯示在這裡。',
  },
};
