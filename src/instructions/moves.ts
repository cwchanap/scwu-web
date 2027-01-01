import type { Who } from '../game/characters';

// One page per fighter, laid out like the select screen. The face grid and the
// guide tables port docs/superpowers/specs/2026-10-31-guide-revamp-mockup.html.

// Stocks on a full power gauge when it differs from three (characters.ts
// stocksOf): one for ZAKU and PAC-HELO, two for GOLF and ASURA, five for
// ZENKA, Z-MEGA, ALPHA, DoraEmon, DELTA and 5-TIMES, six for SHIN-Z.
export const STOCKS: Partial<Record<Who, number>> = {
  zaku: 1,
  pachelo: 1,
  golf: 2,
  asura: 2,
  zenka: 5,
  zmega: 5,
  alpha: 5,
  dora: 5,
  delta: 5,
  fivetimes: 5,
  saiba: 5,
  shinz: 6,
};

// name/input/desc are authored static HTML, exactly the mockup's cell contents.
export interface FighterGuide {
  // Image paths here are relative to the assets root; the page prefixes
  // ASSET_BASE (the Cloudflare build serves art from R2, not this origin).
  art: string;
  // The game's own name lettering: the image of the fighter's *name action,
  // which its Vs. intro shows. Empty (the display name as text) only for the
  // two whose file has none: ASTROMAN's VS NAME is a portrait and TRAINING
  // has no banner. DoraEmon uses an authored nameplate.
  nameplate: string;
  role: string;
  tag: string;
  ex: boolean;
  sections: {
    title: string;
    // h2 side note on a section without a Cost column; the gauge note on one
    // with it (the mockup's only two note shapes).
    note: string;
    cost: boolean; // the section's table has a Cost column
    rows: {
      name: string;
      input: string;
      desc: string;
      cost: number;
      damage?: string;
    }[];
  }[];
}

// Stocks on the power gauge: 0.5/1/2/3, 0 = none.
// Each fighter's own select-screen portrait: the first image their selectFace
// action shows (from the game's select data — the exact art the character
// select screen stands beside the grid), exported with the fighter.
export const FACES: Record<Who, string> = {
  ryuko: 'ryuko/419.png',
  zoma: 'zoma/131.png',
  kiki: 'kiki/137.png',
  chung: 'chung/116.png',
  amiro: 'amiro/134.png',
  anmc: 'anmc/151.png',
  giant: 'giant/132.png',
  suneo: 'suneo/158.png',
  yo: 'yo/118.png',
  sin: 'sin/118.png',
  lizard: 'lizard/146.png',
  kay: 'kay/125.png',
  dido: 'dido/147.png',
  sakuya: 'sakuya/414.png',
  alex: 'alex/345.png',
  sou: 'sou/305.png',
  hiso: 'hiso/410.png',
  erus: 'erus/345.png',
  feng: 'feng/410.png',
  sean: 'sean/140.png',
  gon: 'gon/452.png',
  kate: 'kate/268.png',
  remu: 'remu/418.png',
  rear: 'rear/385.png',
  gigi: 'gigi/288.png',
  sww: 'sww/176.png',
  ogi: 'ogi/647.png',
  ziro: 'ziro/476.png',
  masa: 'masa/267.png',
  times: 'times/113.png',
  zenka: 'zenka/152.png',
  zmega: 'zmega/317.png',
  alpha: 'alpha/575.png',
  shinz: 'shinz/318.png',
  zaku: 'zaku/113.png',
  pachelo: 'pachelo/115.png',
  golf: 'golf/113.png',
  asura: 'asura/113.png',
  ttro: 'ttro/130.png',
  astroman: 'astroman/220.png',
  yinan: 'yinan/132.png',
  aya: 'aya/132.png',
  // His own select portrait (HPA-1306), installed as her 419.
  shuwa: 'shuwa/419.png',
  // Her select portrait: CHUNG's 116, her drawing of it (HPA-1265).
  toppa: 'toppa/116.png',
  // His select portrait: RYUKO's 419, his drawing of it (HPA-1008).
  delta: 'delta/419.png',
  // His VS card's portrait (HPA-1080): his select face is a small figure.
  fivetimes: 'fivetimes/2003.png',
  // Her select portrait, installed as her 419 (HPA-1051).
  saiba: 'saiba/419.png',
  dora: 'dora/140.png',
  rario: 'rario/234.png',
  training: 'training/234.png',
};

// The rules every page shares, rendered ahead of the fighter's own sections:
// the select screen's keys, the menu dialog's options and the global keys.
export const SHARED: FighterGuide['sections'] = [
  {
    title: 'How to play',
    note: '',
    cost: false,
    rows: [
      {
        name: 'Character select',
        input:
          '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd><span class="sep">+</span>any attack',
        desc: "VS on the title's menu opens the original's select screen. A direction held repeats after half a second; <kbd>G</kbd>, <kbd>H</kbd>, <kbd>J</kbd> or <kbd>K</kbd> chooses the 1P fighter, then the same keys pick the opponent. On a cell marked ⇄, press <kbd>E</kbd> (2P <kbd>'</kbd>, pad LB) before choosing to switch forms. In both VS and Story, switch from 3-TIMES to 5-TIMES or from Z-MEGA to SHIN-Z. A GATE LOCK cell can't be chosen, though DoraEmon's can. A won Vs. CPU match returns here, and Character select in the Menu opens it again.",
        cost: 0,
      },
      {
        name: 'Menu',
        input: 'Menu button',
        desc: 'The fighter, opponent and stage pickers and the Opponent mode select each take effect at once, starting a fresh match. A practice partner picked during free practice changes the running match instead. Free practice has no timer; its partner can stand, guard high, low or in the air, attack in range, jump in or play as the original CPU. <b>Max stock</b> refills your supers while you stand idle, <b>Low health</b> keeps you just under 30% for desperation moves. Vs. CPU is the original CPU playing the opponent’s own moves and supers.',
        cost: 0,
      },
      {
        name: 'Pause / Restart',
        input: '<kbd>P</kbd><span class="sep">/</span><kbd>R</kbd>',
        desc: 'Leaving the window pauses the match. <kbd>P</kbd> toggles the pause; <kbd>R</kbd> restarts the match, or the screen. G punches, H kicks, J catches or throws, and K launches. Specials and supers use their motion commands; U, I and 1–5 have no shortcuts. On touch devices the on-screen buttons play the same keys, so motions are tapped on the arrow buttons; landscape gives more room.',
        cost: 0,
      },
    ],
  },
];

