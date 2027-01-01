// Consecutive cards share their session array. New lookups and retries have
// their own array, even when they contain exactly the same items.
export function acceptSessionRating<T>(
  lock: { current: { items: readonly T[]; until: number } | null },
  items: readonly T[],
  now = performance.now(),
) {
  const previous = lock.current;
  if (previous?.items === items && now < previous.until) return false;
  lock.current = { items, until: now + 350 };
  return true;
}

// The reveal and rating buttons occupy the same space. A second tap there
// belongs to the old control, even when React has already swapped the buttons.
export type RecallTap = { lesson: readonly number[]; revealed: boolean; x: number; y: number; at: number };

export function acceptRecallTap(
  last: { current: RecallTap | null },
  lesson: readonly number[],
  revealed: boolean,
  event: Pick<MouseEvent, "clientX" | "clientY" | "detail" | "timeStamp">,
) {
  const { clientX: x, clientY: y, timeStamp: at } = event;
  if (!event.detail && !x && !y) {
    last.current = null; // keyboard or assistive activation
    return true;
  }
  const previous = last.current;
  if (previous?.lesson === lesson && previous.revealed !== revealed
    && at >= previous.at && at - previous.at < 350
    && Math.hypot(x - previous.x, y - previous.y) <= 24) return false;
  last.current = { lesson, revealed, x, y, at };
  return true;
}

const lessonKinds = ["word", "sentence", "pattern"] as const;
export type LessonKind = typeof lessonKinds[number];
type Lessons = Record<LessonKind, { updatedAt: number } | null>;
const lessonViewKey = "english-flow-visible-lesson-v1";

function orderedLessons(lessons: Lessons) {
  return lessonKinds.filter(kind => lessons[kind])
    .sort((left, right) => lessons[right]!.updatedAt - lessons[left]!.updatedAt);
}

// A tab may be displaying an older lesson without any new rating or movement.
// Match all three timestamps so a changed, removed or replaced course wins.
function lessonView(kind: LessonKind, lessons: Lessons) {
  return JSON.stringify([kind, ...lessonKinds.map(key => lessons[key]?.updatedAt)]);
}

export function lessonToResume(host: Pick<Window, "sessionStorage">, lessons: Lessons) {
  const ordered = orderedLessons(lessons);
  if (ordered.length > 1) {
    try {
      const view = host.sessionStorage.getItem(lessonViewKey);
      return ordered.find(kind => lessonView(kind, lessons) === view) ?? ordered[0];
    } catch { /* The saved courses remain available without tab storage. */ }
  }
  return ordered.at(0);
}

export function rememberLessonView(host: Pick<Window, "sessionStorage">, visible: LessonKind | null, lessons: Lessons) {
  try {
    if (visible && lessons[visible] && orderedLessons(lessons)[0] !== visible) {
      host.sessionStorage.setItem(lessonViewKey, lessonView(visible, lessons));
    } else {
      host.sessionStorage.removeItem(lessonViewKey);
    }
  } catch { /* This optional hint must never block normal learning or saving. */ }
}

// A saved card position addresses the original ID list, before legacy repeats,
// unavailable items or out-of-band sentences are removed.
export function restoredCardIndex<T>(original: readonly T[] | undefined, stored: number | undefined, retained: readonly T[]) {
  const position = Number.isInteger(stored) ? Number(stored) : 0;
  const fallback = Math.max(0, Math.min(position, retained.length - 1));
  if (!Array.isArray(original) || position < 0 || position >= original.length) return fallback;
  const active = original[position];
  if (retained[fallback] === active) return fallback;
  const mapped = retained.indexOf(active);
  return mapped >= 0 ? mapped : fallback;
}

// Scores stay per question, but retrying the same missed word only needs one card.
export function missedQuizWords<T extends { id: number }>(words: readonly T[], results: readonly boolean[]): T[] {
  const seen = new Set<number>();
  return words.filter((word, index) => {
    if (results[index] !== false || seen.has(word.id)) return false;
    seen.add(word.id);
    return true;
  });
}

export function takeRotatedSpread<T>(items: T[], count: number, rotation: number) {
  if (count <= 0 || !items.length) return [];
  if (items.length <= count) return items;
  const offset = ((Math.trunc(rotation) % items.length) + items.length) % items.length;
  const step = items.length / count;
  return Array.from({ length: count }, (_, index) => items[(Math.floor(index * step) + offset) % items.length]);
}

// A continuous session includes the entire selected range. Keep each partition
// in its original order so new material advances naturally and saved prefixes
// can be retained when an older grouped session is extended.
export function selectContinuousSession<T extends { id: string | number }>(
  items: readonly T[],
  seenIds: ReadonlySet<T["id"]>,
  difficultIds: ReadonlySet<T["id"]>,
  masteredIds: ReadonlySet<T["id"]>,
) {
  const groups: T[][] = [[], [], [], []];
  const included = new Set<T["id"]>();
  for (const item of items) {
    if (included.has(item.id)) continue;
    included.add(item.id);
    const group = difficultIds.has(item.id) ? 1 : masteredIds.has(item.id) ? 3 : seenIds.has(item.id) ? 2 : 0;
    groups[group].push(item);
  }
  return groups.flat();
}

// Continue forward after a rating, then return to cards skipped by swiping.
export function nextUnratedIndex<Id extends string | number>(
  cards: readonly { id: Id }[],
  current: number,
  ratings: Partial<Record<Id, unknown>>,
) {
  for (let offset = 1; offset <= cards.length; offset++) {
    const index = (current + offset) % cards.length;
    if (!ratings[cards[index].id]) return index;
  }
  return -1;
}

export function hasUnfinishedRatings<T extends string | number>(ids: T[], ratings: Partial<Record<T, unknown>>) {
  return ids.some((id) => !Object.prototype.hasOwnProperty.call(ratings, id));
}

export function newestSnapshot<T extends { updatedAt: number }>(stored: T | null, memory: T | null) {
  if (!stored) return memory;
  if (!memory) return stored;
  return memory.updatedAt >= stored.updatedAt ? memory : stored;
}

export function scheduleMasteredWord(previous: { due: number; stage: number } | undefined, now: number, dayMs: number) {
  return {
    due: Math.max(previous?.due ?? 0, now + dayMs),
    stage: Math.max(previous?.stage ?? 0, 1),
  };
}

export function normalizeQuizAnswer(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[.,!?;:。\s]+$/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

export function nextReviewStage(currentStage: number, rating: "again" | "hard" | "good" | "easy") {
  const stage = Math.min(Math.max(Math.trunc(currentStage), 0), 5);
  if (rating === "again") return 0;
  if (rating === "hard") return stage;
  return Math.min(stage + (rating === "easy" ? 2 : 1), 5);
}

export function reviewIntervalDays(currentStage: number, rating: "again" | "hard" | "good" | "easy") {
  const stage = Math.min(Math.max(Math.trunc(currentStage), 0), 4);
  if (rating === "again") return 0;
  if (rating === "hard") return 1;
  return (rating === "good" ? [1, 3, 7, 14, 30] : [3, 7, 14, 30, 60])[stage];
}

export function nextScheduledReview(schedule: Record<number, { due: number }>, now: number) {
  return Object.values(schedule).reduce<number | null>((next, entry) => (
    entry.due > now && (next === null || entry.due < next) ? entry.due : next
  ), null);
}

export function blankAnswerInSentence(sentence: string, answer: string) {
  const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`\\b${escaped}\\b`, "gi");
  const blanked = sentence.replace(regex, "______");
  return blanked === sentence ? null : blanked;
}
