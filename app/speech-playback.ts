export type SpeechPlaybackState = "idle" | "loading" | "playing" | "paused";

export const SPEECH_PLAYBACK_EVENT = "english-flow-speech-playback";
export const SPEECH_ERROR_EVENT = "english-flow-speech-error";
export const SPEECH_DIAGNOSTIC_EVENT = "english-flow-speech-diagnostic";

export type SpeechDiagnostic = {
  phase: "idle" | "requested" | "started" | "ended" | "recovering" | "failed";
  language: string;
  voice: string;
  error: string | null;
};
let diagnostic: SpeechDiagnostic = { phase: "idle", language: "en-US", voice: "系统默认", error: null };
const voiceOverrides = new Map<string, boolean>();

export function getSpeechDiagnostic() { return { ...diagnostic }; }

export function getSpeechPlaybackState(): SpeechPlaybackState { return playbackState; }

function reportSpeech(phase: SpeechDiagnostic["phase"], utterance?: SpeechSynthesisUtterance, error: string | null = null) {
  diagnostic = { phase, language: utterance?.lang || diagnostic.language, voice: utterance?.voice?.name || "系统默认", error };
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SPEECH_DIAGNOSTIC_EVENT, { detail: getSpeechDiagnostic() }));
}

let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeUtteranceStarted = false;
let playbackRun = 0;
let playbackSegments: string[] = [];
let playbackLanguages: string[] = [];
let playbackRates: number[] = [];
let playbackIndex = 0;
let playbackRate = 0.74;
let playbackState: SpeechPlaybackState = "idle";
let pendingPlaybackStart: (() => void) | undefined;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let recoveryTimer: ReturnType<typeof setTimeout> | null = null;
const unavailableVoices = new Set<string>();

function clearStartupTimer() {
  if (startupTimer !== null) clearTimeout(startupTimer);
  if (recoveryTimer !== null) clearTimeout(recoveryTimer);
  startupTimer = null;
  recoveryTimer = null;
}

function emitPlaybackState(state: SpeechPlaybackState) {
  playbackState = state;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<SpeechPlaybackState>(SPEECH_PLAYBACK_EVENT, { detail: state }));
  }
}

function emitSpeechError(error: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<string>(SPEECH_ERROR_EVENT, { detail: error }));
  }
}

function watchSpeechStartup(run: number, utterance: SpeechSynthesisUtterance, recover?: () => boolean) {
  clearStartupTimer();
  // A queue can be accepted silently for any segment, including a single word.
  // User-paused queues are watched only after the user resumes playback.
  if (playbackState === "paused") return;
  startupTimer = setTimeout(() => {
    if (run !== playbackRun || activeUtterance !== utterance || activeUtteranceStarted || stopIfHidden()) return;
    if (recover?.()) return;
    reportSpeech("failed", utterance, "start-timeout");
    emitSpeechError(utterance.lang === "zh-CN" ? "chinese-start-timeout" : "start-timeout");
    stopSpeech();
  }, 8_000);
}

function voiceLanguage(voice: SpeechSynthesisVoice) {
  return voice.lang.replace(/_/g, "-").toLowerCase();
}

function voiceKey(voice: SpeechSynthesisVoice) {
  return `${voice.voiceURI || voice.name || ""}:${voiceLanguage(voice)}`;
}

function preferredVoice(language: string) {
  try {
    const voices = window.speechSynthesis.getVoices().filter((voice) => !unavailableVoices.has(voiceKey(voice))
      && (language === "zh-CN" ? /^(zh-cn|zh-hans|zh-sg|cmn)(-|$)/.test(voiceLanguage(voice)) : /^en(-|$)/.test(voiceLanguage(voice))));
    const score = (voice: SpeechSynthesisVoice) => (voice.localService === true ? 4 : 0)
      + (voiceLanguage(voice) === language.toLowerCase() ? 2 : 0) + (voice.default ? 1 : 0);
    return voices.sort((a, b) => score(b) - score(a))[0];
  } catch { return undefined; }
}

function usesPlatformVoice(language: string) {
  const override = voiceOverrides.get(language);
  if (override !== undefined) return override;
  if (window.navigator?.onLine === false && preferredVoice(language)?.localService) return false;
  // Apple enumerates voices that need not be usable yet, including custom and
  // novelty voices. Let AVSpeechSynthesizer resolve the requested language.
  return /iP(?:hone|ad|od)|Macintosh/.test(window.navigator?.userAgent ?? "");
}

function createUtterance(text: string, rate: number, language = "en-US", usePlatformVoice = usesPlatformVoice(language)) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = rate;
  utterance.volume = 1;
  const voice = usePlatformVoice ? undefined : preferredVoice(language);
  if (voice) utterance.voice = voice;
  return utterance;
}

