/**
 * ゲーム全編で流す、サイバーパンク風の手続き的(procedural)BGM。
 * 既存の作曲済み音源ファイル(mp3/wav)を用意する代わりに、Web Audio APIのオシレーター/
 * フィルター/ディレイだけで「キック+ハイハット+ベース+アルペジオ+パッド」の4層ループを
 * その場で合成して鳴らし続ける。素材ファイルを持たないため軽量で、ループ境界の継ぎ目もない。
 *
 * 実装は標準的な「先読みスケジューラ」パターン(Chris Wilson, "A Tale of Two Clocks")に
 * 従う: setIntervalの粒度(LOOKAHEAD_MS)で頻繁に起こし、実際の発音時刻(AudioContextの
 * currentTime)より少し先(SCHEDULE_AHEAD_TIME)までのノートをまとめて予約する。
 * setTimeoutだけで1音ずつ鳴らすとテンポがふらつくため、この二重ループが必須になる。
 */

const BPM = 104;
const SECONDS_PER_BEAT = 60 / BPM;
const STEPS_PER_BEAT = 4; // 16分音符単位
const STEP_DURATION = SECONDS_PER_BEAT / STEPS_PER_BEAT;
const STEPS_PER_BAR = STEPS_PER_BEAT * 4;
const BARS_PER_PHRASE = 2;
const STEPS_PER_PHRASE = STEPS_PER_BAR * BARS_PER_PHRASE;

const SCHEDULE_AHEAD_TIME = 0.12; // 秒。この先までのノートを毎回まとめて予約する。
const LOOKAHEAD_MS = 25; // このミリ秒間隔でスケジューラを起こす。

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function noteFreq(note: string, octave: number): number {
  const idx = NOTE_NAMES.indexOf(note);
  const semitonesFromA4 = idx + (octave - 4) * 12 - 9;
  return 440 * Math.pow(2, semitonesFromA4 / 12);
}

// Aマイナー主体の、うねるようなシンコペーションのベースパターン(1フレーズ=32ステップ分)。
// null = 休符。ダークで駆動感のあるシンセウェイブ/サイバーパンク調を意図している。
const BASS_PATTERN: (number | null)[] = [
  noteFreq("A", 2), null, null, noteFreq("A", 2), null, null, noteFreq("G", 2), null,
  null, noteFreq("A", 2), null, null, noteFreq("E", 2), null, null, null,
  noteFreq("A", 2), null, null, noteFreq("A", 2), null, null, noteFreq("F", 2), null,
  null, noteFreq("G", 2), null, null, noteFreq("E", 2), null, null, null,
];

// 高音のアルペジオ(Amの9thを含む上物)。8分音符刻みで16ステップごとに循環させる。
const ARP_PATTERN: (number | null)[] = [
  noteFreq("A", 4), null, noteFreq("C", 5), null, noteFreq("E", 5), null, noteFreq("C", 5), null,
  noteFreq("B", 4), null, noteFreq("E", 5), null, noteFreq("A", 5), null, noteFreq("E", 5), null,
];

const KICK_STEPS = new Set([0, 4, 8, 12, 16, 20, 24, 28]);
const HAT_STEPS = new Set([2, 6, 10, 14, 18, 22, 26, 30]);
const HAT_ACCENT_STEPS = new Set([2, 18]);

