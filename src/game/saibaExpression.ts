// Small details from SAIBA's expression study at source sprite resolution.
// Each pose registers the centre of her mouth. Paint before head fitting
// and palette swaps so a mirrored or held fighter keeps the same face.
const ink: Record<string, number[]> = {
  '.': [248, 216, 192],
  '#': [32, 24, 40],
  b: [80, 48, 24],
  r: [168, 80, 64],
  p: [232, 144, 128],
  w: [248, 248, 248],
  s: [208, 208, 232],
};

const mouths = {
  focus: [
    '..............',
    '.....bbbbbb...',
    '...bbbrrrrbb..',
    '..br........r.',
    '..............',
  ],
  grit: [
    '  ..bbbbbbbbb.',
    ' ..bbbbbbbbbb.',
    '.bbbsssswwwbb.',
    '.bbwwwwwwwwbb.',
    '.bbwwwwwwwsbb.',
    '.bbssssssssbb.',
    '.bbbbbbbbbbb..',
    '..bbbbbbbbbb..',
  ],
  cry: [
    '    .bbbbbbb. ',
    '   .bbbbbbbbb.',
    '  .bbbrrrrrbb.',
    ' .bbrrrrrrrrb.',
    '.bbrrrrrrrrbb.',
    '.brrrpppprrbb.',
    '.brrpppppprb..',
    '.brppppppprb..',
    '.brpppppprb.. ',
    ' .brrrrrbb.   ',
    '  .bbbbb..    ',
  ],
  smile: [
    '.bb........bb.',
    '.bbbbbbbbbbbb.',
    '.bbwwwwwwwwbb.',
    '..bwwwwwwwbb..',
    '..bbrrrrrrbb..',
    '...brrppprb...',
    '   .brpppb.   ',
    '    .brrb.    ',
    '     .bb.     ',
  ],
  calm: [
    '..............',
    '..............',
    '.....bbbbb....',
    '....rrrrrr....',
    '..............',
  ],
};

export type SaibaExpression = [
  kind: keyof typeof mouths | 'blink' | 'wink',
  mouthX: number,
  mouthY: number,
  browOffset?: number,
];

export function drawSaibaExpression(
  { data, width }: Pick<ImageData, 'data' | 'width'>,
  [kind, x, y, browOffset = 0]: SaibaExpression,
) {
  const stamp = (dx: number, dy: number, rows: string[]) => {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== ' ')
          data.set(ink[row[i]], 4 * ((y + dy + j) * width + x + dx + i));
      }
    });
  };
  if (kind === 'blink' || kind === 'calm') {
    const blink = kind === 'blink';
    stamp(blink ? -29 : -27, blink ? -25 : -23, [
      '  ...rrrrrrr...............',
      '...........................',
      '...........................',
      '...........................',
      '...........................',
      '#..........................',
      '####.......................',
      '######................####.',
      '.#########.........#######.',
      '..#######################..',
      '  ..###################....',
      '    ..################.....',
      '      .....................',
      '        ...................',
      '          .................',
    ]);
    stamp(8, blink ? -25 : -23, [
      '   .........',
      '  ..........',
      ' ...........',
      '............',
      '...........#',
      '.........###',
      '.......#####',
      '##...######.',
      '##########..',
      '.########.. ',
      '..#####...  ',
      '.........   ',
      '........    ',
      '.......     ',
    ]);
    if (blink) return;
  } else if (kind === 'wink') {
    stamp(5, -29, [
      '    ........',
      '  ..........',
      ' ...........',
      '............',
      '............',
      '.......####.',
      '....#######.',
      '...#########',
      '..######....',
      '.#####..... ',
      '.###......  ',
      '.........   ',
      '........    ',
      '.......     ',
      '......      ',
      '.....       ',
    ]);
  } else if (kind !== 'smile') {
    // Angle the near brow toward the bridge of her nose.
    stamp(-17 + browOffset, -33, [
      '    ................',
      '  ..................',
      ' bb.................',
      ' bbbb...............',
      '   bbbb.............',
      '   .bbbbbb..........',
      '     .bbbbbb........',
      '       .bbbbbb......',
      '         .bbbbbb....',
      '           .bbbbb...',
      '              bbb...',
    ]);
  }
  const mouth = mouths[kind === 'wink' ? 'smile' : kind];
  stamp(-7, -Math.floor(mouth.length / 2), mouth);
}
