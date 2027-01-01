// 招式表的繁體中文（台灣用語），依 src/i18n/zh-hant.ts 開頭的詞彙表：
// 全形標點，中英文之間空一格；角色與場景名稱、模式名稱（VS、STORY、B.R. …）、
// GATE LOCK、EX、IORI、COUNTER HIT、按鍵與手把按鈕、Vs. CPU 保留英文。
//
// Fighting-game terms used here:
//   guard 防禦 (crouching 蹲防, standing 站防) · chip 削血 · knockdown 擊倒
//   launch 打浮／浮空技 (Hit Up 挑空; a blast away 轟飛／打飛／擊飛) · chase 追擊
//   chain 連段 · cancel 取消（接） · on hit 命中時 · blocked 被防禦 · miss 揮空
//   recovery 收招硬直 · startup 起手 · stun/flinch 硬直 · stance 架勢
//   counter 反擊 · grab 抓取 · throw/chuck 投技 · command throw 指令投
//   dash 衝刺 · backdash 後撤步 · hop 小跳／後跳 · double jump 二段跳
//   air dash 空中衝刺 · projectile 飛行道具 · flurry 連打 · lunge 突進
//   special 必殺技 · super 超必殺技 · stock 格 · power 能量 · gauge 能量條
//   life/health 血量 · tick 幀 · mecha 機甲 · armour 鎧甲 · costume 裝扮
// Move names are translated; letter codes (DST, SCC, EN300, NT …) and coined
// names with no sure reading (SPAKE, gesar …) stay as they are.
// DoraEmon's supers and 機貓神 moves carry the original game's own names, in
// Traditional characters.
import type { GuideText } from './guideText';

