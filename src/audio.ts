import type { RideEvent, Bike } from "./physics";

/** Small, original Web Audio soundtrack: mechanical engine, wind, and tonal cues. */
export class Audio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private engine?: OscillatorNode;
  private engineGain?: GainNode;
  private engineFilter?: BiquadFilterNode;
  private windGain?: GainNode;
  private noise?: AudioBuffer;
  volume = 0.6;
  muted = false;
  private braking = false;

  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.settings(this.volume, this.muted);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.engine = ctx.createOscillator();
    this.engine.type = "sawtooth";
    this.engine.frequency.value = 32;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 230;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine
      .connect(this.engineFilter)
      .connect(this.engineGain)
      .connect(this.master);
    this.engine.start();
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 650;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(filter).connect(this.windGain).connect(this.master);
    wind.start();
  }

  settings(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx && this.master)
      this.master.gain.setTargetAtTime(
        muted ? 0 : volume * 0.65,
        this.ctx.currentTime,
        0.05,
      );
  }

  update(
    bike: Bike,
    active: boolean,
    throttle: boolean,
    brake: boolean,
    empty = false,
  ) {
    if (!this.ctx || !this.engine || !this.engineGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    const rpm = Math.abs(bike.rear.getAngularVelocity());
    this.engine.frequency.setTargetAtTime(
      29 + rpm * 1.8 + (throttle ? 18 : 0),
      now,
      empty ? 0.2 : 0.12,
    );
    this.engineGain.gain.setTargetAtTime(
      active && !empty ? (throttle ? 0.11 : 0.055) : 0,
      now,
      empty ? 0.28 : 0.08,
    );
    this.engineFilter!.frequency.setTargetAtTime(
      170 + rpm * 9 + (throttle ? 120 : 0),
      now,
      0.1,
    );
    this.windGain.gain.setTargetAtTime(
      active ? Math.min(0.065, Math.abs(bike.speed) * 0.003) : 0,
      now,
      0.2,
    );
    if (brake && !this.braking && active && bike.speed > 4)
      this.hiss(0.1, 0.06, 1800);
    this.braking = brake;
  }

  private tone(
    frequency: number,
    duration: number,
    volume: number,
    delay = 0,
    end?: number,
  ) {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx,
      t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, t);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.03);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private hiss(duration: number, volume: number, frequency = 700) {
    if (!this.ctx || !this.master || !this.noise) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.5;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t);
    source.stop(t + duration);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  event(event: RideEvent) {
    switch (event.type) {
      case "ring":
        [523.25, 783.99, 1046.5].forEach((note, i) => this.tone(note, 0.35, 0.13, i * 0.07));
        break;
      case "stunt": {
        const note = 440 * Math.pow(1.12246, (event.combo || 1) - 1);
        this.tone(note, 0.18, 0.09);
        this.tone(note * 1.5, 0.3, 0.09, 0.09);
        break;
      }
      case "fuel":
        this.tone(660, 0.18, 0.19);
        this.tone(990, 0.28, 0.14, 0.08);
        this.tone(1320, 0.3, 0.08, 0.15);
        break;
      case "land":
        this.hiss(0.17, Math.min(0.3, (event.strength || 1) * 0.15), 220);
        this.tone(100, 0.15, 0.13, 0, 45);
        break;
      case "jump":
        this.hiss(0.12, 0.028, 950);
        break;
      case "break":
        this.hiss(0.24, 0.25, 1400);
        this.tone(140, 0.1, 0.08, 0, 60);
        break;
      case "crash":
        this.hiss(0.6, 0.42, 450);
        this.tone(125, 0.35, 0.17, 0, 28);
        break;
      case "empty":
        for (let i = 0; i < 4; i++)
          this.tone(65 - i * 9, 0.09, 0.1 - i * 0.02, i * 0.15);
        break;
      case "checkpoint":
        this.tone(440, 0.22, 0.1);
        this.tone(660, 0.35, 0.1, 0.13);
        break;
      case "complete":
        [440, 554.37, 659.25, 880].forEach((n, i) =>
          this.tone(n, 0.6, 0.14, i * 0.12),
        );
        break;
    }
  }
}
