// All sound is synthesized with Web Audio — no audio files. Two independent buses:
// a music bus (layered BGM: pentatonic plucked melody + soft pad chords + harbor wash,
// started after the first user gesture) and an SFX bus (bells, metal, water, cracks,
// splashes, locks, ticks, and distinct win / lose stingers). Music and SFX mute separately.
// Floor ambience: each of the 8 floors retunes the harbor wash, a low drone, the pad
// root and a distant bell, so climbing the tower is audible. Beacon chords grow by
// one chord tone per lit beacon (see beaconChordFor). Master compressor + harbor
// echo glue everything; ambient gains stay low so nothing clips or jumps.

// Per-floor ambient parameters. waveHz/waveGain/lfoHz shape the harbor wash,
// droneHz/droneGain the floor's low root, padShift transposes the pad chords,
// bellEvery/bellHz schedule a distant harbor bell (in BGM steps), pluck scales
// melody volume. Higher floors: faster wash, lower drone, brighter bell.
export const FLOOR_AMBIENCE = [
  { name: 'First Crossing', waveHz: 420, waveGain: 0.14, lfoHz: 0.11, droneHz: 73.42, droneGain: 0.020, padShift: 1.0, bellEvery: 64, bellHz: 587.33, pluck: 1.0 },
  { name: 'Keeper Tools', waveHz: 380, waveGain: 0.13, lfoHz: 0.09, droneHz: 65.41, droneGain: 0.022, padShift: 0.9439, bellEvery: 56, bellHz: 523.25, pluck: 0.95 },
  { name: 'Current Channels', waveHz: 560, waveGain: 0.15, lfoHz: 0.17, droneHz: 82.41, droneGain: 0.018, padShift: 1.0595, bellEvery: 48, bellHz: 659.25, pluck: 1.05 },
  { name: 'Whirlpool Reach', waveHz: 300, waveGain: 0.16, lfoHz: 0.07, droneHz: 55.0, droneGain: 0.026, padShift: 0.8909, bellEvery: 72, bellHz: 440.0, pluck: 0.9 },
  { name: 'Brazier Isles', waveHz: 460, waveGain: 0.12, lfoHz: 0.13, droneHz: 69.3, droneGain: 0.02, padShift: 1.1225, bellEvery: 52, bellHz: 698.46, pluck: 1.0 },
  { name: 'Crow Storm', waveHz: 720, waveGain: 0.15, lfoHz: 0.23, droneHz: 61.74, droneGain: 0.024, padShift: 0.8409, bellEvery: 40, bellHz: 783.99, pluck: 0.92 },
  { name: 'Prism Deep', waveHz: 640, waveGain: 0.11, lfoHz: 0.19, droneHz: 87.31, droneGain: 0.016, padShift: 1.1892, bellEvery: 44, bellHz: 880.0, pluck: 1.08 },
  { name: 'The Hundredfold Dawn', waveHz: 500, waveGain: 0.13, lfoHz: 0.15, droneHz: 98.0, droneGain: 0.02, padShift: 1.2599, bellEvery: 36, bellHz: 1046.5, pluck: 1.12 },
];

