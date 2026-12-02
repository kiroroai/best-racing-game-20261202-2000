// audio.js — every sound is synthesized with WebAudio: no audio files, no
// network. The engine is a sawtooth hum whose pitch follows speed, the skid
// is filtered noise, and the start lights get three short beeps and a long go.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidSource = null;
    this.skidGain = null;
    this.muted = false;
  }

  // Browsers only allow audio after a gesture, so this runs on the first
  // key press or click, never on page load.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();

    const noiseLen = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = buffer;
    this.skidSource.loop = true;
    const skidFilter = this.ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(skidFilter).connect(this.skidGain).connect(this.ctx.destination);
    this.skidSource.start();
  }

  // Called every frame while racing: speed in world units, skidding or not.
  update(speed, skidding, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + Math.abs(speed) * 0.32;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + Math.abs(speed) * 1.1, t, 0.1);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 : 0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(skidding ? 0.06 : 0, t, 0.06);
  }

  beep(long) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = long ? 880 : 440;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + (long ? 0.5 : 0.18));
    osc.connect(gain).connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + (long ? 0.5 : 0.18));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
    return this.muted;
  }
}