function splitLongSegment(segment: string, maximumCharacters: number) {
  const pieces: string[] = [];
  let current = "";
  for (const word of segment.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > maximumCharacters) {
      pieces.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

export function splitSpeechText(text: string, maximumCharacters = 160) {
  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (!normalizedText) return [];
  const sentences = normalizedText.match(/[^.!?]+(?:[.!?]+["'’]?|$)/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [normalizedText];
  const segments: string[] = [];
  let current = "";

  for (const sentence of sentences.flatMap((item) => item.length > maximumCharacters ? splitLongSegment(item, maximumCharacters) : [item])) {
    const next = current ? `${current} ${sentence}` : sentence;
    if (current && next.length > maximumCharacters) {
      segments.push(current);
      current = sentence;
    } else {
      current = next;
    }
  }
  if (current) segments.push(current);
  return segments;
}

export function isSpeechSupported() {
  try {
    return typeof window !== "undefined" && typeof window.speechSynthesis?.speak === "function"
      && typeof SpeechSynthesisUtterance === "function";
  } catch {
    // The API can exist on window while browser policy denies access to it.
    return false;
  }
}

export function stopSpeech() {
  const hadActiveUtterance = activeUtterance !== null;
  playbackRun += 1;
  clearStartupTimer();
  pendingPlaybackStart = undefined;
  playbackSegments = [];
  playbackLanguages = [];
  playbackRates = [];
  playbackIndex = 0;
  activeUtterance = null;
  activeUtteranceStarted = false;
  let stopped = true;
  if (hadActiveUtterance || isSpeechSupported()) {
    try {
      // Older WebKit can apply cancel() to speech queued immediately afterward.
      // Do not cancel a native queue which is already confirmed empty.
      if (hadActiveUtterance || window.speechSynthesis.speaking !== false || window.speechSynthesis.pending !== false) {
        window.speechSynthesis.cancel();
      }
      // cancel() clears the queue but does not clear the engine's paused flag.
      // A new word or article must not inherit a stopped article's pause.
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    } catch {
      stopped = false;
      reportSpeech("failed", undefined, "unavailable");
      emitSpeechError(diagnostic.language === "zh-CN" ? "chinese-unavailable" : "unavailable");
    }
  }
  // A deliberate stop cancels preparation and speech, so a reopened diagnostic
  // must not continue to report either as active. Keep completed/error feedback.
  if (diagnostic.phase === "requested" || diagnostic.phase === "recovering" || diagnostic.phase === "started") {
    diagnostic = { ...diagnostic, phase: "idle", error: null };
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SPEECH_DIAGNOSTIC_EVENT, { detail: getSpeechDiagnostic() }));
  }
  emitPlaybackState("idle");
  return stopped;
}

// Visibility can change before the visibilitychange listener runs. Never
// enqueue another repetition or a delayed retry in that gap.
function stopIfHidden() {
  if (typeof document === "undefined" || !document.hidden) return false;
  stopSpeech();
  return true;
}

export function interruptSpeech(reason: "device-change" | "interrupted") {
  if (!activeUtterance && diagnostic.phase !== "recovering") return;
  const utterance = activeUtterance;
  if (!stopSpeech() || (typeof document !== "undefined" && document.hidden)) return;
  reportSpeech("failed", utterance ?? undefined, reason);
  emitSpeechError(diagnostic.language === "zh-CN" ? `chinese-${reason}` : reason);
}

// A disconnected output can lose the end/error callbacks after a real start.
// Only trust a queue we have observed speaking. Two empty checks tolerate a
// late end event. Never infer completion or start another segment on a timer.
function watchStartedQueue(current: () => boolean) {
  let observedSpeaking = false;
  let wasEmpty = false;
  const check = () => {
    if (!current()) return;
    try {
      const { speaking, pending, paused } = window.speechSynthesis;
      if (typeof speaking !== "boolean" || typeof pending !== "boolean") return;
      if (speaking) observedSpeaking = true;
      const empty = playbackState !== "paused" && observedSpeaking && !speaking && !pending;
      if (playbackState !== "paused" && (paused || (empty && wasEmpty))) {
        interruptSpeech("interrupted");
        return;
      }
      wasEmpty = empty;
    } catch { return; }
    recoveryTimer = setTimeout(check, 750);
  };
  check();
}

function queueUtterance(run: number, text: string, rate: number, language: string,
  onStart: () => void, onEnd: () => void, onFailure: (error: string) => void,
  recovery = { used: false, remember: true }, usePlatformVoice = usesPlatformVoice(language)) {
  if (run !== playbackRun || stopIfHidden()) return false;
  let utterance: SpeechSynthesisUtterance;
  try {
    // Permission can change between repetitions or while waiting to retry.
    // Route this through the same failure callback as a rejected constructor.
    if (!isSpeechSupported()) throw new Error("Speech is unavailable");
    utterance = createUtterance(text, rate, language, usePlatformVoice);
  } catch {
    diagnostic = { ...diagnostic, language };
    reportSpeech("failed", undefined, "unavailable");
    onFailure("unavailable");
    return false;
  }
  activeUtterance = utterance;
  activeUtteranceStarted = false;
  reportSpeech("requested", utterance);
  const current = () => run === playbackRun && activeUtterance === utterance && !stopIfHidden();
  const recover = (platformVoice: boolean, cancelStalledQueue = false) => {
    if (!current() || activeUtteranceStarted || recovery.used) return false;
    recovery.used = true;
    clearStartupTimer();
    // Failed utterances may deliver end/start after their error. Invalidate
    // them before scheduling the replacement so they cannot skip a repeat.
    activeUtterance = null;
    activeUtteranceStarted = false;
    reportSpeech("recovering", utterance);
    if (cancelStalledQueue) {
      try {
        window.speechSynthesis.cancel();
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      } catch {
        reportSpeech("failed", utterance, "unavailable");
        onFailure("unavailable");
        return true;
      }
    }
    // The first speak stays in the input handler, preserving iOS activation.
    // Retry only an unstarted, lost/failed utterance, after native cancellation.
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null;
      if (run === playbackRun && activeUtterance === null) queueUtterance(run, text, rate, language, onStart, onEnd, onFailure, recovery, platformVoice);
    }, 0);
    return true;
  };
  utterance.onstart = () => {
    if (!current()) return;
    activeUtteranceStarted = true;
    clearStartupTimer();
    if (recovery.used && recovery.remember) voiceOverrides.set(language, usePlatformVoice);
    reportSpeech("started", utterance);
    onStart();
    watchStartedQueue(current);
  };
  utterance.onpause = () => {
    if (current() && playbackState !== "paused") interruptSpeech("interrupted");
  };
  utterance.onend = () => {
    if (!current()) return;
    clearStartupTimer();
    activeUtterance = null;
    reportSpeech("ended", utterance);
    onEnd();
  };
  utterance.onerror = (event) => {
    if (!current()) return;
    const error = event.error || "unavailable";
    if (!activeUtteranceStarted) {
      if ((error === "canceled" || error === "interrupted") && recover(usePlatformVoice)) return;
      if (error === "network" && !utterance.voice?.localService && preferredVoice(language)?.localService) {
        recovery.remember = false;
        if (recover(false)) return;
      }
      if (["voice-unavailable", "language-unavailable", "synthesis-unavailable", "synthesis-failed"].includes(error)) {
        if (utterance.voice) {
          unavailableVoices.add(voiceKey(utterance.voice));
          if (recover(true)) return;
        } else if (usePlatformVoice && preferredVoice(language) && recover(false)) return;
      }
    }
    clearStartupTimer();
    activeUtterance = null;
    reportSpeech("failed", utterance, error);
    onFailure(error);
  };
  watchSpeechStartup(run, utterance, () => {
    // WebKit sets speaking=true before AVSpeechSynthesizer's start callback.
    // Flags alone cannot distinguish a usable voice from a stuck native queue.
    // Only the existing eight-second deadline permits canceling this startup;
    // a genuine start/pause/stop/card change always invalidates this recovery.
    if (recovery.used) return false;
    if (utterance.voice) unavailableVoices.add(voiceKey(utterance.voice));
    if (!utterance.voice && !preferredVoice(language)) return false;
    return recover(Boolean(utterance.voice), true);
  });
  if (!recovery.used && playbackState !== "paused") {
    const checkNativeQueue = () => {
      recoveryTimer = null;
      if (!current() || activeUtteranceStarted || playbackState === "paused") return;
      let speaking, pending;
      try {
        ({ speaking, pending } = window.speechSynthesis);
      } catch {
        // Missing status is not proof that the utterance vanished. Keep the
        // normal start callback and startup deadline in charge.
        return;
      }
      if (speaking === false && pending === false) {
        recover(usePlatformVoice);
      } else if (typeof speaking === "boolean" && typeof pending === "boolean") {
        // A native cancel may finish after the first check. The existing
        // eight-second startup deadline bounds these checks as well.
        recoveryTimer = setTimeout(checkNativeQueue, 250);
      }
    };
    recoveryTimer = setTimeout(checkNativeQueue, 250);
  }
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    if (current()) {
      clearStartupTimer();
      activeUtterance = null;
      reportSpeech("failed", utterance, "unavailable");
      onFailure("unavailable");
    }
    return false;
  }
  return run === playbackRun;
}

