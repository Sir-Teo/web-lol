import {
  isOriginalChampion,
  ORIGINAL_LINEUP,
  ORIGINAL_SLOTS,
  type OriginalSlot,
} from '../content/original-lineup';
import { LazyAhriLifecycleAudio } from './ahri-lifecycle-lazy';
import { LazyAhriRecallAudio } from './ahri-recall-lazy';
import { LazyAhriAttackAudio } from './ahri-attack-lazy';
import { LazyAhriPassiveAudio } from './ahri-passive-lazy';
import { LazyAhriSpiritRushAudio } from './ahri-spirit-rush-lazy';
import { LazyAhriFoxFireAudio } from './ahri-fox-fire-lazy';
import { LazyAhriOrbAudio } from './ahri-orb-lazy';
import { LazyAhriCharmAudio } from './ahri-charm-lazy';
import { charmAudioStates } from './ahri-charm-state';
import { LazyBaronBasicAttackAudio } from './baron-basic-lazy';
import { LazyMasterYiWujuStyleAudio } from './masteryi-e-lazy';
import { LazyMasterYiMeditateAudio } from './masteryi-w-lazy';
import { LazyMasterYiAttackAudio } from './masteryi-aa-lazy';
import { LazyMasterYiHighlanderAudio } from './masteryi-r-lazy';
import { LazyMasterYiAlphaAudio } from './masteryi-q-lazy';
import { LazyGarenBasicAttackAudio } from './garen-aa-lazy';
import { LazyGarenPerseveranceAudio } from './garen-p-lazy';
import { LuxSingularityAudio } from './lux-e';
import { luxEAudioStates } from './lux-e-state';
import { LuxBindingFlightAudio } from './lux-binding-flight';
import { LazyGarenJusticeAudio } from './garen-r-lazy';
import { LazyGarenCourageAudio } from './garen-w-lazy';
import { LazyLeonaEclipseAudio } from './leona-w-lazy';
import { LazyLeonaZenithAudio } from './leona-e-lazy';
import { LazyLeonaSolarAudio } from './leona-r-lazy';
import { LazyLeonaDaybreakAudio } from './leona-q-lazy';
import { LazyLeonaBasicAttackAudio } from './leona-aa-lazy';
import { LazyLeonaSunlightAudio } from './leona-sunlight-lazy';
import { LazyLeonaDeathAudio } from './leona-death-lazy';
import { LazyOracleAudio } from './oracle-lazy';
import { LazyGarenDecisiveStrikeAudio } from './garen-q-lazy';
import { GarenJudgmentAudio } from './garen-e';
import type { World } from '../simulation/world';
import { LUX_BINDING_CAST_AUDIO } from '../content/lux-binding-cast-audio';
import { luxBindingCastAttenuation } from './lux-binding-cast-attenuation';
import { SourceAudioVariants } from './source-audio-variants';
import { LUX_ILLUMINATION_AUDIO } from '../content/lux-illumination-audio';
import { luxIlluminationAttenuation } from './lux-illumination-attenuation';
import { LuxIlluminationVariants } from './lux-illumination-variants';
import { HAWKSHOT_FLIGHT_AUDIO } from '../content/hawkshot-flight-audio';
import { flightAudioStates } from './hawkshot-flight-state';
import { HAWKSHOT_LINGER_AUDIO } from '../content/hawkshot-linger-audio';
import { lingerAudioState, lingerFade } from './hawkshot-linger-state';
import { TICK_RATE } from '../content/rules';
import { HAWKSHOT_ARRIVAL_AUDIO } from '../content/hawkshot-arrival-audio';
import { HAWKSHOT_CAST_AUDIO } from '../content/hawkshot-cast-audio';
import {
  DEFAULT_SOUND_MIX,
  normalizeSoundMix,
  type SoundMixPreferences,
} from '../storage/sound-preference';
import type { BindingFlightStop, Projectile, ScoutVisual, SimEvent } from '../simulation/types';

const EMPTY_AUDIO_LIST: never[] = [];

/** Source Hawkshot, Light Binding, Illumination, Garen, Master Yi, Leona, Ahri, Baron and Oracle SFX,
 * routed through dedicated combat/feedback mix buses and a dynamic teamfight limiter. */
