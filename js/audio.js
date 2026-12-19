// Tone.js 音效：環境和弦、白天鳥鳴／夜晚蟲鳴、介面音效、鐘聲（西敏寺鐘聲）、喇叭、籃球彈跳、人物說話
// 瀏覽器規定要使用者互動後才能發聲，所以 Tone 在按下「開始參觀」後才載入。
export function createSound(world) {
  let Tone = null, ready = false, muted = true;
  let S = {};

  async function start() {
    if (ready) { setMuted(false); return; }
    try {
      Tone = await import('tone');
      await Tone.start();
    } catch (e) { console.warn('Tone.js 無法啟動', e); return; }
    const master = new Tone.Volume(-6).toDestination();
    const reverb = new Tone.Reverb({ decay: 4, wet: 0.35 }).connect(master);
    S.master = master;
    S.pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'sine' }, envelope: { attack: 2, decay: 1, sustain: 0.6, release: 3 }, volume: -24 }).connect(reverb);
    S.ui = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.1 }, volume: -12 }).connect(master);
    S.bell = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 3.01, modulationIndex: 12, envelope: { attack: 0.002, decay: 2.5, sustain: 0, release: 2 }, modulationEnvelope: { attack: 0.002, decay: 1.2, sustain: 0, release: 0.5 }, volume: -14 }).connect(reverb);
    S.voice = new Tone.Synth({ oscillator: { type: 'square8' }, envelope: { attack: 0.005, decay: 0.07, sustain: 0, release: 0.02 }, volume: -22 }).connect(master);
    S.bird = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.01, decay: 0.08, sustain: 0, release: 0.05 }, volume: -26 }).connect(reverb);
    S.cricket = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.002, decay: 0.03, sustain: 0, release: 0.02 }, volume: -34 }).connect(master);
    S.horn = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'sawtooth' }, envelope: { attack: 0.02, decay: 0.1, sustain: 0.8, release: 0.1 }, volume: -20 }).connect(master);
    S.thud = new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 4, envelope: { attack: 0.001, decay: 0.25, sustain: 0 }, volume: -10 }).connect(master);
    S.noise = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.05, decay: 0.6, sustain: 0 }, volume: -20 }).connect(new Tone.Filter(1800, 'lowpass').connect(master));
    S.metal = new Tone.MetalSynth({ envelope: { decay: 0.4, release: 0.2 }, harmonicity: 5.1, resonance: 3000, volume: -30 }).connect(master);

    // 環境和弦：Cmaj7 → Am7 → Fmaj7 → G6，慢慢循環
    const chords = [['C3', 'E4', 'G4', 'B4'], ['A2', 'C4', 'E4', 'G4'], ['F2', 'A3', 'C4', 'E4'], ['G2', 'B3', 'D4', 'E4']];
    let ci = 0;
    new Tone.Loop(time => { S.pad.triggerAttackRelease(chords[ci++ % 4], '1m', time); }, '1m').start(0);
    new Tone.Loop(time => {
      if (world.night > 0.5) { for (let i = 0; i < 3; i++) S.cricket.triggerAttackRelease(4200 + Math.random() * 300, 0.02, time + i * 0.06); }
      else if (Math.random() < 0.6) { const f = 2400 + Math.random() * 1600; for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) S.bird.triggerAttackRelease(f + i * 180 * (Math.random() < 0.5 ? 1 : -1), 0.05, time + i * 0.09); }
    }, 1.7).start(0.5);
    Tone.Transport.bpm.value = 60;
    Tone.Transport.start();
    ready = true;
    setMuted(false);
  }

  function setMuted(m) {
    muted = m;
    if (S.master) S.master.mute = m;
    world.hud?.setSound(!m && ready);
  }

  // 依距離降低音量（遠處的籃球聲不要太吵）
  const near = (d) => (d == null ? 1 : Math.max(0, 1 - d / 80));

  function play(name, arg) {
    if (!ready || muted) return;
    const now = Tone.now();
    try {
      switch (name) {
        case 'click': S.ui.triggerAttackRelease('E6', 0.06, now); break;
        case 'blip': S.ui.triggerAttackRelease(['C6', 'D6', 'E6', 'G6', 'A6'][(arg || 0) % 5], 0.06, now); break;
        case 'station': S.bell.triggerAttackRelease(['G5'], 0.6, now); S.bell.triggerAttackRelease(['C6'], 0.8, now + 0.18); break;
        case 'bell': {
          // 西敏寺鐘聲（學校上下課鐘聲）
          const seq = ['E5', 'C5', 'D5', 'G4', 'G4', 'D5', 'E5', 'C5'];
          seq.forEach((n, i) => S.bell.triggerAttackRelease(n, 1.2, now + i * 0.6 + (i >= 4 ? 0.4 : 0)));
          break;
        }
        case 'horn': S.horn.triggerAttackRelease(['A3', 'C#4'], 0.35, now); S.horn.triggerAttackRelease(['A3', 'C#4'], 0.5, now + 0.45); break;
        case 'beep': S.ui.triggerAttackRelease('A5', 0.08, now); S.ui.triggerAttackRelease('A5', 0.08, now + 0.15); break;
        case 'bounce': { const v = near(arg); if (v > 0.05) S.thud.triggerAttackRelease('G1', 0.1, now, v); break; }
        case 'swish': { const v = near(arg); if (v > 0.05) S.noise.triggerAttackRelease(0.25, now, v * 0.6); break; }
        case 'cheer': ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => S.ui.triggerAttackRelease(n, 0.12, now + i * 0.09)); break;
        case 'gate': S.metal.triggerAttackRelease('C2', 0.3, now); S.noise.triggerAttackRelease(1.2, now + 0.05, 0.4); break;
        case 'splash': S.noise.triggerAttackRelease(1.0, now, 0.8); break;
        case 'whoosh': S.noise.triggerAttackRelease(0.7, now, 0.5); break;
        case 'talk': {
          const n = Math.min(14, Math.max(4, (arg || 10) / 4 | 0));
          for (let i = 0; i < n; i++) S.voice.triggerAttackRelease(260 + Math.random() * 220, 0.05, now + i * 0.075);
          break;
        }
        case 'night': S.pad.triggerAttackRelease(['A3', 'C4', 'E4'], 1.5, now); break;
      }
    } catch (e) { /* 同一時間觸發太多聲音時忽略 */ }
  }

  return {
    start, play,
    get ready() { return ready; },
    get muted() { return muted; },
    toggle() { if (!ready) return start(); setMuted(!muted); },
  };
}
