import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { HeavenPiercer, piercerSink } from './heavenPiercer';
import type { Fighter } from './matchTypes';
import { PIERCER, STAGE_RETURN } from './rules/piercer';

// The cutaway is a canvas painter, so these tests use a recording 2D context
// and Phaser's image/texture shells rather than a browser. The assertions
// check the overlay contract; the drawing calls themselves are coverage of
// every cinematic phase.
function mockContext() {
  const calls: string[] = [];
  const record = (name: string) => () => {
    calls.push(name);
  };
  const gradient = { addColorStop: record('addColorStop') };
  const context = {
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    clearRect: record('clearRect'),
    fillRect: record('fillRect'),
    drawImage: record('drawImage'),
    save: record('save'),
    restore: record('restore'),
    translate: record('translate'),
    rotate: record('rotate'),
    scale: record('scale'),
    beginPath: record('beginPath'),
    ellipse: record('ellipse'),
    fill: record('fill'),
    stroke: record('stroke'),
    moveTo: record('moveTo'),
    lineTo: record('lineTo'),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: true,
  };
  return {
    context: context as unknown as CanvasRenderingContext2D,
    calls,
  };
}

function art(width: number, height: number) {
  return { width, height } as HTMLImageElement;
}

type Chain = {
  setVisible(value: boolean): Chain;
  setOrigin(value: number): Chain;
  setScale(value: number): Chain;
  setScrollFactor(value: number): Chain;
  setDepth(value: number): Chain;
};

function mockScreen() {
  const visible: boolean[] = [];
  const screen = {} as Chain;
  Object.assign(screen, {
    setVisible(value: boolean) {
      visible.push(value);
      return screen;
    },
    setOrigin: () => screen,
    setScale: () => screen,
    setScrollFactor: () => screen,
    setDepth: () => screen,
  });
  return {
    screen: screen as unknown as Phaser.GameObjects.Image,
    visible,
  };
}

function mockScene() {
  const pen = mockContext();
  const screen = mockScreen();
  const canvas = {
    key: 'heaven-piercer',
    context: pen.context,
    refresh: vi.fn(),
  };
  const drill = art(80, 160);
  const createCanvas = vi.fn(() => canvas);
  const getTexture = vi.fn(() => ({ getSourceImage: () => drill }));
  const image = vi.fn(() => screen.screen);
  const scene = {
    textures: { createCanvas, get: getTexture },
    add: { image },
  };
  return {
    scene: scene as unknown as Phaser.Scene,
    pen,
    screen,
    canvas,
    createCanvas,
    drill,
  };
}

function fighter(overrides: Partial<Fighter> = {}) {
  return {
    present: true,
    who: 'toppa',
    action: 'script',
    branch: PIERCER,
    age: 30,
    hp: 100,
    facing: 1,
    grabbed: null,
    caught: null,
    held: null,
    ...overrides,
  } as unknown as Fighter;
}

function sprite(image: HTMLImageElement) {
  const visible: boolean[] = [];
  const object = {
    texture: { getSourceImage: () => image },
    setVisible: vi.fn((value: boolean) => {
      visible.push(value);
      return object;
    }),
  };
  return {
    object: object as unknown as Phaser.GameObjects.Image,
    visible,
  };
}

function fight(age: number) {
  const holder = fighter({ age });
  const victim = fighter({
    who: 'ryuko',
    action: 'idle',
    branch: null,
    age: 0,
  });
  victim.held = { pose: 1, flags: 0, x: 0, y: 0, holder };
  holder.grabbed = victim;
  holder.caught = victim;
  const holderSprite = sprite(art(100, 200));
  const victimSprite = sprite(art(90, 180));
  const shadow = { setVisible: vi.fn() };
  return {
    fighters: [holder, victim],
    sprites: [holderSprite.object, victimSprite.object],
    shadows: [
      { setVisible: vi.fn() },
      shadow,
    ] as unknown as Phaser.GameObjects.Ellipse[],
    holder,
    victim,
    victimSprite,
    victimShadow: shadow,
  };
}

const drillKey = () => 'drill';