export function speak(text: string, rate = 0.82) {
  if (!text.trim() || !stopSpeech() || !isSpeechSupported()) return false;
  emitPlaybackState("loading");
  const queued = queueUtterance(
    playbackRun,
    text,
    rate,
    "en-US",
    () => emitPlaybackState("playing"),
    () => emitPlaybackState("idle"),
    (error) => {
      emitPlaybackState("idle");
      emitSpeechError(error);
    },
  );
  if (!queued && playbackState !== "idle") emitPlaybackState("idle");
  return queued;
}

// Diagnostic controls use the same native queue as all learning modules. A
// learner can explicitly try the other voice route when native callbacks claim
// playback but the speaker remains silent. The choice lasts only this visit.
export function testSpeech(language: "en-US" | "zh-CN", alternate = false) {
  if (!stopSpeech()) return false;
  if (!isSpeechSupported()) {
    diagnostic = { ...diagnostic, language };
    reportSpeech("failed", undefined, "unsupported");
    return false;
  }
  diagnostic = { ...diagnostic, language };
  if (alternate) {
    if (usesPlatformVoice(language) && !preferredVoice(language)) {
      reportSpeech("failed", undefined, "voice-unavailable");
      return false;
    }
    voiceOverrides.set(language, !usesPlatformVoice(language));
  }
  const text = language === "zh-CN" ? "你好，这是中文语音测试。" : "Hello. This is an English sound test.";
  return queueUtterance(playbackRun, text, .82, language, () => {}, () => {}, (error) => {
    emitSpeechError(language === "zh-CN" ? `chinese-${error}` : error);
  });
}

