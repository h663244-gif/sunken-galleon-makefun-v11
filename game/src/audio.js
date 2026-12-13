// Sound with no files: short WebAudio oscillator notes only, made on the first user
// gesture (browsers need one). Bubble blips, key chimes, a current whoosh, a bump
// thud and a win arpeggio. Mute toggles everything off.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
    } catch {
      return false;
    }
    return true;
  }

  function note(freq, seconds, type, volume, slideTo) {
    if (muted || !ensure() || context === null) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function play(name) {
    if (muted) return;
    if (name === 'bubble') note(660, 0.18, 'sine', 0.12, 990);
    else if (name === 'key') {
      note(880, 0.12, 'triangle', 0.14);
      setTimeout(() => note(1320, 0.2, 'triangle', 0.12), 70);
    } else if (name === 'current') note(300, 0.3, 'sine', 0.08, 720);
    else if (name === 'bump') note(110, 0.14, 'square', 0.1, 70);
    else if (name === 'ping') note(1200, 0.35, 'sine', 0.08, 500);
    else if (name === 'win') {
      [523, 659, 784, 1047].forEach((freq, i) => {
        setTimeout(() => note(freq, 0.28, 'triangle', 0.14), i * 110);
      });
    } else if (name === 'dead') note(220, 0.5, 'sawtooth', 0.08, 55);
    else if (name === 'click') note(520, 0.06, 'sine', 0.07);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { play, ensure, toggleMute, isMuted: () => muted };
}