describe('HEAVEN PIERCER cutaway', () => {
  it('sinks the holder and victim only while the throw enters the ground', () => {
    const holder = fighter({ age: 18 });
    expect(piercerSink(holder, 100, [holder])).toBe(46);

    const victim = fighter({
      who: 'ryuko',
      action: 'idle',
      branch: null,
      held: { pose: 1, flags: 0, x: 0, y: 0, holder },
    });
    holder.grabbed = victim;
    expect(piercerSink(victim, 100, [holder, victim])).toBe(46);

    holder.age = 25;
    expect(piercerSink(holder, 100, [holder])).toBe(0);
    expect(piercerSink(fighter({ action: 'idle' }), 100, [])).toBe(0);

    holder.age = 18;
    const crowd = fighter({
      who: 'ryuko',
      action: 'idle',
      branch: null,
      present: true,
      hp: 100,
    });
    expect(piercerSink(holder, 100, [holder, crowd])).toBe(0);
  });

  it('leaves the stage untouched until an uncrowded duel hold is visible', () => {
    const rig = mockScene();
    const renderer = new HeavenPiercer(rig.scene);
    renderer.draw([], [], [], drillKey);
    renderer.draw(
      [fighter({ who: 'ryuko', action: 'idle', branch: null })],
      [sprite(art(1, 1)).object],
      [],
      drillKey,
    );

    const thrown = fight(11);
    renderer.draw(thrown.fighters, thrown.sprites, thrown.shadows, drillKey);

    thrown.holder.age = 20;
    thrown.victim.held = null;
    renderer.draw(thrown.fighters, thrown.sprites, thrown.shadows, drillKey);

    thrown.victim.held = {
      pose: 0,
      flags: 0,
      x: 0,
      y: 0,
      holder: thrown.holder,
    };
    renderer.draw(thrown.fighters, thrown.sprites, thrown.shadows, drillKey);

    thrown.victim.held.pose = 1;
    const crowd = fighter({
      who: 'ryuko',
      action: 'idle',
      branch: null,
      present: true,
      hp: 100,
    });
    renderer.draw(
      [...thrown.fighters, crowd],
      thrown.sprites,
      thrown.shadows,
      drillKey,
    );

    expect(rig.createCanvas).not.toHaveBeenCalled();
  });

  it('paints the grab, ascent and impact on one reusable overlay', () => {
    const rig = mockScene();
    const renderer = new HeavenPiercer(rig.scene);
    const thrown = fight(12);

    for (const age of [12, 25, 60, 70, 80, 100, 140, 220, 230, 240]) {
      thrown.holder.age = age;
      thrown.holder.facing = age === 60 || age >= 140 ? -1 : 1;
      renderer.draw(thrown.fighters, thrown.sprites, thrown.shadows, drillKey);
    }

    expect(rig.createCanvas).toHaveBeenCalledTimes(1);
    expect(rig.createCanvas).toHaveBeenCalledWith('heaven-piercer', 640, 480);
    expect(rig.canvas.refresh).toHaveBeenCalledTimes(10);
    expect(rig.screen.visible[0]).toBe(true);
    expect(rig.screen.visible).toContain(false);
    expect(rig.screen.visible.at(-1)).toBe(true);
    expect(rig.pen.calls).toContain('drawImage');
    expect(rig.pen.calls).toContain('ellipse');
    expect(rig.pen.calls).toContain('stroke');
    expect(thrown.victimSprite.visible).toContain(false);
    expect(thrown.victimShadow.setVisible).toHaveBeenCalledWith(false);

    renderer.clear();
    expect(rig.screen.visible.at(-1)).toBe(false);
  });

  it('keeps the victim hidden after the cutaway returns to the stage', () => {
    const rig = mockScene();
    const renderer = new HeavenPiercer(rig.scene);
    const thrown = fight(STAGE_RETURN);

    renderer.draw(thrown.fighters, thrown.sprites, thrown.shadows, drillKey);

    expect(rig.createCanvas).not.toHaveBeenCalled();
    expect(thrown.victimSprite.visible).toEqual([false]);
    expect(thrown.victimShadow.setVisible).toHaveBeenCalledWith(false);
  });
});
