/**
 * Audio Engine: Handles Web Speech API (TTS), Lip-sync Analyser,
 * Custom audio upload, and Web Audio mixing for video recording.
 */
class AudioEngine {
  constructor(onVolumeUpdate, onWordBoundary) {
    this.onVolumeUpdate = onVolumeUpdate; // callback(volume 0..1)
    this.onWordBoundary = onWordBoundary; // callback(wordIndex)

    // Web Audio API context
    window.AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = null;
    this.analyser = null;
    this.destination = null; // Stream destination for MediaRecorder
    this.bgmGainNode = null;
    this.ttsGainNode = null;

    // TTS state
    this.synth = window.speechSynthesis;
    this.voices = [];
    this.currentUtterance = null;
    this.rate = 1.0;
    this.pitch = 1.0;
    this.selectedVoice = null;

    // BGM state
    this.bgmAudio = null;
    this.isBgmPlaying = false;
    this.bgmVolume = 0.25;

    // Synthetic Lo-Fi Beat generator (if no custom MP3)
    this.isSynthBeatActive = false;
    this.synthBeatTimer = null;

    this.initVoices();
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.destination = this.ctx.createMediaStreamDestination();

      // Analyser for mouth lip-sync
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.4;

      // Gains
      this.ttsGainNode = this.ctx.createGain();
      this.ttsGainNode.gain.value = 1.0;
      this.ttsGainNode.connect(this.analyser);
      this.analyser.connect(this.destination);
      this.analyser.connect(this.ctx.destination); // Play to speakers

      this.bgmGainNode = this.ctx.createGain();
      this.bgmGainNode.gain.value = this.bgmVolume;
      this.bgmGainNode.connect(this.destination);
      this.bgmGainNode.connect(this.ctx.destination);

      this.startAnalyserLoop();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  getAudioStream() {
    this.ensureContext();
    return this.destination.stream;
  }

  initVoices() {
    if (!this.synth) return;
    const load = () => {
      this.voices = this.synth.getVoices();
      // Prefer Vietnamese voice
      const viVoice = this.voices.find(v => v.lang.includes('vi') || v.lang.includes('VN'));
      if (viVoice) {
        this.selectedVoice = viVoice;
      } else {
        this.selectedVoice = this.voices[0] || null;
      }
    };

    load();
    if (this.synth.onvoiceschanged !== undefined) {
      this.synth.onvoiceschanged = load;
    }
  }

  getVietnameseVoices() {
    return this.voices.filter(v => v.lang.includes('vi') || v.lang.includes('VN'));
  }

  setVoice(voiceUri) {
    const v = this.voices.find(x => x.voiceURI === voiceUri);
    if (v) this.selectedVoice = v;
  }

  speak(text, onEnd) {
    if (!this.synth) {
      if (onEnd) onEnd();
      return;
    }

    this.stopSpeaking();
    this.ensureContext();

    const utterance = new SpeechSynthesisUtterance(text);
    if (this.selectedVoice) utterance.voice = this.selectedVoice;
    utterance.rate = this.rate;
    utterance.pitch = this.pitch;

    // Word boundary event for karaoke highlight
    let wordCount = 0;
    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        if (this.onWordBoundary) {
          this.onWordBoundary(wordCount);
        }
        wordCount++;
      }
    };

    // Simulate audio volume while speaking
    const speechSimInterval = setInterval(() => {
      if (this.synth.speaking) {
        const randVol = Math.random() * 0.6 + 0.35;
        if (this.onVolumeUpdate) this.onVolumeUpdate(randVol);
      } else {
        clearInterval(speechSimInterval);
      }
    }, 80);

    // Guaranteed end callback guard (prevents hanging in Chrome/Edge)
    let ended = false;
    const safeEnd = () => {
      if (ended) return;
      ended = true;
      clearTimeout(safetyTimeout);
      clearInterval(speechSimInterval);
      if (this.onVolumeUpdate) this.onVolumeUpdate(0);
      if (onEnd) onEnd();
    };

    const wordCountTotal = (text || "").trim().split(/\s+/).length;
    // Allow plenty of time for long stories/dialogues (no 15s hard cap)
    const estimatedDurationMs = Math.max(8000, Math.min(180000, (wordCountTotal / 1.8) * 1000 + 8000));
    const safetyTimeout = setTimeout(safeEnd, estimatedDurationMs);

    utterance.onend = safeEnd;
    utterance.onerror = safeEnd;

    this.currentUtterance = utterance;
    try {
      this.synth.speak(utterance);
    } catch (e) {
      console.warn("SpeechSynthesis error:", e);
      safeEnd();
    }
  }

  stopSpeaking() {
    if (this.synth && this.synth.speaking) {
      this.synth.cancel();
    }
    if (this.onVolumeUpdate) this.onVolumeUpdate(0);
  }

  startAnalyserLoop() {
    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    const check = () => {
      if (this.analyser) {
        this.analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = avg / 128.0; // 0 to ~1.0
        if (this.synth && this.synth.speaking) {
          // Keep synthetic pulse if active
        } else if (normalized > 0.05 && this.onVolumeUpdate) {
          this.onVolumeUpdate(normalized);
        }
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }

  // Load custom BGM file
  loadBgmFromFile(file) {
    this.ensureContext();
    const url = URL.createObjectURL(file);
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
    this.bgmAudio = new Audio(url);
    this.bgmAudio.loop = true;
    const source = this.ctx.createMediaElementSource(this.bgmAudio);
    source.connect(this.bgmGainNode);
  }

  playBgm() {
    if (this.bgmAudio) {
      this.ensureContext();
      this.bgmAudio.play().catch(e => console.warn(e));
      this.isBgmPlaying = true;
    } else {
      this.startSynthBeat();
    }
  }

  stopBgm() {
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
    }
    this.stopSynthBeat();
    this.isBgmPlaying = false;
  }

  setBgmVolume(val) {
    this.bgmVolume = val;
    if (this.bgmGainNode) {
      this.bgmGainNode.gain.value = val;
    }
  }

  // Built-in synthetic Lo-Fi chill beat
  startSynthBeat() {
    if (this.isSynthBeatActive) return;
    this.ensureContext();
    this.isSynthBeatActive = true;

    let beat = 0;
    const tempoMs = 450; // ~133 BPM upbeat lofi

    this.synthBeatTimer = setInterval(() => {
      if (!this.isSynthBeatActive) return;
      // Kick on 0, Snare on 2, hi-hat every beat
      if (beat % 4 === 0) this.playKick();
      if (beat % 4 === 2) this.playSnare();
      this.playHiHat();
      beat++;
    }, tempoMs);
  }

  stopSynthBeat() {
    this.isSynthBeatActive = false;
    if (this.synthBeatTimer) {
      clearInterval(this.synthBeatTimer);
      this.synthBeatTimer = null;
    }
  }

  playKick() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(35, this.ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.6 * this.bgmVolume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(this.bgmGainNode);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.12);
  }

  playSnare() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.35 * this.bgmVolume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);

    osc.connect(gain);
    gain.connect(this.bgmGainNode);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playHiHat() {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "highpass" in osc ? "square" : "sine";
    osc.frequency.setValueAtTime(8000, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.12 * this.bgmVolume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.04);

    osc.connect(gain);
    gain.connect(this.bgmGainNode);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.04);
  }
}