export class GameAudio {
  context: AudioContext | null = null;
  private combatContext: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private combatBus: GainNode | null = null;
  private combatCompressor: DynamicsCompressorNode | null = null;
  private feedbackBus: GainNode | null = null;
  private mixState: SoundMixPreferences = { ...DEFAULT_SOUND_MIX };
  luxE = new LuxSingularityAudio();
  private luxEWorld?: World;
  private luxETerminalStart = 0;
  private luxETerminal = false;
  bindingFlight = new LuxBindingFlightAudio();
  garenAA = new LazyGarenBasicAttackAudio();
  baronBasic = new LazyBaronBasicAttackAudio();
  ahriCharm = new LazyAhriCharmAudio();
  ahriOrb = new LazyAhriOrbAudio();
  ahriFoxFire = new LazyAhriFoxFireAudio();
  ahriSpiritRush = new LazyAhriSpiritRushAudio();
  ahriPassive = new LazyAhriPassiveAudio();
  ahriAA = new LazyAhriAttackAudio();
  ahriLifecycle = new LazyAhriLifecycleAudio();
  ahriRecall = new LazyAhriRecallAudio();
  private charmWorld?: World;
  private charmTerminalStart: number | null = null;
  masterYiAA = new LazyMasterYiAttackAudio();
  masterYiE = new LazyMasterYiWujuStyleAudio();
  masterYiW = new LazyMasterYiMeditateAudio();
  masterYiR = new LazyMasterYiHighlanderAudio();
  masterYiQ = new LazyMasterYiAlphaAudio();
  garenP = new LazyGarenPerseveranceAudio();
  private garenPTerminalWorld?: World;
  private garenPTerminalStart = 0;
  garenE = new GarenJudgmentAudio();
  garenR = new LazyGarenJusticeAudio();
  garenW = new LazyGarenCourageAudio();
  leonaW = new LazyLeonaEclipseAudio();
  leonaE = new LazyLeonaZenithAudio();
  leonaR = new LazyLeonaSolarAudio();
  leonaQ = new LazyLeonaDaybreakAudio();
  leonaAA = new LazyLeonaBasicAttackAudio();
  leonaSunlight = new LazyLeonaSunlightAudio();
  leonaDeath = new LazyLeonaDeathAudio();
  private leonaTerminalWorld?: World;
  private leonaTerminalStart = 0;
  garenQ = new LazyGarenDecisiveStrikeAudio();
  oracle = new LazyOracleAudio();
  private oracleTerminalWorld?: World;
  private oracleTerminalStart = 0;
  private audible = true;
  private paused = false;
  private resuming = false;
  private lastId: number;
  private bindingCastBuffers: AudioBuffer[] = [];
  private bindingCastVariants = new SourceAudioVariants(
    LUX_BINDING_CAST_AUDIO.variants.length,
    LUX_BINDING_CAST_AUDIO.policy.wAvoidRepeatCount
  );
  private bindingCastVoices = new Map<AudioBufferSourceNode, { x: number; y: number }>();
  bindingCastStatus: 'loading' | 'ready' | 'failed' = 'loading';
  private illuminationBuffers: AudioBuffer[] = [];
  private illuminationVariants = new LuxIlluminationVariants();
  private illuminationVoices = new Map<AudioBufferSourceNode, { x: number; y: number }>();
  illuminationStatus: 'loading' | 'ready' | 'failed' = 'loading';
  private buffers: AudioBuffer[] = [];
  private bag: number[] = [];
  private arrivalBuffer: AudioBuffer | null = null;
  private flightBuffers: AudioBuffer[] = [];
  private flightVoices = new Map<string, AudioBufferSourceNode>();
  private finishedFlight = new Set<string>();
  flightStatus: 'loading' | 'ready' | 'failed' = 'loading';
  private lingerBuffer: AudioBuffer | null = null;
  private lingerVoices = new Map<number, AudioBufferSourceNode>();
  private finishedLinger = new Set<number>();
  lingerStatus: 'loading' | 'ready' | 'failed' = 'loading';
  arrivalStatus: 'loading' | 'ready' | 'failed' = 'loading';
  private voices = new Map<AudioScheduledSourceNode, GainNode>();
  private transition = Promise.resolve();
  private sharedDecoder: OfflineAudioContext | null = null;
  sourceStatus: 'loading' | 'ready' | 'failed' = 'loading';
  private decoder(): OfflineAudioContext {
    return (this.sharedDecoder ??= new OfflineAudioContext(1, 1, 44100));
  }
  constructor(events: SimEvent[] = []) {
    // Existing events are history, including after a checkpoint restore.
    this.lastId = Math.max(0, ...events.map((event) => event.id));
  }
  get enabled(): boolean {
    return this.audible;
  }
  set enabled(value: boolean) {
    this.audible = value;
    if (!value) this.stopVoices();
  }
  get mix(): Readonly<SoundMixPreferences> {
    return this.mixState;
  }
  setMix(partial: Partial<SoundMixPreferences>): SoundMixPreferences {
    const previousLimiter = this.mixState.dynamicLimiter;
    this.mixState = normalizeSoundMix(partial, this.mixState);
    if (this.context && this.masterBus && this.combatBus && this.feedbackBus) {
      const now = this.context.currentTime;
      this.masterBus.gain.cancelScheduledValues(now);
      this.masterBus.gain.value = this.mixState.master;
      this.masterBus.gain.setValueAtTime(this.mixState.master, now);
      this.combatBus.gain.cancelScheduledValues(now);
      this.combatBus.gain.value = this.mixState.combat;
      this.combatBus.gain.setValueAtTime(this.mixState.combat, now);
      this.feedbackBus.gain.cancelScheduledValues(now);
      this.feedbackBus.gain.value = this.mixState.feedback;
      this.feedbackBus.gain.setValueAtTime(this.mixState.feedback, now);
      if (previousLimiter !== this.mixState.dynamicLimiter) this.wireCombatBus();
    }
    return { ...this.mixState };
  }
  private ensureMixBus(): void {
    const context = this.context;
    if (!context || this.masterBus) return;
    this.masterBus = context.createGain();
    this.combatBus = context.createGain();
    this.feedbackBus = context.createGain();
    if (typeof context.createDynamicsCompressor === 'function') {
      this.combatCompressor = context.createDynamicsCompressor();
      this.combatCompressor.threshold.value = -6;
      this.combatCompressor.knee.value = 12;
      this.combatCompressor.ratio.value = 4;
      this.combatCompressor.attack.value = 0.003;
      this.combatCompressor.release.value = 0.15;
      this.combatCompressor.connect(this.masterBus);
    } else {
      this.combatCompressor = null;
    }
    this.masterBus.gain.value = this.mixState.master;
    this.combatBus.gain.value = this.mixState.combat;
    this.feedbackBus.gain.value = this.mixState.feedback;
    this.masterBus.connect(context.destination);
    this.feedbackBus.connect(this.masterBus);
    this.wireCombatBus(false);
    const combatDestination = this.combatBus;
    this.combatContext = new Proxy(context, {
      get(target, prop) {
        if (prop === 'destination') return combatDestination;
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }
  private wireCombatBus(rewire = true): void {
    if (!this.combatBus || !this.masterBus) return;
    if (rewire) this.combatBus.disconnect();
    if (this.mixState.dynamicLimiter && this.combatCompressor) {
      this.combatBus.connect(this.combatCompressor);
    } else {
      this.combatBus.connect(this.masterBus);
    }
  }
  private combatDestination(): AudioNode {
    this.ensureMixBus();
    return this.combatBus ?? this.context!.destination;
  }
  private feedbackDestination(): AudioNode {
    this.ensureMixBus();
    return this.feedbackBus ?? this.context!.destination;
  }
  private routedCombatContext(): AudioContext | null {
    if (!this.context) return null;
    this.ensureMixBus();
    return this.combatContext ?? this.context;
  }
  syncWorld(world: World): void {
    this.stopVoices();
    this.lastId = Math.max(0, ...world.events.map((event) => event.id));
  }
  async dispose(): Promise<void> {
    this.stopVoices();
    this.combatBus?.disconnect();
    this.combatCompressor?.disconnect();
    this.feedbackBus?.disconnect();
    this.masterBus?.disconnect();
    this.combatBus = null;
    this.combatCompressor = null;
    this.feedbackBus = null;
    this.masterBus = null;
    this.combatContext = null;
    const context = this.context;
    this.context = null;
    if (context && context.state !== 'closed') {
      try {
        await context.close();
      } catch {
        // Ignore already-closed audio context errors during teardown.
      }
    }
  }
  async load({
    garenPresent,
    masterYiPresent,
    baronPreview,
    ahriPresent,
    prepareLux,
  }: {
    garenPresent: boolean;
    masterYiPresent: boolean;
    baronPreview: boolean;
    ahriPresent: boolean;
    prepareLux: boolean;
  }): Promise<void> {
    await Promise.all([
      ...(baronPreview ? [this.baronBasic.load()] : []),
      ...(ahriPresent
        ? [
            this.ahriCharm.load(),
            this.ahriOrb.load(),
            this.ahriFoxFire.load(),
            this.ahriSpiritRush.load(),
            this.ahriPassive.load(),
            this.ahriAA.load(),
            this.ahriLifecycle.load(),
            this.ahriRecall.load(),
          ]
        : []),
      this.loadCast(),
      this.loadArrival(),
      this.loadLinger(),
      this.loadFlight(),
      ...(prepareLux
        ? [
            this.loadIllumination(),
            this.loadBindingCast(),
            this.bindingFlight.load(),
            this.luxE.load(),
          ]
        : []),
      ...(masterYiPresent
        ? [
            this.masterYiAA.load(),
            this.masterYiR.load(),
            this.masterYiQ.load(),
            this.masterYiW.load(),
            this.masterYiE.load(),
          ]
        : []),
      ...(garenPresent
        ? [
            this.garenAA.load(),
            this.garenP.load(),
            this.garenQ.load(),
            this.garenW.load(),
            this.garenE.load(),
            this.garenR.load(),
          ]
        : []),
    ]);
  }
  private async loadBindingCast(): Promise<void> {
    try {
      const decoder = this.decoder();
      this.bindingCastBuffers = await Promise.all(
        LUX_BINDING_CAST_AUDIO.variants.map(async ({ url }) => {
          const response = await fetch(import.meta.env.BASE_URL + url);
          if (!response.ok) throw new Error(`BindingCast audio asset ${response.status}`);
          return decoder.decodeAudioData(await response.arrayBuffer());
        })
      );
      this.bindingCastStatus = 'ready';
    } catch (error) {
      this.bindingCastStatus = 'failed';
      console.warn('Source BindingCast audio unavailable.', error);
    }
  }
  private bindingCast(event: SimEvent, tick: number, listener: { x: number; y: number }): void {
    if (this.bindingCastStatus !== 'ready') return;
    const buffer = this.bindingCastBuffers[this.bindingCastVariants.next(event.id)];
    const age = Math.max(0, (tick - event.tick) / TICK_RATE);
    const offset = Math.max(0, age - LUX_BINDING_CAST_AUDIO.delaySeconds);
    if (offset >= buffer.duration) return;
    // Equal-priority local interpretation of the source's two-voice, kill-oldest cap.
    while (this.bindingCastVoices.size >= LUX_BINDING_CAST_AUDIO.policy.u16MaxNumInstance) {
      const oldest = this.bindingCastVoices.keys().next().value!;
      oldest.stop();
      oldest.disconnect();
      this.voices.get(oldest)?.disconnect();
      this.voices.delete(oldest);
      this.bindingCastVoices.delete(oldest);
    }
    const context = this.context!,
      voice = context.createBufferSource(),
      gain = context.createGain();
    voice.buffer = buffer;
    gain.gain.value = this.bindingCastGain(event, listener);
    voice.connect(gain).connect(this.combatDestination());
    this.own(voice, gain);
    this.bindingCastVoices.set(voice, { x: event.x, y: event.y });
    voice.start(
      context.currentTime + Math.max(0, LUX_BINDING_CAST_AUDIO.delaySeconds - age),
      offset
    );
  }
  private bindingCastGain(point: { x: number; y: number }, listener: { x: number; y: number }) {
    // Camera ground focus is a local listener; 0.2 is the existing presentation mix.
    return (
      0.2 *
      luxBindingCastAttenuation(Math.hypot(point.x - listener.x, point.y - listener.y)).amplitude
    );
  }
  private async loadIllumination(): Promise<void> {
    try {
      const decoder = this.decoder();
      this.illuminationBuffers = await Promise.all(
        LUX_ILLUMINATION_AUDIO.variants.map(async ({ url }) => {
          const response = await fetch(import.meta.env.BASE_URL + url);
          if (!response.ok) throw new Error(`Illumination audio asset ${response.status}`);
          return decoder.decodeAudioData(await response.arrayBuffer());
        })
      );
      this.illuminationStatus = 'ready';
    } catch (error) {
      this.illuminationStatus = 'failed';
      console.warn('Source Illumination audio unavailable.', error);
    }
  }
  private illumination(event: SimEvent, tick: number, listener: { x: number; y: number }): void {
    if (this.illuminationStatus !== 'ready') return;
    const buffer = this.illuminationBuffers[this.illuminationVariants.next(event.id)];
    const offset = Math.max(0, (tick - event.tick) / TICK_RATE);
    if (offset >= buffer.duration) return;
    // Equal-priority local interpretation of the source's two-voice, kill-oldest cap.
    while (this.illuminationVoices.size >= LUX_ILLUMINATION_AUDIO.policy.u16MaxNumInstance) {
      const oldest = this.illuminationVoices.keys().next().value!;
      oldest.stop();
      oldest.disconnect();
      this.voices.get(oldest)?.disconnect();
      this.voices.delete(oldest);
      this.illuminationVoices.delete(oldest);
    }
    const context = this.context!,
      voice = context.createBufferSource(),
      gain = context.createGain();
    voice.buffer = buffer;
    gain.gain.value = this.illuminationGain(event, listener);
    voice.connect(gain).connect(this.combatDestination());
    this.own(voice, gain);
    this.illuminationVoices.set(voice, { x: event.x, y: event.y });
    voice.start(context.currentTime, offset);
  }
  private illuminationGain(point: { x: number; y: number }, listener: { x: number; y: number }) {
    // Camera ground focus is a local listener; 0.2 is the existing presentation mix.
    return (
      0.2 *
      luxIlluminationAttenuation(Math.hypot(point.x - listener.x, point.y - listener.y)).amplitude
    );
  }
  private async loadFlight(): Promise<void> {
    try {
      const decoder = this.decoder();
      this.flightBuffers = await Promise.all(
        [...HAWKSHOT_FLIGHT_AUDIO.variants, HAWKSHOT_FLIGHT_AUDIO.loop].map(async ({ url }) => {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Flight audio asset ${response.status}`);
          return decoder.decodeAudioData(await response.arrayBuffer());
        })
      );
      this.flightStatus = 'ready';
    } catch (error) {
      this.flightStatus = 'failed';
      console.warn('Source flight audio unavailable.', error);
    }
  }
  private async loadLinger(): Promise<void> {
    try {
      const response = await fetch(HAWKSHOT_LINGER_AUDIO.url);
      if (!response.ok) throw new Error(`Linger audio asset ${response.status}`);
      this.lingerBuffer = await this.decoder().decodeAudioData(await response.arrayBuffer());
      this.lingerStatus = 'ready';
    } catch (error) {
      this.lingerStatus = 'failed';
      console.warn('Source linger audio unavailable.', error);
    }
  }
  private async loadArrival(): Promise<void> {
    try {
      const response = await fetch(HAWKSHOT_ARRIVAL_AUDIO.url);
      if (!response.ok) throw new Error(`Arrival audio asset ${response.status}`);
      const decoder = this.decoder();
      this.arrivalBuffer = await decoder.decodeAudioData(await response.arrayBuffer());
      this.arrivalStatus = 'ready';
    } catch (error) {
      this.arrivalStatus = 'failed';
      console.warn('Source arrival audio unavailable.', error);
    }
  }
  private async loadCast(): Promise<void> {
    try {
      const decoder = this.decoder();
      this.buffers = await Promise.all(
        HAWKSHOT_CAST_AUDIO.variants.map(async ({ url }) => {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Audio asset ${response.status}: ${url}`);
          return decoder.decodeAudioData(await response.arrayBuffer());
        })
      );
      this.sourceStatus = 'ready';
    } catch (error) {
      this.sourceStatus = 'failed';
      console.warn('Source cast audio unavailable; synthesized feedback remains available.', error);
    }
  }
  setPaused(value: boolean): void {
    this.paused = value;
    this.syncContext();
  }
  private syncContext(): void {
    // Serialize asynchronous suspend/resume and read current intent each time.
    this.transition = this.transition
      .then(async () => {
        const context = this.context;
        if (!context || context.state === 'closed') return;
        if (this.paused) await context.suspend();
        else if (context.state !== 'running') {
          this.resuming = true;
          try {
            await context.resume();
          } finally {
            this.resuming = false;
          }
        }
      })
      .catch(() => {
        /* A later user gesture can retry a blocked resume. */
      });
  }
  private stopVoices(): void {
    this.baronBasic.stop();
    this.ahriCharm.stop();
    this.ahriOrb.stop();
    this.ahriFoxFire.stop();
    this.ahriSpiritRush.stop();
    this.ahriPassive.stop();
    this.ahriAA.stop();
    this.ahriLifecycle.stop();
    this.ahriRecall.stop();
    this.bindingFlight.stop();
    this.luxE.stop();
    this.garenAA.stop();
    this.masterYiAA.stop();
    this.masterYiR.stop();
    this.masterYiW.stop();
    this.masterYiE.stop();
    this.masterYiQ.stop();
    this.garenP.stop();
    this.garenE.stop();
    this.garenR.stop();
    this.garenW.stop();
    this.leonaW.stop();
    this.leonaE.stop();
    this.leonaR.stop();
    this.leonaQ.stop();
    this.leonaAA.stop();
    this.leonaSunlight.stop();
    this.leonaDeath.stop();
    this.garenQ.stop();
    this.oracle.stop();
    for (const [voice, gain] of this.voices) {
      voice.stop();
      voice.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
    this.illuminationVoices.clear();
    this.bindingCastVoices.clear();
    this.lingerVoices.clear();
    this.flightVoices.clear();
  }
  private own(voice: AudioScheduledSourceNode, gain: GainNode): void {
    this.voices.set(voice, gain);
    voice.onended = () => {
      voice.disconnect();
      gain.disconnect();
      this.voices.delete(voice);
      this.illuminationVoices.delete(voice as AudioBufferSourceNode);
      this.bindingCastVoices.delete(voice as AudioBufferSourceNode);
      for (const [key, active] of this.flightVoices)
        if (active === voice) {
          this.finishedFlight.add(key);
          this.flightVoices.delete(key);
        }
      for (const [id, active] of this.lingerVoices)
        if (active === voice) {
          this.finishedLinger.add(id);
          this.lingerVoices.delete(id);
        }
    };
  }
  private hawkshot(event: SimEvent, tick: number): void {
    // Equal-weight shuffle bag is a local interpretation of the source shuffle
    // container. Do not consume simulation RNG for cosmetic variation.
    if (!this.bag.length) {
      this.bag = this.buffers.map((_, i) => i);
      let seed = event.id >>> 0;
      for (let i = this.bag.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    this.sample(this.buffers[this.bag.pop()!], event, tick, HAWKSHOT_CAST_AUDIO);
  }
  private sample(
    buffer: AudioBuffer,
    event: SimEvent,
    tick: number,
    profile: { delaySeconds: number; gainDb: number }
  ): void {
    const context = this.context!;
    const age = Math.max(0, (tick - event.tick) / TICK_RATE);
    const offset = Math.max(0, age - profile.delaySeconds);
    if (offset >= buffer.duration) return;
    const voice = context.createBufferSource(),
      gain = context.createGain();
    voice.buffer = buffer;
    // 0.2 is the local presentation mix. Native shared-bus gain is unresolved.
    gain.gain.value = 0.2 * 10 ** (profile.gainDb / 20);
    voice.connect(gain).connect(this.combatDestination());
    this.own(voice, gain);
    voice.start(context.currentTime + Math.max(0, profile.delaySeconds - age), offset);
  }
  updateLinger(effects: ScoutVisual[], tick: number): void {
    if (effects.length === 0 && this.lingerVoices.size === 0 && this.finishedLinger.size === 0)
      return;
    // Caller supplies only currently permitted positions. Removal (including
    // fog exclusion) immediately disconnects the persistent voice.
    const active = new Set(
      effects
        .filter((e) => lingerAudioState(e, tick, this.lingerBuffer?.duration ?? 0))
        .map((e) => e.flight.id)
    );
    for (const id of this.finishedLinger) if (!active.has(id)) this.finishedLinger.delete(id);
    for (const [id, voice] of this.lingerVoices) {
      if (active.has(id)) continue;
      voice.stop();
      voice.disconnect();
      this.voices.get(voice)?.disconnect();
      this.voices.delete(voice);
      this.lingerVoices.delete(id);
    }
    const context = this.context,
      buffer = this.lingerBuffer;
    if (!this.enabled || this.paused || !context || context.state !== 'running' || !buffer) return;
    for (const effect of effects) {
      if (this.lingerVoices.has(effect.flight.id) || this.finishedLinger.has(effect.flight.id))
        continue;
      const state = lingerAudioState(effect, tick, buffer.duration);
      if (!state) continue;
      const voice = context.createBufferSource(),
        gain = context.createGain(),
        now = context.currentTime;
      const level = 0.2 * 10 ** (HAWKSHOT_LINGER_AUDIO.gainDb / 20);
      voice.buffer = buffer;
      voice.loop = true; // Source bank infinite loop; WEM has no embedded markers.
      voice.loopStart = 0;
      voice.loopEnd = buffer.duration;
      gain.gain.setValueAtTime(level * state.fade, now);
      const fadeStart = Math.max(state.age, state.stopAge);
      const curve = new Float32Array(257);
      for (let i = 0; i < curve.length; i++) {
        const age = fadeStart + ((state.endAge - fadeStart) * i) / (curve.length - 1);
        curve[i] = level * lingerFade((age - state.stopAge) / HAWKSHOT_LINGER_AUDIO.fadeSeconds);
      }
      gain.gain.setValueCurveAtTime(curve, now + fadeStart - state.age, state.endAge - fadeStart);
      voice.connect(gain).connect(this.combatDestination());
      this.own(voice, gain);
      this.lingerVoices.set(effect.flight.id, voice);
      voice.start(now, state.offset);
      voice.stop(now + state.endAge - state.age);
    }
  }
  updateBindingFlight(
    projectiles: Projectile[],
    stops: BindingFlightStop[],
    tick: number,
    listener: { x: number; y: number }
  ): void {
    this.bindingFlight.update(
      this.routedCombatContext(),
      this.enabled && !this.paused,
      projectiles,
      stops,
      tick,
      listener
    );
  }
  updateFlight(projectiles: Projectile[], effects: ScoutVisual[], tick: number): void {
    if (
      projectiles.length === 0 &&
      effects.length === 0 &&
      this.flightVoices.size === 0 &&
      this.finishedFlight.size === 0
    )
      return;
    const states = flightAudioStates(projectiles, effects, tick);
    const active = new Set(states.flatMap((s) => [`${s.id}:variant`, `${s.id}:loop`]));
    for (const key of this.finishedFlight) if (!active.has(key)) this.finishedFlight.delete(key);
    for (const [key, voice] of this.flightVoices) {
      if (active.has(key)) continue;
      voice.stop();
      voice.disconnect();
      this.voices.get(voice)?.disconnect();
      this.voices.delete(voice);
      this.flightVoices.delete(key);
    }
    const context = this.context;
    if (
      !this.enabled ||
      this.paused ||
      !context ||
      context.state !== 'running' ||
      this.flightStatus !== 'ready'
    )
      return;
    for (const state of states)
      for (const layer of ['variant', 'loop'] as const) {
        const key = `${state.id}:${layer}`;
        if (this.flightVoices.has(key) || this.finishedFlight.has(key)) continue;
        const loop = layer === 'loop';
        const buffer = this.flightBuffers[loop ? 3 : state.variant];
        if (!loop && state.age >= buffer.duration) continue;
        const source = context.createBufferSource(),
          gain = context.createGain(),
          now = context.currentTime;
        const level =
          0.2 *
          10 **
            ((loop ? HAWKSHOT_FLIGHT_AUDIO.loopGainDb : HAWKSHOT_FLIGHT_AUDIO.variantGainDb) / 20);
        source.buffer = buffer;
        source.loop = loop;
        source.loopStart = 0;
        source.loopEnd = buffer.duration;
        gain.gain.setValueAtTime(level * state.fade, now);
        if (state.age < state.stopAge)
          gain.gain.setValueAtTime(level, now + state.stopAge - state.age);
        gain.gain.linearRampToValueAtTime(0, now + state.endAge - state.age);
        source.connect(gain).connect(this.combatDestination());
        this.own(source, gain);
        this.flightVoices.set(key, source);
        source.start(now, loop ? state.age % buffer.duration : state.age);
        source.stop(now + state.endAge - state.age);
      }
  }
  unlock(): void {
    this.context ??= new AudioContext();
    this.ensureMixBus();
    this.syncContext();
  }
  updateBaronPreview(world: World, listener = { x: 0, y: 0 }) {
    const visuals = world.baronAttackVisuals;
    const records = visuals.length
      ? visuals.map((r) => ({
          id: r.id,
          launchTick: r.launchTick,
          origin: r.origin,
          castVisible: r.frames[0]?.audience.includes(world.hero.team) ?? false,
          impact: r.impact
            ? {
                startTick: r.impact.startTick,
                point: r.impact.point,
                visible: r.impact.frames[0]?.audience.includes(world.hero.team) ?? false,
              }
            : null,
        }))
      : [];
    this.baronBasic.update(
      this.routedCombatContext(),
      this.enabled && !this.paused,
      records,
      world.tick,
      listener,
      world
    );
  }
  updateAhri(world: World, listener = { x: 0, y: 0 }) {
    const champs = world.championUnits();
    let present = false;
    for (let i = 0; i < champs.length; i++) {
      if (champs[i].champion === 'ahri') {
        present = true;
        break;
      }
    }
    if (present) {
      if (this.ahriLifecycle.status === 'idle') void this.ahriLifecycle.load();
      if (this.ahriRecall.status === 'idle') void this.ahriRecall.load();
      if (this.ahriAA.status === 'idle') void this.ahriAA.load();
      if (this.ahriPassive.status === 'idle') void this.ahriPassive.load();
      if (this.ahriSpiritRush.status === 'idle') void this.ahriSpiritRush.load();
      if (this.ahriCharm.status === 'idle') void this.ahriCharm.load();
      if (this.ahriOrb.status === 'idle') void this.ahriOrb.load();
      if (this.ahriFoxFire.status === 'idle') void this.ahriFoxFire.load();
    }
    if (this.charmWorld !== world) {
      this.charmWorld = world;
      this.charmTerminalStart = null;
    }
    let tick = world.tick;
    if (world.winner && this.context) {
      this.charmTerminalStart ??= this.context.currentTime;
      tick += Math.max(0, this.context.currentTime - this.charmTerminalStart) * 60;
    } else this.charmTerminalStart = null;
    const records = world.ahriCharmAudio;
    const team = world.hero.team;
    const visible = (point: { x: number; y: number }) => world.pointVisible(point, team);
    const casterPoint = (id: number) => world.unit(id);
    const states = records.length ? charmAudioStates(records, tick, team, visible, casterPoint) : [];
    const combatContext = this.routedCombatContext();
    const active = this.enabled && !this.paused;
    this.ahriCharm.update(combatContext, active, records, states, tick, listener, world);
    const scene = { team, visible, casterPoint };
    this.ahriOrb.update(combatContext, active, world.ahriOrbAudio, tick, listener, world, scene);
    this.ahriFoxFire.update(
      combatContext,
      active,
      world.ahriFoxFireAudio,
      tick,
      listener,
      world,
      scene
    );
    this.ahriLifecycle.update(
      combatContext,
      active,
      world.ahriLifecycleAudio,
      tick,
      listener,
      world,
      scene
    );
    this.ahriRecall.update(
      combatContext,
      active,
      world.ahriRecallAudio,
      tick,
      listener,
      world,
      scene
    );
    this.ahriAA.update(combatContext, active, world.ahriAttackAudio, tick, listener, world, scene);
    this.ahriPassive.update(
      combatContext,
      active,
      world.ahriPassiveAudio,
      tick,
      listener,
      world,
      scene
    );
    this.ahriSpiritRush.update(
      combatContext,
      active,
      world.ahriSpiritRushAudio,
      tick,
      listener,
      world,
      scene
    );
  }
  updateLuxE(world: World, listener = { x: 0, y: 0 }) {
    if (this.luxEWorld !== world) {
      this.luxE.reset();
      this.luxEWorld = world;
      this.luxETerminal = false;
    }
    let tick = world.tick;
    if (world.winner && this.context) {
      if (!this.luxETerminal) {
        this.luxETerminalStart = this.context.currentTime;
        this.luxETerminal = true;
      }
      tick += Math.max(0, this.context.currentTime - this.luxETerminalStart) * 60;
    }
    const records = world.luxEAudio.records;
    let states: ReturnType<typeof luxEAudioStates> = EMPTY_AUDIO_LIST;
    if (records.length) {
      const allied = new Set<string>();
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        if (r.team === world.hero.team) allied.add(`${r.sourceId}:${r.startTick}`);
      }
      states = luxEAudioStates(records, tick).filter(
        (s) =>
          allied.has(s.key.slice(0, s.key.lastIndexOf(':'))) ||
          world.pointVisible(s, world.hero.team)
      );
    }
    this.luxE.update(
      this.routedCombatContext(),
      this.enabled && !this.paused,
      records,
      states,
      listener
    );
  }
  updateOracle(world: World, listener = { x: 0, y: 0 }) {
    const champs = world.championUnits();
    const team = world.hero.team;
    let records: Parameters<typeof this.oracle.update>[2][number][] | null = null;
    for (let i = 0; i < champs.length; i++) {
      const u = champs[i];
      if (u.kind !== 'champion') continue;
      const s = world.championStateOf(u)?.trinket;
      if (!s) continue;
      if ((s.kind === 'oracle' || s.visuals.length) && this.oracle.status === 'idle')
        void this.oracle.load();
      if (!s.visuals.length) continue;
      records ??= [];
      const uVisible = u.team === team || world.visible(u, team);
      for (let j = 0; j < s.visuals.length; j++) {
        const r = s.visuals[j];
        records.push({
          ...r,
          id: u.id,
          x: u.x,
          y: u.y,
          visible: uVisible,
          endVisible: u.team === team || world.pointVisible(r.childAnchor?.point ?? u, team),
        });
      }
    }
    // Continue the result's audio tail without mutating the frozen checkpoint.
    // AudioContext time pauses with menus/hidden tabs, independently of rendering.
    let tick = world.tick;
    if (!world.winner) this.oracleTerminalWorld = undefined;
    else if (this.context) {
      if (this.oracleTerminalWorld !== world) {
        this.oracleTerminalWorld = world;
        this.oracleTerminalStart = this.context.currentTime;
      }
      tick += Math.max(0, this.context.currentTime - this.oracleTerminalStart) * 60;
    }
    this.oracle.update(
      this.routedCombatContext(),
      this.enabled && !this.paused,
      records ?? EMPTY_AUDIO_LIST,
      tick,
      listener
    );
  }
  updateLeona(world: World, listener = { x: 0, y: 0 }) {
    const champs = world.championsOf('leona');
    const team = world.hero.team;
    let hasLeona = false;
    let wRecords: Parameters<typeof this.leonaW.update>[2][number][] | null = null;
    let deathRecords: Parameters<typeof this.leonaDeath.update>[2][number][] | null = null;
    let aaRecords: Parameters<typeof this.leonaAA.update>[2][number][] | null = null;
    let qRecords: Parameters<typeof this.leonaQ.update>[2][number][] | null = null;
    let eRecords: Parameters<typeof this.leonaE.update>[2][number][] | null = null;
    let rRecords: Parameters<typeof this.leonaR.update>[2][number][] | null = null;
    for (let i = 0; i < champs.length; i++) {
      const u = champs[i];
      if (u.champion !== 'leona') continue;
      hasLeona = true;
      const state = world.championStateOf(u)!;
      if (state.leonaWVisuals.length) {
        wRecords ??= [];
        for (let j = 0; j < state.leonaWVisuals.length; j++) {
          const r = state.leonaWVisuals[j];
          wRecords.push({
            ...r,
            id: u.id,
            castVisible:
              r.frames[0].audience.includes(team) &&
              world.pointVisible(r.frames[r.frames.length - 1], team),
            burstVisible:
              !!r.detonation?.audience.includes(team) &&
              world.pointVisible(r.detonation.point, team),
          });
        }
      }
      if (state.leonaDeathVisuals.length) {
        deathRecords ??= [];
        for (let j = 0; j < state.leonaDeathVisuals.length; j++)
          deathRecords.push({ ...state.leonaDeathVisuals[j], id: u.id });
      }
      if (state.leonaAAVisuals.length) {
        aaRecords ??= [];
        for (let j = 0; j < state.leonaAAVisuals.length; j++)
          aaRecords.push({ ...state.leonaAAVisuals[j], id: u.id });
      }
      if (state.leonaQVisuals.length) {
        qRecords ??= [];
        for (let j = 0; j < state.leonaQVisuals.length; j++)
          qRecords.push({ ...state.leonaQVisuals[j], id: u.id });
      }
      if (state.leonaEVisuals.length) {
        eRecords ??= [];
        for (let j = 0; j < state.leonaEVisuals.length; j++)
          eRecords.push({ ...state.leonaEVisuals[j], id: u.id });
      }
      if (state.leonaRVisuals.length) {
        rRecords ??= [];
        for (let j = 0; j < state.leonaRVisuals.length; j++)
          rRecords.push({ ...state.leonaRVisuals[j], id: u.id });
      }
    }
    if (hasLeona) {
      if (this.leonaW.status === 'idle') void this.leonaW.load();
      if (this.leonaE.status === 'idle') void this.leonaE.load();
      if (this.leonaR.status === 'idle') void this.leonaR.load();
      if (this.leonaQ.status === 'idle') void this.leonaQ.load();
      if (this.leonaAA.status === 'idle') void this.leonaAA.load();
      if (this.leonaSunlight.status === 'idle') void this.leonaSunlight.load();
      if (this.leonaDeath.status === 'idle') void this.leonaDeath.load();
    }
    const pointVisible = (point: { x: number; y: number }) => world.pointVisible(point, team);
    // Continue finite result sounds on the audio clock without changing saved ticks.
    let tick = world.tick;
    if (!world.winner) this.leonaTerminalWorld = undefined;
    else if (this.context) {
      if (this.leonaTerminalWorld !== world) {
        this.leonaTerminalWorld = world;
        this.leonaTerminalStart = this.context.currentTime;
      }
      tick += Math.max(0, this.context.currentTime - this.leonaTerminalStart) * 60;
    }
    const combatContext = this.routedCombatContext();
    const active = this.enabled && !this.paused;
    this.leonaW.update(combatContext, active, wRecords ?? EMPTY_AUDIO_LIST, tick, listener);
    this.leonaDeath.update(
      combatContext,
      active,
      deathRecords ?? EMPTY_AUDIO_LIST,
      tick,
      listener,
      team
    );
    this.leonaSunlight.update(
      combatContext,
      active,
      world.sunlightVisuals,
      tick,
      listener,
      pointVisible,
      team
    );
    this.leonaAA.update(
      combatContext,
      active,
      aaRecords ?? EMPTY_AUDIO_LIST,
      tick,
      listener,
      pointVisible,
      team
    );
    this.leonaQ.update(
      combatContext,
      active,
      qRecords ?? EMPTY_AUDIO_LIST,
      tick,
      listener,
      pointVisible,
      team
    );
    this.leonaE.update(
      combatContext,
      active,
      eRecords ?? EMPTY_AUDIO_LIST,
      tick,
      listener,
      pointVisible,
      team
    );
    this.leonaR.update(
      combatContext,
      active,
      rRecords ?? EMPTY_AUDIO_LIST,
      tick,
      listener,
      pointVisible,
      team
    );
  }
  updateGaren(world: World, listener = { x: 0, y: 0 }) {
    const team = world.hero.team;
    const garenSource = world.championsOf('garen');
    let hasGaren = false;
    let recovery: Parameters<typeof this.garenP.update>[2][number][] | null = null;
    let attacks: Parameters<typeof this.garenAA.update>[2][number][] | null = null;
    let decisive: Parameters<typeof this.garenQ.update>[2][number][] | null = null;
    let courage: Parameters<typeof this.garenW.update>[2][number][] | null = null;
    let spinRecords: Parameters<typeof this.garenE.update>[2][number][] | null = null;
    let justice: Parameters<typeof this.garenR.update>[2][number][] | null = null;
    for (let i = 0; i < garenSource.length; i++) {
      const u = garenSource[i];
      if (u.champion !== 'garen') continue;
      hasGaren = true;
      const state = world.championStateOf(u)!;
      if (state.garenPassiveVisuals.length) {
        recovery ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.garenPassiveVisuals.length; j++) {
          const r = state.garenPassiveVisuals[j];
          const at = r.point ?? u;
          recovery.push({
            ...r,
            id: u.id,
            x: at.x,
            y: at.y,
            visible: u.team === team || (unitVisible && world.pointVisible(at, team)),
          });
        }
      }
      if (state.garenAAVisuals.length) {
        attacks ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.garenAAVisuals.length; j++) {
          const r = state.garenAAVisuals[j];
          attacks.push({
            ...r,
            id: u.id,
            x: u.x,
            y: u.y,
            castVisible: r.castAudience.includes(team) && unitVisible,
            hitVisible: r.impact?.audience.includes(team) ?? false,
          });
        }
      }
      if (state.garenQVisuals.length) {
        decisive ??= [];
        const visible = u.team === 'blue' || world.visible(u);
        for (let j = 0; j < state.garenQVisuals.length; j++) {
          decisive.push({
            ...state.garenQVisuals[j],
            id: u.id,
            x: u.x,
            y: u.y,
            visible,
          });
        }
      }
      if (state.garenWVisual) {
        courage ??= [];
        courage.push({
          ...state.garenWVisual,
          id: u.id,
          x: u.x,
          y: u.y,
          visible: u.team === 'blue' || world.visible(u),
        });
      }
      if (state.garenEVisual && world.visible(u)) {
        spinRecords ??= [];
        spinRecords.push({
          id: u.id,
          x: u.x,
          y: u.y,
          deadAt: u.deadAt,
          startTick: state.garenEVisual.startTick,
          stopTick: state.garenEVisual.stopTick,
        });
      }
      if (state.garenRVisual) {
        justice ??= [];
        justice.push({
          ...state.garenRVisual,
          id: u.id,
          x: u.x,
          y: u.y,
          castVisible: world.visible(u),
          // R reveals its opposing champion through release: caster and recipient
          // teams both observe the hit. Retain that audience after death/fog.
          impactVisible: state.garenRVisual.releaseTick !== null,
        });
      }
    }
    if (hasGaren) {
      if (this.garenP.status === 'idle') void this.garenP.load();
      if (this.garenAA.status === 'idle') void this.garenAA.load();
      if (this.garenQ.status === 'idle') void this.garenQ.load();
      if (this.garenE.status === 'idle') void this.garenE.load();
      if (this.garenR.status === 'idle') void this.garenR.load();
      if (this.garenW.status === 'idle') void this.garenW.load();
    }
    let recoveryTick = world.tick;
    if (!world.winner) this.garenPTerminalWorld = undefined;
    else if (this.context) {
      if (this.garenPTerminalWorld !== world) {
        this.garenPTerminalWorld = world;
        this.garenPTerminalStart = this.context.currentTime;
      }
      recoveryTick += Math.max(0, this.context.currentTime - this.garenPTerminalStart) * 60;
    }
    const yiSource = world.championsOf('masteryi');
    let hasYi = false;
    let yiQRecords: Parameters<typeof this.masterYiQ.update>[2][number][] | null = null;
    let yiAttacks: Parameters<typeof this.masterYiAA.update>[2][number][] | null = null;
    let yiRRecords: Parameters<typeof this.masterYiR.update>[2][number][] | null = null;
    let yiWRecords: Parameters<typeof this.masterYiW.update>[2][number][] | null = null;
    let yiERecords: Parameters<typeof this.masterYiE.update>[2][number][] | null = null;
    for (let i = 0; i < yiSource.length; i++) {
      const u = yiSource[i];
      if (u.champion !== 'masteryi') continue;
      hasYi = true;
      const state = world.championStateOf(u)!;
      if (state.alphaAudio.length) {
        yiQRecords ??= [];
        for (let j = 0; j < state.alphaAudio.length; j++) {
          const r = state.alphaAudio[j];
          yiQRecords.push({
            ...r,
            id: u.id,
            castVisible: r.castAudience.includes(team),
            contacts: r.contacts.map((contact) => ({
              ...contact,
              visible: contact.audience.includes(team),
            })),
          });
        }
      }
      if (state.masterYiAAAudio.length) {
        yiAttacks ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.masterYiAAAudio.length; j++) {
          const r = state.masterYiAAAudio[j];
          yiAttacks.push({
            ...r,
            id: u.id,
            x: u.x,
            y: u.y,
            castVisible: r.castAudience.includes(team) && unitVisible,
            hitVisible: r.impact?.audience.includes(team) ?? false,
          });
        }
      }
      if (state.highlanderAudio.length) {
        yiRRecords ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.highlanderAudio.length; j++) {
          const r = state.highlanderAudio[j];
          yiRRecords.push({
            ...r,
            id: u.id,
            x: u.x,
            y: u.y,
            castVisible: r.castAudience.includes(team) && unitVisible,
            stopVisible: r.stop?.audience.includes(team) ?? false,
          });
        }
      }
      if (state.meditateAudio.length) {
        yiWRecords ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.meditateAudio.length; j++) {
          const r = state.meditateAudio[j];
          yiWRecords.push({
            ...r,
            id: u.id,
            x: u.x,
            y: u.y,
            castVisible: r.castAudience.includes(team) && unitVisible,
            stopVisible: r.stop?.audience.includes(team) ?? false,
          });
        }
      }
      if (state.wujuStyleAudio.length) {
        yiERecords ??= [];
        const unitVisible = u.team === team || world.visible(u, team);
        for (let j = 0; j < state.wujuStyleAudio.length; j++) {
          const r = state.wujuStyleAudio[j];
          yiERecords.push({
            ...r,
            id: u.id,
            x: u.x,
            y: u.y,
            castVisible: r.castAudience.includes(team) && unitVisible,
            stopVisible: r.stop?.audience.includes(team) ?? false,
          });
        }
      }
    }
    if (hasYi) {
      if (this.masterYiAA.status === 'idle') void this.masterYiAA.load();
      if (this.masterYiE.status === 'idle') void this.masterYiE.load();
      if (this.masterYiW.status === 'idle') void this.masterYiW.load();
      if (this.masterYiR.status === 'idle') void this.masterYiR.load();
      if (this.masterYiQ.status === 'idle') void this.masterYiQ.load();
    }
    const combatContext = this.routedCombatContext();
    const active = this.enabled && !this.paused;
    this.masterYiQ.update(combatContext, active, yiQRecords ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.masterYiAA.update(combatContext, active, yiAttacks ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.masterYiR.update(combatContext, active, yiRRecords ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.masterYiW.update(combatContext, active, yiWRecords ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.masterYiE.update(combatContext, active, yiERecords ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.garenAA.update(combatContext, active, attacks ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.garenP.update(combatContext, active, recovery ?? EMPTY_AUDIO_LIST, recoveryTick, listener);
    this.garenQ.update(combatContext, active, decisive ?? EMPTY_AUDIO_LIST, world.tick, listener);
    this.garenW.update(combatContext, active, courage ?? EMPTY_AUDIO_LIST, world.tick, listener);
    this.garenE.update(combatContext, active, spinRecords ?? EMPTY_AUDIO_LIST, world.tick, listener);
    this.garenR.update(combatContext, active, justice ?? EMPTY_AUDIO_LIST, world.tick, listener);
  }
  update(events: SimEvent[], tick: number, listener = { x: 0, y: 0 }): void {
    for (const [voice, point] of this.illuminationVoices) {
      // Local 20ms smoothing avoids steps as the camera moves.
      this.voices
        .get(voice)
        ?.gain.setTargetAtTime(
          this.illuminationGain(point, listener),
          this.context!.currentTime,
          0.02
        );
    }
    for (const [voice, point] of this.bindingCastVoices) {
      this.voices
        .get(voice)
        ?.gain.setTargetAtTime(
          this.bindingCastGain(point, listener),
          this.context!.currentTime,
          0.02
        );
    }
    // A resume promise can span animation frames. Keep live events eligible until
    // audio is running; intentional pause/mute still consumes history below.
    if (this.resuming && this.enabled && !this.paused && this.context?.state !== 'running') return;
    for (const event of events)
      if (event.id > this.lastId) {
        this.lastId = event.id;
        if (!this.enabled || this.paused || !this.context || this.context.state !== 'running')
          continue;
        if (event.type === 'illumination') this.illumination(event, tick, listener);
        if (event.type === 'judgment-hit')
          this.garenE.hit(this.routedCombatContext()!, event, tick, listener);
        if (event.type === 'attack') {
          if (
            event.leonaQStartTick !== undefined &&
            event.leonaQAttackStartTick !== undefined &&
            event.unit !== undefined
          ) {
            if (this.leonaQ.status !== 'ready') {
              this.leonaQ.suppressAttack(
                event.unit,
                event.leonaQStartTick,
                event.leonaQAttackStartTick
              );
              this.tone(650, 260, 0.065, 0.012, 'triangle');
            }
          } else if (event.leonaAAStartTick !== undefined && event.unit !== undefined) {
            if (this.leonaAA.status !== 'ready') {
              this.leonaAA.suppressSwing(event.unit, event.leonaAAStartTick);
              this.tone(650, 260, 0.065, 0.012, 'triangle');
            }
          } else if (event.masterYiAAStartTick !== undefined && event.unit !== undefined) {
            if (this.masterYiAA.status !== 'ready') {
              this.masterYiAA.suppressSwing(event.unit, event.masterYiAAStartTick);
              this.tone(650, 260, 0.065, 0.012, 'triangle');
            }
          } else if (event.ahriAAStartTick !== undefined && event.unit !== undefined) {
            if (this.ahriAA.status !== 'ready') {
              this.ahriAA.suppressSwing(event.unit, event.ahriAAStartTick);
              this.tone(650, 260, 0.065, 0.012, 'triangle');
            }
          } else if (event.garenAAStartTick !== undefined && event.unit !== undefined) {
            if (this.garenAA.status !== 'ready') {
              this.garenAA.suppressSwing(event.unit, event.garenAAStartTick);
              this.tone(650, 260, 0.065, 0.012, 'triangle');
            }
          } else if (
            event.champion !== 'garen' ||
            event.garenQStartTick === undefined ||
            this.garenQ.status !== 'ready'
          ) {
            if (event.garenQStartTick !== undefined && event.unit !== undefined)
              this.garenQ.suppressAttack(event.unit, event.garenQStartTick);
            this.tone(650, 260, 0.065, 0.012, 'triangle');
          }
        }
        if (event.type === 'cast') {
          if (
            event.text === 'r' &&
            event.champion === 'ahri' &&
            this.ahriSpiritRush.status === 'ready'
          ) {
            // Saved R history owns source window, burst and projectile cues.
          } else if (
            event.text === 'w' &&
            event.champion === 'ahri' &&
            this.ahriFoxFire.status === 'ready'
          ) {
            // Saved W history owns source cast, continuous activation and finite cues.
          } else if (
            event.text === 'q' &&
            event.champion === 'ahri' &&
            this.ahriOrb.status === 'ready'
          ) {
            // Saved Q history owns the ordered source cast/flight/contact cues.
          } else if (
            event.text === 'e' &&
            event.champion === 'ahri' &&
            this.ahriCharm.status === 'ready'
          ) {
            // Saved Charm phase history owns the source cast/flight/contact cues.
          } else if (
            event.text === 'q' &&
            event.champion === 'masteryi' &&
            this.masterYiQ.status === 'ready'
          ) {
            // Saved accepted Q cast/contact histories own the declared source cues.
          } else if (
            event.text === 'e' &&
            event.champion === 'masteryi' &&
            this.masterYiE.status === 'ready'
          ) {
            // Saved Wuju Style cast/activation/natural ending own the finite source cues.
          } else if (
            event.text === 'w' &&
            event.champion === 'masteryi' &&
            this.masterYiW.status === 'ready'
          ) {
            // Saved Meditate cast/ending histories own the finite source cues.
          } else if (
            event.text === 'r' &&
            event.champion === 'masteryi' &&
            this.masterYiR.status === 'ready'
          ) {
            // Saved Highlander onset/expiry histories own the two finite source cues.
          } else if (
            event.text === 'q' &&
            event.champion === 'leona' &&
            this.leonaQ.status === 'ready'
          ) {
            // Saved Daybreak activation, attack attempts, contact and stop own Q audio.
          } else if (
            event.text === 'w' &&
            event.champion === 'leona' &&
            this.leonaW.status === 'ready'
          ) {
            // Saved Eclipse histories own all five finite source phases.
          } else if (
            event.text === 'e' &&
            event.champion === 'leona' &&
            this.leonaE.status === 'ready'
          ) {
            // Saved Zenith phase histories own the six finite source SFX roles.
          } else if (
            event.text === 'r' &&
            event.champion === 'leona' &&
            this.leonaR.status === 'ready'
          ) {
            // Saved Solar Flare facts own the three finite source SFX roles.
          } else if (
            event.text === 'e' &&
            event.champion === 'lux' &&
            this.luxE.status === 'ready'
          ) {
            // Saved E dispatch history owns the finite source layers.
          } else if (
            event.text === 'q' &&
            event.champion === 'garen' &&
            this.garenQ.status === 'ready'
          ) {
            // Saved Q activation/commitment history owns all five source actions.
          } else if (
            event.text === 'w' &&
            event.champion === 'garen' &&
            this.garenW.status === 'ready'
          ) {
            // Saved Courage history owns cast, authored loop and ending phases.
          } else if (
            event.text === 'r' &&
            event.champion === 'garen' &&
            this.garenR.status === 'ready'
          ) {
            // Saved release history owns the source cast/hit/kill one-shots.
          } else if (
            event.text === 'e' &&
            event.champion === 'garen' &&
            this.garenE.status === 'ready'
          ) {
            // Stateful source playback owns cast/active/stop phases, including restore.
          } else if (
            event.text === 'e' &&
            event.champion === 'ashe' &&
            this.sourceStatus === 'ready'
          )
            this.hawkshot(event, tick);
          else if (
            event.text === 'q' &&
            event.champion === 'lux' &&
            this.bindingCastStatus === 'ready'
          )
            this.bindingCast(event, tick, listener);
          else {
            if (event.text === 'q' && event.champion === 'masteryi' && event.unit !== undefined)
              this.masterYiQ.suppressCast(event.unit, event.tick);
            if (event.text === 'e' && event.champion === 'masteryi' && event.unit !== undefined)
              this.masterYiE.suppressCast(event.unit, event.tick);
            if (event.text === 'w' && event.champion === 'masteryi' && event.unit !== undefined)
              this.masterYiW.suppressCast(event.unit, event.tick);
            if (event.text === 'r' && event.champion === 'masteryi' && event.unit !== undefined)
              this.masterYiR.suppressCast(event.unit, event.tick);
            if (event.text === 'q' && event.champion === 'leona' && event.unit !== undefined)
              this.leonaQ.suppressCast(event.unit, event.tick);
            if (event.text === 'w' && event.champion === 'leona' && event.unit !== undefined)
              this.leonaW.suppressCast(event.unit, event.tick);
            if (event.text === 'e' && event.champion === 'leona' && event.unit !== undefined)
              this.leonaE.suppressCast(event.unit, event.tick);
            if (event.text === 'r' && event.champion === 'leona' && event.unit !== undefined)
              this.leonaR.suppressCast(event.unit, event.tick);
            if (event.text === 'e' && event.champion === 'lux' && event.unit !== undefined)
              this.luxE.suppressCast(event.unit, event.tick);
            if (event.text === 'q' && event.champion === 'garen' && event.unit !== undefined)
              this.garenQ.suppressCast(event.unit, event.tick);
            if (event.text === 'r' && event.champion === 'garen' && event.unit !== undefined)
              this.garenR.suppressCast(event.unit, event.tick);
            if (event.text === 'w' && event.champion === 'garen' && event.unit !== undefined)
              this.garenW.suppressCast(event.unit, event.tick);
            if (
              isOriginalChampion(event.champion) &&
              ORIGINAL_SLOTS.includes(event.text as OriginalSlot)
            ) {
              const sound = ORIGINAL_LINEUP[event.champion].sound;
              const slot = ORIGINAL_SLOTS.indexOf(event.text as OriginalSlot);
              this.tone(
                sound.frequency * (1 + slot * 0.18),
                sound.frequency * (slot === 3 ? 2.8 : 1.45),
                slot === 3 ? 0.34 : 0.17,
                0.022,
                sound.wave
              );
              this.tone(
                sound.frequency * 1.5,
                sound.frequency * 0.82,
                slot === 3 ? 0.29 : 0.12,
                0.011,
                'sine'
              );
            } else if (event.champion === 'darius') {
              this.tone(
                event.text === 'r' ? 110 : 210,
                event.text === 'r' ? 55 : 140,
                0.24,
                0.032,
                'sawtooth'
              );
            } else if (event.champion === 'vi') {
              this.tone(
                event.text === 'r' ? 140 : 280,
                event.text === 'r' ? 420 : 520,
                0.22,
                0.03,
                'triangle'
              );
            } else if (event.champion === 'ezreal') {
              this.tone(
                event.text === 'r' ? 520 : 760,
                event.text === 'r' ? 1320 : 1480,
                0.19,
                0.026,
                'sine'
              );
            } else if (event.champion === 'morgana') {
              this.tone(
                event.text === 'r' ? 190 : 310,
                event.text === 'r' ? 95 : 195,
                0.26,
                0.028,
                'triangle'
              );
            } else {
              this.tone(event.text === 'r' ? 180 : 480, 1000, 0.2, 0.025, 'sine');
            }
          }
        }
        if (
          event.type === 'message' &&
          event.text &&
          (event.text.includes('Soul') ||
            event.text.includes('Elder Dragon') ||
            event.text.includes('Quest Complete') ||
            event.text.includes('Rift Herald') ||
            event.text.includes('Stasis'))
        ) {
          this.tone(440, 880, 0.3, 0.024, 'triangle');
        }
        if (event.type === 'original-impact' && isOriginalChampion(event.champion)) {
          const sound = ORIGINAL_LINEUP[event.champion].sound;
          this.tone(
            sound.frequency * 1.22,
            sound.frequency * 0.48,
            event.text === 'r' ? 0.22 : 0.11,
            0.015,
            sound.wave
          );
        }
        if (event.type === 'scout-arrival' && this.arrivalBuffer)
          this.sample(this.arrivalBuffer, event, tick, HAWKSHOT_ARRIVAL_AUDIO);
        if (event.type === 'gold') this.tone(1400, 1800, 0.12, 0.025, 'sine');
        if (event.type === 'level') this.tone(500, 1300, 0.4, 0.035, 'triangle');
        if (event.type === 'move') this.tone(700, 500, 0.045, 0.007, 'sine');
      }
  }
  private tone(
    from: number,
    to: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    const c = this.context!,
      oscillator = c.createOscillator(),
      gain = c.createGain(),
      t = c.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, t);
    oscillator.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    oscillator.connect(gain).connect(this.feedbackDestination());
    this.own(oscillator, gain);
    oscillator.start(t);
    oscillator.stop(t + duration);
  }
}
