// What the select screens add for a two-form cell (authored, HPA-1082), drawn
// over their own objects: the cell's tile in the form last lit there, a gold ⇄
// tab, and under a side's name lettering the chip naming both forms and the
// key that flips them. The state is CharacterSelect's; this only draws it.
import Phaser from 'phaser';
import { COLS, FORMS_IMAGE, XS, YS } from './grid';
import { ART_SCALE } from './characters';
import type { CharacterSelect, FormChip, SelectObject } from './select';
import { fighterName } from '../instructions/fighters';

const FORMS = `select-${FORMS_IMAGE}`;
const TAB = 'form-tab';
const NAVY = '#0b1730';
const GOLD = '#ffd23f';
// The chip's box, in canvas pixels: under the portraits' name lettering, 1P's
// from the left edge and 2P's mirrored from the right.
const CHIP_TOP = 590;
const CHIP_INSET = 16;
const CHIP_HEIGHT = 30;
// Over a side's portrait and lettering (object z 0x50), under the closing
// panels (z 100) and the cursors.
const CHIP_DEPTH = 200 + 99.5 / 256;
const FAMILY = '"Exo 2", "Arial Black", Arial, sans-serif';
const NAME_FONT = `italic 900 14px ${FAMILY}`;
const KEY_FONT = `900 14px ${FAMILY}`;

// CHAR SELECT's grid sheet: story's image 13 (which opens VS single's too) and
// VS single's 30. TEAM VS's demo draws its own, with no two-form cell to add to.
export const isGridSheet = (o: SelectObject) =>
  o.container === 'select' && (o.frame?.image === 13 || o.frame?.image === 30);

export class FormOverlay {
  private tiles: Phaser.GameObjects.Image[] = [];
  private tabs: Phaser.GameObjects.Image[] = [];
  private chips: Phaser.GameObjects.Image[] = [];
  // What each side's chip was last drawn from, so a frame redraws nothing.
  private drawn: { chip?: FormChip; cap?: string | null; font?: boolean }[] = [
    {},
    {},
  ];
  private fontAsked = false;
  private fontReady = false;

  constructor(private scene: Phaser.Scene) {}

  // Fixed to the screen like the select's own objects: a select opened from a
  // fight keeps that fight's camera scroll.
  private image(key: string) {
    return this.scene.add.image(0, 0, key).setScrollFactor(0);
  }

  hide() {
    // A tile is made when its cell is first flipped, so the list has holes.
    for (const sprite of this.tiles) sprite?.setVisible(false);
    for (const sprite of this.tabs) sprite.setVisible(false);
    for (const sprite of this.chips) sprite?.setVisible(false);
  }

  // Over the select just drawn, whose grid sheet's sprite is `sheet`: the
  // tiles and tabs follow it through the screen's opening. A finished select
  // under the mode select's dimmer (`live` false) keeps only its tiles. `cap`
  // is the key or button that flips a side's forms.
  draw(
    select: CharacterSelect,
    sheet: Phaser.GameObjects.Image | undefined,
    live: boolean,
    cap: (side: number) => string | null,
  ) {
    this.hide();
    if (sheet?.visible) this.drawCells(select, sheet, live);
    if (!live) return;
    for (let side = 0; side < 2; side++) {
      const chip = select.chip(side);
      if (chip) this.drawChip(side, chip, cap(side));
    }
  }

  private drawCells(
    select: CharacterSelect,
    sheet: Phaser.GameObjects.Image,
    live: boolean,
  ) {
    for (let i = 0; i < select.twoForms.length; i++) {
      const { cell, shown } = select.twoForms[i];
      const x = XS[cell % COLS];
      const y = YS[Math.floor(cell / COLS)] + (cell % 2 ? 7 : 0);
      // The base tile is the sheet's own. A preview on main's export has no
      // forms sheet (scripts/build.sh), and then keeps it.
      if (shown && this.scene.textures.exists(FORMS)) {
        this.tiles[i] ??= this.image(FORMS).setOrigin(0);
        this.tiles[i]
          .setPosition(sheet.x, sheet.y)
          .setScale(sheet.scaleX, sheet.scaleY)
          // The forms sheet whole, cut to this cell and the slack around it.
          .setCrop(x - 2, y - 2, 28, 64)
          .setDepth(sheet.depth + 5e-7)
          .setVisible(true);
      }
      if (!live) continue;
      this.tabs[i] ??= this.image(this.tabTexture());
      this.tabs[i]
        .setPosition(sheet.x + ART_SCALE * x + 32, sheet.y + ART_SCALE * y + 90)
        .setDepth(sheet.depth + 6e-7)
        .setVisible(true);
    }
  }