export const GUIDES_DATA = {
  ryuko: {
    art: FACES.ryuko,
    nameplate: 'ryuko/464.png',
    role: 'Getter pilot',
    tag: 'All-round hero. Chains up to three from any standing punch or kick, and cancels any connected hit into his specials and supers.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Walk / Crouch',
            input:
              '<kbd>A</kbd><kbd>D</kbd><span class="sep">/</span><kbd>S</kbd>',
            desc: 'Solo play lets the arrow keys move too; in a two-player VS they are player 2’s directions. Hold <kbd>S</kbd> or ↓ to crouch.',
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'Jumping attacks break a crouching guard.',
            cost: 0,
          },
          {
            name: 'Jump / Double Jump',
            input: '<kbd>W</kbd><span class="sep">,</span><kbd>W</kbd> in air',
            desc: 'In the air, release every direction then press jump again; steer with left or right. One double jump and one air dash per jump.',
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Double-tap a direction, letting go in between, on the ground or in the air. Hold away with <kbd>⇧</kbd> to backdash.',
            cost: 0,
          },
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'Tap again when a standing punch hits or is blocked, up to three; the second punch strikes 3×. Chains can cross with the kick chain. A missed attack has no follow-up; holding a button never repeats.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'Third standing kick strikes 8×; jumping kick strikes 3×.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            input:
              '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit',
            desc: "Upward kick. Press or hold Jump near the end of the impact pause (or just after) to chase into the air. Blocked or missed kicks can't chase.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Drill Punch',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'Six hits on the ground; aerial drill while jumping — first hit lifts, each hit or block adds a weaker strike while in range. Landing ends it in recovery.',
            cost: 0,
          },
          {
            name: 'Spinning Axe',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'One axe out at a time; pressing again while it flies only makes Ryuko stand.',
            cost: 0,
          },
          {
            name: 'IORI <em>×3</em>',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'Advancing strike; press again near the end for the second, then the knockdown finisher. Holding performs one stage. Cancels into a super (2 stocks, faster form).',
            cost: 0,
          },
          {
            name: 'Throw',
            input: '<kbd>J</kbd> close',
            desc: 'Grab and throw even through guard. A miss leaves recovery; jumping avoids it, a strike interrupts startup.',
            cost: 0,
          },
          {
            name: 'Daisetsuzan',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'Command throw: transforms, spins the opponent overhead, hurls them skyward, two missiles catch the fall. Long recovery on a miss; started far, its shorter grab stays open through it. At 30% health or less becomes <b>EVIL DST</b> (five strikes first).',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to three stocks for most fighters. Without enough stock, Ryuko shouts NO SUPER and gains a little power instead. Any connected punch or kick can be cancelled into a special or super.',
        cost: true,
        rows: [
          {
            name: 'Getter Beam',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Also in the air. At 30% health or less takes its stronger form.',
            cost: 1,
          },
          {
            name: 'Musashi',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'Grabs at close range.',
            cost: 1,
          },
          {
            name: 'Getter Change Attack',
            input: '<span class="motion">→↓←→↓←</span><kbd>H</kbd>',
            desc: 'Grabs at close range.',
            cost: 1,
          },
          {
            name: 'Axe / Black Rush',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'Throws an axe; below 30% health becomes the Black Getter Mega Rush.',
            cost: 1,
          },
          {
            name: 'Mega Getter Beam',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Needs all three stocks.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Toggle. In EX: ↓→ G fires EX Fire (hold forward to charge; full charge launches), ↓→↓→ G fires EFS (four shots + launcher). Vs. CPU: hold ↓ as the round begins.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  // Art/plate indices were picked from contact sheets of every exported
  // frame; '' plate = the fighter has no VS banner, so the page draws its
  // display name as text.
  zoma: {
    art: FACES.zoma,
    nameplate: 'zoma/340.png',
    role: 'Vanishing dragon strikes',
    tag: 'Chains three from any standing punch or kick; runs while forward is held, and below 30% health his fourth super becomes Shin Spark.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch / Kick chain',
            input:
              '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>, then again',
            desc: 'On a hit or block, press either again for the second strike, then again for the third. Hold ↓ for his crouching punch and sweep; in the air, his air punch and kick.',
            cost: 0,
          },
          {
            name: 'Run / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs while forward is held; ↑ during the run leaps high. Back held hops back instead. ↑ in the air double jumps; →→ there air dashes.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            input: '<kbd>K</kbd>',
            desc: 'Up on a hit chases.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A close grab that slams and tosses the opponent, then throws a hatchet.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DRAGON',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'Also in the air. After it connects, SPAKE or DST cancels it for two stocks.',
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'One fireball at a time; again while it flies, he punches.',
            cost: 0,
          },
          {
            name: 'dragon 2',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'Vanishes and strikes from ahead — <span class="motion">↓←</span><kbd>H</kbd> farther, <span class="motion">↓←</span><kbd>G</kbd>+<kbd>H</kbd> in place.',
            cost: 0,
          },
          {
            name: 'BOMB',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'Three bombs falling on marks ahead — five, then he reloads.',
            cost: 0,
          },
          {
            name: 'G Beam',
            input:
              '<kbd>E</kbd> or <span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: '—',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SPAKE',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A charging dash, also in the air.',
            cost: 1,
          },
          {
            name: 'DST',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A close command grab that tosses, juggles and blasts the opponent.',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: '—',
            cost: 3,
          },
          {
            name: 'BOMB / Shin Spark',
            input: '<span class="motion">↓←↓→</span><kbd>H</kbd>',
            desc: 'Below 30% health, <b>Shin Spark</b> for three stocks; BOMB otherwise (no stock).',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding — <kbd>K</kbd> early, <kbd>G</kbd>+<kbd>H</kbd> late.',
            cost: 1,
          },
        ],
      },
    ],
  },
  kiki: {
    art: FACES.kiki,
    nameplate: 'kiki/217.png',
    role: "A branching K' and eleven fireballs",
    tag: "Chains as Zoma's; her K' branches into a dashing strike, a shot or BLACK OUT, and MAGIC FIRE throws eleven fireballs.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Zoma's; her third punch is a long lunge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Zoma's; her third kick is a flying fist. ↓ with <kbd>H</kbd> throws a hopping potato.",
            cost: 0,
          },
          {
            name: 'Hop / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Hops forward, back held hops back; in the air, →→ air dashes.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            input: '<kbd>K</kbd>',
            desc: 'Up on a hit chases.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A close grab that ends in a blast.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DRAGON O',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A rising multi-hit, also in the air.',
            cost: 0,
          },
          {
            name: "K'",
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'Then <span class="motion">→</span><kbd>H</kbd> a dashing strike (stronger if repeated soon after it hits), <span class="motion">→</span><kbd>G</kbd> a shot or <span class="motion">←</span><kbd>H</kbd> BLACK OUT.',
            cost: 0,
          },
          {
            name: 'TATUMAKI',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A hopping spin. As it lands, ranbu or MAGIC FIRE cancels it for two stocks.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'ranbu',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: 'A dash into a slam and flurry.',
            cost: 1,
          },
          {
            name: 'MAGIC FIRE',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Eleven fireballs.',
            cost: 1,
          },
          {
            name: 'EN3 majic dance',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: lifts the opponent, then witches fly in and a beam hops them in and out.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  chung: {
    art: FACES.chung,
    nameplate: 'chung/375.png',
    role: 'Wall kicks and thrown stars',
    tag: "Chains as Zoma's; his jump wall move clings to the wall, and gesar and lee turn Evil below 30% health.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Zoma's; his third punch is a strike that catches and blasts the opponent away.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Zoma's; ↓ with <kbd>H</kbd> is a burning kick that knocks down.",
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Dashes, back held dashes back; ↑ in the air double jumps, →→ there air dashes.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A close grab that hurls the opponent into the screen's edge.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'Also in the air.',
            cost: 0,
          },
          {
            name: 'Fire ball',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A thrown star.',
            cost: 0,
          },
          {
            name: 'orochi',
            input:
              '<kbd>F</kbd> or <span class="motion">←↓→</span><kbd>H</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Burn Knock',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'jump wall move',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A leap back that clings to the wall — <kbd>H</kbd> kicks off it, <kbd>G</kbd> or ↑ leaps away.',
            cost: 0,
          },
          {
            name: 'air fire',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'In the air.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'gesar',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'In the air, nin star; below 30% health, <b>Evil gesar</b>.',
            cost: 1,
          },
          {
            name: 'lee',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Kicks that carry the opponent up and leave them floating; below 30% health, <b>Evil Lee</b>.',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'For three stocks: shocks the opponent, then lifts and tosses them about.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; several of his moves take their EX forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  amiro: {
    art: FACES.amiro,
    nameplate: 'amiro/427.png',
    role: 'Meteor drops and beam drones',
    tag: "Chains as Chung's; her Coment chuck throws straight up, and NT, funnal and medeo take Evil forms below 30% health.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: her third punch lunges and hurls the opponent into the screen's edge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: her third kick throws a bouncing ball; ↓ with <kbd>H</kbd> sweeps.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab and a spinning toss.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'Also in the air.',
            cost: 0,
          },
          {
            name: 'BEAM',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Coment chuck',
            input:
              '<kbd>F</kbd> or <span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'A grab that throws the opponent straight up.',
            cost: 0,
          },
          {
            name: 'morning star',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A flail.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'scc',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A grab, a toss up and a beam.',
            cost: 1,
          },
          {
            name: 'medeo',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'A meteor drop; below 30% health, its <b>Evil</b> form.',
            cost: 3,
          },
          {
            name: 'NT',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'A flying unit that strikes from range; below 30% health, its <b>Evil</b> form.',
            cost: 1,
          },
          {
            name: 'funnal',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Drones that fire beams; below 30% health, its <b>Evil</b> form.',
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps her specials and supers for other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  anmc: {
    art: FACES.anmc,
    nameplate: 'anmc/183.png',
    role: 'Rocket leaps and beam-firing balls',
    tag: "Chains as Chung's; both of his shots also work in the air, and in EX mode he guards in a winged bird costume instead of his mecha suit.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: his third punch rushes in and hurls the opponent into the screen's edge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: his third kick blasts them away; ↓ with <kbd>H</kbd> knocks down.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab that spins the opponent away.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'fly move',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A rocket leap.',
            cost: 0,
          },
          {
            name: 'fire ball',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'Lobbed in a high arc; also in the air.',
            cost: 0,
          },
          {
            name: 'twis att',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A spinning rush that a super can cancel.',
            cost: 0,
          },
          {
            name: 'ball fire',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A straight shot; also in the air.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SUPER CHUCK',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A grab and a beating.',
            cost: 1,
          },
          {
            name: 'super ball',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Balls that fire beams.',
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A barrage of shots.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way: he guards in a winged bird costume instead of his mecha suit, and his kicks, chuck and twis att take other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  giant: {
    art: FACES.giant,
    nameplate: 'giant/349.png',
    role: 'Rocket punches and baseball pitches',
    tag: "Chains as Chung's; his counter eats double damage before striking back, and his chuck ends with a song that explodes.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: his third punch knocks the opponent away.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: his third kick grabs and twists them away but knocks him down too.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'An uppercut or a sweep.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab, then a song that dazes the opponent until the music explodes, throwing you both.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Rock punch',
            input: '<span class="motion">→←↓→</span><kbd>G</kbd>',
            desc: 'A rocket punch that flies out from range.',
            cost: 0,
          },
          {
            name: 'base ball',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A pitch of random kind; in the air, a diving punch.',
            cost: 0,
          },
          {
            name: 'H PUNCH',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A hammer punch that hurls the opponent into the screen's edge, which a super can cancel.",
            cost: 0,
          },
          {
            name: 'counter',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'Struck during its stance he takes double damage, then strikes back, rushing in to beat the opponent inside a cloud of dust.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'fire',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A fire beam, also in the air; below 30% health, <b>Evil fire</b>.',
            cost: 1,
          },
          {
            name: 'HARIKEN',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A whirlwind.',
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'Calls his friends, then a screen-wide barrage.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps his third punch and kick, Hit Up, specials and supers for other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  suneo: {
    art: FACES.suneo,
    nameplate: 'suneo/601.png',
    role: 'Lion rider',
    tag: "Chains as Chung's; her BIKE leaps on a golden lion, and below 30% health hh shocks the whole screen for three stocks.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: her third punch hurls the opponent into the screen's edge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: her third kick is a leaping kick that strikes again and again.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A rising punch or a sliding sweep.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab, a hop back and a leaping throw that spins the opponent away.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DRILL KNIEE',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: 'A rising knee, also in the air.',
            cost: 0,
          },
          {
            name: 'FIRE BALL',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A shot that speeds up, which a super can cancel.',
            cost: 0,
          },
          {
            name: 'G DRIVER',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A drill lance thrust that hurls the opponent into the screen's edge; in EX mode a shocking strike.",
            cost: 0,
          },
          {
            name: 'BIKE',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A leap on a golden lion, also in the air; in EX mode a wheel that strikes again and again.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'hh',
            input:
              '<kbd>H</kbd><kbd>H</kbd><span class="motion">←</span><kbd>G</kbd><kbd>H</kbd>',
            desc: 'Below 30% health only: a screen-wide shock into a long beating.',
            cost: 3,
          },
          {
            name: 'GP',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A grab and a beating out of sight.',
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A shock, then a hammer.',
            cost: 3,
          },
          {
            name: 'BP',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A flying fist that strikes three times; a ring below 30% health.',
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps her second kick, crouching and air attacks, Hit Up, chuck and specials for other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  yo: {
    art: FACES.yo,
    nameplate: 'yo/390.png',
    role: 'Monster costume',
    tag: 'In a costume for most moves; ZOMBI WALK bites to heal her, and HIDDEN surfaces below 30% health.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: her third punch is a pistol shot.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: her third kick is a kick in a long coat.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A licker's tongue lash or a plant's lash into a knockdown.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A monster rising from the floor.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'Zombie hands burst from the floor to hold the opponent, then a kick.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A man springing out of a trunk with the opponent.',
            cost: 0,
          },
          {
            name: 'TOFU',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A gatling burst.',
            cost: 0,
          },
          {
            name: 'ZOMBI WALK',
            input:
              '<kbd>F</kbd> or <span class="motion">←↓→</span><kbd>H</kbd>',
            desc: "A zombie's shuffle that grabs and bites the opponent, healing her; a super can cancel it.",
            cost: 0,
          },
          {
            name: 'Run in',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A monster's charge and claw.",
            cost: 0,
          },
          {
            name: 'Fire ball',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'In the air: a rocket.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'GIGA PRESS',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: "A charge that carries the opponent into the screen's edge, then slams them.",
            cost: 1,
          },
          {
            name: 'HIDDEN',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: "Below 30% health only: a hidden brute's rush and beating.",
            cost: 1,
          },
          {
            name: 'snake',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'A giant snake rising from the floor.',
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A cannon blast across the screen.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  sin: {
    art: FACES.sin,
    nameplate: 'sin/368.png',
    role: 'Shapeshifter',
    tag: 'Another guise for most moves; RUN CHUCK and Clack chuck hit harder below 30% health, where he stands in a red blaze.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: his second punch is a horned demon's dashing slash, his third a golden serpent's lunge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: his second kick a sweep, then a rising kick, his third a wolf's leap.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A chainsaw thrust or a low blade into a knockdown.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A masked man's grab and throw.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'S PUNCH',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A dashing flurry of blasts; BAKU or SUP RUN C cancels it for two stocks.',
            cost: 0,
          },
          {
            name: 'low chuck',
            input: '<span class="motion">←↓→</span><kbd>G</kbd>',
            desc: "A hooked pole that catches the opponent's feet and flips them.",
            cost: 0,
          },
          {
            name: 'RUN CHUCK',
            input:
              '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A dashing grab that leaps and drops the opponent on their head, also in the air; harder below 30% health.',
            cost: 0,
          },
          {
            name: 'Clack chuck',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'A grab, a leap and a slam; harder below 30% health.',
            cost: 0,
          },
          {
            name: 'WOLF att',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A wolf's leap.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'BAKU',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: "A masked brute's charge.",
            cost: 1,
          },
          {
            name: 'SUP RUN C',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "RUN CHUCK into a clawed figure's slashes, also in the air.",
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A grab and machete cuts; in EX mode three lion-head pillars.',
            cost: 3,
          },
          {
            name: 'NOZAN',
            input: '<span class="motion">→↓←→↓←</span><kbd>H</kbd>',
            desc: 'Below 30% health only: a grab and a long beating out of sight.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps his stance and his grabs for other forms. Below 30% health he stands in a red blaze.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  lizard: {
    art: FACES.lizard,
    nameplate: 'lizard/217.png',
    role: 'Mecha changer',
    tag: 'A man in a yellow suit who becomes a different mecha or armor for most moves; no EX mode, and HIDDEN waits below 30% health.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Chains as Chung's: his second punch is a purple mecha's blade slash, his third an orange-armored shield bash.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "Chains as Chung's: his second kick a red mecha's spinning kick, his third a winged white mecha's blade.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A prone rifle shot or a low swipe into a knockdown.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A black mecha's rising lance.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A blue-armored grab that spins the opponent away.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Cross',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A red mecha raising a pillar of red light.',
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A blast of red lightning.',
            cost: 0,
          },
          {
            name: 'jump att',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: "A purple mecha's leaping grab and throw, also in the air.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'HIDDEN',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: "Below 30% health only: a rush into a fanged maw's bite.",
            cost: 1,
          },
          {
            name: 'chuck sup',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: 'A leap that catches an opponent in the air, swallows them in a giant striped sphere and drops them.',
            cost: 1,
          },
          {
            name: 'dragon sp',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A leap in a black slab's disguise whose hit calls a flight of white winged beasts down on the opponent.",
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "A pale spirit's orb that bursts into a dome of light.",
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  kay: {
    art: FACES.kay,
    nameplate: 'kay/464.png',
    role: 'Monkey-faced boy',
    tag: 'Dresses up as a different angel or mecha for most moves; EX swaps most of them, and his air guards free him after 6 ticks.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A swipe of his curl, a pink-haired figure's ribbon lashes, a gold-collared figure's paper blades; in EX mode a lance thrown from a red cross.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a striped sphere's swallow, a gold-masked figure's strike; in EX mode a stretching punch.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A blue crystal's jab or a black figure's low sweep.",
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'His air guards free him after 6 ticks.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A fishing rod's cast.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A nurse's syringe.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'air chuck',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A spider's leap that catches only an airborne opponent and crashes down with them, knocking him down too; also in the air.",
            cost: 0,
          },
          {
            name: 'Fire',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A spinning red lance thrown from a cross; in EX mode a stance — <kbd>J</kbd> turns it into a dashing grab, <kbd>K</kbd> a claw's beam.",
            cost: 0,
          },
          {
            name: 'Counter',
            input:
              '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A twin-colored stance that splits in two and slashes whoever strikes it. After its slash, KAORU or SUPER P cancels for two stocks.',
            cost: 0,
          },
          {
            name: 'Comment chuck',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: "A clawed black figure's grab; harder below 30% health, and in EX mode a pink figure's whips.",
            cost: 0,
          },
          {
            name: '12P / 12K',
            input: '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>H</kbd>',
            desc: 'Black arms bursting from the ground at two distances; in EX mode a pillar of light at one, a decoy at the other.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'en300',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "A purple mecha's grab and berserk mauling; in EX mode the mecha's claw wave.",
            cost: 3,
          },
          {
            name: 'KAORU',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A silver-haired boy's low grab into a long scene with a giant purple hand; in EX mode a ribbon-armed figure's slashes.",
            cost: 1,
          },
          {
            name: 'SUPER P',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A wound-up stretching punch; in EX mode a blue crystal's beam.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps most of his moves for other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  dido: {
    art: FACES.dido,
    nameplate: 'dido/258.png',
    role: 'Costume fighter',
    tag: 'A blonde girl in a black dress who dresses up as a different armored figure or mecha; ↑ during a forward dash is a long jump.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "An axe's swing, a red-armored figure's flying kick, a blue mecha's lance lunge.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a blue hover scooter's ram, an orange-armored figure's trident.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A sheep costume's crawl or a blue tail's low sweep.",
            cost: 0,
          },
          {
            name: 'Forward H',
            input: '<span class="motion">→</span><kbd>H</kbd>',
            desc: "A tiger-striped figure's dashing strike; ↑ during a forward dash is a long jump.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A maid's swing.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A green arm cannon's grab.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'slid',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A low dive on a white jet sled.',
            cost: 0,
          },
          {
            name: 'fire',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A gold-winged figure's blue flames; in the air a purple winged figure's, harder below 30% health.",
            cost: 0,
          },
          {
            name: 'RAiden',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: "A grey mecha's claw strike that <kbd>H</kbd> keeps striking.",
            cost: 0,
          },
          {
            name: 'doge',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A pink heart-armored figure's dash, low enough to pass under most strikes; it strikes once beside the opponent.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Hidden En300',
            input: '<span class="motion">↓←↓→</span><kbd>H</kbd>',
            desc: "Below 30% health: a white-robed girl's magic circle whose catch plays a long scene of wings and water (slid otherwise).",
            cost: 3,
          },
          {
            name: 'Temjin fly',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A white-suited girl surfing a giant blade, also in the air.',
            cost: 1,
          },
          {
            name: 'dragon super',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: "A hooded figure's blue lightning dragon coiling around her.",
            cost: 1,
          },
          {
            name: 'Raiden',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A red mecha's barrage fired diagonally up the screen.",
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: "A purple winged mecha's dash whose catch sends giant hands sweeping across the stage behind her.",
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  sakuya: {
    art: FACES.sakuya,
    nameplate: 'sakuya/445.png',
    role: 'Swordswoman',
    tag: 'A brown-haired girl in purple who dresses up as a different swordswoman, armored figure or mecha; seven specials entered by motion commands.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "Her sword's slash, a pink-kimono swordswoman's slash, a silver-armored figure's red blades.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a red-dressed girl's crossbow, a red-armored figure's chain claw that catches the opponent far out and pulls them back up.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A red-clad girl's jab or a purple maid's scythe sweep.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A giant teddy bear.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A scythe's grab.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon punch',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'Rising on white wings.',
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A fireball, also in the air.',
            cost: 0,
          },
          {
            name: 'iori',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A dashing slash with two follow-ups on <span class="motion">↓←</span><kbd>G</kbd>.',
            cost: 0,
          },
          {
            name: 'counter',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A stance that grabs and throws whoever strikes her.',
            cost: 0,
          },
          {
            name: 'DRAGON KICK',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: 'A dash with red blades.',
            cost: 0,
          },
          {
            name: 'LOW FIRE',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A low staff sweep.',
            cost: 0,
          },
          {
            name: 'C C',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'A blade rush that <span class="motion">↓→</span><kbd>H</kbd> or <kbd>G</kbd> turns into a mounted rider\'s charge.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'en300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: "A swordswoman's dash whose catch turns into a mecha girl's blade combo.",
            cost: 3,
          },
          {
            name: 'super HIT UP',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A swing that calls an airship; in the air a mecha's diving dash.",
            cost: 1,
          },
          {
            name: 'SPARK',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A horned mecha girl's blade dash.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; most of her moves take other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  alex: {
    art: FACES.alex,
    nameplate: 'alex/362.png',
    role: 'Armored hero',
    tag: 'A boy in a cap who dresses up as a different armored hero or mecha for most moves; REFLACT turns projectiles back and en300 summons a white mecha dragon.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a red-armored figure's sword sweep, a grey-armored figure's lance gun.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a yellow-armored figure's twin daggers, a blue-armored figure's bow.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A red lance's jab or sweep.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'An uppercut.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A drill lance's grab.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising drill lance.',
            cost: 0,
          },
          {
            name: 'Arrow',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "In the air: a pink-armored archer's arrow.",
            cost: 0,
          },
          {
            name: 'REFLACT',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'An arm shield that turns an incoming projectile back.',
            cost: 0,
          },
          {
            name: 'counter',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A stance that slashes back at whoever strikes him.',
            cost: 0,
          },
          {
            name: 'HAOU',
            input: '<span class="motion">→←↓→</span><kbd>G</kbd>',
            desc: "A combined blaster's shot.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'en300',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'Summons a white mecha dragon.',
            cost: 3,
          },
          {
            name: 'GYSA',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A red-horned mecha's three sword strikes.",
            cost: 1,
          },
          {
            name: 'super fire',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A red dinosaur tank's cannon.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; most of his moves take other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  sou: {
    art: FACES.sou,
    nameplate: 'sou/329.png',
    role: 'Mecha pilot',
    tag: 'A boy in a white headband who dresses up as a black-armored mecha or a helmeted pilot; EX mode calls beast mechas — panther, lion, eagle jet and mammoth.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a soldier's punch, the mecha's arm punch.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A short sword's slash, the mecha's scythe sweep, a gunman's pistol shot.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A red-helmed figure's punch or a yellow-helmed one's.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "The pilot's uppercut.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "The mecha's grab.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'AKUMA jump',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: "A leap that <kbd>G</kbd> or <kbd>H</kbd> turns into a diving punch or a flying kick; in EX mode the mecha's rising uppercut.",
            cost: 0,
          },
          {
            name: 'Fire Kick',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: "The mecha's low rifle shot; in the air a flying kick, in EX mode it calls a black panther.",
            cost: 0,
          },
          {
            name: 'IORI',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'The mecha\'s sword slashes, chained on <span class="motion">↓←</span><kbd>G</kbd>.',
            cost: 0,
          },
          {
            name: 'BK',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "The mecha's dashing punch; in EX mode it calls a yellow lion — in the air an eagle jet the pilot hangs from, steered with the directions for up to five seconds and dropped with <kbd>G</kbd>, <kbd>H</kbd> or <kbd>J</kbd>.",
            cost: 0,
          },
          {
            name: 'MID SLASS',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: "The mecha's sword slash; in EX mode a leaping ground slam.",
            cost: 0,
          },
          {
            name: 'HIDDEN A',
            input: '<span class="motion">↓→</span><kbd>K</kbd>',
            desc: 'A quick step; in EX mode it calls a white mammoth.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'KOKAKEN',
            input:
              '<kbd>J</kbd><kbd>G</kbd><span class="motion">←</span><kbd>H</kbd><kbd>K</kbd>',
            desc: "Below 30% health only: the pilot's sword dash.",
            cost: 3,
          },
          {
            name: 'Command 1',
            input: '<span class="motion">↓→↓←</span><kbd>H</kbd>',
            desc: "The mecha's punch rush.",
            cost: 1,
          },
          {
            name: 'Beast att',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'The lion, panther and mammoth charging in turn.',
            cost: 3,
          },
          {
            name: 'SPARK',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A dive as a black jet, also in the air.',
            cost: 1,
          },
          {
            name: 'DANKU SHOT',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "The mecha's shoulder cannons.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; most of his moves take other forms, calling beast mechas among them.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  hiso: {
    art: FACES.hiso,
    nameplate: 'hiso/445.png',
    role: 'Boy in a red sleeveless top',
    tag: 'Dresses up as a different character for most moves; his counter stance has a machine-gun man fire back, and en300 for three stocks calls a dark giant.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a suited man's pointing jab, a girl in glasses swinging a vacuum cleaner's toothed hose.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a clown-faced boy's thrown rock, a muscled brawler's punch.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A samurai's sword slash or the brawler's punch.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'An uppercut.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "The clown-faced boy's grab and sliding kick.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon p',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A samurai's rising sword slashes, also in the air.",
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "The clown-faced boy's thrown card.",
            cost: 0,
          },
          {
            name: 'bannaku',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A headbanded knife fighter's dashing slash, which a super cancels for two stocks.",
            cost: 0,
          },
          {
            name: 'counter',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A stance with a phone: struck in it, a machine-gun man fires back.',
            cost: 0,
          },
          {
            name: 'striker',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A gunwoman behind him whose shot holds whoever it meets still.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'FISH',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: "A suited man's red book whose fish spirit seizes the opponent up close.",
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: a shirtless, tattooed man who calls a dark giant.',
            cost: 3,
          },
          {
            name: 'fly arm',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "The clown-faced boy's flying fists up close.",
            cost: 1,
          },
          {
            name: 'S Shoot',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A blue-coated boy's palm blast.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  erus: {
    art: FACES.erus,
    nameplate: 'erus/366.png',
    role: 'Blond figure in a black coat',
    tag: 'Dresses up as a different character for most moves; her Coin, seven uses in all before every other press fails, and EX mode takes a full stock.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A chain swing, a blue-robed figure's chain whip, a suited man's knife thrust.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a spiky-haired boy's sliding kick, the suited man's briefcase swing.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A green-clad boy's slab strike or a cap-wearing figure's sword slash.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A girl in a red dress's rising punch.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "The blue-robed figure's chains.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'INATUMA',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "The spiky-haired boy's electric strike.",
            cost: 0,
          },
          {
            name: 'VO5',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "The green-clad boy's punch; in the air he hurls a boulder; in EX mode she calls two headbanded boys who drop in and charge.",
            cost: 0,
          },
          {
            name: 'Coin',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>',
            desc: "The suited man's flicked coin, seven in all before every other press fails; in EX mode she calls a white-haired scythe fighter from a portal.",
            cost: 0,
          },
          {
            name: 'COUNTER',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: "The girl's stance: struck in it, she hits back; in EX mode a book that also answers specials.",
            cost: 0,
          },
          {
            name: 'TELP',
            input:
              '<span class="motion">↓←</span><kbd>G</kbd>, <kbd>H</kbd> or both',
            desc: "The spiky-haired boy's blur step.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'コマンド 3',
            input: '<span class="motion">↓→↓←</span><kbd>H</kbd>',
            desc: 'Below 30% health only: a card that heals her or drops planks on the opponent.',
            cost: 3,
          },
          {
            name: 'lizard fly',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: "The spiky-haired boy's flying grab, which catches only an opponent in the air.",
            cost: 1,
          },
          {
            name: 'SCC',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'His rush up close.',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "For three stocks: a headbanded boy's punch rush.",
            cost: 3,
          },
          {
            name: 'Super slash',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "The cap-wearing figure's scythe slash.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'A stock each way; most of her moves take other forms.',
            cost: 1,
          },
        ],
      },
    ],
  },
  feng: {
    art: FACES.feng,
    nameplate: 'feng/449.png',
    role: 'Blue-haired boy in glasses',
    tag: "Dresses up as a different character for most moves; ↑ during a forward dash is a High Jump, and below 30% health his crouching punch, iori's sword and bp take their Evil forms.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a white-shirted fighter's crescent slash, a white-coated man's pistol shot.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a green-capped figure's high kick, a red-bandannaed fighter's kicks.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A headbanded figure's double stab (below 30% health, its <b>Evil</b> form) or a white-clad figure's slide with a black hound.",
            cost: 0,
          },
          {
            name: 'High Jump',
            input: '<span class="motion">↑</span> in a forward dash',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A blond girl in a white kimono's rising punch.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A shirtless man in sunglasses who turns the opponent into a strawberry shortcake.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'dragon',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: "A black-pompadoured man's punch.",
            cost: 0,
          },
          {
            name: 'Fire',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A winged girl's arrow; in the air an orange-headbanded boy throws a yellow spirit.",
            cost: 0,
          },
          {
            name: 'iori',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A black-clad fighter\'s spear thrust, which <span class="motion">↓←</span><kbd>G</kbd> again takes on to a hooked blade and a sword (below 30% health, the sword\'s <b>Evil</b> form); a super cancels it for two stocks.',
            cost: 0,
          },
          {
            name: 'bp',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: "The sunglassed man's clawed lunge; below 30% health its <b>Evil</b> form.",
            cost: 0,
          },
          {
            name: 'SUCK',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: "A white-robed archer's line that reels the opponent in.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'EN300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: an orange-haired swordsman in red armour.',
            cost: 3,
          },
          {
            name: 'ICE punch',
            input: '<span class="motion">↓←↓→</span><kbd>H</kbd>',
            desc: "A black-robed fighter's dashing punch that looses an ice wolf.",
            cost: 1,
          },
          {
            name: 'sshoot',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A blond-pigtailed girl's cannon.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; dragon, ICE punch, sshoot and the chuck take other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  sean: {
    art: FACES.sean,
    nameplate: 'sean/247.png',
    role: 'Bald old monk in green robes',
    tag: 'Calls up a different character for most moves; ↑ during a forward dash is a High Jump, and below 30% health S Shoot takes its Evil form.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a blue-haired girl's triple strike, a red-haired fighter's dive.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a white-armoured figure's exploding seal, a dark-clad swordsman's vortex dash.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A cloaked figure's sweep or a horned figure's low kick.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "A spiky-haired swordsman's dive or a kick from a figure in a white hood.",
            cost: 0,
          },
          {
            name: 'High Jump',
            input: '<span class="motion">↑</span> in a forward dash',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A chubby pigtailed figure's long tongue.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A small red-robed man's crescent; a super cancels it for two stocks.",
            cost: 0,
          },
          {
            name: 'whip attack',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'An eye-patched man\'s five whips — <kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd> lashes farther off.',
            cost: 0,
          },
          {
            name: 'CC',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: "An elf-eared hooded figure's red card, a grab that also works in the air.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'EN300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: a rider on a yellow beast who calls down lightning.',
            cost: 3,
          },
          {
            name: 'SCC',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'An old man in yellow robes whose grab reaches across the screen.',
            cost: 1,
          },
          {
            name: 'S Shoot',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "The swordsman's crescent wave; below 30% health its <b>Evil</b> form.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  gon: {
    art: FACES.gon,
    nameplate: 'gon/654.png',
    role: 'Brown-haired boy with goggles',
    tag: "Puts on a different creature's costume for most moves; ↑ during a forward dash is a High Jump, and only below 30% health does his Hidden en300 call a white-caped knight with him.",
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a yellow armoured beast's claw charge, a green robot's low grab.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a yellow fox's spinning tail (below 30% health its <b>Evil</b> form), a blue dinosaur's dashing punch.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A blue wolf's spinning uppercut or a blue-hooded dragon's low kick.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "The blue dinosaur's diving claw or a green insect's kick.",
            cost: 0,
          },
          {
            name: 'High Jump',
            input: '<span class="motion">↑</span> in a forward dash',
            desc: '—',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A dark winged demon's claws.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A blue metal dinosaur's jaws.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DRAGON',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A lion-maned figure\'s rising sword, which <span class="motion">→↓↘</span><kbd>G</kbd> again takes on to <b>Evil Dragon</b>.',
            cost: 0,
          },
          {
            name: 'fire ball',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "An orange armoured dragon's dark crescent; in the air a winged gunner's lightning ball.",
            cost: 0,
          },
          {
            name: 'DRILL',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "The yellow beast's spinning dive, also in the air; Super heart or KURENCOUNTER cancels it for two stocks.",
            cost: 0,
          },
          {
            name: 'COUNTER',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'A 0.4-second stance: struck in it, he takes double damage, then strikes back in three costumes.',
            cost: 0,
          },
          {
            name: 'dash move',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: "The yellow beast's charge.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'EN300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "For three stocks: a golden armoured beast's exploding sun.",
            cost: 3,
          },
          {
            name: 'KURENCOUNTER',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "A caped lancer's stance that counters a hit.",
            cost: 1,
          },
          {
            name: 'Super heart',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A yellow teddy bear's breaking heart.",
            cost: 1,
          },
          {
            name: 'Hidden en300',
            input:
              '<kbd>K</kbd><span class="motion">↓↓</span><kbd>G</kbd><kbd>J</kbd>',
            desc: 'Only below 30% health: an orange-haired girl who calls a white-caped knight with him.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; his P2, P3, K1, crouching and air punches, Hit Up, specials and supers take other forms.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  kate: {
    art: FACES.kate,
    nameplate: 'kate/276.png',
    role: 'Blue-haired girl in a pink top',
    tag: 'Puts on a different costume for most moves; her Air fire leaves a blue star hovering that the ground follow-up drops, and below 30% health SLASH SUPER takes its Evil form.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a blue-robed priest's staff thrust, a purple-eared swordswoman's crescent cut.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a green-masked swordsman's slash, a white-winged knight's low lance thrust that pins the opponent.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A pink-helmeted girl's spitting pet or a green-robed lancer's low thrust.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "A broadsword's downward cut or a red-clad fighter's kick.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A white-robed figure's trident, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A white-suited figure's red crosshairs.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'neko punch',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A cat girl's rising paw.",
            cost: 0,
          },
          {
            name: 'Air fire',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'In the air, a turquoise mage leaves a blue star hovering for 6 seconds; on the ground her af add strikes and drops it onto whoever is below (<span class="motion">↓→</span><kbd>H</kbd> sends it down at a slant); BEAM or SLASH SUPER cancels af add for two stocks.',
            cost: 0,
          },
          {
            name: 'DASH ATTACK',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A ninja's dagger dash through the opponent, who is struck five more times behind her; in the air a diving kick.",
            cost: 0,
          },
          {
            name: 'Counter',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: "A 0.3-second stance with a winged girl's axe: struck in it, she takes 30% of the damage and swings it.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "For three stocks: a goggled sorcerer's yellow spirits.",
            cost: 3,
          },
          {
            name: 'SLASH SUPER',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "An archer's arrow that brings her lunging in with a halberd when it strikes; below 30% health its <b>Evil</b> form.",
            cost: 1,
          },
          {
            name: 'BEAM',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A red-clad fighter's long beam.",
            cost: 1,
          },
          {
            name: 'Counter ATT',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  remu: {
    art: FACES.remu,
    nameplate: 'remu/428.png',
    role: 'Blond fighter in a teal jacket',
    tag: 'Puts on a different costume for most moves; his MINAMI works only at 155 health or less, and GOLD HAND for three stocks lands well ahead of him.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a blue-helmeted hero's lunging punch in red and white armour, his leaping grab, which beats the opponent.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, the hero's two kicks, his flying kick.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A blue-armoured swordsman's low cut or the hero's sliding kick.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "The swordsman's cut or the hero's kick.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "The hero's uppercut, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A white and red horned robot's punches.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'tatsumaki',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "The swordsman's swing that calls a grey whirlwind; Thander p, Phsy driver or MINAMI cancels it for two stocks.",
            cost: 0,
          },
          {
            name: 'slash',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "The swordsman's dashing cut; in the air a diving one, which slash again on landing after a hit follows with a quicker cut.",
            cost: 0,
          },
          {
            name: 'JET',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "The hero's call for a jet-backed robot's charging blade.",
            cost: 0,
          },
          {
            name: 'Drill',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'His call for a drill that bursts from the ground.',
            cost: 0,
          },
          {
            name: 'BAKURETU',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "The swordsman's thrust that fires a yellow beam.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'GOLD HAND',
            input: '<span class="motion">↓←↓→</span><kbd>H</kbd>',
            desc: "For three stocks: the robot's climb and dive with a golden hand, which lands well ahead of him, into a long beating.",
            cost: 3,
          },
          {
            name: 'MINAMI',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'Only at 155 health or less (else it is Drill): a 1-second stance as the hero — struck in it, he takes 30% of the damage and strikes back.',
            cost: 1,
          },
          {
            name: 'Phsy driver',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "The robot's leaping kick into a piledriver.",
            cost: 1,
          },
          {
            name: 'Thander p',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "The robot's lightning-charged dashing punch.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  rear: {
    art: FACES.rear,
    nameplate: 'rear/387.png',
    role: 'Masked blond fighter in a grey gi',
    tag: 'Puts on a different costume for most moves; his GYSA super raises a pink crystal (three, below 30% health), and evil en3 needs below 30% health and all three stocks.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A jab, a horned red robot's drill-armed thrust, its spinning strikes.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a purple and blue robot's low kicks, its kick that sends a green whirlwind along the floor.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "The red robot's thrust or the purple robot's beast-headed punch.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "A green-chested robot's punch or the purple robot's kick.",
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A blue horse's horn, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A purple serpent's grab.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'SAMA',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: "The purple robot's rising shield punch, also in the air.",
            cost: 0,
          },
          {
            name: 'Fire ball',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "The red robot's fireball; cancels into GYSA or VIPER FINAL for two stocks.",
            cost: 0,
          },
          {
            name: 'DOWN ATTACK',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: "A long leap that strikes as he lands, over a near opponent's head.",
            cost: 0,
          },
          {
            name: 'VIPER WHIP',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: "The red robot's whip.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'GYSA',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: "The red robot's hammer that raises a pink crystal ahead of him; below 30% health its <b>Evil</b> form, three crystals.",
            cost: 1,
          },
          {
            name: 'VIPER FINAL',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A long whip that catches the opponent for a purple blast.',
            cost: 1,
          },
          {
            name: 'en300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "For three stocks: a giant sword's slashes, which miss an opponent standing close.",
            cost: 3,
          },
          {
            name: 'evil en3',
            input:
              '<kbd>K</kbd><kbd>H</kbd><span class="motion">→</span><kbd>G</kbd><kbd>J</kbd>',
            desc: 'Only below 30% health, with three stocks: spends one on a green clock shot; when it strikes he spends the other two, takes a winged form and fires seven beams.',
            cost: 3,
          },
          {
            name: 'Counter ATT',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  gigi: {
    art: FACES.gigi,
    nameplate: 'gigi/328.png',
    role: 'Big-headed grunt in a black mask',
    tag: 'An FK crest and a skeleton-striped suit; his Change form for half a stock swaps his specials and two supers, and DIVE sinks him into the floor.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'A jab, a lunging punch, a dash past the opponent that grabs them from behind and flips them over.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'A kick, a high kick, a hopping kick.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A leaping punch or a low drop kick.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A rolling headbutt, which ↑ chases into the air after a hit.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab that leaps up with the opponent and slams them down.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A rising spin, also in the air; in Change form, Jump att, a leap that grabs the opponent's head.",
            cost: 0,
          },
          {
            name: "K'",
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A rifle butt that <span class="motion">→</span><kbd>G</kbd> follows with a shot or <span class="motion">→</span><kbd>H</kbd> with a swing; in Change form, Chuck ECC, a tumbling toy robot that bursts.',
            cost: 0,
          },
          {
            name: 'DIVE',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'Sinking into the floor, where ← and → move him and <kbd>G</kbd> or <kbd>H</kbd> comes up striking; in Change form, GIGI P, a rushing punch that <span class="motion">↓←</span><kbd>G</kbd> or <kbd>H</kbd> chains on. GIGI P cancels into Bean or Counter for two stocks.',
            cost: 0,
          },
          {
            name: 'Bike Doge D',
            input:
              '<span class="motion">↓↓</span><kbd>G</kbd>, <kbd>H</kbd> or both',
            desc: 'A charge or a leap on an orange motorbike, also in the air; in Change form, Doge D, sinking into the floor to come up ahead or where he stands. Bike Doge D P cancels into Ranbu or S chuck for two stocks.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Ranbu',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A punch flurry whose last blow ↑ or ↓ turns into a rising or a low strike; in Change form, Bean, a ray gun's beam across the screen, which misses an opponent standing close.",
            cost: 1,
          },
          {
            name: 'S chuck',
            input: '<span class="motion">↓→↓←</span><kbd>H</kbd>',
            desc: 'A grab and a beating; in Change form, Counter, a stance — struck in it, he kicks back.',
            cost: 1,
          },
          {
            name: 'EN3',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: a stampede of GIGIs led by a blonde masked woman.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding; after a heavy standing block, <kbd>G</kbd> and <kbd>H</kbd> together.',
            cost: 1,
          },
          {
            name: 'Change form',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps his specials and two supers.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  sww: {
    art: FACES.sww,
    nameplate: 'sww/399.png',
    role: 'Red-haired boy in a red shirt',
    tag: 'Changes into a different suit of armour for each move, and into gold armour at 30% life or less; there ROLL CRASH for two stocks knocks out both fighters, and Healing restores 160 life.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'A jab, a lunging punch, a dash through the opponent that leaves a flurry of blows behind them.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'A kick, a high kick, a long chain lash.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A flaming punch or a sliding sweep.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A rising punch, which ↑ chases into the air after a hit.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab and a throw.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon P',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising uppercut (EX: a flying knee).',
            cost: 0,
          },
          {
            name: 'ICE Punch',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A punch with an ice spark (EX: a dash through the opponent).',
            cost: 0,
          },
          {
            name: 'Chain att',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A chain lash across the screen, which again within a moment of a hit lashes once more (EX: EX Chain, a spinning chain — struck in it, he lashes back).',
            cost: 0,
          },
          {
            name: 'Ryuseiken',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A punch flurry that <span class="motion">↓→</span><kbd>G</kbd> follows with a dashing one; in the air a flaming bird (EX: fists of light flying across the screen). Cancels into SUPER RSK, GOD DRAGON or COUNTER CHAIN for two stocks.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SUPER RSK',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A flurry under a winged horse (EX: Gysa, an ice blast that flies past an opponent standing close).',
            cost: 1,
          },
          {
            name: 'GOD DRAGON',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Charging uppercuts (EX: a rising dragon).',
            cost: 1,
          },
          {
            name: 'COUNTER CHAIN',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'A stance: struck in it, he lashes back (EX: a dashing chain lash).',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'For three stocks: a winged charge across the whole screen.',
            cost: 3,
          },
          {
            name: 'Healing',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'At 30% life or less: restores 160 life.',
            cost: 3,
          },
          {
            name: 'ROLL CRASH',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'Also at 30% life or less: a grab that leaps and crashes down, knocking out both fighters.',
            cost: 2,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps his specials and three supers.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  ogi: {
    art: FACES.ogi,
    nameplate: 'ogi/648.png',
    role: 'White-haired, green-armed strongman',
    tag: 'Suits up in a different robot armour, or a caped red coat, for most moves; his Rose attack lands far off, taking 35 power, and at 30% life or less his third kick is a longer beating.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'Three punches, a thrown hook, a dash with a chain whip.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'A kick, a dashing slash, a grab into a beating (at 30% life or less a longer one).',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A long shield thrust or a burst of blasts.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A rapier lunge, which ↑ chases into the air after a hit.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab and a throw.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising claw.',
            cost: 0,
          },
          {
            name: 'Crush attack',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A shield-bash dash; in the air a dive.',
            cost: 0,
          },
          {
            name: 'Rose attack',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A rose tossed in a high arc that lands far off, taking 35 power.',
            cost: 0,
          },
          {
            name: 'fire p',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A straight cannon shot; cancels into s shoot, SCC or S Crush for two stocks.',
            cost: 0,
          },
          {
            name: 'FIRE K',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A cannon shell that bounces along.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 's shoot',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A giant cannon blast, also in the air.',
            cost: 1,
          },
          {
            name: 'SCC',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Close: a grab and a beam-saber stab, which <span class="motion">↓→</span><kbd>H</kbd> follows with an uppercut and <span class="motion">→↓←</span><kbd>H</kbd> with a throw; farther: a leap into a beating.',
            cost: 1,
          },
          {
            name: 'S Crush',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'A shield-bash dash and four more.',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'For three stocks: a blast thrown in a high arc that flies over a close opponent but drops short near a wall.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  ziro: {
    art: FACES.ziro,
    nameplate: 'ziro/478.png',
    role: 'Teal-haired young man',
    tag: 'Calls up a different robot suit for most moves; his Fire Ball throws two at 30% life or less, and below 30% life TWIN SHOT sweeps twin beams round the whole screen.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: "A punch, a caped robot's scythe swing, a dragon-armed robot's trident flurry.",
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: "A kick, a gunner robot's spinning volley, a horned robot's whip.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A gatling volley or a low whip.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "A girl's rising kick, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab and a throw.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Fire Ball',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: "A shell that speeds up as it flies, two at 30% life or less (EX: a winged robot's rising slash).",
            cost: 0,
          },
          {
            name: 'nataku p',
            input: '<span class="motion">←↓↙</span><kbd>G</kbd>',
            desc: 'A dragon arm thrust up and out, or <span class="motion">←↓↙</span><kbd>H</kbd> straight out (EX: a cloaked robot\'s charge); cancels into MISS ALL or RAMBU for two stocks.',
            cost: 0,
          },
          {
            name: 'telepot',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'Vanishing under a dark cloak to come out at the opponent, or with <span class="motion">↓←</span><kbd>G</kbd> into the air.',
            cost: 0,
          },
          {
            name: 'IORI3HIT',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A winged robot\'s dashing slash that <span class="motion">↓→</span><kbd>G</kbd> follows twice more; in the air a shot down at the floor (EX: a fire ball; in the air a spin).',
            cost: 0,
          },
          {
            name: 'CC',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'A grab into blows and a leaping slam (EX: a trident flurry).',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'MISS ALL',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A gunner robot's barrage of bullets and missiles (EX: a winged robot's beam).",
            cost: 1,
          },
          {
            name: 'RAMBU',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: 'A dash into a rush of blows from each robot (EX: a grab into one).',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'For three stocks: a winged robot rising to rain beams down, also in the air (EX: a diving slash).',
            cost: 3,
          },
          {
            name: 'TWIN SHOT',
            input: 'a full turn of the stick and <kbd>G</kbd>',
            desc: 'Below 30% life only: twin beams swept round the whole screen (otherwise the CC).',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Half a stock each way; swaps his specials and supers.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  masa: {
    art: FACES.masa,
    nameplate: 'masa/139.png',
    role: 'Blond pilot in red armour',
    tag: "Swings a purple axe and swells into a bigger robot for his heaviest blows; his SCC super is a grab into the big robot's blows and a throw into the wall.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Axe swing',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Swings the axe; <kbd>G</kbd> or <kbd>H</kbd> again at once swings twice, then <kbd>G</kbd> a third time or <kbd>H</kbd> into a leaping chop.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A grenade that bounces along the floor or a low axe sweep.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'An axe swing or a gun shot.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A rising axe slash, which ↑ chases into the air after a hit.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "A grab into the big robot's blows.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'SHORYU',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising uppercut that <span class="motion">→↓↘</span><kbd>G</kbd> follows twice more, also in the air.',
            cost: 0,
          },
          {
            name: '3Fire',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A kick that fires a missile, a second and third with → and <kbd>H</kbd>.',
            cost: 0,
          },
          {
            name: '3HIT',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'An axe rush that <span class="motion">↓←</span><kbd>G</kbd> follows twice more; cancels into SCC or RAMBU SUP for two stocks.',
            cost: 0,
          },
          {
            name: 'BANDO BOX',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A bazooka\'s canister that arcs out and bursts, which <span class="motion">↓←</span><kbd>H</kbd> fires twice more.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'RAMBU SUP',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: "A dash into a rush of blows from the other fighters' shadows.",
            cost: 1,
          },
          {
            name: 'SCC',
            input: '<span class="motion">←↓→←↓→</span><kbd>H</kbd>',
            desc: "A grab into the big robot's blows and a throw into the wall.",
            cost: 1,
          },
          {
            name: 'MESATSU',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: a dash that grabs into a flurry of flashing blows.',
            cost: 3,
          },
          {
            name: 'Counter Attack',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  times: {
    art: FACES.times,
    nameplate: 'times/139.png',
    role: 'Blond pilot with two shadows',
    tag: "A blond pilot in red armour like MASA's, swinging a purple axe; he dashes with two shadows of himself and has no Hit Up, chuck, double jump, air dash or Counter Attack.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Dashing axe swing',
            input: '<kbd>G</kbd>',
            desc: 'Strikes three times; cancels into <kbd>J</kbd> or a special.',
            cost: 0,
          },
          {
            name: 'Grenade',
            input: '<kbd>H</kbd>',
            desc: 'Lobbed to hop along the floor.',
            cost: 0,
          },
          {
            name: 'Heavy axe swing',
            input: '<kbd>J</kbd>',
            desc: 'Shakes the screen, standing or crouching; cancels into a special.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input:
              '<kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> or <kbd>H</kbd> in air',
            desc: '<kbd>G</kbd> or <kbd>J</kbd> swings the axe; <kbd>H</kbd> fires two shots angled down.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'A run that goes on while → is held; ↑ leaps into a high jump. No Hit Up, chuck, double jump or air dash.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'SHORYU',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A crescent slash that rises forward.',
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A pink crescent that flies across the screen.',
            cost: 0,
          },
          {
            name: 'DASH P',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A dashing swing with two shadows of himself; cancels into a super.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Rambu',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: "His armour bursting off for a dash into a rush of the other fighters' shadows.",
            cost: 1,
          },
          {
            name: 'SB',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Fifteen grenades lobbed in a spread.',
            cost: 1,
          },
          {
            name: 'MESATSU',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: a cut-in, then a dash that grabs into a flurry.',
            cost: 3,
          },
        ],
      },
    ],
  },
  fivetimes: {
    art: FACES.fivetimes,
    nameplate: 'fivetimes/139.png',
    role: "3-TIMES's commander form",
    tag: 'Press EX on 3-TIMES to pick the commander. He has 400 life, five stocks (four already charged when a Vs. CPU round from the Menu opens), 30% chip, quicker legs, and a cancel into a special or a super from G, H and J on hit or block.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Dashing axe swing',
            input: '<kbd>G</kbd>',
            desc: 'Five axe swings for 15 damage each. On hit or block, cancel into <kbd>J</kbd>, a special or a super.',
            cost: 0,
          },
          {
            name: 'Grenade',
            input: '<kbd>H</kbd>',
            desc: 'Throw five bouncing grenades for 15 damage each. On hit or block before recovery, cancel into a special or a super.',
            cost: 0,
          },
          {
            name: 'Heavy axe swing',
            input: '<kbd>J</kbd>',
            desc: 'Five hits and a screen shake, standing or crouching. On hit or block, cancel into a special or a super.',
            cost: 0,
          },
          {
            name: 'SKY CLEAVER',
            input: '<kbd>K</kbd>',
            desc: 'A rising axe strike that launches for 35 damage. On hit, press ↑ to chase, then <kbd>G</kbd> for five more hits.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input:
              '<kbd>G</kbd><span class="sep">/</span><kbd>J</kbd> or <kbd>H</kbd> in air',
            desc: '<kbd>G</kbd> or <kbd>J</kbd> swings the axe for five hits. <kbd>H</kbd> fires two shots diagonally down for two hits, then three.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'He walks and runs 30% faster than 3-TIMES. The run goes on while → is held; ↑ leaps into a high jump. No throw, double jump or air dash.',
            cost: 0,
          },
          {
            name: 'THE WAKE',
            input: 'run, back dash or high jump',
            desc: 'Leaves a still red copy of him, the run and back dash once a second at most; RED WAKE, COMET RISE and steps ONE to FOUR leave one too, and FIVE TIMES FASTER adds copies to other attacks and dashes. CATCH UP and FIVE! call copies without leaving a new one. A super refused for lack of stock (NO SUPER) leaves none either. Up to four wait, each for 4 s; nothing hits them and they do nothing until called. ×5 lights with all four out.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'RED WAKE',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A five-hit dashing axe swing. Leaves a copy at the start and cancels into a super on hit. Invincible through the start of the swing. Five hits deal 50 in total. On block he chips 15 and recovers slowly.',
            cost: 0,
          },
          {
            name: 'COMET RISE',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'Leave a copy and swing five times from the ground. Each rising crescent deals 20 damage. The fifth launches. Invincible on startup. Cancel into a super after the first shot.',
            cost: 0,
          },
          {
            name: 'FIRE',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'Fire five pink crescents for 20 damage each. They fly 15% faster than 3-TIMES’s.',
            cost: 0,
          },
          {
            name: 'CATCH UP',
            input: '<span class="motion">↓←</span><kbd>G</kbd> or <kbd>E</kbd>',
            desc: 'Calls every copy straight back to him. They share five hits. A copy that misses loses its share. With four out, the last to connect knocks down. Guard away from him. Each connecting copy deals 50 in total.',
            cost: 0,
          },
          {
            name: 'ONE · TWO · THREE · FOUR · FIVE!',
            input:
              '<span class="motion">↓←</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'Press <kbd>H</kbd> for each step after a hit or block. Chop, spin, sweep, leap over, then call the copies to launch. Five hits per step, 25 in all. Stop early to keep the copies.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to five stocks. He has no EX mode.',
        cost: true,
        rows: [
          {
            name: 'FIVE TIMES FASTER',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'For 5 s he walks and runs 50% faster, his visor and trim glow, and he trails red. Attacks, dashes, specials and supers leave a copy where they start, except CATCH UP, FIVE!, FIVEFOLD REBIRTH and failed supers (NO SUPER). During those 5 s, CATCH UP takes as long to recover as FIVE!',
            cost: 1,
          },
          {
            name: 'FIVEFOLD REBIRTH',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'Absorbs all waiting copies. After the casting flash, five pulses restore 6 HP each, plus 1 per copy per pulse (30–50 HP total), ending 0.9 s after the input. After 0.3 s of invincibility, a hit stops the remaining pulses.',
            cost: 1,
          },
          {
            name: 'PIN 5',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'Always sets five grenades. Each waiting copy becomes a grenade and the rest appear around him. After a short fuse, each wide blast deals 120; at most two blasts from one cast hit the same opponent, for 240 at most. Hold away from him to guard.',
            cost: 2,
          },
          {
            name: 'SB',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Throws five waves of 15 grenades, 75 in all. Use it at mid-range or farther so the first wave lands on the opponent.',
            cost: 1,
          },
          {
            name: 'FIVE-POINT COMET',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: a dash that grabs and cannot be guarded. On a catch any copies are spent and four new ones appear at the points of a star around the opponent; they and he cross through in turn, then a last crescent knocks down, about 200 in all. The final shockwave reaches half a screen to either side of 5-TIMES, hitting each other enemy five times for 48 damage per hit (240 total).',
            cost: 3,
          },
        ],
      },
    ],
  },
  zenka: {
    art: FACES.zenka,
    nameplate: 'zenka/333.png',
    role: 'Silver-haired woman in a red coat',
    tag: "Fights with a knife and calls in robots — a blue drill robot, a red robot and her own purple armour; her En300 grab strips the opponent's clothes for 260 life.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Knife slash',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "<kbd>G</kbd> a dashing knife slash, <kbd>H</kbd> a stepping one; after a hit, <kbd>G</kbd> brings the blue robot's sword thrust and <kbd>H</kbd> the red robot's drill flurry, then <kbd>G</kbd> the blue robot's overhead swing or <kbd>H</kbd> the red robot's sword swing.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "The blue robot's low thrust with <kbd>G</kbd>, the red robot's drill that rolls along the floor with <kbd>H</kbd>.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "A robot's swing.",
            cost: 0,
          },
          {
            name: 'Double jump / air dash',
            input: '<kbd>W</kbd>, <span class="motion">→→</span> in air',
            desc: 'She double jumps and air dashes.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "The red robot's rising slash, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'The blue robot\'s sword skewering the opponent, which <span class="motion">↓↘→</span><kbd>H</kbd> follows with the red robot\'s leaping spin.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Dragon P',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "The red robot's rising slash, also in the air.",
            cost: 0,
          },
          {
            name: 'FIRE BALL',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "Her purple armour's slash across the screen; cancels into Ranbu or DAISHARIN for two stocks.",
            cost: 0,
          },
          {
            name: 'the new move',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: "A charge into a giant sword's thrust.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Ranbu',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A grab into blows from both robots and her own last slash.',
            cost: 1,
          },
          {
            name: 'DAISHARIN',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A giant sword hurled to spin out and back.',
            cost: 1,
          },
          {
            name: 'En300',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: "For three stocks: warnings, then a leap that drops with a giant sword, whose grab strips the opponent's clothes for 260 life before flinging them.",
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  zmega: {
    art: FACES.zmega,
    nameplate: 'zmega/322.png',
    role: 'Moustached brawler in a black vest',
    tag: 'Turns into Shin Z at a keypress, trading life for power; he double jumps and air dashes, and has no Hit Up or Counter Attack.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Palm / spin kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A lunging palm strike that hits twice and a stepping spin kick, standing or crouching.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'A punch and a kick.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs on while → is held, ↑ leaping into a high jump; Shift with ← hops back. He double jumps and air dashes. No Hit Up or Counter Attack.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab into a beating and a blow that knocks the opponent away.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'SAMA',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: 'A rising somersault kick, also in the air.',
            cost: 0,
          },
          {
            name: 'Fire BALL',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A fireball that bounces twice and rolls along the floor.',
            cost: 0,
          },
          {
            name: 'GIGA',
            input:
              '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>G</kbd>',
            desc: "A dash behind a glowing palm that carries the opponent into the screen's edge.",
            cost: 0,
          },
          {
            name: 'REFLACT',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: "A round shield's shove, which doesn't reflect shots here.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'GAISA',
            input: '<span class="motion">→←↓→</span><kbd>G</kbd>',
            desc: 'A charge through three levels, whose wave <kbd>G</kbd> fires at the level reached before he collapses.',
            cost: 1,
          },
          {
            name: 'SGIGA',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: 'A bigger GIGA.',
            cost: 1,
          },
          {
            name: 'AKUMA SP',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: a dash that grabs into a storm of flashes for 250. Shin Z plays it even short of stock.',
            cost: 3,
          },
          {
            name: 'TYPE CHANGE',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Turns him into Shin Z, trading life for power: he loses a point of life every 0.1 seconds while his power rises 15, and his moves take their Shin forms. Again turns him back, which holds his power at zero until he next turns.',
            cost: 0,
          },
        ],
      },
    ],
  },
  alpha: {
    art: FACES.alpha,
    nameplate: 'alpha/576.png',
    role: 'Boy in a chained white suit',
    tag: "Fights through four armours — a white tiger's, a green knight's, a red one with a snake and a winged blue one; a hit with NC cancels into SNAKE FIRE, Rambu or SCC for two stocks.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Chained punch / kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "A chained punch and a kick; after a hit, <kbd>G</kbd> brings the tiger's punches and <kbd>H</kbd> the red armour's kick, then <kbd>G</kbd> the blue armour's wing slash or <kbd>H</kbd> the knight's shield.",
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: "Down with <kbd>G</kbd> the tiger's swipe, with <kbd>H</kbd> the knight's shield; <span class=\"motion\">↘</span><kbd>G</kbd> the knight's rising blow.",
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'The blue armour\'s slash with <kbd>G</kbd>, the red armour\'s kick with <kbd>H</kbd>, its diving kick with <span class="motion">↘</span><kbd>H</kbd>.',
            cost: 0,
          },
          {
            name: 'Double jump / air dash',
            input: '<kbd>W</kbd>, <span class="motion">→→</span> in air',
            desc: 'He double jumps and air dashes.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: "The red armour's snake, which ↑ chases into the air after a hit.",
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: "The blue armour's grab into a beam.",
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'CC',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: "The knight's lunge that grabs into a throw.",
            cost: 0,
          },
          {
            name: 'Munt',
            input: '<span class="motion">→←↓→</span><kbd>G</kbd>',
            desc: 'A rock pillar thrust up from the floor well ahead.',
            cost: 0,
          },
          {
            name: 'NC',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'The tiger\'s chain strikes, which <span class="motion">↓←</span><kbd>G</kbd> follows twice more; a hit with NC cancels into SNAKE FIRE, Rambu or SCC for two stocks.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SNAKE FIRE',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "A giant snake's strike.",
            cost: 1,
          },
          {
            name: 'RYUON HASANKEN',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "For three stocks: the blue armour's flight behind a fire dragon.",
            cost: 3,
          },
          {
            name: 'Rambu',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: "The tiger's leap into a long flurry.",
            cost: 1,
          },
          {
            name: 'NEW EN3',
            input: '<span class="motion">↓↓↓</span><kbd>G</kbd>',
            desc: 'For three stocks: pillars of fire.',
            cost: 3,
          },
          {
            name: 'SCC',
            input: '<span class="motion">→↓←→↓←</span><kbd>H</kbd>',
            desc: "The knight's grab into a launch and a slam.",
            cost: 1,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  shinz: {
    art: FACES.shinz,
    nameplate: 'shinz/323.png',
    role: 'Moustached brawler in a black vest',
    tag: 'Z-MEGA as Shin Z for good; a hit from his basics is followed by H, a special or a super, and on a hit a super cancels SAMA, Fire BALL, REFLACT or GAISA. He double jumps and air dashes.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Palm / spin kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A lunging palm strike that hits twice and a stepping spin kick, standing or crouching; on a hit, <kbd>H</kbd>, a special or a super follows them.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'A punch and a kick.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs on while → is held, ↑ leaping into a high jump; Shift with ← hops back. He double jumps and air dashes. No Hit Up or Counter Attack.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab into a beating and a blow that knocks the opponent away.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'SAMA',
            input: '<span class="motion">→↓↘</span><kbd>H</kbd>',
            desc: 'A rising somersault kick, also in the air, where <span class="motion">→↓↘</span><kbd>H</kbd> kicks again; on a hit a super cancels it.',
            cost: 0,
          },
          {
            name: 'Fire BALL',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A fast straight fireball; on a hit a super cancels it.',
            cost: 0,
          },
          {
            name: 'GIGA',
            input:
              '<kbd>F</kbd> or <span class="motion">→↓←</span><kbd>G</kbd>',
            desc: "A dash behind a glowing palm that carries the opponent into the screen's edge.",
            cost: 0,
          },
          {
            name: 'REFLACT',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: "A round shield's shove that hurls the shield back at a shot it meets; on a hit a super cancels it.",
            cost: 0,
          },
          {
            name: 'GAISA',
            input:
              '<kbd>E</kbd> or <span class="motion">→←↓→</span><kbd>G</kbd>',
            desc: 'A blue wave; on a hit a super cancels it.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'KAISA SUPER',
            input: '<span class="motion">→←↓→</span><kbd>H</kbd>',
            desc: 'A giant ghostly head of his that charges across the screen.',
            cost: 1,
          },
          {
            name: 'SGIGA',
            input: '<span class="motion">↓→↓←</span><kbd>G</kbd>',
            desc: 'A bigger GIGA.',
            cost: 1,
          },
          {
            name: 'AKUMA SP',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: a dash that grabs into a storm of flashes for 250.',
            cost: 3,
          },
        ],
      },
    ],
  },
  zaku: {
    art: FACES.zaku,
    nameplate: 'zaku/139.png',
    role: 'Squat green trooper with 200 life',
    tag: 'A trooper with only 200 life who swings a purple axe and lobs grenades; he has no double jump, air dash, Hit Up or chuck.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Axe swing',
            input: '<kbd>G</kbd>',
            desc: 'Swings his purple axe, standing or crouching; on a hit, cancels into DASH P or a super.',
            cost: 0,
          },
          {
            name: 'Grenade',
            input: '<kbd>H</kbd>',
            desc: 'Lobbed to bounce lower each time and burst where it lands.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Swings the axe with <kbd>G</kbd>, fires his gun with <kbd>H</kbd>.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs on while → is held, ↑ leaping into a high jump; Shift with ← hops back. No double jump, air dash, Hit Up or chuck.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DASH P',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A dashing axe swing; on a hit, cancels into a super.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Super P',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Four dashing swings and a stronger fifth.',
            cost: 1,
          },
          {
            name: 'Super K',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Five grenades.',
            cost: 1,
          },
        ],
      },
    ],
  },
  pachelo: {
    art: FACES.pachelo,
    nameplate: 'pachelo/149.png',
    role: 'Yellow Pac-Man robot with 200 life',
    tag: 'A Pac-Man robot with only 200 life who rolls along instead of running; his Roll charge bounces him off on a hit or guard, and on a hit G or H cancels into a special or the super.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Spiked fist / kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Punches with a spiked fist, standing or crouching, or kicks; on a hit, either cancels into a special or the super.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Either stomps.',
            cost: 0,
          },
          {
            name: 'Shift roll',
            input: '<kbd>⇧</kbd>',
            desc: 'Rolls on while → is held, ↑ leaping into a high jump; Shift with ← hops back. No double jump, air dash, Hit Up or chuck.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Roll',
            input:
              '<span class="motion">←</span> held for 0.6s then <span class="motion">→</span><kbd>G</kbd>',
            desc: 'A rolling charge, also in the air, that bounces him off on a hit or guard.',
            cost: 0,
          },
          {
            name: 'Electric',
            input: '<kbd>G</kbd> five times within a second',
            desc: 'A crackling orb that sparks on while <kbd>G</kbd> comes again within 0.2 seconds.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Super roll',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A roll steered by the direction held as it starts (on the ground, not down).',
            cost: 1,
          },
        ],
      },
    ],
  },
  golf: {
    art: FACES.golf,
    nameplate: 'golf/155.png',
    role: 'Squat blue trooper with 300 life',
    tag: 'A trooper with 300 life who slashes with a glowing sword and lashes a whip; on a hit G cancels into H, a special or the super; no double jump, air dash, Hit Up or chuck.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Sword slash',
            input: '<kbd>G</kbd>',
            desc: 'Slashes twice with his glowing sword, standing or crouching; on a hit, cancels into <kbd>H</kbd>, a special or the super.',
            cost: 0,
          },
          {
            name: 'Whip',
            input: '<kbd>H</kbd>',
            desc: 'Lashes out his whip; on a hit, cancels into a special or the super.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Slashes with <kbd>G</kbd>, fires his finger guns with <kbd>H</kbd>; on a hit, <kbd>G</kbd> in the air cancels into <kbd>H</kbd>.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs on while → is held, ↑ leaping into a high jump; Shift with ← hops back. No double jump, air dash, Hit Up or chuck.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Sp P',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'Four dashing slashes; on a hit, cancels into the super.',
            cost: 0,
          },
          {
            name: 'Sp K',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A low lash and a high one; on a hit, cancels into the super.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Super P',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Six lashes and a long thrust.',
            cost: 1,
          },
        ],
      },
    ],
  },
  asura: {
    art: FACES.asura,
    nameplate: 'asura/137.png',
    role: 'Hooded brawler with only 300 life',
    tag: 'A hooded brawler with only 300 life whose punches and kicks come three at a time; his Tatumaki rises and drifts forward. No double jump, air dash, Hit Up or chuck.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Triple jab / triple kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Jabs three times with <kbd>G</kbd>, kicks three times with <kbd>H</kbd>; on a hit, <kbd>G</kbd> cancels into <kbd>H</kbd>, the special or the super, and <kbd>H</kbd> into the special or the super.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A hopping uppercut and a hopping kick that lunges forward; on a hit, both cancel into the special or the super, into their air forms.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'A punch and a kick; on a hit, both cancel into the special or the super, into their air forms.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs on while → is held, ↑ leaping into a high jump; Shift with ← hops back. No double jump, air dash, Hit Up or chuck.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Tatumaki',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A spinning kick that rises and drifts forward, also in the air; on a hit, cancels into the super.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Shinku TATU',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A rising whirlwind of kicks that carries the opponent round him, also in the air.',
            cost: 1,
          },
        ],
      },
    ],
  },
  ttro: {
    art: FACES.ttro,
    nameplate: 'ttro/170.png',
    role: 'Huge grey Totoro with 820 life',
    tag: 'A huge Totoro with 820 life whose steps shake the screen; under his umbrella he double jumps and air dashes, and has no Hit Up or Counter Attack.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Arm swipe / claw',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A long swipe of his arm and a sweeping claw, standing or crouching; on a hit, both cancel into a special (CC only from afar) or SUPER FIRE.',
            cost: 0,
          },
          {
            name: 'Belly bounce',
            input: '<span class="motion">↓</span><kbd>G</kbd>',
            desc: 'Down with <kbd>G</kbd>: a belly bounce that hops forward.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: "Swipes at his chest's height with <kbd>G</kbd>, a diving bite with <kbd>H</kbd>; on a hit, both cancel into a double jump or air dash.",
            cost: 0,
          },
          {
            name: 'Hop',
            input: '<kbd>⇧</kbd>',
            desc: 'Shift hops forward, and Shift with ← hops back; he double jumps and air dashes under his umbrella. No Hit Up or Counter Attack.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab into a throw.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'DASH P',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A dashing swipe; on a hit, cancels into DASH K.',
            cost: 0,
          },
          {
            name: 'Fire',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A blazing ball that the girl in his mouth fires, striking well ahead of him.',
            cost: 0,
          },
          {
            name: 'DASH K',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A dashing claw.',
            cost: 0,
          },
          {
            name: 'CC',
            input: '<span class="motion">←↓→</span><kbd>H</kbd>',
            desc: 'Close in, a grab into a leap and a slam.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SCC',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'Close in, a grab into two leaps and slams and a higher one for 200.',
            cost: 1,
          },
          {
            name: 'SUPER FIRE',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Five blazing balls.',
            cost: 1,
          },
          {
            name: 'EN300',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: a phone call that sends a yellow car charging across the court.',
            cost: 3,
          },
        ],
      },
    ],
  },
  astroman: {
    art: FACES.astroman,
    nameplate: '',
    role: 'Hulking boy robot with 780 life',
    tag: 'A muscle-bound boy robot with 780 life whose steps shake the screen; his Shift is a rocket dash that hovers on, and he has no Hit Up or Counter Attack.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Jab / stepping kicks',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A jab and two stepping kicks; on a hit, both cancel into a special (C Chuck aside) or a super (S CC aside).',
            cost: 0,
          },
          {
            name: 'Rushing punch / leaping kick',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Down with <kbd>G</kbd> a rushing punch, down with <kbd>H</kbd> a leaping kick.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Both strike ahead, in other forms after a double jump, an air dash or a dash; on a hit, both cancel into a double jump, an air dash or Jump att.',
            cost: 0,
          },
          {
            name: 'Rocket dash',
            input: '<kbd>⇧</kbd>',
            desc: 'A rocket dash that hovers on while → is held; Shift with ← dashes back. He double jumps and air dashes. No Hit Up or Counter Attack.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab into a rocket leap and a slam.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Jump att',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A rocket leap that lands in a blast, also in the air.',
            cost: 0,
          },
          {
            name: 'Punch',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A rocket fist.',
            cost: 0,
          },
          {
            name: 'ASS GUN',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'Five bullets from a gun in his backside.',
            cost: 0,
          },
          {
            name: 'C Chuck',
            input: '<span class="motion">→↓←</span><kbd>G</kbd>',
            desc: 'Close in, a grab into kisses that heal him 60.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'S CC',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'For three stocks: close in, a grab into knees, blasts and kisses that heal him 50, for 300.',
            cost: 3,
          },
          {
            name: 'SUPER P',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A huge black rocket fist.',
            cost: 1,
          },
          {
            name: 'ASS GUN SUPER',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A beam from his backside that strikes twenty times from a little ahead of him.',
            cost: 1,
          },
        ],
      },
    ],
  },
  yinan: {
    art: FACES.yinan,
    nameplate: 'yinan/349.png',
    role: 'Wolf girl with 450 life',
    tag: 'A wolf girl who borrows armour, mecha and costumes and switches between a Normal and an EX type for half a stock; under 150 life her Eat leaps to catch a jumping opponent and heal her.',
    ex: true,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch / kick chain',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A punch and a kick, each chaining on a hit into a second and third with <kbd>G</kbd> or <kbd>H</kbd>; on a hit, her normals cancel into a special or super.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Either strikes low.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Both strike, in other forms after a double jump or an air dash.',
            cost: 0,
          },
          {
            name: 'Double jump / air dash',
            input: '<kbd>W</kbd>, <span class="motion">→→</span> in air',
            desc: 'She double jumps and air dashes.',
            cost: 0,
          },
          {
            name: 'Run',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Runs while → is held, jumping out on ↑ or into Savage on → with <kbd>H</kbd>; Shift with ← dashes back.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A launcher that ↑ follows with a jump.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: '—',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Driver',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A strike that ← or → with <kbd>G</kbd> or <kbd>H</kbd> follows into four armoured attacks (EX: a rushing punch); on a hit, cancels into its supers' SC forms for two stocks.",
            cost: 0,
          },
          {
            name: 'Assault',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A long rush (EX: rapid fists that more <kbd>G</kbd> extends).',
            cost: 0,
          },
          {
            name: 'DogeAttack',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A dodge back that <kbd>G</kbd>, <kbd>H</kbd>, <kbd>J</kbd> or <kbd>K</kbd> (a rising Dragon) follows, also a dive in the air (EX: a counter stance in a Bonta-kun suit or, in the air, a P90 burst).',
            cost: 0,
          },
          {
            name: 'ECS',
            input:
              '<span class="motion">↓↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'An unseen dash through (EX: a flashbang).',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'SS',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: "A sniper's aim that <kbd>G</kbd> fires up to four times and <kbd>H</kbd> lowers (EX: a claymore trap).",
            cost: 1,
          },
          {
            name: 'EN Driver',
            input: '<span class="motion">↓→↓←</span><kbd>H</kbd>',
            desc: "A shield that strikes up close and counters projectiles (EX: a batter's swing).",
            cost: 1,
          },
          {
            name: 'Eat',
            input: '<span class="motion">←→←→</span><kbd>G</kbd>',
            desc: 'Under 150 life only: leaps to catch a jumping opponent and heal her.',
            cost: 1,
          },
          {
            name: 'EN Chuck',
            input: '<span class="motion">→↓←→↓←</span><kbd>G</kbd>',
            desc: 'A Venom doll that grabs (EX: Lin charges in).',
            cost: 1,
          },
          {
            name: 'R300',
            input: '<span class="motion">→←↓→</span><kbd>H</kbd>',
            desc: 'Under 150 life only, for three stocks: a shell that calls in her friends.',
            cost: 3,
          },
          {
            name: 'EN3',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'For three stocks: the Arbalest against a Venom (EX: MUSIKI).',
            cost: 3,
          },
          {
            name: 'EX Mode',
            input: '<kbd>E</kbd> or <span class="motion">↓↓</span><kbd>K</kbd>',
            desc: 'Switches her type for half a stock, changing every special and super.',
            cost: 0.5,
          },
        ],
      },
    ],
  },
  aya: {
    art: FACES.aya,
    nameplate: 'aya/349.png',
    role: 'Bunny-eared girl with 500 life',
    tag: "A bunny-eared girl with 500 life who dresses as other fighters for her moves; her SHO raises purple pillars and, on a hit, cancels into Slash's and Rocket's SC forms for two stocks.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch / kick chain',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A punch and a kick, each chaining on a hit into a second and third with <kbd>G</kbd> or <kbd>H</kbd>; on a hit, her normals cancel into a special or super.',
            cost: 0,
          },
          {
            name: 'Crouch',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'Either strikes low.',
            cost: 0,
          },
          {
            name: 'Air attack',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd> in air',
            desc: 'Both strike, in other forms after a double jump or an air dash.',
            cost: 0,
          },
          {
            name: 'Double jump / air dash',
            input: '<kbd>W</kbd>, <span class="motion">→→</span> in air',
            desc: 'She double jumps and air dashes.',
            cost: 0,
          },
          {
            name: 'Dash',
            input: '<kbd>⇧</kbd>',
            desc: 'Shift dashes forward, and Shift with ← hops back.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd>',
            desc: 'A launcher that ↑ follows with a jump.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab into a lightning shock.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'FB',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: "A black mage's fireball; in the air, Air Crush, a dive.",
            cost: 0,
          },
          {
            name: 'DH',
            input: '<span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A caped rush; in the air, Air Kick, a diving kick.',
            cost: 0,
          },
          {
            name: 'SHO',
            input:
              '<kbd>F</kbd> or <span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A sword stroke that raises purple pillars; on a hit, cancels into Slash's and Rocket's SC forms for two stocks.",
            cost: 0,
          },
          {
            name: 'TE P / TE K',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A long unseen dash that stops beside the opponent, into a leaping slash (<kbd>E</kbd> or <span class="motion">↓←</span><kbd>H</kbd>: TE K).',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Slash',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A crescent hurled from a shield.',
            cost: 1,
          },
          {
            name: 'Rocket',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'A diving kick that pins the opponent and pummels them from every side, also in the air.',
            cost: 1,
          },
          {
            name: 'EN3',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'For three stocks: a sword sweep into a holy blast.',
            cost: 3,
          },
        ],
      },
    ],
  },
  shuwa: {
    art: FACES.shuwa,
    nameplate: 'shuwa/464.png',
    role: 'New fighter with 480 life',
    tag: 'Walk in behind ULTRA SLASH and catch a guarding opponent with ULTRA CATCH. Use Chuck to win back time on the chest lamp, or spend the red minute firing stronger beams. SHUWA teams up with TOPPA in Story and B.R.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Walk / Crouch',
            input:
              '<kbd>A</kbd><kbd>D</kbd><span class="sep">/</span><kbd>S</kbd>',
            desc: 'Solo play lets the arrow keys move too; in a two-player VS they are player 2’s directions. Hold <kbd>S</kbd> or ↓ to crouch.',
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'Jumping attacks break a crouching guard.',
            cost: 0,
          },
          {
            name: 'Jump / Double Jump',
            input: '<kbd>W</kbd><span class="sep">,</span><kbd>W</kbd> in air',
            desc: 'In the air, release every direction then press jump again; steer with left or right.',
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Double-tap a direction, letting go in between. Hold away with <kbd>⇧</kbd> to backdash.',
            cost: 0,
          },
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'LANTERN JAB, ULTRA CHOP, then FLYING RAM, which flies at them and knocks them down. Tap again when a standing punch hits or is blocked, up to three.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'BOOT, KNEE LIFT, then DROP KICK, which flies at them and knocks them away. Tap again when a standing kick hits or is blocked, up to three.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            input:
              '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit',
            desc: 'Upward kick. Press Jump near the end of the impact pause to chase into the air.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Three-minute clock',
            input: '3 lamps',
            desc: 'Only time drains the three lamps under his name. The first special or super starts the clock. A lamp goes out every 4 seconds. In the last 4 seconds the lamp flashes red and his beams hit harder. When all three go dark, skills still work at about 80% damage. Basic attacks, Hit Up and Chuck keep their strength. At 30% life or less the lamp stays red.',
            cost: 0,
          },
          {
            name: 'ULTRA SLASH',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A slow saw ring at chest height. It grinds five small hits into whatever it meets, each one to be guarded, and fades after about two thirds of the screen. Walk in behind it or fire SPECIUM through it; jump over it to dodge. One ring out at a time.',
            cost: 0,
          },
          {
            name: 'SPECIUM',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A crossed-arm energy shot. It hits about 30% harder in the red minute.',
            cost: 0,
          },
          {
            name: 'FLASH BEAM',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'A three-hit beam from the ground. Slower than SPECIUM, it reaches across the arena and costs no stock. It deals 60 damage, 78 in red or 48 in the dark.',
            cost: 0,
          },
          {
            name: 'RECHARGE',
            input: '<span class="motion">↓↓</span><kbd>G</kbd> or <kbd>E</kbd>',
            desc: 'Relights the lamp: full, the clock still. Used before the end it resets the clock, giving up the red minute. He is open while he does.',
            cost: 0,
          },
          {
            name: 'SHUWATCH',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising punch that carries him up and forward, also in the air.',
            cost: 0,
          },
          {
            name: 'ULTRA CATCH',
            input: '<span class="motion">↓→</span><kbd>H</kbd> or <kbd>F</kbd>',
            desc: 'Step in, lift a grounded opponent overhead through guard and slam them down for 40 damage (32 with a dark lamp). Reaches farther than Chuck. Jump to escape or punish a miss.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'Grab and throw even through guard. Landing it gives the clock a minute back.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to three stocks. Without enough stock, a super only gains a little power.',
        cost: true,
        rows: [
          {
            name: 'SPECIUM RAY',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A beam across the arena, also in the air. In the red minute, or at 30% life or less, it takes its stronger form.',
            cost: 1,
          },
          {
            name: 'GIANT STEP',
            input: '<span class="motion">→↓←→</span><kbd>G</kbd>',
            desc: 'He leaps off the screen and a giant foot stamps the spot ahead, slamming the opponent down.',
            cost: 1,
          },
          {
            name: 'THREE MINUTES',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'He grows into a giant for one lamp clock: he walks, chops with G and stomps with H, but cannot jump, guard or use skills. Hits do not stagger him; a super sends him back to his own size. Needs all three stocks.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  toppa: {
    art: FACES.toppa,
    nameplate: 'toppa/375.png',
    role: 'New fighter with 440 life',
    tag: 'Use the wrench to start a chain, drill holes for MOLE RUN, or plant an opponent with SCREW-IN. Listen for TOPPA’s shout on the final breakthrough.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Walk / Crouch',
            input:
              '<kbd>A</kbd><kbd>D</kbd><span class="sep">/</span><kbd>S</kbd>',
            desc: 'Solo play lets the arrow keys move too; in a two-player VS they are player 2’s directions. Hold <kbd>S</kbd> or ↓ to crouch.',
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'Jumping attacks break a crouching guard.',
            cost: 0,
          },
          {
            name: 'Jump / Double Jump',
            input: '<kbd>W</kbd><span class="sep">,</span><kbd>W</kbd> in air',
            desc: 'In the air, release every direction then press jump again; steer with left or right.',
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Double-tap a direction, letting go in between. Hold away with <kbd>⇧</kbd> to backdash.',
            cost: 0,
          },
          {
            name: 'Punch chain',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'WRENCH TAP, WRENCH BACKHAND, then HAND DRILL JAB, three quick drill hits that end the chain. Tap again once WRENCH TAP hits or is blocked, then again as WRENCH BACKHAND strikes, hit or miss; <kbd>H</kbd> takes the kick chain’s next step instead.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'SHIN KICK, TOE STOMP, then TOP SPIN, a two-hit spin that knocks them down. Tap again once SHIN KICK hits or is blocked, then again as TOE STOMP strikes, hit or miss.',
            cost: 0,
          },
          {
            name: 'Crouch punch / kick',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'ANKLE DRILL, a heavy low hit. SLIDE TACKLE carries her forward along the ground and knocks them down.',
            cost: 0,
          },
          {
            name: 'Air punch / kick',
            input: 'in air <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'WRENCH OVERHEAD swings down in front of her. BOOT BOUNCE stomps from above and, on a hit, bounces her up so she can attack again before landing. An air dash or a double jump changes both.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            input:
              '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit',
            desc: 'HARD HAT, a head-first rising butt that launches. Press Jump near the end of the impact pause to chase into the air.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'SCREW-IN: a grab, even through guard, that winds the opponent up and plants them in the floor.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'BORE',
            input: '<span class="motion">↓↓</span><kbd>G</kbd>',
            desc: 'She digs a hole in the floor where she stands, about half a second, and can be hit while she digs. It stays until FIRE IN THE HOLE, a successful HEAVEN PIERCER or the end of the round.',
            cost: 0,
          },
          {
            name: 'MOLE RUN',
            input:
              '<kbd>F</kbd> or <span class="motion">↓↓</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'She dives and comes up at the hole nearest the opponent, a blow where she lands; tap <kbd>H</kbd> again after each hit to come up at her other hole, then the first again for the last pop, which launches. Dust marks the exit 0.25 seconds ahead. With one hole the second press only taps the floor; with none, the first does.',
            cost: 0,
          },
          {
            name: 'DRILL TOSS',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'Throw a spinning drill nearly the full width of the screen. It hits once for 18 damage or 3 on guard. A bit already stuck in the opponent stays ready for BLAST.',
            cost: 0,
          },
          {
            name: 'DRILL · PACK · BLAST',
            input:
              '<span class="motion">↓→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'DRILL sticks a spinning bit in the opponent, PACK hammers it deeper and BLAST sets it off from anywhere: 18, or 32 and a launch when packed. Tap again after each hit. With her bit in, ↓→ <kbd>G</kbd> is BLAST at once. A blocked DRILL sticks nothing.',
            cost: 0,
          },
          {
            name: 'DIG · DIG · TOPPA!',
            input:
              '<span class="motion">↓←</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'A low drill jab, a hard hat headbutt, then TOPPA!, which bores the floor out from under the opponent and plants them over a new hole. Both DIGs carry her forward (TOPPA! does not) and each step may be blocked; a blocked TOPPA! plants nothing and leaves her drill stuck in the floor, open to a hit.',
            cost: 0,
          },
          {
            name: 'Holes',
            input: 'BORE, TOPPA!',
            desc: 'BORE and a TOPPA! hit leave holes in the floor. She keeps two at most (a third closes the oldest) and they stay until FIRE IN THE HOLE, a successful HEAVEN PIERCER or the end of the round; nothing the opponent does closes them. MOLE RUN comes up through them.',
            cost: 0,
          },
          {
            name: 'Stuck bit',
            input: 'DRILL',
            desc: 'A bit that DRILL sticks in the opponent rides them wherever they go for 3 seconds, then falls out harmless unless BLAST sets it off first. One bit at a time.',
            cost: 0,
          },
          {
            name: 'Planted',
            input: 'SCREW-IN, TOPPA!',
            desc: 'A planted opponent is sunk to the waist for 1 second: no input, no guard, and nobody can push them along the floor. The first hit on them lands free and frees them. Not twice within 3 seconds, and not in the air.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to three stocks. She has no EX mode.',
        cost: true,
        rows: [
          {
            name: 'GIGA DRILL',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Spends every stock she holds, one at least. She raises a drill and charges with it spinning out in front, hitting every few ticks before a last launching blow. The drill grows with the stocks: her own height with one, twice that with two, which carries the opponent to the wall, and with three the GIGA DRILL BREAK, as tall as the screen.',
            cost: 1,
          },
          {
            name: 'FIRE IN THE HOLE',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'She drops dynamite down her nearest hole and is free again 0.7 seconds after the press, before it goes off. A second after the press a column of fire comes out of every hole she has open, for 90 and a launch, and the holes close. The fuse burns whatever she does. With no hole she lobs the stick ahead instead.',
            cost: 1,
          },
          {
            name: 'SPIRAL ON',
            input:
              '<kbd>E</kbd> or <span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Red goggles and a green aura for 8 seconds: BLAST launches unpacked, TOPPA! plants for 1.6 seconds, MOLE RUN comes up five times and BORE takes half the time. At 30% life or less it is free and lasts until the round ends.',
            cost: 1,
          },
          {
            name: 'HEAVEN PIERCER',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'A grab through guard for 180 damage up close. With holes, she dives to the one nearest her opponent. Jump or step clear when the dust rises! A catch spends all holes for 200 damage with one or 230 with two. A miss leaves her stuck for 0.8 seconds.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
    ],
  },
  delta: {
    art: FACES.delta,
    nameplate: 'delta/464.png',
    role: 'New fighter with 550 life',
    tag: 'A lance fighter with 550 life and five stocks. His armour shows only while he attacks or guards. He walks in behind LANCE WALL, remembers the moves that open on him and catches them, and cracks into BLASTER when his life falls to 30%.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Walk / Crouch',
            input:
              '<kbd>A</kbd><kbd>D</kbd><span class="sep">/</span><kbd>S</kbd>',
            desc: 'Solo play lets the arrow keys move too; in a two-player VS they are player 2’s directions. Hold <kbd>S</kbd> or ↓ to crouch.',
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'Jumping attacks break a crouching guard. His armour comes on as he guards. His basic attacks do not chip a guard. Blocked lance skills, VOLTEKKA, FLASHBACK, PAYBACK and BLASTER VOLTEKKA deal 40% chip. ECHO follows the move it repeats.',
            cost: 0,
          },
          {
            name: 'Jump / Double Jump',
            input: '<kbd>W</kbd><span class="sep">,</span> <kbd>W</kbd> in air',
            desc: 'In the air, release every direction then press jump again; steer with left or right.',
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Double-tap a direction, letting go in between. Hold away with <kbd>⇧</kbd> to backdash. In the air it is an air dash.',
            cost: 0,
          },
          {
            name: 'Punch chain',
            damage: '22 + 22 + 36 = 80',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'THRUST with the whole lance, OTHER TIP, then OVERHEAD SLAM, which ends the chain and knocks down, and a crouching guard does not stop it. Tap again once THRUST hits or is blocked, then again as OTHER TIP strikes; <kbd>H</kbd> takes the kick chain’s next step instead. Both opening thrusts are invincible for their first 0.1 seconds.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            damage: '10 + 10 + 16 = 36',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'LOW CUT, HIGH CUT with the lance split in two, then SMALL JOIN, which ends the chain. The cuts are quick but short. Tap again once LOW CUT hits or is blocked, then again as HIGH CUT lands.',
            cost: 0,
          },
          {
            name: 'Crouch punch / kick',
            damage: '20 / 24',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'BUTT-END JAB, a heavy low hit. LOW SWEEP knocks them down.',
            cost: 0,
          },
          {
            name: 'Air punch / kick',
            damage: '16 / 14',
            input: 'in air <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'DOWNWARD THRUST stabs the lance down. SCISSOR shows both halves, but only the front blade hits. An air dash or a double jump changes both.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            damage: '15',
            input:
              '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit',
            desc: 'VAULT, a leap off the planted lance that launches. Press Jump near the end of the impact pause to chase into the air.',
            cost: 0,
          },
          {
            name: 'Chuck',
            damage: '36',
            input: '<kbd>J</kbd> close',
            desc: 'PRY: a grab, even through guard, that levers the opponent over his head so they land behind him.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'LUNGE · SPLIT · JOIN',
            damage: '26 + 24 + 42 = 92',
            input:
              '<span class="motion">↓→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'A thrust as he steps in, a cross cut with the lance in two halves, then the halves joined into one thrust that knocks down. Tap again after each hit or block; a miss ends the chain. A blocked JOIN sticks the lance and leaves him open for 0.6 seconds. A guard takes chip from all three.',
            cost: 0,
          },
          {
            name: 'REAP',
            damage: '40',
            input: '<span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'Press H while holding back to slide forward and sweep the legs with the split lance. A standing guard gets knocked down. Block low to take chip damage and create space. The pushback puts you out of jab range.',
            cost: 0,
          },
          {
            name: 'ROUND',
            damage: '42',
            input: '<span class="motion">↓↓</span><kbd>G</kbd>',
            desc: 'Tap down twice and press G while holding the second down to spin immediately. The lance knocks down enemies on both sides. A block leaves you open for 0.5 seconds.',
            cost: 0,
          },
          {
            name: 'PASS · BACK · ROUND',
            damage: '24 + 28 + 42 = 94',
            input:
              '<span class="motion">↓←</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'A low thrust as he steps in, then BACK carries him through the opponent and stabs backward: the guard held before no longer stops it. ROUND spins and strikes both sides and knocks down. Tap again after each hit or block; a miss ends the chain. A blocked ROUND leaves him open for 0.5 seconds.',
            cost: 0,
          },
          {
            name: 'CRASH INTRUDE',
            damage: '40 + 40 + 60 = 140',
            input:
              '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'He leaps off the screen. A green lane line shows 0.5 seconds before each pass: across the screen at standing height (a duck misses it), along the floor (a jump misses it), then a dive onto the spot where the opponent stood, which knocks down. Press H for each next pass. He cannot be hit off screen and lands open for 0.33 seconds.',
            cost: 0,
          },
          {
            name: 'FLASHBACK',
            damage: '1–3 × 50 = 50–150',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'Requires a learned shard and costs no stock. After a 0.4-second wind-up, Delta dashes through the opponent once per learned shard, up to three times. Each cut deals 50 damage or 20 on guard. The shards burn when the move ends.',
            cost: 0,
          },
          {
            name: 'CROSS GUARD',
            damage: '45',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'Delta crosses his blades for 0.24 seconds. A melee strike triggers an immediate counter for 45 damage and knockdown. No stock or shards needed. Throws and shots get through. A miss leaves him open for 0.28 seconds.',
            cost: 0,
          },
          {
            name: 'LANCE WALL',
            damage: '0',
            input: 'hold <kbd>E</kbd>',
            desc: 'The lance spins in front of him, up after 0.1 seconds. He walks forward behind it at half speed, but cannot jump, attack or walk back until it is down. It guards any blockable strike or shot from the front, high or low, and he takes no reaction. A throw gets through, and so does anything from behind, which ends the guard. Not through FULL RECALL or in BLASTER.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to five stocks. He has no EX mode.',
        cost: true,
        rows: [
          {
            name: 'SKY BREAK',
            damage: '8 × 20 = 160',
            input: '<span class="motion">→↓→</span><kbd>H</kbd>',
            desc: 'Press H with or just after the final → to spend one stock and brace for 0.6 seconds. A melee strike triggers a five-second invincible counter. A thrust and launch lead into three aerial cuts, two crystal strikes and a diving knockdown. Throws and shots get through. A miss leaves him open for 0.32 seconds.',
            cost: 1,
          },
          {
            name: 'VOLTEKKA',
            damage: '15 × 10 = 150',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'Fires immediately across the screen. The last hit knocks down. Block standing or crouching to take 4 per hit. Delta is invulnerable during the beam and for 0.15 seconds afterward.',
            cost: 1,
          },
          {
            name: 'FULL RECALL',
            damage: '150 → 400 (+50)',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Requires more than 30% life. For 5 seconds, stay grounded and free to counter melee strikes at any reach and cut shots. Throws still land. Guard, LANCE WALL, FLASHBACK and other supers are disabled. Each melee counter deals 45 and adds 50 to PAYBACK. The finisher starts at 150 and caps at 400. Repeat the command to fire early. On timeout he waits for a downed opponent to rise. A crystal break cancels the finisher.',
            cost: 3,
          },
          {
            name: 'BLASTER VOLTEKKA',
            damage: '30 × 10 = 300',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'Only available in BLASTER. He rises for 1.2 seconds, then fires in all directions. Only the spot at his feet is safe. Blocking takes 4 per hit. He cannot be hit while he rises or fires, and lands open for 0.8 seconds.',
            cost: 3,
          },
          {
            name: 'ECHO',
            damage: '70%',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'His armour repeats his last move from where he began it, at 70% damage: a lance or split chain, LUNGE, PASS, ROUND or CRASH INTRUDE, entered while he plays it (CRASH INTRUDE only from its landing onward, never off screen) or within 1.0 second after. With nothing to repeat, or no stock, it does nothing and spends nothing. One afterimage at a time.',
            cost: 1,
          },
          {
            name: 'Counter Hit',
            damage: '12',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
      {
        title: 'Memory, the burn & BLASTER',
        note: 'Automatic',
        cost: false,
        rows: [
          {
            name: 'Shards',
            input: 'under his name',
            desc: 'A clean opener that lands on him is seen; the second time it is learned. Three shards hold the moves he knows, a new one replacing the one he has gone longest without meeting.',
            cost: 0,
          },
          {
            name: 'The catch',
            damage: '45',
            input: 'a learned move',
            desc: 'While he is free, a learned strike from within lance reach does no damage and freezes its attacker for RIPOSTE, an unblockable strike that deals 45 and knocks them down. A learned shot or beam is cut, and a strike from farther off is turned aside.',
            cost: 0,
          },
          {
            name: 'The burn',
            input: 'FLASHBACK and every super',
            desc: 'FLASHBACK and every super burn all his shards. The burn starts when FLASHBACK or FULL RECALL ends, or immediately for other supers. The shards appear cracked for 1 second, then his memory clears.',
            cost: 0,
          },
          {
            name: 'BLASTER',
            damage: '0',
            input: 'at 30% life',
            desc: 'His armour cracks once a round when a hit takes him to 30% life or less. A burst dazes the grounded fighters nearby who are not guarding (jumping avoids it), and his stocks are filled to three. Then he is green with lit vents until the round ends: no guard of any kind, a faster walk, five shards learned at the first landing, and BLASTER VOLTEKKA.',
            cost: 0,
          },
        ],
      },
    ],
  },
  saiba: {
    art: FACES.saiba,
    nameplate: 'saiba/464.png',
    role: 'New fighter with 520 life',
    tag: 'A swordswoman with 520 life and five stocks. Her six wings appear during skills and supers. Check the wind arrow before attacking. Her grounded sword strikes chip a guard.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Walk / Crouch',
            input:
              '<kbd>A</kbd><kbd>D</kbd><span class="sep">/</span><kbd>S</kbd>',
            desc: 'Solo play lets the arrow keys move too; in a two-player VS they are player 2’s directions. Hold <kbd>S</kbd> or ↓ to crouch.',
            cost: 0,
          },
          {
            name: 'Guard',
            input: 'hold away',
            desc: 'Jumping attacks break a crouching guard.',
            cost: 0,
          },
          {
            name: 'Jump / Double Jump',
            input: '<kbd>W</kbd><span class="sep">,</span> <kbd>W</kbd> in air',
            desc: 'In the air, release every direction then press jump again; steer with left or right.',
            cost: 0,
          },
          {
            name: 'Dash / Backdash',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Double-tap a direction, letting go in between. Hold away with <kbd>⇧</kbd> to backdash. In the air it is an air dash.',
            cost: 0,
          },
          {
            name: 'Punch chain',
            damage: '30 + 30 + 54 = 114',
            input:
              '<kbd>G</kbd><span class="sep">→</span><kbd>G</kbd><span class="sep">→</span><kbd>G</kbd>',
            desc: 'She steps in with CUT. Tap again on hit or block for BACKHAND, then again as it swings, even on a miss, for THRUST. Press <kbd>H</kbd> to switch to the kick chain. The first two swings start invincible. All three hits deal 114 and knock down. Blocking THRUST leaves her open.',
            cost: 0,
          },
          {
            name: 'Kick chain',
            damage: '14 + 17 + 25 = 56',
            input:
              '<kbd>H</kbd><span class="sep">→</span><kbd>H</kbd><span class="sep">→</span><kbd>H</kbd>',
            desc: 'KNEE, HEEL, then SPINNING KICK, which ends the chain. Tap again once KNEE hits or is blocked, then again as HEEL strikes, hit or miss; <kbd>G</kbd> takes the sword chain’s next step instead.',
            cost: 0,
          },
          {
            name: 'Crouch punch / kick',
            damage: '28 / 44',
            input:
              '<span class="motion">↓</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'LOW CUT, a long low slash. SWEEP knocks them down.',
            cost: 0,
          },
          {
            name: 'Air punch / kick',
            damage: '28 / 20',
            input: 'in air <kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'DOWNWARD CUT slashes down with the sword. HEEL DROP brings her heel down. An air dash or a double jump changes both.',
            cost: 0,
          },
          {
            name: 'Hit Up <em>+ chase</em>',
            damage: '40',
            input:
              '<kbd>K</kbd><span class="sep">,</span> then <kbd>W</kbd> on hit',
            desc: 'UPDRAFT, a rising cut that launches. Press Jump near the end of the impact pause to chase into the air. The first 0.2 seconds are invincible.',
            cost: 0,
          },
          {
            name: 'Chuck',
            damage: '50',
            input: '<kbd>J</kbd> close',
            desc: 'GO IN PEACE: a grab, even through guard. She lifts the opponent overhead in one hand and opens it, and they are thrown downwind, whichever side she grabbed from.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'BE STILL',
            damage: '0',
            input: '<span class="motion">↓↓</span><kbd>G</kbd>',
            desc: 'Still the air for 0.6 seconds, then reverse the wind. A hit interrupts the change.',
            cost: 0,
          },
          {
            name: 'CUT · CUT · GONE',
            damage: '16 + 18 + 30 = 64',
            input:
              '<span class="motion">↓←</span><kbd>G</kbd><span class="sep">,</span><kbd>G</kbd><span class="sep">,</span><kbd>G</kbd>',
            desc: 'Cut twice, then thrust through to the downwind edge of the screen. A guard leaves her open there for half a second.',
            cost: 0,
          },
          {
            name: 'KURO · SHIRO · BOTH',
            damage: '14 + 14 + 20 = 48',
            input:
              '<span class="motion">↓→</span><kbd>H</kbd><span class="sep">,</span><kbd>H</kbd><span class="sep">,</span><kbd>H</kbd>',
            desc: 'Send the cats downwind. Guard low against black and high against white. If either hits, the last press makes both cling for 0.7 seconds.',
            cost: 0,
          },
          {
            name: 'ADVENT',
            damage: '12 / 26',
            input:
              '<kbd>F</kbd><span class="sep">/</span><span class="motion">↓↓</span><kbd>H</kbd>',
            desc: 'The wing deals 12 as she flies downwind. The dive deals 26 at the opposite edge. Watch the shaft of light for the landing point.',
            cost: 0,
          },
          {
            name: 'OVERSHADOW',
            damage: '28',
            input: '<span class="motion">→↓←</span><kbd>H</kbd>',
            desc: 'Catch a strike within 0.4 seconds to leap behind the attacker and cut them down. Throws and shots beat the stance.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — up to five stocks. She has no EX mode.',
        cost: true,
        rows: [
          {
            name: 'CYFLASH',
            damage: '140',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A ring sweeps downwind and deals 42 damage through guard. It reaches only 70 px upwind. She is vulnerable during startup.',
            cost: 1,
          },
          {
            name: 'AKASHIC BUSTER',
            damage: '30 + 50 + 80 = 160',
            input:
              '<span class="motion">↓←↓←</span><kbd>G</kbd><span class="sep">,</span><kbd>G</kbd><span class="sep">,</span><kbd>G</kbd>',
            desc: 'Cut a circle, send a fire bird downwind, then dive into it. Press again to advance early or wait 1.5 seconds per step.',
            cost: 1,
          },
          {
            name: 'FEAR NOT',
            damage: '120',
            input: '<span class="motion">↓←↓←</span><kbd>H</kbd>',
            desc: 'After 0.6 seconds, daze grounded foes for 1.2 seconds within 300 px downwind or 150 px upwind. Guarding fails. Jump to escape.',
            cost: 2,
          },
          {
            name: 'COSMO NOVA',
            damage: '260',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: 'Rise invincibly and launch a nova downwind for 260 damage, or 90 through guard. Landing leaves her open for 0.8 seconds.',
            cost: 3,
          },
          {
            name: 'SANCTUS',
            damage: '60 + 60 + 90 + 40 = 250',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'Pull in a grounded foe anywhere on screen upwind or within 100 px downwind. Three pillars and a throw deal 250. Jump to escape.',
            cost: 3,
          },
          {
            name: 'Counter Hit',
            damage: '12',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Spend a stock while guarding.',
            cost: 1,
          },
        ],
      },
      {
        title: 'The wind',
        note: 'Automatic',
        cost: false,
        rows: [
          {
            name: 'Her wind',
            input: 'every round',
            desc: 'In free practice, Vs. CPU and Vs. 2P, each round she is in starts with the wind blowing from behind her, toward the opponent (with two of her, from behind the 1P). It keeps its direction when the fighters change sides. Walking and dashing are faster with it and slower into it, bodies in the air drift downwind, and shots fly the same way. A wind chosen in the Menu wins in free practice.',
            cost: 0,
          },
          {
            name: 'Two forms',
            input: 'every skill and super',
            desc: 'She fights in city clothes. A skill or super gives her six wings until the move ends or a hit stops it. Only her body can be hit, never the wings.',
            cost: 0,
          },
          {
            name: 'The gale',
            input: '30% life or less',
            desc: 'A hit that leaves her at 30% life or less (normally 156 HP) raises a gale for the rest of the round. BE STILL takes 0.2 seconds and the cats can cross the stage.',
            cost: 0,
          },
        ],
      },
    ],
  },
  dora: {
    art: FACES.dora,
    nameplate: 'dora/247.png',
    role: 'Blue robot cat with 600 life',
    tag: 'A muscular blue robot cat. G punches, H kicks, J throws and K launches; his supers use motion commands and his stocks hold 90 power each.',
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch / kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'G punches and H kicks, low with ↓ and in the air. An air dash or a double jump changes the air attacks.',
            cost: 0,
          },
          {
            name: 'Dash-in punch / kick',
            input:
              '<span class="motion">→</span><kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: '→ with <kbd>G</kbd> or <kbd>H</kbd> dashes in with a punch or kick.',
            cost: 0,
          },
          {
            name: 'Hit Up',
            input: '<kbd>K</kbd> or <span class="motion">↘</span><kbd>G</kbd>',
            desc: 'A launcher that ↑ follows with a jump.',
            cost: 0,
          },
          {
            name: 'Chuck',
            input: '<kbd>J</kbd> close',
            desc: 'A grab and beating.',
            cost: 0,
          },
          {
            name: 'Dash / Hop back',
            input: '<kbd>⇧</kbd> or <span class="motion">→→</span>',
            desc: 'Shift, or a double-tap of →, dashes forward; Shift with ←, or ←←, hops back. In the air, an air dash.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Air Cannon',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A blast from a cannon on his arm that starts too far ahead to hit an opponent close in.',
            cost: 0,
          },
          {
            name: 'Sky Rise',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: 'A rising flying punch, also in the air.',
            cost: 0,
          },
          {
            name: 'Charge',
            input: '<kbd>F</kbd> or <span class="motion">↓→</span><kbd>H</kbd>',
            desc: 'A flying rush.',
            cost: 0,
          },
          {
            name: 'Twin Hammer',
            input: '<span class="motion">↓←</span><kbd>G</kbd>',
            desc: 'A dashing punch into an uppercut. Protected during casting, but vulnerable during the hit follow-up.',
            cost: 0,
          },
          {
            name: 'Anywhere Door <em>forward</em>',
            input: '<span class="motion">↓↓</span><kbd>G</kbd>',
            desc: 'Teleports forward through the Anywhere Door. No key; the motion only.',
            cost: 0,
          },
          {
            name: 'Anywhere Door <em>back</em>',
            input: '<span class="motion">↓↓</span><kbd>H</kbd>',
            desc: 'Teleports back through the Anywhere Door. No key; the motion only.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: his stocks hold 90 power each, up to five — once full he taunts, giving the opponent 20.',
        cost: true,
        rows: [
          {
            name: 'Cannon',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A shockwave across the screen. Invincible during casting.',
            cost: 1,
          },
          {
            name: 'Gadgets',
            input: '<span class="motion">↓←↓→</span><kbd>G</kbd>',
            desc: 'Green shells and gadgets that pummel the opponent. Invincible during casting.',
            cost: 1,
          },
          {
            name: 'Fists',
            input: '<span class="motion">↓←↓←</span><kbd>G</kbd>',
            desc: 'A punch flurry into a dash and uppercut. Active punches clash with strikes up front, but his body remains vulnerable.',
            cost: 1,
          },
          {
            name: 'Pierce',
            input: '<span class="motion">↓→↓←</span><kbd>H</kbd>',
            desc: 'A flying multi-hit rush. Protected from strikes and grabs for the first second of the move only.',
            cost: 1,
          },
          {
            name: 'Hug',
            input:
              '<kbd>G</kbd><kbd>G</kbd><span class="motion">→</span><kbd>H</kbd><kbd>G</kbd>',
            desc: 'For three stocks: carries the opponent through the Anywhere Door.',
            cost: 3,
          },
          {
            name: 'FK之意思',
            input: '<span class="motion">→←↓→</span><kbd>H</kbd>',
            desc: 'A leap into a flashing barrage. Requires three stocks; spends them when the casting flash starts, so an interrupted wind-up costs nothing.',
            cost: 3,
          },
          {
            name: 'EN',
            input: 'hold <kbd>E</kbd>',
            desc: 'Charges his gauge; his stocks hold 90 power each, up to five, and once full he taunts, giving the opponent 20. Unavailable to you in every mode, and to any DoraEmon in a B.R. route — only a CPU DoraEmon elsewhere charges.',
            cost: 0,
          },
          {
            name: 'Counter Hit',
            input: '<kbd>K</kbd> while blocking',
            desc: 'Press K during any standing or crouching block to spend a stock and counter.',
            cost: 1,
          },
        ],
      },
    ],
  },
  rario: {
    art: FACES.rario,
    nameplate: 'rario/235.png',
    role: 'Barefoot plumber with 450 life',
    tag: "A plumber with 450 life who fights in Ryu's stance; his Shoryu knocks a ? block loose for a coin or a mushroom, and knocked out he jumps straight up and falls through the floor.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Punch / kick',
            input: '<kbd>G</kbd><span class="sep">/</span><kbd>H</kbd>',
            desc: 'A punch that chains into <kbd>H</kbd>, a kick, or a special; both strike in the air. He has no double jump.',
            cost: 0,
          },
          {
            name: 'Dash',
            input: '<kbd>⇧</kbd>',
            desc: 'Shift dashes forward, and Shift with ← hops back.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Specials',
        note: 'No stock cost',
        cost: false,
        rows: [
          {
            name: 'Hado',
            input: '<span class="motion">↓→</span><kbd>G</kbd>',
            desc: 'A dark fireball that bounces along the floor, one at a time.',
            cost: 0,
          },
          {
            name: 'Shoryu',
            input: '<span class="motion">→↓↘</span><kbd>G</kbd>',
            desc: "A rising uppercut that knocks a ? block loose for a coin, which gives him life and power, or a mushroom that bounces off along the floor and changes the opponent's life as it meets them: one gives 31, a poison one takes 29 and a 1UP gives 50 and a stock.",
            cost: 0,
          },
          {
            name: 'Tatumaki',
            input: '<kbd>F</kbd> or <span class="motion">↓←</span><kbd>H</kbd>',
            desc: 'A hopping spin kick.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Supers & system',
        note: 'Power gauge: hits, blocking and taking damage fill it — each full gauge becomes one stock, up to three for most fighters.',
        cost: true,
        rows: [
          {
            name: 'Shinku',
            input: '<span class="motion">↓→↓→</span><kbd>G</kbd>',
            desc: 'A leap that hurls a red shell along the floor.',
            cost: 1,
          },
          {
            name: 'Shin Shoryu',
            input: '<span class="motion">↓→↓→</span><kbd>H</kbd>',
            desc: "For two stocks: a grab into a chain of stomps on the opponent's head that ends at a flagpole.",
            cost: 2,
          },
          {
            name: 'Knocked out',
            input: '—',
            desc: 'He jumps straight up and falls through the floor.',
            cost: 0,
          },
        ],
      },
    ],
  },
  training: {
    art: FACES.training,
    nameplate: '',
    role: "RARIO's practice copy with 500 life",
    tag: "RARIO's practice copy with 500 life, whose buttons run the training; standing still refills his life and the opponent's power, and empties his. He has no supers and no air attacks.",
    ex: false,
    sections: [
      {
        title: 'Movement & basics',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Dash',
            input: '<kbd>⇧</kbd>',
            desc: 'Shift dashes forward, and Shift with ← hops back. He has no air attacks and no double jump.',
            cost: 0,
          },
        ],
      },
      {
        title: 'Training buttons',
        note: '',
        cost: false,
        rows: [
          {
            name: 'Drain',
            input: '<kbd>G</kbd>',
            desc: 'Takes 100 life from the opponent wherever they stand.',
            cost: 0,
          },
          {
            name: 'Refill',
            input: '<kbd>H</kbd>',
            desc: "Refills the opponent's life.",
            cost: 0,
          },
          {
            name: 'Self KO',
            input: '<kbd>J</kbd>',
            desc: 'Knocks himself out.',
            cost: 0,
          },
          {
            name: 'Standing still',
            input: '—',
            desc: "Refills his life and the opponent's power, and empties his.",
            cost: 0,
          },
          {
            name: 'Uppercut',
            input: '<kbd>K</kbd>',
            desc: 'After a three-second countdown.',
            cost: 0,
          },
          {
            name: 'Hado',
            input: '<span class="motion">→</span><kbd>K</kbd>',
            desc: "RARIO's bouncing Hado, after a three-second countdown.",
            cost: 0,
          },
        ],
      },
    ],
  },
} satisfies Record<Who, FighterGuide>;
