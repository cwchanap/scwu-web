import type Phaser from 'phaser';

// The curves run on the audio thread. The outer samples of a Web Audio
// waveshaper hold for any input outside [-1, 1].
function shape(
  context: BaseAudioContext,
  transfer: (sample: number) => number,
) {
  const node = context.createWaveShaper();
  node.curve = Float32Array.from({ length: 4097 }, (_, i) =>
    transfer(i / 2048 - 1),
  );
  return node;
}

// Shared by the scene's cached sounds. Keep Phaser's per-owner controls,
// stereo positioning and master mute on either side of the mix.
export class BattleMix {
  private lines: WaveShaperNode;
  private effects: GainNode;
  private opponents: GainNode;
  private sum: GainNode;
  private ceiling: WaveShaperNode;
  private speaking = false;

  constructor(private destination: AudioNode) {
    const ctx = destination.context;
    this.lines = shape(ctx, (x) => 0.95 * Math.tanh((1.75 * x) / 0.95));
    this.effects = ctx.createGain();
    this.opponents = ctx.createGain();
    // Leave headroom for simultaneous hits at the shaper's input. Restore
    // the original amplitude up to 0.75 and ease peaks towards 0.95.
    this.sum = ctx.createGain();
    this.sum.gain.value = 0.25;
    this.ceiling = shape(ctx, (x) => {
      const a = 4 * Math.abs(x);
      return (
        Math.sign(x) *
        (a <= 0.75 ? a : 0.75 + 0.2 * Math.tanh((a - 0.75) / 0.2))
      );
    });
    this.lines.connect(this.sum);
    this.effects.connect(this.sum);
    this.opponents.connect(this.sum);
    this.sum.connect(this.ceiling).connect(destination);
  }

  destroy() {
    this.lines.disconnect();
    this.effects.disconnect();
    this.opponents.disconnect();
    this.sum.disconnect();
    this.ceiling.disconnect();
  }

  route(
    sound: Phaser.Sound.BaseSound,
    // `marked` (HPA-1081): a line whose event gives its gain, so it takes the
    // headroom and the ceiling but not the lines' lift.
    group: 'line' | 'marked' | 'effect' | 'opponent' | 'bypass',
  ) {
    if (!('volumeNode' in sound)) return;
    const web = sound as Phaser.Sound.WebAudioSound;
    const output = web.pannerNode ?? web.spatialNode ?? web.volumeNode;
    output.disconnect();
    output.connect(
      group === 'bypass'
        ? this.destination
        : group === 'line'
          ? this.lines
          : group === 'marked'
            ? this.sum
            : group === 'opponent'
              ? this.opponents
              : this.effects,
    );
  }

  duck(speaking: boolean) {
    if (this.speaking === speaking) return;
    this.speaking = speaking;
    const now = this.destination.context.currentTime;
    const fade = speaking ? 0.012 : 0.045;
    this.effects.gain.setTargetAtTime(speaking ? 0.75 : 1, now, fade);
    this.opponents.gain.setTargetAtTime(speaking ? 0.5 : 1, now, fade);
  }
}