function playCurrentSegment(run: number) {
  if (run !== playbackRun || playbackState === "idle") return false;
  const text = playbackSegments[playbackIndex];
  if (!text) {
    stopSpeech();
    return false;
  }
  const language = playbackLanguages[playbackIndex] ?? "en-US";
  if (playbackState !== "paused") emitPlaybackState("loading");
  return queueUtterance(run, text, playbackRates[playbackIndex] ?? playbackRate, language, () => {
    if (playbackState !== "paused") emitPlaybackState("playing");
    const onStart = pendingPlaybackStart;
    pendingPlaybackStart = undefined;
    onStart?.();
  }, () => {
    playbackIndex += 1;
    if (playbackIndex >= playbackSegments.length) stopSpeech();
    else playCurrentSegment(run);
  }, (error) => {
    emitSpeechError(language === "zh-CN" ? `chinese-${error}` : error);
    stopSpeech();
  });
}

export function startSegmentedSpeech(text: string, rate = 0.74, onStart?: () => void) {
  const segments = splitSpeechText(text);
  if (!segments.length || !stopSpeech() || !isSpeechSupported()) return false;
  playbackSegments = segments;
  playbackIndex = 0;
  playbackRate = rate;
  pendingPlaybackStart = onStart;
  emitPlaybackState("loading");
  const run = playbackRun;
  return playCurrentSegment(run);
}

// Each repetition is a complete utterance. Advance only on its end event,
// never on an estimated reading duration. The shared run token means every
// existing stop/manual-speech action also cancels all remaining repetitions.
export function startRepeatedSpeech(text: string, repetitions = 3, rate = 0.82) {
  if (!text.trim() || !Number.isInteger(repetitions) || repetitions < 1 || repetitions > 10) return false;
  if (!stopSpeech() || !isSpeechSupported()) return false;
  playbackSegments = Array.from({ length: repetitions }, () => text.trim());
  playbackIndex = 0;
  playbackRate = rate;
  emitPlaybackState("loading");
  return playCurrentSegment(playbackRun);
}

// One shared cancellation token owns all four utterances. Never estimate
// duration or route Chinese through the selected English voice.
export function startBilingualSentenceSpeech(english: string, chinese: string) {
  if (!english.trim() || !chinese.trim()) return false;
  if (!stopSpeech() || !isSpeechSupported()) return false;
  playbackSegments = [english.trim(), english.trim(), english.trim(), chinese.trim()];
  playbackLanguages = ["en-US", "en-US", "en-US", "zh-CN"];
  playbackRates = [0.76, 0.76, 0.76, 0.88];
  playbackIndex = 0;
  emitPlaybackState("loading");
  return playCurrentSegment(playbackRun);
}

export function toggleSegmentedSpeech() {
  if (!isSpeechSupported() || playbackState === "idle" || !playbackSegments.length) return "idle" as const;
  if (playbackState === "loading") return "loading" as const;
  try {
    if (playbackState === "paused") {
      emitPlaybackState(activeUtteranceStarted ? "playing" : "loading");
      if (activeUtterance && !activeUtteranceStarted) watchSpeechStartup(playbackRun, activeUtterance);
      window.speechSynthesis.resume();
      return playbackState;
    }
    emitPlaybackState("paused");
    window.speechSynthesis.pause();
    return "paused" as const;
  } catch {
    emitSpeechError("unavailable");
    stopSpeech();
    return "idle" as const;
  }
}
