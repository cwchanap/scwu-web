import type Phaser from 'phaser';

export type VoiceFocus = 'normal' | 'line' | 'ko';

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
  private calls: GainNode;
  private knockouts: WaveShaperNode;
  private focus: VoiceFocus = 'normal';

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
    // Keep finishers and KO cries separate through the voice compressor.
    // Otherwise a loud attack can saturate the input before we lower it.
    this.calls = ctx.createGain();
    this.knockouts = ctx.createWaveShaper();
    this.knockouts.curve = this.lines.curve;
    this.knockouts.connect(this.sum);
    this.lines.connect(this.calls);
    this.calls.connect(this.sum);
    this.effects.connect(this.sum);
    this.opponents.connect(this.sum);
    this.sum.connect(this.ceiling).connect(destination);
  }

  destroy() {
    this.lines.disconnect();
    this.calls.disconnect();
    this.knockouts.disconnect();
    this.effects.disconnect();
    this.opponents.disconnect();
    this.sum.disconnect();
    this.ceiling.disconnect();
  }

  route(
    sound: Phaser.Sound.BaseSound,
    // `marked` (HPA-1081): a line whose event gives its gain, so it takes the
    // headroom and the ceiling but not the lines' lift.
    group: 'ko' | 'line' | 'marked' | 'effect' | 'opponent' | 'bypass',
  ) {
    if (!('volumeNode' in sound)) return;
    const web = sound as Phaser.Sound.WebAudioSound;
    const output = web.pannerNode ?? web.spatialNode ?? web.volumeNode;
    output.disconnect();
    output.connect(
      {
        bypass: this.destination,
        line: this.lines,
        ko: this.knockouts,
        marked: this.calls,
        opponent: this.opponents,
        effect: this.effects,
      }[group],
    );
  }

  duck(focus: VoiceFocus) {
    if (this.focus === focus) return;
    const now = this.destination.context.currentTime;
    const ko = focus === 'ko';
    if (ko || this.focus === 'ko')
      this.calls.gain.setTargetAtTime(ko ? 0.28 : 1, now, ko ? 0.012 : 0.08);
    const fade = focus === 'normal' ? 0.045 : 0.012;
    this.effects.gain.setTargetAtTime(
      ko ? 0.52 : focus === 'line' ? 0.75 : 1,
      now,
      fade,
    );
    this.opponents.gain.setTargetAtTime(
      ko ? 0.34 : focus === 'line' ? 0.5 : 1,
      now,
      fade,
    );
    this.focus = focus;
  }
}