// Beacon chord progression: the lit count adds chord tones over a D root
// (D - A - F# - C# - E - B), and lighting the last beacon lifts the root an
// octave. Returns frequencies low-to-high; volume per tone shrinks as it grows.
const BEACON_TONES = [293.66, 440.0, 369.99, 554.37, 659.25, 493.88];
export function beaconChordFor(lit, total = 6) {
  const n = Math.max(1, Math.min(BEACON_TONES.length, lit || 1));
  const tones = BEACON_TONES.slice(0, n);
  if (total > 0 && lit >= total) tones.push(587.33);
  return tones.sort((a, b) => a - b);
}
export function createAudio() {
  let ctx = null;
  let musicBus = null;
  let sfxBus = null;
  let musicMuted = false;
  let sfxMuted = false;
  let bgmTimer = null;
  let nextNoteTime = 0;
  let step = 0;
  let floorIdx = 0;
  let ambient = null; // { waveFilter, waveGain, waveLfo, waveLfoGain, drone, droneGain }

  // D-major pentatonic melody (Hz), a gentle random-walk pattern; pads cycle D–A–Bm–G.
  const SCALE = [293.66, 369.99, 440.0, 493.88, 587.33, 739.99, 880.0];
  const MELODY = [4, 3, 2, 3, 1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 2];
  const CHORDS = [[146.83, 220.0, 293.66], [110.0, 164.81, 220.0], [123.47, 185.0, 246.94], [98.0, 146.83, 196.0]];

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    if (typeof window === 'undefined') return false; // headless tests: silent no-op
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    // Master glue: a gentle compressor so layered bells + BGM never clip or jump.
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -18;
    master.knee.value = 18;
    master.ratio.value = 4;
    master.attack.value = 0.004;
    master.release.value = 0.24;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicMuted ? 0 : 0.5;
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxMuted ? 0 : 0.6;
    sfxBus.connect(master);
    // Harbor echo: a quiet feedback delay every SFX also feeds, for stone-and-water space.
    const echo = ctx.createDelay(0.6);
    echo.delayTime.value = 0.19;
    const echoGain = ctx.createGain();
    echoGain.gain.value = 0.16;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2600;
    sfxBus.connect(echo);
    echo.connect(echoFilter).connect(echoGain).connect(master);
    echoGain.connect(echo);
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
    const amb = FLOOR_AMBIENCE[floorIdx];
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
    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'lowpass';
    waveFilter.frequency.value = amb.waveHz;
    const waveGain = ctx.createGain();
    waveGain.gain.value = amb.waveGain;
    const waveLfo = ctx.createOscillator();
    waveLfo.frequency.value = amb.lfoHz;
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = amb.waveGain * 0.43;
    waveLfo.connect(waveLfoGain).connect(waveGain.gain);
    src.connect(waveFilter).connect(waveGain).connect(musicBus);
    src.start();
    waveLfo.start();
    // Floor drone: a barely-there sine root under the pads.
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = amb.droneHz;
    const droneGain = ctx.createGain();
    droneGain.gain.value = amb.droneGain;
    drone.connect(droneGain).connect(musicBus);
    drone.start();
    ambient = { waveFilter, waveGain, waveLfo, waveLfoGain, drone, droneGain };
  }

  // Retune the ambient layer to a floor, gliding every parameter so a floor
  // change is a slow tide-turn, never a jump. Safe before the context exists.
  function setFloor(index) {
    floorIdx = Math.max(0, Math.min(FLOOR_AMBIENCE.length - 1, Math.floor(index) || 0));
    if (!ctx || !ambient) return;
    const amb = FLOOR_AMBIENCE[floorIdx];
    const t = ctx.currentTime;
    const tau = 1.4;
    ambient.waveFilter.frequency.setTargetAtTime(amb.waveHz, t, tau);
    ambient.waveGain.gain.setTargetAtTime(amb.waveGain, t, tau);
    ambient.waveLfo.frequency.setTargetAtTime(amb.lfoHz, t, tau);
    ambient.waveLfoGain.gain.setTargetAtTime(amb.waveGain * 0.43, t, tau);
    ambient.drone.frequency.setTargetAtTime(amb.droneHz, t, tau);
    ambient.droneGain.gain.setTargetAtTime(amb.droneGain, t, tau);
  }

  function scheduleBgm() {
    if (!ctx) return;
    const STEP_DUR = 0.52; // eighth-note-ish at a calm tempo
    while (nextNoteTime < ctx.currentTime + 0.6) {
      const idx = MELODY[step % MELODY.length];
      // Rest every 16th step for breathing room; sparse sparkle note on some bars.
      const amb = FLOOR_AMBIENCE[floorIdx];
      if (step % 16 !== 15) pluck(SCALE[idx], nextNoteTime, (step % 4 === 0 ? 0.17 : 0.12) * amb.pluck);
      // Bass root under each bar + a soft fifth answer on alternate bars.
      const chord = CHORDS[Math.floor(step / 32) % CHORDS.length];
      if (step % 16 === 0) pluck(chord[0] / 2, nextNoteTime, 0.14);
      if (step % 32 === 20) pluck(SCALE[idx] * 1.5, nextNoteTime, 0.055);
      if (step % 32 === 0) padChord(chord.map((f) => f * amb.padShift), nextNoteTime, 16.6);
      // Distant harbor bell, on the floor's own period, through the music bus.
      if (step > 0 && step % amb.bellEvery === 0) bell(amb.bellHz, nextNoteTime - ctx.currentTime, 0.035, musicBus);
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

  function bell(freq, delay = 0, vol = 0.18, bus = null) {
    tone(freq, 1.1, 'sine', vol, null, delay, bus);
    tone(freq * 2.76, 0.5, 'sine', vol * 0.35, null, delay, bus);
    tone(freq * 5.4, 0.22, 'sine', vol * 0.12, null, delay, bus);
  }

  const sounds = {
    pickup() { tone(659.25, 0.14, 'sine', 0.16); tone(987.77, 0.2, 'sine', 0.12, null, 0.07); tone(1318.5, 0.16, 'sine', 0.07, null, 0.13); noiseBurst(0.12, 0.04, 900, 'bandpass', 0, null, 2400); },
    beacon(opts = {}) {
      // Chord grows with the lit count; per-tone volume shrinks so the full
      // chord is richer, not louder. Final beacon lifts the root an octave.
      const tones = beaconChordFor(opts.lit ?? 1, opts.total ?? 6);
      tone(98, 0.5, 'sine', 0.2, 65);
      const vol = 0.17 / Math.sqrt(tones.length);
      tones.forEach((f, i) => bell(f * 2, i * 0.09, vol));
      noiseBurst(0.3, 0.04, 5000, 'highpass', 0.05);
    },
    exitopen() { bell(392.0, 0, 0.16); bell(587.33, 0.15, 0.16); bell(783.99, 0.3, 0.14); },
    foghorn() { tone(174, 1.6, 'sine', 0.13, 164); tone(87, 1.6, 'triangle', 0.09, 82); },
    freeze() { tone(1568, 0.2, 'sine', 0.1, 2093); tone(1046.5, 0.3, 'sine', 0.08, null, 0.04); noiseBurst(0.08, 0.05, 4000, 'highpass'); },
    place() { noiseBurst(0.06, 0.14, 3200, 'bandpass'); tone(1174.66, 0.22, 'sine', 0.1, null, 0.02); tone(1760, 0.14, 'sine', 0.05, null, 0.05); },
    rotate() { tone(880, 0.1, 'triangle', 0.1, 1174.66); noiseBurst(0.05, 0.06, 2600, 'bandpass'); },
    retrieve() { tone(1174.66, 0.14, 'sine', 0.1, 783.99); },
    deny() { tone(180, 0.1, 'square', 0.06, 150); },
    petrify() { noiseBurst(0.2, 0.22, 1100, 'lowpass', 0, null, 300); noiseBurst(0.12, 0.14, 2600, 'bandpass', 0.05); tone(220, 0.26, 'sine', 0.14, 65); },
    hurt() { noiseBurst(0.6, 0.16, 1400, 'bandpass', 0, null, 300); noiseBurst(0.45, 0.2, 900, 'lowpass', 0, null, 250); tone(392, 0.3, 'sawtooth', 0.1, 185); tone(415, 0.3, 'sawtooth', 0.08, 196, 0.02); tone(120, 0.4, 'sine', 0.12, 60, 0.05); },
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
    flare() { noiseBurst(0.5, 0.16, 900, 'bandpass', 0, null, 3200); tone(880, 0.4, 'sine', 0.1, 1760, 0.05); bell(1318.5, 0.22, 0.1); },
    anchor() { tone(196, 0.5, 'triangle', 0.16, 98); noiseBurst(0.3, 0.12, 600, 'lowpass', 0, null, 220); bell(587.33, 0.12, 0.08); },
    flarePickup() { tone(784, 0.12, 'sine', 0.14); tone(1174.66, 0.18, 'sine', 0.12, null, 0.06); },
    anchorPickup() { tone(523.25, 0.14, 'triangle', 0.14); tone(783.99, 0.2, 'triangle', 0.12, null, 0.07); },
    compass() { bell(1046.5, 0, 0.14); bell(1567.98, 0.14, 0.1); tone(2093, 0.3, 'sine', 0.06, null, 0.2); },
    click() { tone(720, 0.06, 'sine', 0.07); noiseBurst(0.03, 0.03, 3000, 'highpass'); },
    brazier() { noiseBurst(0.35, 0.1, 700, 'bandpass', 0, null, 1800); bell(659.25, 0.1, 0.1); },
    crow() { tone(1400, 0.16, 'sawtooth', 0.07, 700); tone(1100, 0.2, 'sawtooth', 0.06, 550, 0.1); noiseBurst(0.25, 0.1, 1600, 'bandpass'); },
    key() { bell(1174.66, 0, 0.12); bell(1567.98, 0.1, 0.12); tone(2093, 0.25, 'sine', 0.05, null, 0.18); },
    chain() { noiseBurst(0.3, 0.14, 2400, 'bandpass'); tone(196, 0.4, 'triangle', 0.12, 98, 0.05); bell(783.99, 0.22, 0.1); },
    chainlocked() { noiseBurst(0.12, 0.12, 1800, 'bandpass'); tone(220, 0.16, 'triangle', 0.09, 185, 0.04); },
  };

  return {
    ensure,
    startAmbient: startBgm,
    play(name, opts) { const fn = sounds[name]; if (fn) fn(opts); },
    setFloor,
    get floor() { return floorIdx; },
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