const text: GuideText = {
  titles: {
    'How to play': '玩法',
    'Movement & basics': '移動與基本操作',
    Specials: '必殺技',
    'Supers & system': '超必殺技與系統',
    'Memory, the burn & BLASTER': '記憶、燒毀與 BLASTER',
    'Training buttons': '訓練按鍵',
    'The wind': '風',
  },
  notes: {
    'No stock cost': '不消耗格數',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks for most fighters. Without enough stock, Ryuko shouts NO SUPER and gains a little power instead. Any connected punch or kick can be cancelled into a special or super.':
      '能量條：命中、防禦與受到傷害都會累積——多數角色最多 3 格。格數不足時，Ryuko 會喊出 NO SUPER，改為獲得少量能量。任何命中的拳腳都能取消接必殺技或超必殺技。',
    'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.':
      '能量條：命中、防禦與受到傷害都會累積——每集滿一條就變成 1 格，多數角色最多 3 格。',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks. Without enough stock, a super only gains a little power.':
      '能量條：命中、防禦與受到傷害都會累積——最多 3 格。格數不足時，超必殺技只會換來少量能量。',
    'Power gauge: hits, blocking and taking damage fill it — up to three stocks. She has no EX mode.':
      '能量條：命中、防禦與受到傷害都會累積——最多 3 格。她沒有 EX 模式。',
    'Power gauge: hits, blocking and taking damage fill it — up to five stocks. He has no EX mode.':
      '能量條：命中、防禦與受到傷害都會累積——最多 5 格。他沒有 EX 模式。',
    'Power gauge: hits, blocking and taking damage fill it — up to five stocks. She has no EX mode.':
      '能量條：命中、防禦與受到傷害都會累積——最多 5 格。她沒有 EX 模式。',
    Automatic: '自動發動',
    'Power gauge: his stocks hold 90 power each, up to five — once full he taunts, giving the opponent 20.':
      '能量條：他的每格有 90 能量，最多 5 格——蓄滿時他會挑釁，讓對手獲得 20 能量。',
  },
  inputs: {
    'run, back dash or high jump': '奔跑、後撤步或高高躍起',
    '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>E</kbd>':
      '<span class="motion">↓←</span><kbd>G</kbd> 或 <kbd>E</kbd>',
    '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd><span class="sep">+</span>any attack':
      '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd><span class="sep">+</span>任一攻擊鍵',
    'Menu button': '「選單」按鈕',
    'hold away': '按住後方',
    '<kbd>W</kbd><span class="sep">,</span><kbd>W</kbd> in air':
      '<kbd>W</kbd><span class="sep">,</span>空中再按 <kbd>W</kbd>',
    '<kbd>⇧</kbd> or <span class="motion">→→</span>':
      '<kbd>⇧</kbd> 或 <span class="motion">→→</span>',
    '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit':
      '<kbd>K</kbd><span class="sep">,</span> 命中後按 <kbd>W</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓←</span><kbd>G</kbd>',
    '<kbd>J</kbd> close': '近身按 <kbd>J</kbd>',
    '<kbd>K</kbd> while blocking': '防禦中按 <kbd>K</kbd>',
    '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>':
      '<kbd>E</kbd> 或 <span class="motion">↓↓</span><kbd>K</kbd>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>, then again':
      '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>，接著再按',
    '<kbd>E</kbd> or <span class="motion">↓→↓→</span><kbd>H</kbd>':
      '<kbd>E</kbd> 或 <span class="motion">↓→↓→</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓←</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">←↓→</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">←↓→</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>G</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓→</span><kbd>G</kbd>',
    '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">→↓←</span><kbd>H</kbd>',
    '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>H</kbd>':
      '<span class="motion">↓←</span><kbd>G</kbd> 或 <kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓→</span><kbd>H</kbd>',
    '<span class="motion">↓←</span><kbd>G</kbd>, <kbd>H</kbd> or both':
      '<span class="motion">↓←</span><kbd>G</kbd>、<kbd>H</kbd> 或兩鍵同按',
    '<span class="motion">↑</span> in a forward dash':
      '前衝刺中按 <span class="motion">↑</span>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air':
      '空中 <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
    '<span class="motion">↓↓</span><kbd>G</kbd>, <kbd>H</kbd> or both':
      '<span class="motion">↓↓</span><kbd>G</kbd>、<kbd>H</kbd> 或兩鍵同按',
    'a full turn of the stick and <kbd>G</kbd>': '搖桿轉一圈加 <kbd>G</kbd>',
    '<kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> or <kbd>H</kbd> in air':
      '空中 <kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> 或 <kbd>H</kbd>',
    '<kbd>W</kbd>, <span class="motion">→→</span> in air':
      '空中 <kbd>W</kbd>、<span class="motion">→→</span>',
    '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>G</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">→↓←</span><kbd>G</kbd>',
    '<kbd>E</kbd> or <span class="motion">→←↓→</span><kbd>G</kbd>':
      '<kbd>E</kbd> 或 <span class="motion">→←↓→</span><kbd>G</kbd>',
    '<span class="motion">←</span> held for 0.6s then <span class="motion">→</span><kbd>G</kbd>':
      '按住 <span class="motion">←</span> 0.6 秒後 <span class="motion">→</span><kbd>G</kbd>',
    '<kbd>G</kbd> five times within a second': '1 秒內按 <kbd>G</kbd> 5 次',
    '<kbd>F</kbd> or <span class="motion">→↓↘</span><kbd>G</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">→↓↘</span><kbd>G</kbd>',
    '3 lamps': '3 盞燈',
    '<span class="motion">↓↓</span><kbd>G</kbd> or <kbd>E</kbd>':
      '<span class="motion">↓↓</span><kbd>G</kbd> 或 <kbd>E</kbd>',
    '<span class="motion">↓→</span><kbd>H</kbd> or <kbd>F</kbd>':
      '<span class="motion">↓→</span><kbd>H</kbd> 或 <kbd>F</kbd>',
    'in air <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>':
      '空中 <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓↓</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓↓</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
    '<kbd>W</kbd><span class="sep">,</span> <kbd>W</kbd> in air':
      '<kbd>W</kbd><span class="sep">,</span>空中再按 <kbd>W</kbd>',
    '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>':
      '<kbd>F</kbd> 或 <span class="motion">↓→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
    'hold <kbd>E</kbd>': '按住 <kbd>E</kbd>',
    'under his name': '名字下方',
    'every round': '每回合',
    'every skill and super': '所有必殺技和超必殺技',
    '30% life or less': '體力30%以下',
    'a learned move': '已記住的招式',
    'FLASHBACK and every super': '記憶閃回和所有超必殺技',
    'at 30% life': '血量剩 30% 時',
    '<kbd>K</kbd> or <span class="motion">↘</span><kbd>G</kbd>':
      '<kbd>K</kbd> 或 <span class="motion">↘</span><kbd>G</kbd>',
    'BORE, TOPPA!': '鑿洞、TOPPA!',
    DRILL: '鑽擊',
    'SCREW-IN, TOPPA!': '旋入投、TOPPA!',
  },
  shared: {
    'How to play': {
      'Character select': {
        name: '角色選擇',
        desc: "在標題畫面選單選 VS，即可開啟原作的角色選擇畫面。方向鍵按住半秒後會連續移動；用 <kbd>G</kbd>、<kbd>H</kbd>、<kbd>J</kbd> 或 <kbd>K</kbd> 決定 1P 角色，再用同樣的按鍵挑選對手。標有 ⇄ 的欄位有兩種型態（例如 Z-MEGA 的欄位還收錄 SHIN-Z）：決定前按 <kbd>E</kbd>（2P 為 <kbd>'</kbd>，手把為 LB）即可切換游標所在欄位的型態。在 VS 和故事模式中，都能從 3-TIMES 切換成 5-TIMES，或從 Z-MEGA 切換成 SHIN-Z。GATE LOCK 欄位無法選擇，但 DoraEmon 那一格可以。贏得一場 Vs. CPU 對戰後會回到這個畫面，選單中的「角色選擇」也能再次開啟它。",
      },
      Menu: {
        name: '選單',
        desc: '角色、對手與場景選擇器，以及「對手」的模式選項，一經變更就立即生效，重新開始一場對戰。在自由練習中挑選練習對手，則只會更換目前對局中的對手。自由練習不計時；練習對手可以站立、上段防禦、蹲防、空中防禦、在射程內攻擊、跳入，或交由原作 CPU 操作。<b>能量全滿</b>會在你站著不動時補滿超必殺技能量，<b>低血量</b>則讓你的血量維持在略低於 30%，方便使用低血量限定招式。Vs. CPU 是由原作 CPU 操作對手，使用對手自己的招式與超必殺技。',
      },
      'Pause / Restart': {
        name: '暫停／重新開始',
        desc: '離開視窗時對局會暫停。<kbd>P</kbd> 切換暫停；<kbd>R</kbd> 重新開始對局或目前畫面。G 出拳、H 出腳、J 抓取或投擲、K 挑空。必殺技與超必殺技須輸入指令；U、I 與 1–5 沒有快捷鍵。觸控裝置的畫面按鈕就等同這些按鍵，指令要在方向按鈕上依序點按；橫向畫面的空間較寬裕。',
      },
    },
  },
  fighters: {
    ryuko: {
      role: '蓋特駕駛員',
      tag: '全能型主角。任何站立出拳或出腳都能接成最多 3 段，任何命中的打擊都能取消接必殺技與超必殺技。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '步行／蹲下',
            desc: '單人遊玩時方向鍵也能移動；雙人 VS 時，方向鍵則是 2P 的方向操作。按住 <kbd>S</kbd> 或 ↓ 蹲下。',
          },
          Guard: { name: '防禦', desc: '跳躍攻擊可破解蹲防。' },
          'Jump / Double Jump': {
            name: '跳躍／二段跳',
            desc: '在空中先放開所有方向鍵，再按一次跳躍；可用左右控制方向。每次跳躍可使用 1 次二段跳與 1 次空中衝刺。',
          },
          'Dash / Backdash': {
            name: '衝刺／後撤步',
            desc: '地面或空中皆可：同一方向連按兩下（中間要放開）。按住後方再按 <kbd>⇧</kbd> 即為後撤步。',
          },
          'Punch chain': {
            name: '出拳連段',
            desc: '站立出拳命中或被防禦時再按一次，最多 3 段；第 2 拳會連打 3 下。可與出腳連段交錯銜接。揮空就無法接續；按住按鍵也不會連發。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '第 3 段站立踢會連打 8 下；跳躍踢會連打 3 下。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '向上踢擊。在命中停頓快結束時（或剛結束後）按下或按住跳躍，即可追擊到空中。被防禦或揮空時無法追擊。',
          },
        },
        Specials: {
          'Drill Punch': {
            name: '鑽頭拳',
            desc: '地面版為 6 連擊；跳躍中則是空中鑽擊——第 1 擊將對手打浮，之後只要對手仍在範圍內，每次命中或被防禦都會追加一記較弱的打擊。落地即結束，並產生收招硬直。',
          },
          'Spinning Axe': {
            name: '迴旋飛斧',
            desc: '場上同時只能有一把飛斧；斧頭還在飛行時再次輸入，Ryuko 只會原地站立。',
          },
          'IORI <em>×3</em>': {
            name: 'IORI <em>×3</em>',
            desc: '前進打擊；在動作接近尾聲時再按一次出第 2 段，接著是擊倒用的終結技。按住只會出 1 段。可取消接超必殺技（消耗 2 格，以較快的版本發動）。',
          },
          Throw: {
            name: '投技',
            desc: '無視防禦的抓取投擲。揮空會留下收招硬直；跳躍可以閃開，起手期間受到打擊會被打斷。',
          },
          Daisetsuzan: {
            name: '大雪山落',
            desc: '指令投：變身後將對手高舉過頭旋轉，拋向高空，再以 2 枚飛彈攔截落下的對手。揮空時硬直很長；若從遠處發動，抓取範圍雖較短，但整個收招期間都持續有效。血量 30% 以下時變為<b>邪‧大雪山落</b>（先追加 5 次打擊）。',
          },
        },
        'Supers & system': {
          'Getter Beam': {
            name: '蓋特光束',
            desc: '空中也可使用。血量 30% 以下時變為強化版。',
          },
          Musashi: { name: '武藏', desc: '近距離抓取。' },
          'Getter Change Attack': {
            name: '蓋特變形攻擊',
            desc: '近距離抓取。',
          },
          'Axe / Black Rush': {
            name: '飛斧／黑色猛攻',
            desc: '擲出飛斧；血量低於 30% 時變為黑蓋特超級猛攻。',
          },
          'Mega Getter Beam': { name: '超級蓋特光束', desc: '需要全部 3 格。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '切換式。EX 模式中：↓→ G 發射 EX 火焰（按住前方可蓄力；蓄滿可將對手擊飛），↓→↓→ G 發射 EFS（4 發射擊＋浮空技）。Vs. CPU：在回合開始時按住 ↓。',
          },
        },
      },
    },
    zoma: {
      role: '消失突襲的昇龍打擊',
      tag: '任何站立出拳或出腳都能接成 3 段；按住前方就會奔跑，血量低於 30% 時第 4 招超必殺技變為真‧火花。',
      sections: {
        'Movement & basics': {
          'Punch / Kick chain': {
            name: '出拳／出腳連段',
            desc: '命中或被防禦時，再按任一鍵出第 2 擊，之後再按一次出第 3 擊。按住 ↓ 可使出蹲下拳與掃腿；在空中則是空中拳與空中踢。',
          },
          'Run / Backdash': {
            name: '奔跑／後撤步',
            desc: '按住前方持續奔跑；奔跑中按 ↑ 高高躍起。按住後方則改為後跳。空中按 ↑ 二段跳；空中 →→ 空中衝刺。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '命中後按上即可追擊。',
          },
          Chuck: {
            name: '投技',
            desc: '近身抓取，將對手摔下再拋出，接著擲出一把手斧。',
          },
        },
        Specials: {
          DRAGON: {
            name: '昇龍',
            desc: '空中也可使用。命中後可用 SPAKE 或 DST 取消接續（消耗 2 格）。',
          },
          FIRE: {
            name: '火焰',
            desc: '場上同時只能有 1 顆火球；火球飛行中再次輸入，他會改為出拳。',
          },
          'dragon 2': {
            name: '昇龍 2',
            desc: '消失後從前方現身打擊——<span class="motion">↓←</span><kbd>H</kbd> 出現在更遠處，<span class="motion">↓←</span><kbd>G</kbd>+<kbd>H</kbd> 則原地出招。',
          },
          BOMB: {
            name: '炸彈',
            desc: '3 顆炸彈落向前方的標記點——最多使用 5 次，之後要重新裝填。',
          },
          'G Beam': { name: 'G 光束', desc: '—' },
        },
        'Supers & system': {
          SPAKE: { name: 'SPAKE', desc: '向前猛衝撞擊，空中也可使用。' },
          DST: {
            name: 'DST',
            desc: '近身指令投，將對手拋起、空中連擊後轟飛。',
          },
          EN300: { name: 'EN300', desc: '—' },
          'BOMB / Shin Spark': {
            name: '炸彈／真‧火花',
            desc: '血量低於 30% 時為<b>真‧火花</b>（消耗 3 格）；否則為炸彈（不耗格）。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: '防禦中消耗 1 格發動——早按用 <kbd>K</kbd>，晚按用 <kbd>G</kbd>+<kbd>H</kbd>。',
          },
        },
      },
    },
    kiki: {
      role: "可分支的 K' 與 11 顆火球",
      tag: "連段方式同 Zoma；她的 K' 可分支成衝刺打擊、射擊或暗轉，魔法火焰則射出 11 顆火球。",
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Zoma；她的第 3 拳是長距離突進。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Zoma；她的第 3 腳是飛拳。↓ 加 <kbd>H</kbd> 丟出彈跳的馬鈴薯。',
          },
          'Hop / Backdash': {
            name: '小跳／後撤步',
            desc: '向前小跳，按住後方則向後跳；空中 →→ 空中衝刺。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '命中後按上即可追擊。',
          },
          Chuck: { name: '投技', desc: '近身抓取，最後以爆炸收尾。' },
        },
        Specials: {
          'DRAGON O': { name: '昇龍 O', desc: '上升多段攻擊，空中也可使用。' },
          "K'": {
            name: "K'",
            desc: '之後按 <span class="motion">→</span><kbd>H</kbd> 使出衝刺打擊（命中後很快再次使出時威力更強），<span class="motion">→</span><kbd>G</kbd> 射擊，或 <span class="motion">←</span><kbd>H</kbd> 使出暗轉。',
          },
          TATUMAKI: {
            name: '龍捲',
            desc: '跳躍旋轉攻擊。落地時可用亂舞或魔法火焰取消接續（消耗 2 格）。',
          },
        },
        'Supers & system': {
          ranbu: { name: '亂舞', desc: '衝刺後摔擊並連打。' },
          'MAGIC FIRE': { name: '魔法火焰', desc: '11 顆火球。' },
          'EN3 majic dance': {
            name: 'EN3 魔法之舞',
            desc: '消耗 3 格：將對手打浮，接著魔女們飛入場中，用光束把對手彈進彈出。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    chung: {
      role: '蹬牆踢與手裡劍',
      tag: '連段方式同 Zoma；他的攀牆跳可以攀在牆上，血量低於 30% 時 gesar 與 lee 變為邪惡版。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Zoma；他的第 3 拳會抓住對手後轟飛。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Zoma；↓ 加 <kbd>H</kbd> 是會擊倒對手的火焰踢。',
          },
          'Dash / Backdash': {
            name: '衝刺／後撤步',
            desc: '衝刺，按住後方則向後衝；空中按 ↑ 二段跳，空中 →→ 空中衝刺。',
          },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: { name: '投技', desc: '近身抓取，將對手甩向畫面邊緣。' },
        },
        Specials: {
          Dragon: { name: '昇龍', desc: '空中也可使用。' },
          'Fire ball': { name: '火球', desc: '投出手裡劍。' },
          orochi: { name: '大蛇', desc: '—' },
          'Burn Knock': { name: '燃燒重擊', desc: '—' },
          'jump wall move': {
            name: '攀牆跳',
            desc: '向後躍起並攀在牆上——<kbd>H</kbd> 蹬牆踢出，<kbd>G</kbd> 或 ↑ 跳離牆面。',
          },
          'air fire': { name: '空中火焰', desc: '空中限定。' },
        },
        'Supers & system': {
          gesar: {
            name: 'gesar',
            desc: '空中版為忍者手裡劍；血量低於 30% 時變為<b>邪惡 gesar</b>。',
          },
          lee: {
            name: 'lee',
            desc: '連環踢將對手一路踢上空中，最後讓對手浮在半空；血量低於 30% 時變為<b>邪惡 Lee</b>。',
          },
          EN300: {
            name: 'EN300',
            desc: '消耗 3 格：電擊對手，接著把對手舉起拋來拋去。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的部分招式會變為 EX 版本。',
          },
        },
      },
    },
    amiro: {
      role: '隕石墜擊與光束浮游砲',
      tag: '連段方式同 Chung；她的指令投會把對手筆直拋起，血量低於 30% 時 NT、浮游砲與隕石變為邪惡版。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：她的第 3 拳突進，將對手甩向畫面邊緣。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：她的第 3 腳踢出彈跳球；↓ 加 <kbd>H</kbd> 掃腿。',
          },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: { name: '投技', desc: '抓住對手後旋轉拋出。' },
        },
        Specials: {
          Dragon: { name: '昇龍', desc: '空中也可使用。' },
          BEAM: { name: '光束', desc: '—' },
          'Coment chuck': { name: '指令投', desc: '抓住對手後筆直向上拋。' },
          'morning star': { name: '流星錘', desc: '揮舞流星錘。' },
        },
        'Supers & system': {
          scc: { name: 'scc', desc: '抓取、向上拋起，再補一發光束。' },
          medeo: {
            name: '隕石',
            desc: '隕石墜擊；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          NT: {
            name: 'NT',
            desc: '飛行機體從遠距離攻擊；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          funnal: {
            name: '浮游砲',
            desc: '浮游砲發射光束；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；她的必殺技與超必殺技會換成其他版本。',
          },
        },
      },
    },
    anmc: {
      role: '火箭飛躍與光束球',
      tag: '連段方式同 Chung；他的兩種射擊都能在空中使用，EX 模式中改以帶翅膀的鳥裝取代機甲服進行防禦。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：他的第 3 拳衝上前，將對手甩向畫面邊緣。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：他的第 3 腳將對手轟飛；↓ 加 <kbd>H</kbd> 可擊倒。',
          },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: { name: '投技', desc: '抓住對手後旋轉甩出。' },
        },
        Specials: {
          'fly move': { name: '飛行移動', desc: '火箭般的飛躍。' },
          'fire ball': {
            name: '火球',
            desc: '高高拋出的弧線彈；空中也可使用。',
          },
          'twis att': {
            name: '迴旋攻擊',
            desc: '旋轉突進，可用超必殺技取消。',
          },
          'ball fire': { name: '火彈', desc: '直線射擊；空中也可使用。' },
        },
        'Supers & system': {
          'SUPER CHUCK': { name: '超級投技', desc: '抓住對手痛毆一頓。' },
          'super ball': { name: '超級球', desc: '會發射光束的球。' },
          en300: { name: 'en300', desc: '射擊彈幕。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格：他改以帶翅膀的鳥裝取代機甲服進行防禦，出腳、投技與迴旋攻擊也換成其他版本。',
          },
        },
      },
    },
    giant: {
      role: '火箭拳與棒球投球',
      tag: '連段方式同 Chung；他的反擊會先承受 2 倍傷害再還擊，投技則以一首引發爆炸的歌曲收尾。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：他的第 3 拳將對手打飛。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：他的第 3 腳抓住對手扭甩出去，但自己也會跟著倒地。',
          },
          Crouch: { name: '蹲下', desc: '上勾拳或掃腿。' },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: {
            name: '投技',
            desc: '抓住對手後高歌一曲，對手被唱得頭昏眼花，最後音樂爆炸，把雙方都炸飛。',
          },
        },
        Specials: {
          'Rock punch': { name: '火箭拳', desc: '遠距離飛出的火箭拳。' },
          'base ball': {
            name: '棒球',
            desc: '隨機球種的投球；空中版為俯衝拳。',
          },
          'H PUNCH': {
            name: '鐵鎚拳',
            desc: '鐵鎚重拳，將對手甩向畫面邊緣；可用超必殺技取消。',
          },
          counter: {
            name: '反擊',
            desc: '架勢期間受到打擊時，他承受 2 倍傷害，接著反擊衝上前，在塵土團中痛毆對手。',
          },
        },
        'Supers & system': {
          fire: {
            name: '火焰',
            desc: '火焰光束，空中也可使用；血量低於 30% 時為<b>邪惡火焰</b>。',
          },
          HARIKEN: { name: '颶風', desc: '旋風。' },
          en300: {
            name: 'en300',
            desc: '呼叫夥伴助陣，接著是覆蓋整個畫面的彈幕。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的第 3 拳與第 3 腳、挑空、必殺技與超必殺技會換成其他版本。',
          },
        },
      },
    },
    suneo: {
      role: '獅子騎手',
      tag: '連段方式同 Chung；她的機車招式是騎著黃金獅子飛撲，血量低於 30% 時 hh 消耗 3 格電擊整個畫面。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：她的第 3 拳將對手甩向畫面邊緣。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：她的第 3 腳是不斷連續踢擊的跳踢。',
          },
          Crouch: { name: '蹲下', desc: '上升拳或滑鏟掃腿。' },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: {
            name: '投技',
            desc: '抓取、後跳，再以跳躍投擲將對手旋轉甩出。',
          },
        },
        Specials: {
          'DRILL KNIEE': { name: '鑽膝', desc: '上升膝擊，空中也可使用。' },
          'FIRE BALL': {
            name: '火球',
            desc: '飛行途中加速的彈丸，可用超必殺技取消。',
          },
          'G DRIVER': {
            name: 'G 鑽槍',
            desc: '鑽槍突刺，將對手甩向畫面邊緣；EX 模式中為電擊打擊。',
          },
          BIKE: {
            name: '機車',
            desc: '騎著黃金獅子飛撲，空中也可使用；EX 模式中變為反覆打擊的車輪。',
          },
        },
        'Supers & system': {
          hh: {
            name: 'hh',
            desc: '僅限血量低於 30% 時：全畫面電擊，接著長時間痛毆。',
          },
          GP: { name: 'GP', desc: '抓住對手，在畫面外痛毆一頓。' },
          en300: { name: 'en300', desc: '先電擊，再一鎚打下。' },
          BP: { name: 'BP', desc: '飛拳打擊 3 次；血量低於 30% 時為光環。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；她的第 2 腳、蹲下與空中攻擊、挑空、投技和必殺技會換成其他版本。',
          },
        },
      },
    },
    yo: {
      role: '怪物裝扮',
      tag: '大多數招式都穿著裝扮服登場；殭屍漫步靠啃咬回復她的血量，血量低於 30% 時隱藏技才會現身。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：她的第 3 拳是手槍射擊。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：她的第 3 腳是穿著長大衣的踢擊。',
          },
          Crouch: {
            name: '蹲下',
            desc: '舔食者舌鞭，或植物觸手抽擊（擊倒）。',
          },
          'Hit Up': { name: '挑空', desc: '怪物從地面竄起。' },
          Chuck: {
            name: '投技',
            desc: '殭屍的手從地面伸出抓住對手，接著一腳踢上去。',
          },
        },
        Specials: {
          Dragon: { name: '昇龍', desc: '男子帶著對手一起從行李箱中彈出。' },
          TOFU: { name: '豆腐', desc: '機槍連射。' },
          'ZOMBI WALK': {
            name: '殭屍漫步',
            desc: '殭屍拖著腳步逼近，抓住對手啃咬並回復她的血量；可用超必殺技取消。',
          },
          'Run in': { name: '突入', desc: '怪物衝撞與爪擊。' },
          'Fire ball': { name: '火球', desc: '空中限定：發射火箭彈。' },
        },
        'Supers & system': {
          'GIGA PRESS': {
            name: 'GIGA 重壓',
            desc: '衝撞將對手一路推到畫面邊緣，再重重摔下。',
          },
          HIDDEN: {
            name: '隱藏技',
            desc: '僅限血量低於 30% 時：隱藏的猛漢衝出來痛毆對手。',
          },
          snake: { name: '巨蛇', desc: '巨蛇從地面竄起。' },
          en300: { name: 'en300', desc: '橫掃整個畫面的大砲轟擊。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    sin: {
      role: '變形者',
      tag: '大多數招式都會換一個模樣；衝刺投與碎擊投在血量低於 30% 時威力更強，屆時他全身籠罩紅色烈焰。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：他的第 2 拳是角魔的衝刺斬，第 3 拳是黃金大蛇的突進。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：他的第 2 腳是掃腿接上升踢，第 3 腳是狼的飛撲。',
          },
          Crouch: { name: '蹲下', desc: '電鋸突刺，或下段刀刃斬擊（擊倒）。' },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: { name: '投技', desc: '面具男的抓取投擲。' },
        },
        Specials: {
          'S PUNCH': {
            name: 'S 拳',
            desc: '衝刺爆裂連打；可用爆衝或超級衝刺投取消接續（消耗 2 格）。',
          },
          'low chuck': { name: '下段投', desc: '用鉤竿勾住對手的腳將其掀翻。' },
          'RUN CHUCK': {
            name: '衝刺投',
            desc: '衝刺抓取後躍起，讓對手頭部著地；空中也可使用。血量低於 30% 時威力更強。',
          },
          'Clack chuck': {
            name: '碎擊投',
            desc: '抓取、躍起再摔下；血量低於 30% 時威力更強。',
          },
          'WOLF att': { name: '狼襲', desc: '狼的飛撲。' },
        },
        'Supers & system': {
          BAKU: { name: '爆衝', desc: '面具猛漢的衝撞。' },
          'SUP RUN C': {
            name: '超級衝刺投',
            desc: '衝刺投接爪人的連斬，空中也可使用。',
          },
          EN300: {
            name: 'EN300',
            desc: '抓取後以開山刀劈砍；EX 模式中為 3 根獅頭柱。',
          },
          NOZAN: {
            name: 'NOZAN',
            desc: '僅限血量低於 30% 時：抓住對手，在畫面外長時間痛毆。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的架勢與抓取技會換成其他版本。血量低於 30% 時，他全身籠罩紅色烈焰。',
          },
        },
      },
    },
    lizard: {
      role: '機甲變身者',
      tag: '身穿黃衣的男子，大多數招式會變身成不同的機甲或鎧甲；沒有 EX 模式，血量低於 30% 時可使出隱藏技。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連段方式同 Chung：他的第 2 拳是紫色機甲的刀刃斬，第 3 拳是橘甲戰士的盾牌猛擊。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '連段方式同 Chung：他的第 2 腳是紅色機甲的迴旋踢，第 3 腳是有翼白色機甲的刀刃。',
          },
          Crouch: { name: '蹲下', desc: '臥射步槍，或下段橫掃（擊倒）。' },
          'Hit Up': { name: '挑空', desc: '黑色機甲的上升長槍。' },
          Chuck: { name: '投技', desc: '藍甲戰士抓住對手後旋轉甩出。' },
        },
        Specials: {
          Cross: { name: '十字', desc: '紅色機甲升起一道紅色光柱。' },
          FIRE: { name: '火焰', desc: '紅色閃電爆擊。' },
          'jump att': {
            name: '跳躍攻擊',
            desc: '紫色機甲的跳躍抓取投擲，空中也可使用。',
          },
        },
        'Supers & system': {
          HIDDEN: {
            name: '隱藏技',
            desc: '僅限血量低於 30% 時：衝上前讓利牙巨口咬住對手。',
          },
          'chuck sup': {
            name: '超投技',
            desc: '躍起抓住空中的對手，用巨大的條紋球把對手吞進去再丟下。',
          },
          'dragon sp': {
            name: '龍 SP',
            desc: '扮成黑色石板飛躍；命中後召來成群白色有翼野獸撲向對手。',
          },
          en300: {
            name: 'en300',
            desc: '蒼白靈體的光球，爆開成一片光之穹頂。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    kay: {
      role: '猴臉少年',
      tag: '大多數招式會扮成不同的天使或機甲；EX 模式會換掉其中大部分招式，空中防禦後只要 6 幀就能恢復行動。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '甩動自己的捲毛、粉紅髮人物的緞帶鞭打、金項圈人物的紙刃；EX 模式中為從紅色十字架擲出的長槍。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、條紋球吞噬、金面具人物的打擊；EX 模式中為伸長拳。',
          },
          Crouch: {
            name: '蹲下',
            desc: '藍色水晶的刺擊，或黑色人影的下段掃腿。',
          },
          Guard: {
            name: '防禦',
            desc: '他在空中防禦後，只要 6 幀就能恢復行動。',
          },
          'Hit Up': { name: '挑空', desc: '甩出釣竿。' },
          Chuck: { name: '投技', desc: '護士的針筒。' },
        },
        Specials: {
          'air chuck': {
            name: '空中投',
            desc: '蜘蛛的飛撲，只能抓住空中的對手，與對手一起墜落，他自己也會倒地；空中也可使用。',
          },
          Fire: {
            name: '火焰',
            desc: '從十字架擲出旋轉的紅色長槍；EX 模式中改為架勢——<kbd>J</kbd> 變為衝刺抓取，<kbd>K</kbd> 為利爪光束。',
          },
          Counter: {
            name: '反擊',
            desc: '一分為二的雙色架勢，會斬向打中它的人。斬擊後可用 KAORU 或超級拳取消接續（消耗 2 格）。',
          },
          'Comment chuck': {
            name: '指令投',
            desc: '黑色利爪人影的抓取；血量低於 30% 時威力更強，EX 模式中則是粉紅人影的鞭打。',
          },
          '12P / 12K': {
            name: '12P／12K',
            desc: '黑色手臂在兩種距離從地面竄出；EX 模式中一種距離是光柱，另一種是分身誘餌。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'en300',
            desc: '紫色機甲抓住對手後狂暴撕咬；EX 模式中為機甲的爪波。',
          },
          KAORU: {
            name: 'KAORU',
            desc: '銀髮少年的下段抓取，接著是一長段巨大紫手的演出；EX 模式中為緞帶手臂人物的斬擊。',
          },
          'SUPER P': {
            name: '超級拳',
            desc: '蓄力後的伸長拳；EX 模式中為藍色水晶的光束。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的大部分招式會換成其他版本。',
          },
        },
      },
    },
    dido: {
      role: '換裝鬥士',
      tag: '身穿黑色洋裝的金髮少女，會扮成不同的裝甲人物或機甲；前衝刺中按 ↑ 是大跳躍。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '揮斧、紅甲人物的飛踢、藍色機甲的長槍突刺。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、藍色懸浮滑板車的撞擊、橘甲人物的三叉戟。',
          },
          Crouch: {
            name: '蹲下',
            desc: '綿羊裝的爬行攻擊，或藍色尾巴的下段橫掃。',
          },
          'Forward H': {
            name: '前 H',
            desc: '虎紋人物的衝刺打擊；前衝刺中按 ↑ 是大跳躍。',
          },
          'Hit Up': { name: '挑空', desc: '女僕的揮擊。' },
          Chuck: { name: '投技', desc: '綠色臂砲的抓取。' },
        },
        Specials: {
          slid: { name: '滑行', desc: '乘著白色噴射滑橇的低空俯衝。' },
          fire: {
            name: '火焰',
            desc: '金翼人物的藍色火焰；空中版則是紫翼人物的火焰，血量低於 30% 時威力更強。',
          },
          RAiden: {
            name: '雷電',
            desc: '灰色機甲的利爪打擊，按 <kbd>H</kbd> 可持續連打。',
          },
          doge: {
            name: '閃避',
            desc: '粉紅愛心裝甲人物的衝刺，姿勢低到能從大多數打擊下方穿過；會在對手身旁打擊一次。',
          },
        },
        'Supers & system': {
          'Hidden En300': {
            name: '隱藏 En300',
            desc: '血量低於 30% 時：白袍少女的魔法陣，抓中後播放一長段翅膀與水的演出（否則為滑行）。',
          },
          'Temjin fly': {
            name: 'Temjin 飛行',
            desc: '白衣少女乘著巨大刀刃衝浪，空中也可使用。',
          },
          'dragon super': {
            name: '超級龍',
            desc: '兜帽人物的藍色雷龍盤繞周身。',
          },
          Raiden: { name: '雷電', desc: '紅色機甲朝斜上方發射的彈幕。' },
          EN300: {
            name: 'EN300',
            desc: '紫翼機甲衝刺，抓中後巨大的手在她身後橫掃整個場景。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    sakuya: {
      role: '女劍士',
      tag: '身穿紫衣的棕髮少女，會扮成不同的女劍士、裝甲人物或機甲；有 7 招以指令輸入的必殺技。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '她的劍斬、粉紅和服女劍士的斬擊、銀甲人物的紅色刀刃。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、紅衣少女的十字弓、紅甲人物的鎖鏈爪（能抓住遠處的對手，再把對方向上拉起）。',
          },
          Crouch: {
            name: '蹲下',
            desc: '紅衣少女的刺拳，或紫色女僕的鐮刀橫掃。',
          },
          'Hit Up': { name: '挑空', desc: '一隻巨大的泰迪熊。' },
          Chuck: { name: '投技', desc: '鐮刀抓取。' },
        },
        Specials: {
          'Dragon punch': { name: '昇龍拳', desc: '展開白色翅膀上升。' },
          FIRE: { name: '火焰', desc: '一顆火球，空中也可使用。' },
          iori: {
            name: 'IORI',
            desc: '衝刺斬，可用 <span class="motion">↓←</span><kbd>G</kbd> 追加 2 段。',
          },
          counter: { name: '反擊', desc: '架勢中抓住並摔出打中她的人。' },
          'DRAGON KICK': { name: '昇龍腳', desc: '帶著紅色刀刃衝刺。' },
          'LOW FIRE': { name: '下段火焰', desc: '長棍下段橫掃。' },
          'C C': {
            name: 'C C',
            desc: '刀刃突進，按 <span class="motion">↓→</span><kbd>H</kbd> 或 <kbd>G</kbd> 可轉為騎兵衝鋒。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'en300',
            desc: '女劍士衝刺，抓中後接機甲少女的刀刃連段。',
          },
          'super HIT UP': {
            name: '超級挑空',
            desc: '揮擊呼叫飛船；空中版為機甲俯衝衝刺。',
          },
          SPARK: { name: '火花', desc: '帶角機甲少女的刀刃衝刺。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；她的大部分招式會換成其他版本。',
          },
        },
      },
    },
    alex: {
      role: '裝甲英雄',
      tag: '戴帽子的少年，大多數招式會扮成不同的裝甲英雄或機甲；反射能把飛行道具彈回去，en300 召喚白色機甲龍。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、紅甲人物的橫劍掃、灰甲人物的長槍火砲。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、黃甲人物的雙短劍、藍甲人物的弓。',
          },
          Crouch: { name: '蹲下', desc: '紅色長槍的刺擊或橫掃。' },
          'Hit Up': { name: '挑空', desc: '一記上勾拳。' },
          Chuck: { name: '投技', desc: '鑽槍抓取。' },
        },
        Specials: {
          dragon: { name: '昇龍', desc: '上升鑽槍。' },
          Arrow: { name: '箭矢', desc: '空中限定：粉紅甲弓手射出箭矢。' },
          REFLACT: {
            name: '反射',
            desc: '手臂盾牌，將飛來的飛行道具反彈回去。',
          },
          counter: { name: '反擊', desc: '架勢中反斬打中他的人。' },
          HAOU: { name: '霸王', desc: '合體爆能槍的射擊。' },
        },
        'Supers & system': {
          en300: { name: 'en300', desc: '召喚白色機甲龍。' },
          GYSA: { name: 'GYSA', desc: '紅角機甲的 3 次劍擊。' },
          'super fire': { name: '超級火焰', desc: '紅色恐龍戰車的大砲。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的大部分招式會換成其他版本。',
          },
        },
      },
    },
    sou: {
      role: '機甲駕駛員',
      tag: '綁白頭帶的少年，會扮成黑色裝甲機甲或戴頭盔的駕駛員；EX 模式呼叫機甲獸——黑豹、獅子、鷹型噴射機與長毛象。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、士兵的出拳、機甲的機械臂拳。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '短劍斬、機甲的鐮刀橫掃、槍手的手槍射擊。',
          },
          Crouch: {
            name: '蹲下',
            desc: '紅頭盔人物的出拳，或黃頭盔人物的出拳。',
          },
          'Hit Up': { name: '挑空', desc: '駕駛員的上勾拳。' },
          Chuck: { name: '投技', desc: '機甲的抓取。' },
        },
        Specials: {
          'AKUMA jump': {
            name: '惡鬼跳躍',
            desc: '跳躍後按 <kbd>G</kbd> 或 <kbd>H</kbd> 可轉為俯衝拳或飛踢；EX 模式中為機甲的上升上勾拳。',
          },
          'Fire Kick': {
            name: '火焰踢',
            desc: '機甲的低姿步槍射擊；空中版為飛踢，EX 模式中呼叫黑豹。',
          },
          IORI: {
            name: 'IORI',
            desc: '機甲的劍斬，可用 <span class="motion">↓←</span><kbd>G</kbd> 接續。',
          },
          BK: {
            name: 'BK',
            desc: '機甲的衝刺拳；EX 模式中呼叫黃色獅子——空中版則是讓駕駛員吊著的鷹型噴射機，可用方向鍵操控最多 5 秒，按 <kbd>G</kbd>、<kbd>H</kbd> 或 <kbd>J</kbd> 放手落下。',
          },
          'MID SLASS': {
            name: '中段斬',
            desc: '機甲的劍斬；EX 模式中為跳躍重擊地面。',
          },
          'HIDDEN A': {
            name: '隱藏技 A',
            desc: '快速墊步；EX 模式中呼叫白色長毛象。',
          },
        },
        'Supers & system': {
          KOKAKEN: {
            name: '光牙劍',
            desc: '僅限血量低於 30% 時：駕駛員的劍術衝刺。',
          },
          'Command 1': { name: '指令 1', desc: '機甲的重拳連打。' },
          'Beast att': { name: '獸襲', desc: '獅子、黑豹與長毛象輪番衝鋒。' },
          SPARK: { name: '火花', desc: '化身黑色噴射機俯衝，空中也可使用。' },
          'DANKU SHOT': { name: '斷空砲', desc: '機甲的肩部加農砲。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的大部分招式會換成其他版本，其中包括呼叫機甲獸。',
          },
        },
      },
    },
    hiso: {
      role: '紅色無袖上衣少年',
      tag: '大多數招式會扮成不同的角色；他的反擊架勢會讓機槍男開火還擊，en300 消耗 3 格召喚黑暗巨人。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、西裝男子的指刺、戴眼鏡少女揮舞吸塵器的帶齒軟管。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、小丑臉少年丟出的石頭、肌肉打手的重拳。',
          },
          Crouch: { name: '蹲下', desc: '武士的劍斬，或打手的重拳。' },
          'Hit Up': { name: '挑空', desc: '一記上勾拳。' },
          Chuck: { name: '投技', desc: '小丑臉少年抓住對手後滑踢。' },
        },
        Specials: {
          'Dragon p': {
            name: '昇龍拳',
            desc: '武士的上升劍斬，空中也可使用。',
          },
          FIRE: { name: '火焰', desc: '小丑臉少年擲出的卡牌。' },
          bannaku: {
            name: 'bannaku',
            desc: '綁頭帶的刀客衝刺斬；可用超必殺技取消（消耗 2 格）。',
          },
          counter: {
            name: '反擊',
            desc: '拿著電話的架勢：架勢中受到打擊時，機槍男開火反擊。',
          },
          striker: {
            name: '援護射手',
            desc: '身後的女槍手開槍，被子彈打中的人會定在原地。',
          },
        },
        'Supers & system': {
          FISH: {
            name: '魚靈',
            desc: '西裝男子的紅皮書，書中的魚靈抓住近身的對手。',
          },
          en300: {
            name: 'en300',
            desc: '消耗 3 格：赤裸上身的刺青男子召喚黑暗巨人。',
          },
          'fly arm': {
            name: '飛拳',
            desc: '小丑臉少年的飛拳，攻擊近身的對手。',
          },
          'S Shoot': { name: '超級射擊', desc: '藍外套少年的掌心爆波。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    erus: {
      role: '黑大衣金髮人物',
      tag: '大多數招式會扮成不同的角色；她的硬幣前 7 次都能使出，之後每兩次輸入就有一次失敗；切換 EX 模式要消耗整整 1 格。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '甩動鎖鏈、藍袍人物的鎖鏈鞭、西裝男子的刀刺。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、刺蝟頭少年的滑踢、西裝男子揮公事包。',
          },
          Crouch: {
            name: '蹲下',
            desc: '綠衣少年的石板打擊，或戴帽人物的劍斬。',
          },
          'Hit Up': { name: '挑空', desc: '紅裙少女的上升拳。' },
          Chuck: { name: '投技', desc: '藍袍人物的鎖鏈。' },
        },
        Specials: {
          INATUMA: { name: '閃電', desc: '刺蝟頭少年的電擊打擊。' },
          VO5: {
            name: 'VO5',
            desc: '綠衣少年的重拳；空中版是他擲出巨石；EX 模式中她呼叫 2 名綁頭帶的少年從天而降衝鋒。',
          },
          Coin: {
            name: '硬幣',
            desc: '西裝男子彈出硬幣，前 7 次都能使出，之後每兩次輸入就有一次失敗；EX 模式中她從傳送門召喚一名白髮鐮刀戰士。',
          },
          COUNTER: {
            name: '反擊',
            desc: '少女的架勢：架勢中受到打擊時，她會還擊；EX 模式中是一本連必殺技也能應對的書。',
          },
          TELP: { name: '瞬移', desc: '刺蝟頭少年的殘影步。' },
        },
        'Supers & system': {
          'コマンド 3': {
            name: '指令 3',
            desc: '僅限血量低於 30% 時：一張卡牌，可能回復她的血量，或讓木板砸向對手。',
          },
          'lizard fly': {
            name: '蜥蜴飛撲',
            desc: '刺蝟頭少年的飛行抓取，只能抓住空中的對手。',
          },
          SCC: { name: 'SCC', desc: '近身突擊。' },
          EN300: { name: 'EN300', desc: '消耗 3 格：綁頭帶少年的重拳連打。' },
          'Super slash': { name: '超級斬', desc: '戴帽人物的鐮刀斬。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗 1 格；她的大部分招式會換成其他版本。',
          },
        },
      },
    },
    feng: {
      role: '藍髮眼鏡少年',
      tag: '大多數招式會扮成不同的角色；前衝刺中按 ↑ 是高跳，血量低於 30% 時蹲下拳、IORI 的劍與 bp 變為邪惡版。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、白衫鬥士的弦月斬、白大衣男子的手槍射擊。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、綠帽人物的高踢、紅頭巾鬥士的連踢。',
          },
          Crouch: {
            name: '蹲下',
            desc: '綁頭帶人物的雙重突刺（血量低於 30% 時為其<b>邪惡</b>版），或白衣人物帶著黑色獵犬滑行。',
          },
          'High Jump': { name: '高跳', desc: '—' },
          'Hit Up': { name: '挑空', desc: '白和服金髮少女的上升拳。' },
          Chuck: {
            name: '投技',
            desc: '戴墨鏡的赤膊男子，把對手變成草莓蛋糕。',
          },
        },
        Specials: {
          dragon: { name: '昇龍', desc: '黑色飛機頭男子的重拳。' },
          Fire: {
            name: '火焰',
            desc: '有翼少女的箭；空中版是橘色頭帶少年擲出黃色靈體。',
          },
          iori: {
            name: 'IORI',
            desc: '黑衣鬥士的長槍突刺，再次輸入 <span class="motion">↓←</span><kbd>G</kbd> 可接鉤刃與劍（血量低於 30% 時，劍為<b>邪惡</b>版）；可用超必殺技取消（消耗 2 格）。',
          },
          bp: {
            name: 'bp',
            desc: '墨鏡男子的利爪突進；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          SUCK: { name: '拉扯', desc: '白袍弓手射出細線，把對手拉過來。' },
        },
        'Supers & system': {
          EN300: { name: 'EN300', desc: '消耗 3 格：紅甲的橘髮劍士。' },
          'ICE punch': {
            name: '冰拳',
            desc: '黑袍鬥士衝刺出拳，放出一頭冰狼。',
          },
          sshoot: { name: '超級射擊', desc: '金色雙馬尾少女的大砲。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；昇龍、冰拳、超級射擊與投技會換成其他版本。',
          },
        },
      },
    },
    sean: {
      role: '綠袍光頭老僧',
      tag: '大多數招式會召喚不同的角色；前衝刺中按 ↑ 是高跳，血量低於 30% 時超級射擊變為邪惡版。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、藍髮少女的三連擊、紅髮鬥士的俯衝。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、白甲人物的爆炸符印、黑衣劍士的漩渦衝刺。',
          },
          Crouch: {
            name: '蹲下',
            desc: '斗篷人物的掃腿，或帶角人物的下段踢。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '刺蝟頭劍士的俯衝，或白兜帽人物的踢擊。',
          },
          'High Jump': { name: '高跳', desc: '—' },
          'Hit Up': { name: '挑空', desc: '—' },
          Chuck: { name: '投技', desc: '胖嘟嘟辮子人物的長舌頭。' },
        },
        Specials: {
          Dragon: {
            name: '昇龍',
            desc: '紅袍矮小男子的弦月斬；可用超必殺技取消（消耗 2 格）。',
          },
          'whip attack': {
            name: '鞭擊',
            desc: '獨眼罩男子的 5 條鞭子——按 <kbd>F</kbd> 或 <span class="motion">↓→</span><kbd>H</kbd> 抽向更遠處。',
          },
          CC: {
            name: 'CC',
            desc: '尖耳兜帽人物的紅牌，是空中也能使用的抓取技。',
          },
        },
        'Supers & system': {
          EN300: {
            name: 'EN300',
            desc: '消耗 3 格：騎著黃色野獸的騎士召喚雷電。',
          },
          SCC: { name: 'SCC', desc: '黃袍老人的抓取，可觸及整個畫面。' },
          'S Shoot': {
            name: '超級射擊',
            desc: '劍士的弦月斬波；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    gon: {
      role: '戴護目鏡的棕髮少年',
      tag: '大多數招式會換上不同生物的裝扮；前衝刺中按 ↑ 是高跳，而且只有血量低於 30% 時，他的隱藏 en300 才會叫出一名白斗篷騎士助陣。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、黃色裝甲野獸的利爪衝鋒、綠色機器人的下段抓取。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、黃色狐狸的迴旋尾擊（血量低於 30% 時為其<b>邪惡</b>版）、藍色恐龍的衝刺拳。',
          },
          Crouch: {
            name: '蹲下',
            desc: '藍狼的迴旋上勾拳，或藍兜帽龍的下段踢。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '藍色恐龍的俯衝利爪，或綠色昆蟲的踢擊。',
          },
          'High Jump': { name: '高跳', desc: '—' },
          'Hit Up': { name: '挑空', desc: '黑暗有翼惡魔的利爪。' },
          Chuck: { name: '投技', desc: '藍色金屬恐龍的大顎。' },
        },
        Specials: {
          DRAGON: {
            name: '昇龍',
            desc: '獅鬃人物的上升劍，再次輸入 <span class="motion">→↓↘</span><kbd>G</kbd> 可接<b>邪惡昇龍</b>。',
          },
          'fire ball': {
            name: '火球',
            desc: '橘色裝甲龍的黑色弦月；空中版是有翼槍手的雷球。',
          },
          DRILL: {
            name: '鑽擊',
            desc: '黃色野獸的迴旋俯衝，空中也可使用；可用超級愛心或 KUREN 反擊取消（消耗 2 格）。',
          },
          COUNTER: {
            name: '反擊',
            desc: '持續 0.4 秒的架勢：架勢中受到打擊時，他承受 2 倍傷害，接著換上 3 套服裝反擊。',
          },
          'dash move': { name: '衝刺招式', desc: '黃色野獸的衝撞。' },
        },
        'Supers & system': {
          EN300: { name: 'EN300', desc: '消耗 3 格：黃金裝甲野獸的爆裂太陽。' },
          KURENCOUNTER: {
            name: 'KUREN 反擊',
            desc: '披風槍兵的架勢，可反擊打擊。',
          },
          'Super heart': { name: '超級愛心', desc: '黃色泰迪熊的碎裂愛心。' },
          'Hidden en300': {
            name: '隱藏 en300',
            desc: '僅限血量低於 30% 時：橘髮少女召喚一名白斗篷騎士並肩作戰。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的 P2、P3、K1、蹲下與空中出拳、挑空、必殺技與超必殺技會換成其他版本。',
          },
        },
      },
    },
    kate: {
      role: '粉紅上衣藍髮少女',
      tag: '大多數招式會換上不同的裝扮；她的空中火焰會留下一顆懸浮的藍色星星，可用地面追加招式將它打落，血量低於 30% 時斬擊超必殺變為邪惡版。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、藍袍祭司的法杖突刺、紫耳女劍士的弦月斬。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、綠面具劍士的斬擊、白翼騎士將對手釘住的下段長槍突刺。',
          },
          Crouch: {
            name: '蹲下',
            desc: '粉紅頭盔少女的吐液寵物，或綠袍槍兵的下段突刺。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '寬劍下劈，或紅衣鬥士的踢擊。',
          },
          'Hit Up': {
            name: '挑空',
            desc: '白袍人物的三叉戟，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '白西裝人物的紅色準星。' },
        },
        Specials: {
          'neko punch': { name: '貓拳', desc: '貓女的上升貓掌。' },
          'Air fire': {
            name: '空中火焰',
            desc: '空中版由青綠色法師留下一顆懸浮 6 秒的藍色星星；地面上按她的空中火焰追加，會擊打星星讓它砸向下方的人（<span class="motion">↓→</span><kbd>H</kbd> 則斜向打下）；可用光束或斬擊超必殺取消空中火焰追加（消耗 2 格）。',
          },
          'DASH ATTACK': {
            name: '衝刺攻擊',
            desc: '忍者短刀衝刺穿過對手，並在她身後再打擊對手 5 次；空中版為俯衝踢。',
          },
          Counter: {
            name: '反擊',
            desc: '手持有翼少女斧頭、持續 0.3 秒的架勢：架勢中受到打擊時，她只承受 30% 傷害，並揮斧反擊。',
          },
        },
        'Supers & system': {
          en300: {
            name: 'en300',
            desc: '消耗 3 格：戴護目鏡的巫師放出黃色靈體。',
          },
          'SLASH SUPER': {
            name: '斬擊超必殺',
            desc: '弓手射箭，命中後她持戟突進；血量低於 30% 時為其<b>邪惡</b>版。',
          },
          BEAM: { name: '光束', desc: '紅衣鬥士的長光束。' },
          'Counter ATT': { name: '防禦反擊', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    remu: {
      role: '藍綠外套金髮鬥士',
      tag: '大多數招式會換上不同的裝扮；MINAMI 只有在血量 155 以下時能使出，消耗 3 格的黃金之手落點遠在他前方。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、紅白裝甲藍頭盔英雄的突進拳，以及抓住對手痛毆的跳躍抓取。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、英雄的兩段踢、他的飛踢。',
          },
          Crouch: { name: '蹲下', desc: '藍甲劍士的下段斬，或英雄的滑踢。' },
          'Air attack': {
            name: '空中攻擊',
            desc: '劍士的斬擊，或英雄的踢擊。',
          },
          'Hit Up': {
            name: '挑空',
            desc: '英雄的上勾拳，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '白紅色帶角機器人的重拳。' },
        },
        Specials: {
          tatsumaki: {
            name: '旋風',
            desc: '劍士揮劍召來灰色旋風；可用雷擊拳、念力打樁或 MINAMI 取消接續（消耗 2 格）。',
          },
          slash: {
            name: '斬擊',
            desc: '劍士的衝刺斬；空中版為俯衝斬，命中後著地時再次使出斬擊，會接一記更快的斬擊。',
          },
          JET: { name: '噴射', desc: '英雄呼叫噴射背包機器人持刃衝鋒。' },
          Drill: { name: '鑽頭', desc: '他呼叫鑽頭從地面竄出。' },
          BAKURETU: { name: '爆裂', desc: '劍士突刺後發射黃色光束。' },
        },
        'Supers & system': {
          'GOLD HAND': {
            name: '黃金之手',
            desc: '消耗 3 格：機器人攀升後挾黃金之手俯衝，落點遠在他前方，接著長時間痛毆。',
          },
          MINAMI: {
            name: 'MINAMI',
            desc: '僅限血量 155 以下（否則為鑽頭）：英雄擺出持續 1 秒的架勢——架勢中受到打擊時，他只承受 30% 傷害並反擊。',
          },
          'Phsy driver': { name: '念力打樁', desc: '機器人飛踢後接打樁摔。' },
          'Thander p': { name: '雷擊拳', desc: '機器人纏繞雷電的衝刺拳。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    rear: {
      role: '灰道服蒙面金髮鬥士',
      tag: '大多數招式會換上不同的裝扮；他的 GYSA 超必殺技會升起一顆粉紅水晶（血量低於 30% 時為 3 顆），邪惡 en3 需要血量低於 30% 且 3 格全滿。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、帶角紅色機器人的鑽臂突刺、它的旋轉打擊。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、紫藍色機器人的下段踢、它沿地面放出綠色旋風的踢擊。',
          },
          Crouch: {
            name: '蹲下',
            desc: '紅色機器人的突刺，或紫色機器人的獸首拳。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '綠胸機器人的重拳，或紫色機器人的踢擊。',
          },
          'Hit Up': {
            name: '挑空',
            desc: '藍馬的角，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '紫色巨蛇的抓取。' },
        },
        Specials: {
          SAMA: { name: 'SAMA', desc: '紫色機器人的上升盾拳，空中也可使用。' },
          'Fire ball': {
            name: '火球',
            desc: '紅色機器人的火球；可取消接 GYSA 或毒蛇終結擊（消耗 2 格）。',
          },
          'DOWN ATTACK': {
            name: '下墜攻擊',
            desc: '長距離跳躍，落地時打擊，能越過近身對手的頭頂。',
          },
          'VIPER WHIP': { name: '毒蛇鞭', desc: '紅色機器人的鞭子。' },
        },
        'Supers & system': {
          GYSA: {
            name: 'GYSA',
            desc: '紅色機器人的鐵鎚在他前方升起粉紅水晶；血量低於 30% 時為其<b>邪惡</b>版，升起 3 顆水晶。',
          },
          'VIPER FINAL': {
            name: '毒蛇終結擊',
            desc: '長鞭纏住對手後引發紫色爆炸。',
          },
          en300: {
            name: 'en300',
            desc: '消耗 3 格：巨劍斬擊，打不中站在近處的對手。',
          },
          'evil en3': {
            name: '邪惡 en3',
            desc: '僅限血量低於 30% 且有 3 格時：消耗 1 格射出綠色時鐘彈；命中後再消耗另外 2 格，化為有翼形態發射 7 道光束。',
          },
          'Counter ATT': { name: '防禦反擊', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    gigi: {
      role: '黑面罩大頭小兵',
      tag: 'FK 徽飾與骷髏條紋裝。消耗半格切換的變身型態會改變他的必殺技與 2 招超必殺技，潛地則讓他沉入地板。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、突進拳、衝刺越過對手後從背後抓住、再將其掀翻。',
          },
          'Kick chain': { name: '出腳連段', desc: '踢擊、高踢、跳步踢。' },
          Crouch: { name: '蹲下', desc: '跳躍拳或下段飛踢。' },
          'Hit Up': {
            name: '挑空',
            desc: '翻滾頭槌，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '抓住對手一起躍起，再重重砸下。' },
        },
        Specials: {
          Dragon: {
            name: '昇龍',
            desc: '上升旋轉，空中也可使用；變身型態中為跳躍攻擊，躍起抓住對手的頭。',
          },
          "K'": {
            name: "K'",
            desc: '槍托打擊，可接 <span class="motion">→</span><kbd>G</kbd> 射擊或 <span class="motion">→</span><kbd>H</kbd> 揮擊；變身型態中為 Chuck ECC，一個翻滾爆開的玩具機器人。',
          },
          DIVE: {
            name: '潛地',
            desc: '沉入地板，可用 ← 與 → 移動，按 <kbd>G</kbd> 或 <kbd>H</kbd> 冒出攻擊；變身型態中為 GIGI P 衝刺拳，可用 <span class="motion">↓←</span><kbd>G</kbd> 或 <kbd>H</kbd> 接續。GIGI P 可取消接光線槍或反擊（消耗 2 格）。',
          },
          'Bike Doge D': {
            name: '機車閃避 D',
            desc: '騎橘色機車衝鋒或飛躍，空中也可使用；變身型態中為閃避 D，沉入地板後在前方或原地冒出。機車閃避 D P 可取消接亂舞或超投技（消耗 2 格）。',
          },
        },
        'Supers & system': {
          Ranbu: {
            name: '亂舞',
            desc: '重拳連打，最後一擊可按 ↑ 或 ↓ 改為上升或下段打擊；變身型態中為光線槍，射出橫貫畫面的光束，打不中站在近處的對手。',
          },
          'S chuck': {
            name: '超投技',
            desc: '抓住對手痛毆；變身型態中為反擊架勢——架勢中受到打擊時，他以踢擊還手。',
          },
          EN3: {
            name: 'EN3',
            desc: '消耗 3 格：金髮面具女子率領大群 GIGI 蜂擁衝鋒。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: '防禦中消耗 1 格發動；以站防擋下重攻擊後，則要同時按 <kbd>G</kbd> 與 <kbd>H</kbd>。',
          },
          'Change form': {
            name: '變身型態',
            desc: '進出各消耗半格；他的必殺技與 2 招超必殺技會改變。',
          },
        },
      },
    },
    sww: {
      role: '紅衣紅髮少年',
      tag: '每一招都換上不同的鎧甲，血量 30% 以下時披上黃金鎧甲；此時消耗 2 格的翻轉墜擊會讓雙方同時 KO，治癒則回復 160 血量。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '刺拳、突進拳、衝刺穿過對手並在身後留下一陣連打。',
          },
          'Kick chain': { name: '出腳連段', desc: '踢擊、高踢、長鎖鏈鞭打。' },
          Crouch: { name: '蹲下', desc: '火焰拳或滑鏟掃腿。' },
          'Hit Up': { name: '挑空', desc: '上升拳，命中後按 ↑ 可追擊到空中。' },
          Chuck: { name: '投技', desc: '抓取後投擲。' },
        },
        Specials: {
          'Dragon P': { name: '昇龍拳', desc: '上升上勾拳（EX：飛膝擊）。' },
          'ICE Punch': {
            name: '冰拳',
            desc: '帶冰晶火花的重拳（EX：衝刺穿過對手）。',
          },
          'Chain att': {
            name: '鎖鏈攻擊',
            desc: '橫貫畫面的鎖鏈鞭打，命中後短時間內再次使出可再抽一下（EX：EX 鎖鏈，旋轉鎖鏈——架勢中受到打擊時，他抽鞭還擊）。',
          },
          Ryuseiken: {
            name: '流星拳',
            desc: '重拳連打，可按 <span class="motion">↓→</span><kbd>G</kbd> 追加衝刺連打；空中版為火焰之鳥（EX：光之拳橫飛過畫面）。可取消接超級流星拳、神龍或反擊鎖鏈（消耗 2 格）。',
          },
        },
        'Supers & system': {
          'SUPER RSK': {
            name: '超級流星拳',
            desc: '天馬加持下的連打（EX：Gysa，冰爆會從站在近處的對手身旁飛過）。',
          },
          'GOD DRAGON': { name: '神龍', desc: '衝鋒上勾拳（EX：上升的龍）。' },
          'COUNTER CHAIN': {
            name: '反擊鎖鏈',
            desc: '架勢：架勢中受到打擊時，他抽鞭還擊（EX：衝刺鎖鏈鞭打）。',
          },
          EN300: { name: 'EN300', desc: '消耗 3 格：展翼衝鋒橫貫整個畫面。' },
          Healing: {
            name: '治癒',
            desc: '僅限血量 30% 以下時：回復 160 點血量。',
          },
          'ROLL CRASH': {
            name: '翻轉墜擊',
            desc: '同樣僅限血量 30% 以下時：抓住對手躍起後墜落，雙方同時倒下（KO）。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的必殺技與 3 招超必殺技會改變。',
          },
        },
      },
    },
    ogi: {
      role: '白髮綠臂壯漢',
      tag: '大多數招式會換上不同的機器人裝甲，或紅色披風大衣；他的玫瑰攻擊落在遠處並扣掉 35 能量，血量 30% 以下時第 3 腳是更長的一頓痛毆。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '連續 3 拳、拋出鉤子、衝刺揮鎖鏈鞭。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、衝刺斬、抓住後痛毆（血量 30% 以下時打得更久）。',
          },
          Crouch: { name: '蹲下', desc: '長距離盾刺，或一陣爆破。' },
          'Hit Up': {
            name: '挑空',
            desc: '西洋劍突刺，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '抓取後投擲。' },
        },
        Specials: {
          Dragon: { name: '昇龍', desc: '上升利爪。' },
          'Crush attack': {
            name: '衝撞攻擊',
            desc: '盾牌衝撞衝刺；空中版為俯衝。',
          },
          'Rose attack': {
            name: '玫瑰攻擊',
            desc: '玫瑰以高弧線拋出、落在遠處，命中會扣掉對手 35 能量。',
          },
          'fire p': {
            name: '火焰拳',
            desc: '直線砲擊；可取消接超級射擊、SCC 或超級衝撞（消耗 2 格）。',
          },
          'FIRE K': { name: '火焰腳', desc: '一路彈跳前進的砲彈。' },
        },
        'Supers & system': {
          's shoot': { name: '超級射擊', desc: '巨型砲擊，空中也可使用。' },
          SCC: {
            name: 'SCC',
            desc: '近距離：抓取後以光束軍刀突刺，可按 <span class="motion">↓→</span><kbd>H</kbd> 追加上勾拳，或按 <span class="motion">→↓←</span><kbd>H</kbd> 追加投擲；較遠距離：躍向對手痛毆。',
          },
          'S Crush': { name: '超級衝撞', desc: '盾牌衝撞衝刺，再追加 4 次。' },
          EN300: {
            name: 'EN300',
            desc: '消耗 3 格：高弧線拋出爆破彈，近身的對手會被飛越，靠近牆邊時則落點偏短。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    ziro: {
      role: '藍綠髮青年',
      tag: '大多數招式會召來不同的機器人裝甲；血量 30% 以下時他的火球一次射出 2 發，血量低於 30% 時雙重射擊以雙重光束橫掃整個畫面。',
      sections: {
        'Movement & basics': {
          'Punch chain': {
            name: '出拳連段',
            desc: '出拳、斗篷機器人的鐮刀揮擊、龍臂機器人的三叉戟連打。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '踢擊、槍手機器人的旋轉掃射、帶角機器人的鞭打。',
          },
          Crouch: { name: '蹲下', desc: '機槍連射，或下段鞭打。' },
          'Hit Up': {
            name: '挑空',
            desc: '少女的上升踢，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '抓取後投擲。' },
        },
        Specials: {
          'Fire Ball': {
            name: '火球',
            desc: '飛行中加速的砲彈，血量 30% 以下時射出 2 發（EX：有翼機器人的上升斬）。',
          },
          'nataku p': {
            name: '哪吒拳',
            desc: '龍臂向斜上方刺出，或按 <span class="motion">←↓↙</span><kbd>H</kbd> 筆直刺出（EX：斗篷機器人的衝鋒）；可取消接飛彈齊射或亂舞（消耗 2 格）。',
          },
          telepot: {
            name: '瞬移',
            desc: '遁入黑色斗篷下消失，從對手身邊出現；或用 <span class="motion">↓←</span><kbd>G</kbd> 出現在空中。',
          },
          IORI3HIT: {
            name: 'IORI 3 連擊',
            desc: '有翼機器人的衝刺斬，可按 <span class="motion">↓→</span><kbd>G</kbd> 再追加 2 次；空中版是朝地板射擊（EX：火球；空中版為旋轉）。',
          },
          CC: {
            name: 'CC',
            desc: '抓取後連打，再跳起摔下（EX：三叉戟連打）。',
          },
        },
        'Supers & system': {
          'MISS ALL': {
            name: '飛彈齊射',
            desc: '槍手機器人的子彈與飛彈彈幕（EX：有翼機器人的光束）。',
          },
          RAMBU: {
            name: '亂舞',
            desc: '衝刺後由各機器人輪番連打（EX：抓取版）。',
          },
          EN300: {
            name: 'EN300',
            desc: '消耗 3 格：有翼機器人升空傾瀉光束雨，空中也可使用（EX：俯衝斬）。',
          },
          'TWIN SHOT': {
            name: '雙重射擊',
            desc: '僅限血量低於 30% 時：雙重光束橫掃整個畫面（否則為 CC）。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
          'EX Mode': {
            name: 'EX 模式',
            desc: '進出各消耗半格；他的必殺技與超必殺技會改變。',
          },
        },
      },
    },
    masa: {
      role: '紅鎧金髮駕駛員',
      tag: '揮舞紫色斧頭，使出最重的打擊時會膨脹成更大的機器人；他的 SCC 超必殺技是抓取後由大型機器人痛毆，再摔向牆壁。',
      sections: {
        'Movement & basics': {
          'Axe swing': {
            name: '揮斧',
            desc: '揮舞斧頭；立刻再按 <kbd>G</kbd> 或 <kbd>H</kbd> 連揮兩次，之後第 3 下按 <kbd>G</kbd>，或按 <kbd>H</kbd> 接跳劈。',
          },
          Crouch: {
            name: '蹲下',
            desc: '沿地板彈跳的手榴彈，或下段斧頭橫掃。',
          },
          'Air attack': { name: '空中攻擊', desc: '揮斧或開槍。' },
          'Hit Up': {
            name: '挑空',
            desc: '上升斧斬，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '抓住對手後由大型機器人痛毆。' },
        },
        Specials: {
          SHORYU: {
            name: '昇龍',
            desc: '上升上勾拳，可按 <span class="motion">→↓↘</span><kbd>G</kbd> 再追加 2 次，空中也可使用。',
          },
          '3Fire': {
            name: '3 連發射',
            desc: '踢擊同時射出飛彈，按 → 加 <kbd>H</kbd> 射出第 2、第 3 發。',
          },
          '3HIT': {
            name: '3 連擊',
            desc: '斧頭連擊，可按 <span class="motion">↓←</span><kbd>G</kbd> 再追加 2 次；可取消接 SCC 或超級亂舞（消耗 2 格）。',
          },
          'BANDO BOX': {
            name: '爆彈盒',
            desc: '火箭筒榴彈劃弧飛出後爆炸，可按 <span class="motion">↓←</span><kbd>H</kbd> 再射 2 次。',
          },
        },
        'Supers & system': {
          'RAMBU SUP': {
            name: '超級亂舞',
            desc: '衝刺後由其他角色的影子輪番連打。',
          },
          SCC: { name: 'SCC', desc: '抓取後由大型機器人痛毆，再摔向牆壁。' },
          MESATSU: {
            name: '滅殺',
            desc: '消耗 3 格：衝刺抓取，接著一陣閃光連打。',
          },
          'Counter Attack': { name: '防禦反擊', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    times: {
      role: '帶著兩道分身的金髮駕駛員',
      tag: '和 MASA 一樣身穿紅色鎧甲、揮舞紫色斧頭的金髮駕駛員；衝刺時帶著自己的 2 道分身，沒有挑空、投技、二段跳、空中衝刺與防禦反擊。',
      sections: {
        'Movement & basics': {
          'Dashing axe swing': {
            name: '衝刺揮斧',
            desc: '打擊 3 次；可取消接 <kbd>J</kbd> 或必殺技。',
          },
          Grenade: { name: '手榴彈', desc: '高拋出去，沿地板彈跳。' },
          'Heavy axe swing': {
            name: '重揮斧',
            desc: '震動畫面，站立或蹲下皆可使出；可取消接必殺技。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 或 <kbd>J</kbd> 揮斧；<kbd>H</kbd> 向斜下方開 2 槍。',
          },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑；按 ↑ 高高躍起。沒有挑空、投技、二段跳與空中衝刺。',
          },
        },
        Specials: {
          SHORYU: { name: '昇龍', desc: '向前上升的弦月斬。' },
          FIRE: { name: '火焰', desc: '橫飛過畫面的粉紅弦月。' },
          'DASH P': {
            name: '衝刺拳',
            desc: '帶著自己的 2 道分身衝刺揮擊；可取消接超必殺技。',
          },
        },
        'Supers & system': {
          Rambu: {
            name: '亂舞',
            desc: '鎧甲爆散後衝刺，接其他角色影子的連打。',
          },
          SB: { name: 'SB', desc: '呈扇形高拋 15 顆手榴彈。' },
          MESATSU: {
            name: '滅殺',
            desc: '消耗 3 格：特寫演出後衝刺抓取，接一陣連打。',
          },
        },
      },
    },
    fivetimes: {
      role: '3-TIMES 的指揮官形態',
      tag: '和 3-TIMES 同一格、藏在其後的指揮官（按 EX 翻面）。血量 400、5 格（從選單進行的 Vs. CPU 回合開始時已蓄滿 4 格）、削血 30%、腿腳更快，地面 G、H、J 命中或被防禦都能取消接必殺技或超必殺技。',
      sections: {
        'Movement & basics': {
          'Dashing axe swing': {
            name: '衝刺揮斧',
            desc: '連續揮斧 5 次，每擊造成 15 點傷害。命中或被防禦後可取消接 <kbd>J</kbd>、必殺技或超必殺技。',
          },
          Grenade: {
            name: '手榴彈',
            desc: '連續投出 5 顆沿地面彈跳的手榴彈，每顆造成 15 點傷害。收招前命中或被防禦可取消接必殺技或超必殺技。',
          },
          'Heavy axe swing': {
            name: '重揮斧',
            desc: '站立或蹲下皆可使出，連打 5 段並震動畫面。命中或被防禦可取消接必殺技或超必殺技。',
          },
          'SKY CLEAVER': {
            name: '裂空斧',
            desc: '向上揮斧挑空對手，造成 35 傷害。命中後按 ↑ 跳起追擊，再按 <kbd>G</kbd> 追加 5 段。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 或 <kbd>J</kbd> 揮斧連打 5 段。<kbd>H</kbd> 朝斜下方開兩槍，第一槍 2 段，第二槍 3 段。',
          },
          Run: {
            name: '奔跑',
            desc: '步行與奔跑都比 3-TIMES 快 30%。按住 → 持續奔跑；按 ↑ 高高躍起。沒有投技、二段跳與空中衝刺。',
          },
          'THE WAKE': {
            name: '殘影',
            desc: '原地留下靜止的紅色分身（奔跑與後撤步合計每秒最多 1 個）；赤色航跡、彗星昇斬與「一」至「四」各段也會各留 1 個，五倍速期間其他攻擊與衝刺也會留下分身。「集結」和「五！」只會召回分身，不會留下新分身。格數不足而使不出的超必殺技（NO SUPER）也不會留下分身。最多 4 個，各停留 4 秒；打不到，被召喚前毫無動作。4 個到齊時 ×5 亮起。',
          },
        },
        Specials: {
          'RED WAKE': {
            name: '赤色航跡',
            desc: '衝刺揮斧連打 5 段，在起點留下分身。命中時可取消接超必殺技。直到揮斧的第一瞬間皆為無敵。合計造成 50 傷害。被防住時削血 15，收招較慢。',
          },
          'COMET RISE': {
            name: '彗星昇斬',
            desc: '原地留下分身，連續斬出 5 道上升的弦月，每擊造成 20 點傷害，最後一擊將對手挑空。起手時無敵，放出第一道弦月後可取消接超必殺技。',
          },
          FIRE: {
            name: '火焰',
            desc: '連續發射 5 道粉紅弦月，每擊造成 20 點傷害，飛行速度比 3-TIMES 快 15%。',
          },
          'CATCH UP': {
            name: '集結',
            desc: '分身沿直線返回本體，合計分攤 5 段攻擊，沒碰到對手的分身不計。叫回 4 個分身時，最後命中的分身會擊倒對手。往遠離本體的方向防禦。每個分身合計造成 50 傷害。',
          },
          'ONE · TWO · THREE · FOUR · FIVE!': {
            name: '一・二・三・四・五！',
            desc: '每招命中或被防禦後按 <kbd>H</kbd> 接下一招。依序為跳步劈斬、迴旋斬、下段橫掃、躍過對手的斬擊、分身打飛對手。每招 5 段，全中共 25 段。中途停手可保留分身。',
          },
        },
        'Supers & system': {
          'FIVE TIMES FASTER': {
            name: '五倍速',
            desc: '5 秒內，步行與奔跑速度提升至 1.5 倍，面甲與飾條發光，身後拖出紅色軌跡。攻擊、衝刺、必殺技與超必殺技會在出招處留下分身，但「集結」、「五！」、「五重再生」和格數不足的超必殺技（NO SUPER）除外。只有在這 5 秒內，「集結」的收招時間才會和「五！」一樣長。',
          },
          'FIVEFOLD REBIRTH': {
            name: '五重再生',
            desc: '吸收所有待命分身。經過發動演出，5 次回復會在輸入後 0.9 秒完成。每次回復 6 點 HP，每吸收 1 個分身，每次再多回復 1 點（合計 30～50 點）。前 0.3 秒無敵，之後受擊會中斷回復。',
          },
          'PIN 5': {
            name: '五連引爆',
            desc: '將場上分身變成炸彈，缺少的數量由本體周圍補足。每次必定有 5 顆炸彈同時大範圍引爆，每顆造成 120 傷害；同一次引爆最多只有 2 顆能命中同一名對手，合計上限 240。往遠離本體的方向防禦。',
          },
          SB: {
            name: 'SB',
            desc: '連續投擲 5 波手榴彈，每波 15 顆，共 75 顆。建議在中遠距離施放。',
          },
          'FIVE-POINT COMET': {
            name: '五芒彗星',
            desc: '消耗 3 格：無法防禦的衝刺抓取。抓中後，場上的分身消耗掉，四個新分身出現在圍住對手的星形各頂點，與本體依次穿過對手，最後一記弦月將其擊倒，合計約 200 血量。最後的衝擊波從本體向左右各延伸半個畫面，對被抓對手以外的敵人造成 5 連擊，每擊 48 點傷害（合計 240 點）。',
          },
        },
      },
    },
    zenka: {
      role: '紅大衣銀髮女子',
      tag: '以小刀戰鬥並呼叫機器人——藍色鑽頭機器人、紅色機器人和她自己的紫色鎧甲；En300 的抓取會剝掉對手衣物，造成 260 血量傷害。',
      sections: {
        'Movement & basics': {
          'Knife slash': {
            name: '小刀斬擊',
            desc: '<kbd>G</kbd> 衝刺刀斬，<kbd>H</kbd> 踏步刀斬；命中後，<kbd>G</kbd> 接藍色機器人的劍突刺，<kbd>H</kbd> 接紅色機器人的鑽頭連打，之後再按 <kbd>G</kbd> 接藍色機器人的上段揮擊，或按 <kbd>H</kbd> 接紅色機器人的揮劍。',
          },
          Crouch: {
            name: '蹲下',
            desc: '按 <kbd>G</kbd> 為藍色機器人的下段突刺，按 <kbd>H</kbd> 為紅色機器人沿地板滾動的鑽頭。',
          },
          'Air attack': { name: '空中攻擊', desc: '機器人的揮擊。' },
          'Double jump / air dash': {
            name: '二段跳／空中衝刺',
            desc: '她可以二段跳與空中衝刺。',
          },
          'Hit Up': {
            name: '挑空',
            desc: '紅色機器人的上升斬，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: {
            name: '投技',
            desc: '藍色機器人以劍刺穿對手，可按 <span class="motion">↓↘→</span><kbd>H</kbd> 追加紅色機器人的跳躍旋轉。',
          },
        },
        Specials: {
          'Dragon P': {
            name: '昇龍拳',
            desc: '紅色機器人的上升斬，空中也可使用。',
          },
          'FIRE BALL': {
            name: '火球',
            desc: '紫色鎧甲橫貫畫面的斬擊；可取消接亂舞或大車輪（消耗 2 格）。',
          },
          'the new move': { name: '新招式', desc: '衝鋒後以巨劍突刺。' },
        },
        'Supers & system': {
          Ranbu: {
            name: '亂舞',
            desc: '抓住對手，由兩台機器人連打，最後由她親自補上一斬。',
          },
          DAISHARIN: { name: '大車輪', desc: '擲出巨劍，旋轉飛出後返回。' },
          En300: {
            name: 'En300',
            desc: '消耗 3 格：先出現警告標示，接著持巨劍躍起墜下，抓中後先剝掉對手衣物、造成 260 點血量傷害，再把對手拋飛。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    zmega: {
      role: '黑背心八字鬍打手',
      tag: '按一個鍵即可變身為 Shin Z，以血量換取能量；他能二段跳與空中衝刺，沒有挑空與防禦反擊。',
      sections: {
        'Movement & basics': {
          'Palm / spin kick': {
            name: '掌擊／迴旋踢',
            desc: '打擊 2 次的突進掌擊，以及踏步迴旋踢，站立或蹲下皆可。',
          },
          'Air attack': { name: '空中攻擊', desc: '一拳與一腳。' },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 高高躍起；Shift 加 ← 後跳。他可以二段跳與空中衝刺。沒有挑空與防禦反擊。',
          },
          Chuck: { name: '投技', desc: '抓住對手痛毆，最後一擊打飛。' },
        },
        Specials: {
          SAMA: { name: 'SAMA', desc: '上升翻身踢，空中也可使用。' },
          'Fire BALL': { name: '火球', desc: '彈跳 2 次後沿地板滾動的火球。' },
          GIGA: {
            name: 'GIGA',
            desc: '以發光手掌開路衝刺，將對手一路推到畫面邊緣。',
          },
          REFLACT: {
            name: '反射',
            desc: '圓盾推擊；這個角色的版本不會反彈飛行道具。',
          },
        },
        'Supers & system': {
          GAISA: {
            name: 'GAISA',
            desc: '分 3 個階段蓄力，按 <kbd>G</kbd> 會以當時達到的階段放出氣波；一直不按，他就會倒下。',
          },
          SGIGA: { name: '超級 GIGA', desc: '更大型的 GIGA。' },
          'AKUMA SP': {
            name: '惡鬼 SP',
            desc: '消耗 3 格：衝刺抓取，接著閃光風暴造成 250 傷害。Shin Z 即使格數不足也能發動。',
          },
          'TYPE CHANGE': {
            name: '型態轉換',
            desc: '變身為 Shin Z，以血量換取能量：每 0.1 秒扣 1 點血量，能量上升 15，招式變為 Shin 版本。再按一次可變回原樣，之後能量固定為 0，直到下次變身。',
          },
        },
      },
    },
    alpha: {
      role: '纏著鎖鏈的白衣少年',
      tag: '輪番以 4 套鎧甲作戰——白虎鎧、綠色騎士鎧、帶蛇的紅鎧與有翼藍鎧；NC 命中後可消耗 2 格取消接蛇焰、亂舞或 SCC。',
      sections: {
        'Movement & basics': {
          'Chained punch / kick': {
            name: '連段拳／腳',
            desc: '連段拳與一記踢擊；命中後，<kbd>G</kbd> 接白虎鎧的拳擊，<kbd>H</kbd> 接紅鎧的踢擊，之後按 <kbd>G</kbd> 接藍鎧的翼斬，或按 <kbd>H</kbd> 接騎士的盾擊。',
          },
          Crouch: {
            name: '蹲下',
            desc: '下加 <kbd>G</kbd> 為白虎的利爪揮擊，加 <kbd>H</kbd> 為騎士的盾；<span class="motion">↘</span><kbd>G</kbd> 為騎士的上升打擊。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 為藍鎧的斬擊，<kbd>H</kbd> 為紅鎧的踢擊，<span class="motion">↘</span><kbd>H</kbd> 為它的俯衝踢。',
          },
          'Double jump / air dash': {
            name: '二段跳／空中衝刺',
            desc: '他可以二段跳與空中衝刺。',
          },
          'Hit Up': {
            name: '挑空',
            desc: '紅鎧的蛇，命中後按 ↑ 可追擊到空中。',
          },
          Chuck: { name: '投技', desc: '藍鎧抓住對手後接光束。' },
        },
        Specials: {
          CC: { name: 'CC', desc: '騎士突進抓取後投擲。' },
          Munt: { name: '石柱', desc: '在前方遠處從地板刺出一根岩柱。' },
          NC: {
            name: 'NC',
            desc: '白虎的連續打擊，可按 <span class="motion">↓←</span><kbd>G</kbd> 再追加 2 次；NC 命中後可取消接蛇焰、亂舞或 SCC（消耗 2 格）。',
          },
        },
        'Supers & system': {
          'SNAKE FIRE': { name: '蛇焰', desc: '巨蛇的打擊。' },
          'RYUON HASANKEN': {
            name: '龍王破山劍',
            desc: '消耗 3 格：藍鎧跟在火龍後方飛衝而出。',
          },
          Rambu: { name: '亂舞', desc: '白虎撲向對手後接長串連打。' },
          'NEW EN3': { name: '新 EN3', desc: '消耗 3 格：火柱。' },
          SCC: { name: 'SCC', desc: '騎士抓取後打浮，再摔下。' },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    shinz: {
      role: '黑背心八字鬍打手',
      tag: '永遠維持 Shin Z 型態的 Z-MEGA；基本攻擊命中後可接 H、必殺技或超必殺技，SAMA、火球、反射或 GAISA 命中後可用超必殺技取消。他能二段跳與空中衝刺。',
      sections: {
        'Movement & basics': {
          'Palm / spin kick': {
            name: '掌擊／迴旋踢',
            desc: '打擊 2 次的突進掌擊，以及踏步迴旋踢，站立或蹲下皆可；命中後可接 <kbd>H</kbd>、必殺技或超必殺技。',
          },
          'Air attack': { name: '空中攻擊', desc: '一拳與一腳。' },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 高高躍起；Shift 加 ← 後跳。他可以二段跳與空中衝刺。沒有挑空與防禦反擊。',
          },
          Chuck: { name: '投技', desc: '抓住對手痛毆，最後一擊打飛。' },
        },
        Specials: {
          SAMA: {
            name: 'SAMA',
            desc: '上升翻身踢，空中也可使用，空中可按 <span class="motion">→↓↘</span><kbd>H</kbd> 再踢一次；命中後可用超必殺技取消。',
          },
          'Fire BALL': {
            name: '火球',
            desc: '高速直線火球；命中後可用超必殺技取消。',
          },
          GIGA: {
            name: 'GIGA',
            desc: '以發光手掌開路衝刺，將對手一路推到畫面邊緣。',
          },
          REFLACT: {
            name: '反射',
            desc: '圓盾推擊，碰到飛行道具時會把盾牌甩出去反擊；命中後可用超必殺技取消。',
          },
          GAISA: { name: 'GAISA', desc: '藍色氣波；命中後可用超必殺技取消。' },
        },
        'Supers & system': {
          'KAISA SUPER': {
            name: 'KAISA 超必殺',
            desc: '他的巨大幽靈頭顱橫衝整個畫面。',
          },
          SGIGA: { name: '超級 GIGA', desc: '更大型的 GIGA。' },
          'AKUMA SP': {
            name: '惡鬼 SP',
            desc: '消耗 3 格：衝刺抓取，接著閃光風暴造成 250 傷害。',
          },
        },
      },
    },
    zaku: {
      role: '200 血量的矮胖綠色小兵',
      tag: '只有 200 血量的小兵，揮舞紫色斧頭、拋擲手榴彈；他沒有二段跳、空中衝刺、挑空與投技。',
      sections: {
        'Movement & basics': {
          'Axe swing': {
            name: '揮斧',
            desc: '揮舞紫色斧頭，站立或蹲下皆可；命中後可取消接衝刺拳或超必殺技。',
          },
          Grenade: {
            name: '手榴彈',
            desc: '高拋出去，每次彈得愈來愈低，落地處爆炸。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 揮斧，<kbd>H</kbd> 開槍。',
          },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 高高躍起；Shift 加 ← 後跳。沒有二段跳、空中衝刺、挑空與投技。',
          },
        },
        Specials: {
          'DASH P': {
            name: '衝刺拳',
            desc: '衝刺揮斧；命中後可取消接超必殺技。',
          },
        },
        'Supers & system': {
          'Super P': { name: '超級 P', desc: '4 次衝刺揮擊，第 5 下更強。' },
          'Super K': { name: '超級 K', desc: '5 顆手榴彈。' },
        },
      },
    },
    pachelo: {
      role: '200 血量的黃色小精靈機器人',
      tag: '只有 200 血量的小精靈機器人，不奔跑而是滾動前進；翻滾衝撞命中或被防禦時會把他彈開，G 或 H 命中後可取消接必殺技或超必殺技。',
      sections: {
        'Movement & basics': {
          'Spiked fist / kick': {
            name: '尖刺拳／腳',
            desc: '以尖刺拳頭出拳（站立或蹲下皆可），或踢擊；命中後，兩者都可取消接必殺技或超必殺技。',
          },
          'Air attack': { name: '空中攻擊', desc: '兩者都是踩踏。' },
          'Shift roll': {
            name: 'Shift 翻滾',
            desc: '按住 → 持續翻滾，按 ↑ 高高躍起；Shift 加 ← 後跳。沒有二段跳、空中衝刺、挑空與投技。',
          },
        },
        Specials: {
          Roll: {
            name: '翻滾衝撞',
            desc: '蓄力翻滾衝撞，空中也可使用；命中或被防禦時會彈開。',
          },
          Electric: {
            name: '電擊',
            desc: '劈啪作響的電球，只要在 0.2 秒內再按 <kbd>G</kbd> 就會持續放電。',
          },
        },
        'Supers & system': {
          'Super roll': {
            name: '超級翻滾',
            desc: '翻滾，方向依發動時按住的方向決定（地面上按下方無效）。',
          },
        },
      },
    },
    golf: {
      role: '300 血量的矮胖藍色小兵',
      tag: '擁有 300 血量的小兵，以發光劍斬擊、用鞭子抽打；G 命中後可取消接 H、必殺技或超必殺技；沒有二段跳、空中衝刺、挑空與投技。',
      sections: {
        'Movement & basics': {
          'Sword slash': {
            name: '劍斬',
            desc: '以發光劍斬擊 2 次，站立或蹲下皆可；命中後可取消接 <kbd>H</kbd>、必殺技或超必殺技。',
          },
          Whip: {
            name: '揮鞭',
            desc: '甩出鞭子；命中後可取消接必殺技或超必殺技。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 斬擊，<kbd>H</kbd> 開指槍；命中後，空中的 <kbd>G</kbd> 可取消接 <kbd>H</kbd>。',
          },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 高高躍起；Shift 加 ← 後跳。沒有二段跳、空中衝刺、挑空與投技。',
          },
        },
        Specials: {
          'Sp P': {
            name: '必殺 P',
            desc: '4 次衝刺斬擊；命中後可取消接超必殺技。',
          },
          'Sp K': {
            name: '必殺 K',
            desc: '下段抽擊接上段抽擊；命中後可取消接超必殺技。',
          },
        },
        'Supers & system': {
          'Super P': { name: '超級 P', desc: '6 次鞭打與 1 記長突刺。' },
        },
      },
    },
    asura: {
      role: '僅 300 血量的兜帽打手',
      tag: '只有 300 血量的兜帽打手，出拳與出腳都是三連發；他的龍捲旋風腳會上升並向前飄移。沒有二段跳、空中衝刺、挑空與投技。',
      sections: {
        'Movement & basics': {
          'Triple jab / triple kick': {
            name: '三連刺拳／三連踢',
            desc: '<kbd>G</kbd> 刺拳 3 下，<kbd>H</kbd> 踢 3 下；命中後，<kbd>G</kbd> 可取消接 <kbd>H</kbd>、必殺技或超必殺技，<kbd>H</kbd> 可取消接必殺技或超必殺技。',
          },
          Crouch: {
            name: '蹲下',
            desc: '跳步上勾拳，以及向前突進的跳步踢；命中後，兩者都可取消接必殺技或超必殺技（以空中版發動）。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '一拳與一腳；命中後，兩者都可取消接必殺技或超必殺技（以空中版發動）。',
          },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 高高躍起；Shift 加 ← 後跳。沒有二段跳、空中衝刺、挑空與投技。',
          },
        },
        Specials: {
          Tatumaki: {
            name: '龍捲旋風腳',
            desc: '上升並向前飄移的迴旋踢，空中也可使用；命中後可取消接超必殺技。',
          },
        },
        'Supers & system': {
          'Shinku TATU': {
            name: '真空龍捲旋風腳',
            desc: '上升的踢擊旋風，把對手捲在身邊帶上去，空中也可使用。',
          },
        },
      },
    },
    ttro: {
      role: '820 血量的灰色巨大龍貓',
      tag: '擁有 820 血量的巨大龍貓，腳步會震動畫面；他撐著雨傘二段跳與空中衝刺，沒有挑空與防禦反擊。',
      sections: {
        'Movement & basics': {
          'Arm swipe / claw': {
            name: '揮臂／爪擊',
            desc: '長距離揮臂與大範圍爪擊，站立或蹲下皆可；命中後，兩者都可取消接必殺技（CC 僅限遠距離）或超級火焰。',
          },
          'Belly bounce': {
            name: '肚皮彈跳',
            desc: '下加 <kbd>G</kbd>：向前彈跳的肚皮撞擊。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '<kbd>G</kbd> 在胸口高度揮擊，<kbd>H</kbd> 俯衝啃咬；命中後，兩者都可取消接二段跳或空中衝刺。',
          },
          Hop: {
            name: '小跳',
            desc: 'Shift 向前小跳，Shift 加 ← 向後小跳；他撐著雨傘二段跳與空中衝刺。沒有挑空與防禦反擊。',
          },
          Chuck: { name: '投技', desc: '抓取後投擲。' },
        },
        Specials: {
          'DASH P': {
            name: '衝刺拳',
            desc: '衝刺揮擊；命中後可取消接衝刺爪。',
          },
          Fire: {
            name: '火焰',
            desc: '他口中的少女發射一顆熾熱火球，打擊點遠在他前方。',
          },
          'DASH K': { name: '衝刺爪', desc: '衝刺爪擊。' },
          CC: { name: 'CC', desc: '近身：抓取後躍起摔下。' },
        },
        'Supers & system': {
          SCC: {
            name: 'SCC',
            desc: '近身：抓取後兩次跳摔，再一次更高的跳摔，造成 200 傷害。',
          },
          'SUPER FIRE': { name: '超級火焰', desc: '5 顆熾熱火球。' },
          EN300: {
            name: 'EN300',
            desc: '消耗 3 格：一通電話叫來一輛黃色汽車橫衝全場。',
          },
        },
      },
    },
    astroman: {
      role: '780 血量的魁梧少年機器人',
      tag: '擁有 780 血量、肌肉發達的少年機器人，腳步會震動畫面；他的 Shift 是可持續懸浮的火箭衝刺，沒有挑空與防禦反擊。',
      sections: {
        'Movement & basics': {
          'Jab / stepping kicks': {
            name: '刺拳／踏步踢',
            desc: '一記刺拳與兩記踏步踢；命中後，兩者都可取消接必殺技（C 投技除外）或超必殺技（S CC 除外）。',
          },
          'Rushing punch / leaping kick': {
            name: '突進拳／飛躍踢',
            desc: '下加 <kbd>G</kbd> 為突進拳，下加 <kbd>H</kbd> 為飛躍踢。',
          },
          'Air attack': {
            name: '空中攻擊',
            desc: '兩者都向前方打擊，二段跳、空中衝刺或衝刺後會改為其他版本；命中後，兩者都可取消接二段跳、空中衝刺或跳躍攻擊。',
          },
          'Rocket dash': {
            name: '火箭衝刺',
            desc: '按住 → 時持續懸浮的火箭衝刺；Shift 加 ← 向後衝。他可以二段跳與空中衝刺。沒有挑空與防禦反擊。',
          },
          Chuck: { name: '投技', desc: '抓住對手後火箭飛躍再摔下。' },
        },
        Specials: {
          'Jump att': {
            name: '跳躍攻擊',
            desc: '火箭飛躍，落地爆炸，空中也可使用。',
          },
          Punch: { name: '拳擊', desc: '火箭飛拳。' },
          'ASS GUN': { name: '屁股機槍', desc: '從屁股的機槍射出 5 發子彈。' },
          'C Chuck': {
            name: 'C 投技',
            desc: '近身：抓住對手親吻，回復自己 60 點血量。',
          },
        },
        'Supers & system': {
          'S CC': {
            name: 'S CC',
            desc: '消耗 3 格：近身抓住對手，膝擊、爆炸加親吻，回復自己 50 點血量，造成 300 傷害。',
          },
          'SUPER P': { name: '超級拳', desc: '巨大的黑色火箭拳。' },
          'ASS GUN SUPER': {
            name: '超級屁股機槍',
            desc: '從屁股射出的光束，從他身前不遠處開始，共打擊 20 次。',
          },
        },
      },
    },
    yinan: {
      role: '450 血量的狼女',
      tag: '借用鎧甲、機甲與各種裝扮的狼女，消耗半格在一般與 EX 型態間切換；血量低於 150 時，她的吞食會躍起抓住跳躍中的對手並回復自己的血量。',
      sections: {
        'Movement & basics': {
          'Punch / kick chain': {
            name: '出拳／出腳連段',
            desc: '一記拳與一記腳，命中後都可按 <kbd>G</kbd> 或 <kbd>H</kbd> 接第 2、第 3 段；命中後，她的普通攻擊可取消接必殺技或超必殺技。',
          },
          Crouch: { name: '蹲下', desc: '兩者都是下段打擊。' },
          'Air attack': {
            name: '空中攻擊',
            desc: '兩者都可打擊，二段跳或空中衝刺後改為其他版本。',
          },
          'Double jump / air dash': {
            name: '二段跳／空中衝刺',
            desc: '她可以二段跳與空中衝刺。',
          },
          Run: {
            name: '奔跑',
            desc: '按住 → 持續奔跑，按 ↑ 跳出，或按 → 加 <kbd>H</kbd> 接野蠻突擊；Shift 加 ← 向後衝。',
          },
          'Hit Up': { name: '挑空', desc: '浮空技，可按 ↑ 接跳躍追擊。' },
          Chuck: { name: '投技', desc: '—' },
        },
        Specials: {
          Driver: {
            name: '驅動打擊',
            desc: '打擊後按 ← 或 → 加 <kbd>G</kbd> 或 <kbd>H</kbd>，可接 4 種裝甲攻擊（EX：突進拳）；命中後可消耗 2 格取消接其超必殺技的 SC 版本。',
          },
          Assault: {
            name: '突擊',
            desc: '長距離突進（EX：高速連拳，可按 <kbd>G</kbd> 延長）。',
          },
          DogeAttack: {
            name: '閃避攻擊',
            desc: '後閃，之後可按 <kbd>G</kbd>、<kbd>H</kbd>、<kbd>J</kbd> 或 <kbd>K</kbd>（上升昇龍）追擊，空中則為俯衝（EX：穿著蹦太君布偶裝的反擊架勢，空中版為 P90 掃射）。',
          },
          ECS: { name: 'ECS', desc: '隱形穿越衝刺（EX：閃光彈）。' },
        },
        'Supers & system': {
          SS: {
            name: 'SS',
            desc: '狙擊瞄準，<kbd>G</kbd> 最多開 4 槍，<kbd>H</kbd> 放下槍（EX：闊劍地雷）。',
          },
          'EN Driver': {
            name: 'EN 驅動打擊',
            desc: '盾牌，可攻擊近身對手並反擊飛行道具（EX：打者揮棒）。',
          },
          Eat: {
            name: '吞食',
            desc: '僅限血量低於 150：躍起抓住跳躍中的對手並回復血量。',
          },
          'EN Chuck': {
            name: 'EN 投技',
            desc: 'Venom 人偶抓取（EX：Lin 衝入場中）。',
          },
          R300: {
            name: 'R300',
            desc: '僅限血量低於 150，消耗 3 格：射出一發砲彈，召來她的夥伴。',
          },
          EN3: {
            name: 'EN3',
            desc: '消耗 3 格：Arbalest 對戰 Venom（EX：無式）。',
          },
          'EX Mode': {
            name: 'EX 模式',
            desc: '消耗半格切換型態，所有必殺技與超必殺技都會改變。',
          },
        },
      },
    },
    aya: {
      role: '500 血量的兔耳少女',
      tag: '擁有 500 血量的兔耳少女，出招時扮成其他角色；她的 SHO 升起紫色光柱，命中後可消耗 2 格取消接斬擊與火箭的 SC 版本。',
      sections: {
        'Movement & basics': {
          'Punch / kick chain': {
            name: '出拳／出腳連段',
            desc: '一記拳與一記腳，命中後都可按 <kbd>G</kbd> 或 <kbd>H</kbd> 接第 2、第 3 段；命中後，她的普通攻擊可取消接必殺技或超必殺技。',
          },
          Crouch: { name: '蹲下', desc: '兩者都是下段打擊。' },
          'Air attack': {
            name: '空中攻擊',
            desc: '兩者都可打擊，二段跳或空中衝刺後改為其他版本。',
          },
          'Double jump / air dash': {
            name: '二段跳／空中衝刺',
            desc: '她可以二段跳與空中衝刺。',
          },
          Dash: { name: '衝刺', desc: 'Shift 向前衝刺，Shift 加 ← 後跳。' },
          'Hit Up': { name: '挑空', desc: '浮空技，可按 ↑ 接跳躍追擊。' },
          Chuck: { name: '投技', desc: '抓住對手後放出電擊。' },
        },
        Specials: {
          FB: {
            name: 'FB',
            desc: '黑魔導士的火球；空中版為俯衝技「空中粉碎」。',
          },
          DH: { name: 'DH', desc: '披風突進；空中版為俯衝踢。' },
          SHO: {
            name: 'SHO',
            desc: '劍擊升起紫色光柱；命中後可消耗 2 格取消接斬擊與火箭的 SC 版本。',
          },
          'TE P / TE K': {
            name: 'TE P／TE K',
            desc: '長距離隱形衝刺，停在對手身旁，接跳躍斬（<kbd>E</kbd> 或 <span class="motion">↓←</span><kbd>H</kbd>：TE K）。',
          },
        },
        'Supers & system': {
          Slash: { name: '斬擊', desc: '從盾牌擲出的弦月刃。' },
          Rocket: {
            name: '火箭',
            desc: '俯衝踢釘住對手，從四面八方連續痛擊，空中也可使用。',
          },
          EN3: { name: 'EN3', desc: '消耗 3 格：橫劍掃擊接神聖爆波。' },
        },
      },
    },
    shuwa: {
      role: '480 血量的新角色',
      tag: '跟著超級光輪逼近，再用奧特擒摔破解防禦。用普通投技延長胸燈時間，或趁紅燈時發射威力更強的光線。STORY 與 B.R. 中和 TOPPA 搭檔。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '步行／蹲下',
            desc: '單人遊玩時方向鍵也能移動；雙人 VS 時，方向鍵則是 2P 的方向操作。按住 <kbd>S</kbd> 或 ↓ 蹲下。',
          },
          Guard: { name: '防禦', desc: '跳躍攻擊可破解蹲防。' },
          'Jump / Double Jump': {
            name: '跳躍／二段跳',
            desc: '在空中先放開所有方向鍵，再按一次跳躍；可用左右控制方向。',
          },
          'Dash / Backdash': {
            name: '衝刺／後撤步',
            desc: '同一方向連按兩下（中間要放開）。按住後方再按 <kbd>⇧</kbd> 即為後撤步。',
          },
          'Punch chain': {
            name: '出拳連段',
            desc: '燈籠刺拳、超級手刀，接著是飛向對手並擊倒的飛身衝撞。站立出拳命中或被防禦時再按一次，最多 3 段。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '大腳、膝頂，接著是飛向對手並將其打飛的飛踢。站立踢命中或被防禦時再按一次，最多 3 段。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '向上踢擊。在命中停頓快結束時按下跳躍，即可追擊到空中。',
          },
        },
        Specials: {
          'Three-minute clock': {
            name: '三分鐘時鐘',
            desc: '第一次使出必殺技或超必殺技時開始計時，名字下方的 3 盞燈每隔約 4 秒熄一盞。最後 4 秒燈會閃紅光，光束威力提升。燈全暗後仍可出招，必殺技與超必殺技的傷害降至約 80%。普通攻擊、挑空與普通投技的威力不變。血量 30% 以下時燈會維持紅色。',
          },
          'ULTRA SLASH': {
            name: '超級光輪',
            desc: '在胸口高度緩慢飛行的鋸齒光輪。碰到東西會連續磨出 5 次小打擊，每一下都必須防禦，飛過約三分之二的畫面後消失。可以跟在光輪後面走近，或讓斯派修姆彈穿過它射出；跳過去即可閃避。場上一次只能有一個光輪。',
          },
          SPECIUM: {
            name: '斯派修姆彈',
            desc: '雙臂交叉的能量射擊。紅色分鐘內威力約提高 30%。',
          },
          'FLASH BEAM': {
            name: '閃光光束',
            desc: '在地面射出 3 段光束。起手比斯派修姆彈慢，但可打到畫面另一端，不消耗能量格。總傷害平時為 60，紅燈時為 78，燈全暗時為 48。',
          },
          RECHARGE: {
            name: '充能',
            desc: '重新點亮燈：燈滿，時鐘靜止。在用完之前使出會重置時鐘，等於放棄紅色分鐘。施放時毫無防備。',
          },
          SHUWATCH: {
            name: '咻哇奇',
            desc: '帶著他向前上方衝的上升拳，空中也可使用。',
          },
          'ULTRA CATCH': {
            name: '奧特擒摔',
            desc: '踏步抓住地面上的對手，舉過頭頂再摔向地面，造成 40 點傷害（熄燈時 32 點）。無視防禦，距離比普通投技更遠。可以跳起躲開，趁他抓空時反擊。',
          },
          Chuck: {
            name: '投技',
            desc: '無視防禦的抓取投擲。命中可讓時鐘回復一分鐘。',
          },
        },
        'Supers & system': {
          'SPECIUM RAY': {
            name: '斯派修姆光線',
            desc: '橫貫全場的光束，空中也可使用。紅色分鐘內或血量 30% 以下時變為強化版。',
          },
          'GIANT STEP': {
            name: '巨人踏擊',
            desc: '他飛出畫面，巨大的腳踩踏前方位置，將對手重重踩倒。',
          },
          'THREE MINUTES': {
            name: '三分鐘',
            desc: '變成巨人，持續一整輪燈的時間：可以走動，G 手刀、H 重踩，但不能跳躍、防禦或使用招式。受到打擊不會硬直；吃到超必殺技會變回原本大小。需要全部 3 格。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    toppa: {
      role: '440 血量的新角色',
      tag: '用扳手起手連段、鑿洞供地鼠奔行使用，或用旋入投把對手栽進地板。最後一擊突破時，仔細聽 TOPPA 的吶喊。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '步行／蹲下',
            desc: '單人遊玩時方向鍵也能移動；雙人 VS 時，方向鍵則是 2P 的方向操作。按住 <kbd>S</kbd> 或 ↓ 蹲下。',
          },
          Guard: { name: '防禦', desc: '跳躍攻擊可破解蹲防。' },
          'Jump / Double Jump': {
            name: '跳躍／二段跳',
            desc: '在空中先放開所有方向鍵，再按一次跳躍；可用左右控制方向。',
          },
          'Dash / Backdash': {
            name: '衝刺／後撤步',
            desc: '同一方向連按兩下（中間要放開）。按住後方再按 <kbd>⇧</kbd> 即為後撤步。',
          },
          'Punch chain': {
            name: '出拳連段',
            desc: '扳手輕敲、扳手反手擊，接著是連續 3 下快速鑽擊、結束連段的手鑽突刺。扳手輕敲命中或被防禦後再按一次，之後在扳手反手擊打出的瞬間（不論命中與否）再按一次；按 <kbd>H</kbd> 則改接出腳連段的下一段。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '脛踢、踩腳尖，接著是打 2 下並擊倒對手的陀螺迴旋。脛踢命中或被防禦後再按一次，之後在踩腳尖打出的瞬間（不論命中與否）再按一次。',
          },
          'Crouch punch / kick': {
            name: '蹲下拳／腳',
            desc: '腳踝鑽是沉重的下段打擊。滑鏟帶著她沿地面前衝並擊倒對手。',
          },
          'Air punch / kick': {
            name: '空中拳／腳',
            desc: '扳手下劈向她前下方揮落。靴底彈跳從上方踩下，命中時把她彈起，讓她在落地前可以再次攻擊。空中衝刺或二段跳會讓這兩招改變。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '安全帽頂：頭部朝上的上升頭槌，將對手打浮。在命中停頓快結束時按下跳躍，即可追擊到空中。',
          },
          Chuck: {
            name: '投技',
            desc: '旋入投：無視防禦的抓取，把對手捲起後像螺絲一樣鎖進地板。',
          },
        },
        Specials: {
          BORE: {
            name: '鑿洞',
            desc: '她在腳下的地板挖一個洞，約需半秒，挖洞期間會被打。洞會保留到地洞爆破發動、天際貫穿命中或回合結束為止。',
          },
          'MOLE RUN': {
            name: '地鼠奔行',
            desc: '她潛入地下，從最接近對手的洞鑽出，出現處附帶一擊；每次命中後再按 <kbd>H</kbd>，可從另一個洞鑽出，之後再從第一個洞鑽出做最後一擊，將對手打浮。出口會在 0.25 秒前揚起塵土預告。只有 1 個洞時，第二次輸入只會敲敲地板；沒有洞時，第一次輸入就只敲地板。',
          },
          'DRILL TOSS': {
            name: '飛擲鑽頭',
            desc: '向前擲出旋轉的鑽頭，射程幾乎橫跨整個畫面。只命中一次，造成 18 點傷害，防禦時為 3 點。原本插在對手身上的鑽頭仍可用引爆來起爆。',
          },
          'DRILL · PACK · BLAST': {
            name: '鑽擊 · 填塞 · 引爆',
            desc: '鑽擊把旋轉的鑽頭插進對手身上，填塞把它敲得更深，引爆則不論距離遠近都能引爆：造成 18 傷害，填塞過則為 32 傷害並打浮。每次命中後再按一次。她的鑽頭還在對手身上時，↓→ <kbd>G</kbd> 會直接使出引爆。被防禦的鑽擊不會插上任何東西。',
          },
          'DIG · DIG · TOPPA!': {
            name: '掘 · 掘 · TOPPA!',
            desc: '下段鑽頭刺擊、安全帽頭槌，接著是 TOPPA!，把對手腳下的地板鑽穿，把對手栽進新的洞裡。兩段「掘」都會帶她前進（TOPPA! 不會），每一段都可能被防禦；被防禦的 TOPPA! 不會栽住任何人，鑽頭反而卡在地板上，讓她露出破綻。',
          },
          Holes: {
            name: '地洞',
            desc: '鑿洞與命中的 TOPPA! 會在地板留下洞。最多保留 2 個（第 3 個會關閉最舊的），直到發動地洞爆破、天際貫穿命中或回合結束為止；對手做什麼都關不掉。地鼠奔行會從這些洞鑽出。',
          },
          'Stuck bit': {
            name: '嵌入的鑽頭',
            desc: '鑽擊插在對手身上的鑽頭，會跟著對手到任何地方，持續 3 秒，之後無害脫落，除非先用引爆把它引爆。同一時間只能有一個鑽頭。',
          },
          Planted: {
            name: '栽入地面',
            desc: '被栽住的對手下半身埋進地板 1 秒：無法操作、無法防禦，也沒有人能沿著地板推動他。對他的第一次打擊必定命中，並讓他脫困。3 秒內不會被栽兩次，在空中也不會。',
          },
        },
        'Supers & system': {
          'GIGA DRILL': {
            name: 'GIGA 巨鑽',
            desc: '消耗她持有的全部格數，至少 1 格。她舉起鑽頭，讓鑽頭在前方旋轉著衝鋒，每隔幾幀打擊一次，最後一擊將對手打浮。鑽頭隨格數變大：1 格時與她等高，2 格時是兩倍並把對手一路帶到牆邊，3 格時則是和畫面一樣高的 GIGA 巨鑽突破。',
          },
          'FIRE IN THE HOLE': {
            name: '地洞爆破',
            desc: '她把炸藥丟進最近的洞，按下指令 0.7 秒後即可行動，早於爆炸。按下指令 1 秒後，她開出的每個洞都噴出火柱，造成 90 傷害並打浮，洞隨之關閉。不論她在做什麼，引信都照燒。沒有洞時則把炸藥往前拋。',
          },
          'SPIRAL ON': {
            name: '螺旋全開',
            desc: '紅色護目鏡與綠色氣焰，持續 8 秒：引爆不用填塞就能打浮，TOPPA! 栽住對手 1.6 秒，地鼠奔行可鑽出 5 次，鑿洞時間減半。血量 30% 以下時不消耗格數，並持續到回合結束。',
          },
          'HEAVEN PIERCER': {
            name: '天際貫穿',
            desc: '近身抓住對手，無法防禦。沒有洞時造成 180 傷害。有洞時，她會從離對手最近的洞鑽出。看到揚塵就跳起來或離開洞口！抓到對手後會關閉所有洞，1 個洞造成 200 傷害，2 個洞造成 230 傷害。抓空時有 0.8 秒的硬直。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
      },
    },
    delta: {
      role: '550 血量的新角色',
      tag: '血量 550、有 5 格能量的新魔王，是使長槍的鬥士，只有在攻擊或防禦時才顯出頭盔與鎧甲。他在槍陣壁後方推進，記住起手打中他的招式並加以接下，血量降到 30% 時爆裂成 BLASTER。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '步行／蹲下',
            desc: '單人遊玩時方向鍵也能移動；雙人 VS 時，方向鍵則是 2P 的方向操作。按住 <kbd>S</kbd> 或 ↓ 蹲下。',
          },
          Guard: {
            name: '防禦',
            desc: '跳躍攻擊可破解蹲防。防禦時他的鎧甲會浮現。他的普通攻擊被防禦時都不會削血；他的長槍必殺技、伏特光砲、記憶閃回、清算與 BLASTER 伏特光砲被防禦時，仍會造成 40% 傷害的削血。迴響是否削血，依它重現的招式而定。',
          },
          'Jump / Double Jump': {
            name: '跳躍／二段跳',
            desc: '在空中先放開所有方向鍵，再按一次跳躍；可用左右控制方向。',
          },
          'Dash / Backdash': {
            name: '衝刺／後撤步',
            desc: '同一方向連按兩下（中間要放開）。按住後方再按 <kbd>⇧</kbd> 即為後撤步。在空中則為空中衝刺。',
          },
          'Punch chain': {
            name: '出拳連段',
            desc: '整支長槍的直刺、反端刺，接著是結束連段並擊倒對手的過頂重劈，蹲防擋不住。直刺命中或被防禦後再按一次，之後在反端刺打出的瞬間再按一次；按 <kbd>H</kbd> 則改接出腳連段的下一段。前兩段各有 0.1 秒起手無敵。',
          },
          'Kick chain': {
            name: '出腳連段',
            desc: '下段斬、長槍一分為二的上段斬，接著是結束連段的小合體。斬擊速度快但距離短。下段斬命中或被防禦後再按一次，之後在上段斬命中或被防禦時再按一次。',
          },
          'Crouch punch / kick': {
            name: '蹲下拳／腳',
            desc: '柄尾戳是沉重的下段打擊。下段橫掃會擊倒對手。',
          },
          'Air punch / kick': {
            name: '空中拳／腳',
            desc: '下刺將長槍往下刺。剪刀斬會亮出兩截槍身，但只有前方的刃有攻擊判定。空中衝刺或二段跳會讓這兩招改變。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>＋追擊</em>',
            desc: '撐槍躍：以插在地上的長槍撐起身體飛躍，將對手打浮。在命中停頓快結束時按下跳躍，即可追擊到空中。',
          },
          Chuck: {
            name: '投技',
            desc: '撬投：無視防禦的抓取，把對手撬過自己頭頂，讓他落在身後。',
          },
        },
        Specials: {
          'LUNGE · SPLIT · JOIN': {
            name: '突進 · 分裂 · 合體',
            desc: '踏步突刺，接著用分成兩截的長槍十字斬，最後兩截合為一體刺出，擊倒對手。每次命中或被防禦後再按一次；揮空則連段中斷。被防禦的合體會讓長槍卡住，使他露出 0.6 秒的破綻。三段被防禦時都會削血。',
          },
          REAP: {
            name: '滑步橫掃',
            desc: '按住後方向鍵時按 H，向前滑步，用拆開的長槍橫掃雙腿。站立防禦仍會被擊倒。蹲下防禦只會受到削血傷害。防禦後會被推開，刺拳打不到他。',
          },
          ROUND: {
            name: '迴旋',
            desc: '連按兩次下，第二次按住下的同時按 G，立即揮槍迴旋，擊倒兩側的敵人。被防禦後會露出 0.5 秒的破綻。',
          },
          'PASS · BACK · ROUND': {
            name: '穿越 · 背刺 · 迴旋',
            desc: '踏步下段突刺，接著背刺讓他穿過對手、向後刺出：原本的防禦方向就擋不住了。迴旋會旋身打擊兩側並擊倒對手。每次命中或被防禦後再按一次；揮空則連段中斷。被防禦的迴旋會使他露出 0.5 秒的破綻。',
          },
          'CRASH INTRUDE': {
            name: '衝撞突入',
            desc: '他飛出畫面。每次衝過前 0.5 秒會出現綠色路線提示：第一次在站立高度橫越畫面（蹲下可閃避），第二次沿著地板（跳躍可閃避），最後俯衝到對手原本站立的位置並擊倒。每一次衝刺都要按 H。他在畫面外時不會被打，落地後有 0.33 秒破綻。',
          },
          FLASHBACK: {
            name: '記憶閃回',
            desc: '不消耗能量，至少需要 1 枚已學會的碎片。起手 0.4 秒後，每枚碎片可發動 1 次衝刺斬擊，最多 3 次。每次斬擊前都會轉向對手。每次造成 50 傷害，防禦時削血 20。招式結束時燒掉所有碎片。',
          },
          'CROSS GUARD': {
            name: '交叉反擊',
            desc: '交叉架起雙槍，在 0.24 秒內接下近身打擊才會立即反刺，造成 45 傷害並擊倒對手。無需能量或記憶碎片。投技和飛行道具仍能命中。沒接到攻擊時會露出 0.28 秒的破綻。',
          },
          'LANCE WALL': {
            name: '槍陣壁',
            desc: '長槍在他身前旋轉，0.1 秒後完成架起。他可以半速在槍陣後方前進，但要等放下後才能跳躍、攻擊或後退。它能擋下來自正面、任何可防禦的打擊或射擊，不論上段或下段，而且他不會有受擊反應。投技能穿過它；來自背後的任何攻擊也能，並會使防禦解除。完全回想期間或 BLASTER 狀態下無法使用。',
          },
        },
        'Supers & system': {
          'SKY BREAK': {
            name: '破空槍',
            desc: '在最後一個 → 同時或緊接著按 H，消耗 1 格能量架槍。只有在 0.6 秒內接下近身打擊才會發動約 5 秒的無敵反擊。突刺、挑空、空中三連斬與兩次結晶攻擊後，俯衝重擊並擊倒對手。投技和飛行道具仍能命中。沒接到攻擊時會露出 0.32 秒的破綻。',
          },
          VOLTEKKA: {
            name: '伏特光砲',
            desc: '立即向前發射橫跨全畫面的光束，最後一段擊倒對手。站防和蹲防皆可，每段削血 4。發射期間及光束消失後的 0.15 秒內無敵。',
          },
          'FULL RECALL': {
            name: '完全回想',
            desc: '血量須高於 30%。接下來 5 秒，只要在地面且能自由行動，就能反擊打擊技，包括長距離突刺，也能斬掉飛行道具。投技仍會命中。期間無法防禦，也無法使用槍陣壁、記憶閃回或其他超必殺技。每次反擊打擊技造成 45 傷害。最後使出的清算從 150 傷害起算，每次反擊加 50，最高 400。再次輸入指令可提早使出。時間到時若對手倒地，會等對手起身再出招。爆裂會取消清算。',
          },
          'BLASTER VOLTEKKA': {
            name: 'BLASTER 伏特光砲',
            desc: '僅限 BLASTER：其他狀態下輸入指令毫無反應。他升空 1.2 秒後朝四面八方放出光束，只打不到緊貼他腳邊的角色。防禦時每段削血 4。升空與發射期間他不會被打，落地後有 0.8 秒破綻。',
          },
          ECHO: {
            name: '迴響',
            desc: '他的鎧甲從原本出招的位置重現上一招，傷害為 70%：長槍連段或雙截槍連段、突進、穿越、迴旋或衝撞突入，須在他使出該招期間（衝撞突入僅限落地之後，畫面外絕對不行）或之後 1.0 秒內輸入。沒有可重現的招式或沒有格數時，什麼都不做，也不消耗。同一時間只能有 1 個殘影。',
          },
          'Counter Hit': { name: 'COUNTER HIT', desc: '防禦中消耗 1 格發動。' },
        },
        'Memory, the burn & BLASTER': {
          Shards: {
            name: '記憶碎片',
            desc: '打中他的乾淨起手招會被看見；第二次就會記住。3 塊碎片保存他認得的招式，新的會取代最久沒再遇到的那一個。',
          },
          'The catch': {
            name: '接招',
            desc: '他可自由行動時，若在長槍可及範圍內遇到已記住的打擊，該打擊不造成傷害，並把攻擊者定住以承受反刺：45 傷害並擊倒，無法防禦。已記住的射擊或光束會被斬掉，從較遠處來的打擊則會被撥開。',
          },
          'The burn': {
            name: '燒毀',
            desc: '使用記憶閃回或任何超必殺技都會燒掉所有碎片。記憶閃回與完全回想在招式結束時才燒掉碎片，其他超必殺技則在發動時立即燒掉。碎片會顯示裂痕 1 秒，之後記憶清空。',
          },
          BLASTER: {
            name: 'BLASTER',
            desc: '第一次讓他的血量降到 30% 以下（含 30%）的打擊會使他爆裂，每回合一次。爆裂的衝擊讓附近沒有防禦的地面角色暈眩（跳躍可避開），他的格數補滿至 3。之後直到回合結束，他都是綠色、通風口發亮：完全無法防禦、步行速度變快、碎片增為 5 塊、招式第一次打中他就會記住，並可使用 BLASTER 伏特光砲。',
          },
        },
      },
    },
    saiba: {
      role: '體力 520 的新角色',
      tag: '體力520、5格能量的女劍士。使用必殺技和超必殺技時會展開六翼。出招前先看箭頭確認風向。地面劍招即使被防禦也能削血。',
      sections: {
        'Movement & basics': {
          'Walk / Crouch': {
            name: '步行 / 蹲下',
            desc: '單人遊玩時方向鍵也能移動；雙人 VS 中方向鍵是 2P 的方向。按住 <kbd>S</kbd> 或 ↓ 蹲下。',
          },
          Guard: {
            name: '防禦',
            desc: '跳躍攻擊會打破蹲防。',
          },
          'Jump / Double Jump': {
            name: '跳躍 / 二段跳',
            desc: '在空中先放開所有方向，再按一次跳躍；可用左右控制軌道。',
          },
          'Dash / Backdash': {
            name: '衝刺 / 後撤步',
            desc: '同一方向放開後再按一次（連按兩下）。按住後方再按 <kbd>⇧</kbd> 後撤步。在空中則是空中衝刺。',
          },
          'Punch chain': {
            name: '拳連段',
            desc: '劍招：斬擊、反手斬，最後以突刺收尾並擊倒。斬擊命中或被防住後再按一次，反手斬出手時再按一次（揮空亦可）。改按 <kbd>H</kbd> 則接踢連段的下一招。第一斬會向前踏步，前兩段起手無敵。三段全中共造成 114 傷害。突刺被防住時會露出破綻。',
          },
          'Kick chain': {
            name: '踢連段',
            desc: '膝擊、後跟踢，最後以迴旋踢收尾。膝擊命中或被防住後再按一次，後跟踢出手時再按一次（揮空亦可）。改按 <kbd>G</kbd> 則接劍招連段的下一招。',
          },
          'Crouch punch / kick': {
            name: '蹲拳 / 蹲踢',
            desc: '下段斬是距離很長的下段斬擊。掃腿會擊倒對手。',
          },
          'Air punch / kick': {
            name: '空中拳 / 空中踢',
            desc: '下劈斬是揮劍向下斬。腳跟落下是以腳跟往下砸。空中衝刺或二段跳之後，兩者都會改變。',
          },
          'Hit Up <em>+ chase</em>': {
            name: '挑空 <em>+ 追擊</em>',
            desc: '上升氣流：向上斬擊並將對手打上空中。在命中停頓快結束時按跳躍，即可追到空中。起手前 0.2 秒無敵。',
          },
          Chuck: {
            name: '投技',
            desc: '安然上路：無視防禦的抓取。她單手將對手舉過頭頂後放開手，無論從哪一側抓住，對手都會被拋向下風處。',
          },
        },
        Specials: {
          'BE STILL': {
            name: 'BE STILL',
            desc: '讓風停下0.6秒後反轉風向。途中被擊中就會中斷。',
          },
          'CUT · CUT · GONE': {
            name: 'CUT · CUT · GONE',
            desc: '連斬兩次，再突刺至下風處的畫面邊緣。若被防住，會在邊緣露出0.5秒的破綻。',
          },
          'KURO · SHIRO · BOTH': {
            name: 'KURO · SHIRO · BOTH',
            desc: '往下風處放出兩隻貓。黑貓要蹲防，白貓要站防。任一命中後再按最後一下，兩隻貓就會抓住對手0.7秒。',
          },
          ADVENT: {
            name: 'ADVENT',
            desc: '順風飛離畫面時，翅膀擊中對手造成12點傷害。再從畫面另一端持劍俯衝，造成26點傷害。光柱會標出落點。',
          },
          OVERSHADOW: {
            name: 'OVERSHADOW',
            desc: '在0.4秒內接下打擊，就能跳至對手身後將其斬倒。無法反制投技和飛行道具。',
          },
        },
        'Supers & system': {
          CYFLASH: {
            name: 'CYFLASH',
            desc: '光環順風橫掃，防禦時削血 42。逆風方向只觸及70 px，起手時有破綻。',
          },
          'AKASHIC BUSTER': {
            name: 'AKASHIC BUSTER',
            desc: '劃出圓圈，順風放出火鳥，再俯衝撞向火鳥。再次按鍵可提早出下一段，否則每1.5秒自動接招。',
          },
          'FEAR NOT': {
            name: 'FEAR NOT',
            desc: '0.6秒後，讓下風處300 px或上風處150 px內的地面對手暈眩1.2秒。無法防禦，可跳躍閃避。',
          },
          'COSMO NOVA': {
            name: 'COSMO NOVA',
            desc: '無敵上升後順風放出光球，造成260傷害，防住仍扣90。落地後有0.8秒的破綻。',
          },
          SANCTUS: {
            name: 'SANCTUS',
            desc: '拉近畫面內上風處或下風處100 px內的地面對手。三道光柱加投擲共造成250傷害。可跳躍閃避。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: '防禦中消耗 1 格能量出招。',
          },
        },
        'The wind': {
          'Her wind': {
            name: '她的風',
            desc: '在練習、Vs. CPU 與 Vs. 2P 中，只要她在場，每回合開始時風都從她背後吹向對手（兩邊都是她時，從 1P 背後吹）。雙方換邊後風向不變。順風時步行與衝刺變快、逆風時變慢，空中的角色會飄向下風處，飛行道具的速度也同樣改變。練習中以選單選擇的風優先。',
          },
          'Two forms': {
            name: '兩種姿態',
            desc: '平時穿著便服戰鬥。使用必殺技和超必殺技時展開六翼，招式結束或被擊中就會收起。只有身體會被擊中，翅膀不會。',
          },
          'The gale': {
            name: '強風',
            desc: '被擊中後體力降至最大值的 30%（通常為 156）或以下，強風會持續至回合結束。BE STILL 只需0.2秒，貓能跑到場地盡頭。',
          },
        },
      },
    },
    dora: {
      role: '600 血量的藍色機器貓',
      tag: '肌肉發達的藍色機器貓。G 出拳、H 出腳、J 投技、K 挑空；超必殺技以指令輸入，每格有 90 能量。',
      sections: {
        'Movement & basics': {
          'Punch / kick': {
            name: '出拳／出腳',
            desc: 'G 出拳、H 出腳，可按 ↓ 打下段，也可在空中使出。空中衝刺或二段跳會讓空中攻擊改變。',
          },
          'Dash-in punch / kick': {
            name: '突進拳／腳',
            desc: '→ 加 <kbd>G</kbd> 或 <kbd>H</kbd>，衝上前出拳或出腳。',
          },
          'Hit Up': { name: '挑空', desc: '浮空技，可按 ↑ 接跳躍追擊。' },
          Chuck: { name: '投技', desc: '抓取後痛毆。' },
          'Dash / Hop back': {
            name: '衝刺／後跳',
            desc: '按 Shift 或連按兩下 → 向前衝刺；Shift 加 ←，或 ←←，向後跳。在空中則為空中衝刺。',
          },
        },
        Specials: {
          'Air Cannon': {
            name: '機貓神空砲',
            desc: '手臂上的大砲射出爆波，起點較遠，打不到貼身的對手。',
          },
          'Sky Rise': { name: '機貓神天翔', desc: '上升飛拳，空中也可使用。' },
          Charge: { name: '機貓神突進', desc: '飛行衝撞。' },
          'Twin Hammer': {
            name: '機貓神雙槌',
            desc: '衝刺拳接上勾拳。施放期間受保護，但命中後的追擊階段有破綻。',
          },
          'Anywhere Door <em>forward</em>': {
            name: '機貓神瞬移 <em>前進</em>',
            desc: '穿過任意門向前傳送。沒有快捷鍵，只能輸入指令。',
          },
          'Anywhere Door <em>back</em>': {
            name: '機貓神瞬移 <em>後退</em>',
            desc: '穿過任意門向後傳送。沒有快捷鍵，只能輸入指令。',
          },
        },
        'Supers & system': {
          Cannon: {
            name: '魔神空大砲',
            desc: '橫貫畫面的衝擊波。施放期間無敵。',
          },
          Gadgets: {
            name: '秘神具騷嵐',
            desc: '用綠色龜殼與各種道具痛擊對手。施放期間無敵。',
          },
          Fists: {
            name: '鬼神雙亂槌',
            desc: '重拳連打接衝刺與上勾拳。出拳判定在前方能與打擊相抵，但身體仍可被打。',
          },
          Pierce: {
            name: '霸神極突貫',
            desc: '飛行多段突進。僅在招式開始的第 1 秒內不受打擊與抓取。',
          },
          Hug: { name: '激神超抱擁', desc: '消耗 3 格：帶著對手穿過任意門。' },
          FK之意思: {
            name: 'FK之意思',
            desc: '躍入一陣閃光彈幕。需要 3 格；在施放閃光開始時才消耗，因此起手動作被打斷不會有任何損失。',
          },
          EN: {
            name: 'EN',
            desc: '為能量條蓄氣；他的每格有 90 能量，最多 5 格，蓄滿時他會挑釁，讓對手獲得 20 能量。任何模式下你都無法使用，B.R. 路線中的任何 DoraEmon 也一樣——只有其他場合的 CPU DoraEmon 會蓄氣。',
          },
          'Counter Hit': {
            name: 'COUNTER HIT',
            desc: '在任何站防或蹲防期間按 K，消耗 1 格反擊。',
          },
        },
      },
    },
    rario: {
      role: '450 血量的赤腳水管工',
      tag: '擁有 450 血量的水管工，以 Ryu 的架勢作戰；他的昇龍拳能把 ? 磚塊裡的金幣或蘑菇敲出來，被 KO 時會筆直跳起、掉穿地板。',
      sections: {
        'Movement & basics': {
          'Punch / kick': {
            name: '出拳／出腳',
            desc: '出拳可接 <kbd>H</kbd> 踢擊或必殺技；兩者都可在空中打擊。他沒有二段跳。',
          },
          Dash: { name: '衝刺', desc: 'Shift 向前衝刺，Shift 加 ← 後跳。' },
        },
        Specials: {
          Hado: {
            name: '波動拳',
            desc: '沿地板彈跳的暗色火球，場上同時只能有一顆。',
          },
          Shoryu: {
            name: '昇龍拳',
            desc: '上升上勾拳，把 ? 磚塊裡的東西敲出來：金幣會給他血量與能量；蘑菇則沿地板彈開，碰到對手時改變其血量：一般蘑菇回復 31，毒蘑菇扣 29，1UP 蘑菇回復 50 並給 1 格。',
          },
          Tatumaki: { name: '龍捲旋風腳', desc: '跳步迴旋踢。' },
        },
        'Supers & system': {
          Shinku: { name: '真空波動', desc: '躍起後沿地板擲出紅色龜殼。' },
          'Shin Shoryu': {
            name: '真‧昇龍拳',
            desc: '消耗 2 格：抓住對手後在頭上連續踩踏，最後停在旗桿上。',
          },
          'Knocked out': {
            name: '被 KO',
            desc: '他筆直向上跳起，再掉穿地板。',
          },
        },
      },
    },
    training: {
      role: '500 血量的 RARIO 練習用分身',
      tag: 'RARIO 的練習用分身，擁有 500 血量，按鍵用來操控訓練；站著不動會回滿他的血量與對手的能量，並清空他自己的能量。他沒有超必殺技，也沒有空中攻擊。',
      sections: {
        'Movement & basics': {
          Dash: {
            name: '衝刺',
            desc: 'Shift 向前衝刺，Shift 加 ← 後跳。他沒有空中攻擊，也沒有二段跳。',
          },
        },
        'Training buttons': {
          Drain: { name: '扣血', desc: '不論對手站在哪裡，扣除其 100 血量。' },
          Refill: { name: '補血', desc: '補滿對手的血量。' },
          'Self KO': { name: '自我 KO', desc: '讓自己倒下（KO）。' },
          'Standing still': {
            name: '原地不動',
            desc: '回滿他自己的血量與對手的能量，並清空他的能量。',
          },
          Uppercut: { name: '上勾拳', desc: '倒數 3 秒後出招。' },
          Hado: {
            name: '波動拳',
            desc: '倒數 3 秒後使出 RARIO 的彈跳波動拳。',
          },
        },
      },
    },
  },
};

export default text;