/** ディレイ/リバーブ用の減衰ノイズインパルス応答を生成する(素材ファイル不要)。 */
function buildImpulseResponse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export class BgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private schedulerId: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private muted = false;
  private started = false;
  /** タイトル画面のmp3(title-theme.mp3)からゲームプレイBGMへ実際に音を出す(reveal)まではtrue。 */
  private revealed = false;

  private arpDelay: DelayNode | null = null;
  private reverbSend: ConvolverNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private padOscillators: OscillatorNode[] = [];

  get isMuted(): boolean {
    return this.muted;
  }

  /**
   * タイトル画面のENTERタップ等、ユーザー操作の直後に呼ぶこと(AudioContextはユーザー操作なしに
   * 鳴らせないブラウザ制限があるため)。**音量0(無音)の状態でスケジューラだけ起動する**。
   * タイトル画面では別途mp3(title-theme.mp3)を再生するため、このゲームプレイ用BGMは
   * `reveal()`が呼ばれるまで実際には聞こえない。無音であっても先にAudioContextを生成・起動
   * しておくことで、実際に音を出す(reveal)タイミングが最初のユーザー操作から離れていても
   * (ブラウザの自動再生制限に阻まれず)確実に鳴らせるようにしている。
   */
  start(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    this.started = true;

    const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const ctx = new AudioContextCtor();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0; // revealed()が呼ばれるまでは常に無音
    master.connect(ctx.destination);
    this.masterGain = master;

    // アルペジオ用のショートディレイ(空間的な広がりを出すサイバーパンクらしいエコー)。
    const arpDelay = ctx.createDelay(1.0);
    arpDelay.delayTime.value = STEP_DURATION * 3;
    const arpDelayFeedback = ctx.createGain();
    arpDelayFeedback.gain.value = 0.32;
    arpDelay.connect(arpDelayFeedback);
    arpDelayFeedback.connect(arpDelay);
    arpDelay.connect(master);
    this.arpDelay = arpDelay;

    // パッド/アルペジオにうっすらかける簡易リバーブ(生成したノイズ減衰をインパルス応答に使う)。
    const reverb = ctx.createConvolver();
    reverb.buffer = buildImpulseResponse(ctx, 2.2, 2.5);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.22;
    reverb.connect(reverbGain);
    reverbGain.connect(master);
    this.reverbSend = reverb;

    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = "lowpass";
    bassFilter.frequency.value = 420;
    bassFilter.Q.value = 4;
    bassFilter.connect(master);
    this.bassFilter = bassFilter;

    this.startPad(ctx, master, reverb);

    this.nextStepTime = ctx.currentTime + 0.05;
    this.currentStep = 0;
    this.schedulerId = setInterval(() => this.scheduler(), LOOKAHEAD_MS);

    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  /** タイトル画面のmp3からこのゲームプレイBGMへ切り替える瞬間に呼ぶ。ミュート中でなければ音量をフェードインする。 */
  reveal(): void {
    this.revealed = true;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.6);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted || !this.revealed ? 0 : 0.5;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  private onVisibilityChange = (): void => {
    if (!this.ctx) return;
    if (document.hidden) {
      void this.ctx.suspend();
    } else {
      void this.ctx.resume();
    }
  };

  private scheduler(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_TIME) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += STEP_DURATION;
      this.currentStep = (this.currentStep + 1) % STEPS_PER_PHRASE;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (KICK_STEPS.has(step)) this.playKick(time);
    if (HAT_STEPS.has(step)) this.playHat(time, HAT_ACCENT_STEPS.has(step));

    const bassNote = BASS_PATTERN[step % BASS_PATTERN.length];
    if (bassNote) this.playBassNote(time, bassNote);

    const arpNote = ARP_PATTERN[step % ARP_PATTERN.length];
    if (arpNote) this.playArpNote(time, arpNote);
  }

  private playKick(time: number): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.1);
    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private playHat(time: number, accent: boolean): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;
    const bufferSize = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(accent ? 0.22 : 0.11, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start(time);
    noise.stop(time + 0.05);
  }

  private playBassNote(time: number, freq: number): void {
    const ctx = this.ctx;
    const filter = this.bassFilter;
    if (!ctx || !filter) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.55, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + STEP_DURATION * 2.6);

    // フィルターカットオフを軽く動かして、シンセベース特有の「うねり」を出す。
    filter.frequency.cancelScheduledValues(time);
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(320, time + STEP_DURATION * 2.4);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(time);
    osc.stop(time + STEP_DURATION * 2.8);
  }

  private playArpNote(time: number, freq: number): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    const delay = this.arpDelay;
    const reverb = this.reverbSend;
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.09, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + STEP_DURATION * 1.6);

    osc.connect(gain);
    gain.connect(master);
    if (delay) gain.connect(delay);
    if (reverb) gain.connect(reverb);
    osc.start(time);
    osc.stop(time + STEP_DURATION * 1.8);
  }

  /** Amの持続コード。フレーズ全体を覆う、控えめなアンビエントパッド。 */
  private startPad(ctx: AudioContext, master: GainNode, reverb: ConvolverNode): void {
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 900;
    padFilter.connect(padGain);
    padGain.connect(master);
    padGain.connect(reverb);

    const padNotes = [noteFreq("A", 3), noteFreq("C", 4), noteFreq("E", 4)];
    for (const freq of padNotes) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(padFilter);
      osc.start();
      this.padOscillators.push(osc);
    }

    // 極めてゆっくりしたLFOでフィルターカットオフを揺らし、静かな呼吸感を出す。
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();
    this.padOscillators.push(lfo);
  }

  /** BGMを完全に停止し、AudioContextを解放する(現状ゲーム中に呼ぶ場面はないが、後片付け用に用意)。 */
  stop(): void {
    if (this.schedulerId != null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    for (const osc of this.padOscillators) osc.stop();
    this.padOscillators = [];
    void this.ctx?.close();
    this.ctx = null;
    this.started = false;
    this.revealed = false;
  }
}
