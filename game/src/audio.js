// All sound is synthesized with Web Audio — no audio files. Two independent buses:
// a music bus (layered BGM: pentatonic plucked melody + soft pad chords + harbor wash,
// started after the first user gesture) and an SFX bus (bells, metal, water, cracks,
// splashes, locks, ticks, and distinct win / lose stingers). Music and SFX mute separately.
export function createAudio() {
  let ctx = null;
  let musicBus = null;
  let sfxBus = null;
  let musicMuted = false;
  let sfxMuted = false;
  let bgmTimer = null;
  let nextNoteTime = 0;
  let step = 0;

  // D-major pentatonic melody (Hz), a gentle random-walk pattern; pads cycle D–A–Bm–G.
  const SCALE = [293.66, 369.99, 440.0, 493.88, 587.33, 739.99, 880.0];
  const MELODY = [4, 3, 2, 3, 1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 2];
  const CHORDS = [[146.83, 220.0, 293.66], [110.0, 164.81, 220.0], [123.47, 185.0, 246.94], [98.0, 146.83, 196.0]];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    musicBus = ctx.createGain();
    musicBus.gain.value = musicMuted ? 0 : 0.5;
    musicBus.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxMuted ? 0 : 0.6;
    sfxBus.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0, bus = null, attack = 0.015) {
    if (!ensure() || !ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(bus ?? sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq, type = 'lowpass', delay = 0, bus = null, sweepTo = null) {
    if (!ensure() || !ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(bus ?? sfxBus);
    src.start(t0);
  }

  function pluck(freq, t0, vol = 0.16) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    osc.connect(filter).connect(gain).connect(musicBus);
    osc.start(t0);
    osc.stop(t0 + 1.5);
    // Octave shimmer for a harp-like pluck.
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(vol * 0.25, t0);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    osc2.connect(g2).connect(musicBus);
    osc2.start(t0);
    osc2.stop(t0 + 0.55);
  }

  function padChord(freqs, t0, dur = 7) {
    for (const f of freqs) {
      for (const det of [-4, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        osc.detune.value = det;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(0.028, t0 + 1.8);
        gain.gain.setValueAtTime(0.028, t0 + dur - 1.8);
        gain.gain.linearRampToValueAtTime(0, t0 + dur);
        osc.connect(gain).connect(musicBus);
        osc.start(t0);
        osc.stop(t0 + dur + 0.1);
      }
    }
  }

  function startWaves() {
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.98 + white * 0.02;
      data[i] = last * 6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.14;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.06;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(musicBus);
    src.start();
    lfo.start();
  }

  function scheduleBgm() {
    if (!ctx) return;
    const STEP_DUR = 0.52; // eighth-note-ish at a calm tempo
    while (nextNoteTime < ctx.currentTime + 0.6) {
      const idx = MELODY[step % MELODY.length];
      // Rest every 16th step for breathing room; sparse sparkle note on some bars.
      if (step % 16 !== 15) pluck(SCALE[idx], nextNoteTime, step % 4 === 0 ? 0.17 : 0.12);
      if (step % 32 === 0) padChord(CHORDS[Math.floor(step / 32) % CHORDS.length], nextNoteTime, 16.6);
      nextNoteTime += STEP_DUR;
      step += 1;
    }
  }

  function startBgm() {
    if (bgmTimer || !ensure() || !ctx) return;
    startWaves();
    nextNoteTime = ctx.currentTime + 0.1;
    step = 0;
    scheduleBgm();
    bgmTimer = setInterval(scheduleBgm, 240);
  }

  function bell(freq, delay = 0, vol = 0.18) {
    tone(freq, 1.1, 'sine', vol, null, delay);
    tone(freq * 2.76, 0.5, 'sine', vol * 0.35, null, delay);
    tone(freq * 5.4, 0.22, 'sine', vol * 0.12, null, delay);
  }

  const sounds = {
    pickup() { tone(659.25, 0.14, 'sine', 0.16); tone(987.77, 0.2, 'sine', 0.12, null, 0.07); },
    beacon() { bell(587.33, 0, 0.2); bell(880.0, 0.12, 0.14); },
    exitopen() { bell(392.0, 0, 0.16); bell(587.33, 0.15, 0.16); bell(783.99, 0.3, 0.14); },
    foghorn() { tone(174, 1.6, 'sine', 0.13, 164); tone(87, 1.6, 'triangle', 0.09, 82); },
    freeze() { tone(1568, 0.2, 'sine', 0.1, 2093); tone(1046.5, 0.3, 'sine', 0.08, null, 0.04); noiseBurst(0.08, 0.05, 4000, 'highpass'); },
    place() { noiseBurst(0.06, 0.14, 3200, 'bandpass'); tone(1174.66, 0.22, 'sine', 0.1, null, 0.02); tone(1760, 0.14, 'sine', 0.05, null, 0.05); },
    rotate() { tone(880, 0.1, 'triangle', 0.1, 1174.66); noiseBurst(0.05, 0.06, 2600, 'bandpass'); },
    retrieve() { tone(1174.66, 0.14, 'sine', 0.1, 783.99); },
    deny() { tone(180, 0.1, 'square', 0.06, 150); },
    petrify() { noiseBurst(0.2, 0.22, 1100, 'lowpass', 0, null, 300); noiseBurst(0.12, 0.14, 2600, 'bandpass', 0.05); tone(220, 0.26, 'sine', 0.14, 65); },
    hurt() { noiseBurst(0.45, 0.2, 900, 'lowpass', 0, null, 250); tone(392, 0.3, 'sawtooth', 0.1, 185); tone(415, 0.3, 'sawtooth', 0.08, 196, 0.02); tone(120, 0.4, 'sine', 0.12, 60, 0.05); },
    gate() { noiseBurst(0.5, 0.09, 500, 'lowpass', 0, null, 900); tone(146.83, 0.4, 'sine', 0.07, 98); },
    bridge() { tone(261.63, 0.2, 'triangle', 0.08, 196); noiseBurst(0.15, 0.05, 700); },
    exitlocked() { tone(220, 0.16, 'triangle', 0.1, 196); },
    tick() { tone(1250, 0.05, 'square', 0.055); },
    oilEmpty() { tone(392, 0.5, 'sine', 0.14, 311); tone(311.13, 0.7, 'sine', 0.12, 233, 0.18); },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => tone(n, 0.34, 'triangle', 0.16, null, i * 0.1));
      bell(1046.5, 0.45, 0.16);
      tone(261.63, 0.9, 'sine', 0.1, null, 0.08);
      tone(130.81, 1.1, 'sine', 0.08, null, 0.3);
    },
    lose() {
      const notes = [392.0, 329.63, 261.63, 196.0];
      notes.forEach((n, i) => tone(n, 0.42, 'triangle', 0.15, null, i * 0.16));
      tone(98.0, 1.0, 'sine', 0.12, 82, 0.62);
      noiseBurst(0.6, 0.06, 400, 'lowpass', 0.6, null, 150);
    },
    click() { tone(720, 0.06, 'sine', 0.07); noiseBurst(0.03, 0.03, 3000, 'highpass'); },
  };

  return {
    ensure,
    startAmbient: startBgm,
    play(name) { const fn = sounds[name]; if (fn) fn(); },
    setMuted(value) { this.setSfxMuted(value); this.setMusicMuted(value); },
    setSfxMuted(value) {
      sfxMuted = value;
      if (sfxBus && ctx) sfxBus.gain.setValueAtTime(value ? 0 : 0.6, ctx.currentTime);
    },
    setMusicMuted(value) {
      musicMuted = value;
      if (musicBus && ctx) musicBus.gain.setValueAtTime(value ? 0 : 0.5, ctx.currentTime);
    },
    get muted() { return sfxMuted; },
    get sfxMuted() { return sfxMuted; },
    get musicMuted() { return musicMuted; },
    unlock() { if (ensure()) startBgm(); },
  };
}