  private drawChip(side: number, chip: FormChip, cap: string | null) {
    this.askFont();
    const last = this.drawn[side];
    if (
      last.chip !== chip ||
      last.cap !== cap ||
      last.font !== this.fontReady
    ) {
      const key = this.chipTexture(chip, cap);
      this.chips[side] ??= this.image(key);
      this.chips[side].setTexture(key);
      this.drawn[side] = { chip, cap, font: this.fontReady };
    }
    this.chips[side]
      .setOrigin(side, 0)
      .setPosition(
        side ? this.scene.scale.width - CHIP_INSET : CHIP_INSET,
        CHIP_TOP,
      )
      .setDepth(CHIP_DEPTH)
      .setVisible(true);
  }

  // The page's Exo 2 (arcade.css) may not have been asked for yet: a chip
  // drawn before it lands is drawn again.
  private askFont() {
    if (this.fontAsked) return;
    this.fontAsked = true;
    void document.fonts?.load(NAME_FONT).then(() => (this.fontReady = true));
  }

  private tabTexture() {
    if (this.scene.textures.exists(TAB)) return TAB;
    const canvas = this.scene.textures.createCanvas(TAB, 24, 24)!;
    const c = canvas.context;
    for (const [radius, color] of [
      [12, '#fff'],
      [10, NAVY],
      [8, GOLD],
    ] as const) {
      c.beginPath();
      c.arc(12, 12, radius, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
    }
    // ⇄, drawn: the display face may lack the glyph.
    c.strokeStyle = NAVY;
    c.lineWidth = 1.8;
    c.lineCap = c.lineJoin = 'round';
    c.stroke(
      new Path2D(
        'M7 9.5H17M14 6.5 17 9.5 14 12.5M17 14.5H7M10 11.5 7 14.5 10 17.5',
      ),
    );
    canvas.refresh();
    return TAB;
  }

  // The chip as one texture: the key in a white disc, then both forms' names,
  // the lit one on gold.
  private chipTexture(chip: FormChip, cap: string | null) {
    const key = `form-chip-${chip.forms[0]}-${chip.lit}-${cap}-${this.fontReady}`;
    if (this.scene.textures.exists(key)) return key;
    const measure = document.createElement('canvas').getContext('2d')!;
    measure.letterSpacing = '0.5px';
    const widthOf = (text: string, font: string) => {
      measure.font = font;
      return Math.ceil(measure.measureText(text).width);
    };
    const names = chip.forms.map((who) => {
      const name = fighterName(who);
      return { name, width: widthOf(name, NAME_FONT) + 20 };
    });
    const disc = cap === null ? 0 : Math.max(24, widthOf(cap, KEY_FONT) + 10);
    // Border, the key's disc and its margins, the names, the right padding.
    const before = 2 + (disc ? 1 + disc + 6 : 4);
    const width = names.reduce((sum, n) => sum + n.width, before + 6);
    const canvas = this.scene.textures.createCanvas(key, width, CHIP_HEIGHT)!;
    const c = canvas.context;
    const pill = (x: number, y: number, w: number, h: number, fill: string) => {
      c.beginPath();
      c.roundRect(x, y, w, h, h / 2);
      c.fillStyle = fill;
      c.fill();
    };
    pill(1, 1, width - 2, CHIP_HEIGHT - 2, 'rgba(6, 16, 38, 0.88)');
    c.lineWidth = 2;
    c.strokeStyle = '#fff';
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.letterSpacing = '0.5px';
    const write = (text: string, x: number, font: string, fill: string) => {
      c.font = font;
      c.fillStyle = fill;
      c.fillText(text, x, CHIP_HEIGHT / 2 + 1);
    };
    if (cap !== null) {
      pill(3, 3, disc, 24, '#fff');
      write(cap, 3 + disc / 2, KEY_FONT, NAVY);
    }
    let x = before;
    names.forEach(({ name, width }, i) => {
      const lit = i === chip.lit;
      if (lit) pill(x, 3, width, 24, GOLD);
      write(
        name,
        x + width / 2,
        NAME_FONT,
        lit ? NAVY : 'rgba(255, 255, 255, 0.55)',
      );
      x += width;
    });
    canvas.refresh();
    // Text, so it is smoothed where the pixel art is not.
    canvas.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }
}
