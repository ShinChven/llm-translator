/**
 * Cloud TTS models cap the audio one request can return (Gemini stops at
 * 16,384 output tokens, roughly ten minutes) and tend to drift or stop early
 * well before that on long input, so a long result used to go quiet partway
 * through. Splitting it into segments of about a hundred seconds of speech
 * keeps every request far from both problems.
 *
 * Length is measured in speaking time rather than characters: English is read
 * at roughly fifteen characters a second, Chinese, Japanese and Korean at
 * roughly five, so each of their characters weighs three.
 */
export const MAX_SEGMENT_WEIGHT = 1500;

const DENSE_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const DENSE_WEIGHT = 3;

/**
 * Coarsest first: paragraphs, sentences, clauses, words. Each split is
 * zero-width and lands before the next non-space character, so punctuation,
 * closing quotes and spacing stay with the piece they end and the pieces join
 * back into the original text.
 */
const BREAKS: readonly RegExp[] = [
  /(?<=\n\s*)(?=\S)/,
  /(?<=[.!?…][)\]"'”’」』）]*\s+)(?=\S)|(?<=[。！？][)\]"'”’」』）]*)(?=[^\s)\]"'”’」』）])/,
  /(?<=[,;:]\s+)(?=\S)|(?<=[，、；：])(?=\S)/,
  /(?<=\s)(?=\S)/,
];

const SENTENCE_BREAK = BREAKS[1];

/**
 * Share of the estimated spoken length that a resume treats as heard. The
 * estimate rests on an average speaking rate, so it is trimmed to err towards
 * repeating a little rather than skipping anything.
 */
const RESUME_MARGIN = 0.9;

export function speechWeight(text: string): number {
  const dense = text.match(DENSE_SCRIPT)?.length ?? 0;
  return text.length + dense * (DENSE_WEIGHT - 1);
}

/** Ordered segments that each fit `maxWeight`, preferring the coarsest break. */
export function splitForSpeech(
  text: string,
  maxWeight = MAX_SEGMENT_WEIGHT,
): string[] {
  const segments: string[] = [];
  let current = "";
  let currentWeight = 0;

  for (const piece of atomize(text, 0, maxWeight)) {
    const weight = speechWeight(piece);
    if (current && currentWeight + weight > maxWeight) {
      segments.push(current);
      current = "";
      currentWeight = 0;
    }
    current += piece;
    currentWeight += weight;
  }
  if (current) segments.push(current);

  return segments.map((segment) => segment.trim()).filter(Boolean);
}

/** Splits only the pieces that are still too long, one level finer each time. */
function atomize(text: string, level: number, maxWeight: number): string[] {
  if (speechWeight(text) <= maxWeight) return [text];
  if (level === BREAKS.length) return hardSplit(text, maxWeight);
  return text
    .split(BREAKS[level])
    .flatMap((part) => atomize(part, level + 1, maxWeight));
}

/** Last resort for unbroken runs, cut by code point so no surrogate is split. */
function hardSplit(text: string, maxWeight: number): string[] {
  const parts: string[] = [];
  let current = "";
  let currentWeight = 0;

  for (const char of text) {
    const weight = speechWeight(char);
    if (current && currentWeight + weight > maxWeight) {
      parts.push(current);
      current = "";
      currentWeight = 0;
    }
    current += char;
    currentWeight += weight;
  }
  if (current) parts.push(current);

  return parts;
}

/**
 * What is left to say after a request stopped partway through `text`, having
 * produced audio for about `spokenWeight` of it. Speech audio carries no word
 * timings, so the cut is estimated, trimmed by a margin, and moved back to the
 * start of the sentence it falls in: a resumed request may repeat a few words
 * but never skips any.
 */
export function unspokenRemainder(text: string, spokenWeight: number): string {
  const heard = spokenWeight * RESUME_MARGIN;
  let covered = 0;
  let resumeAt = 0;
  for (const sentence of text.split(SENTENCE_BREAK)) {
    covered += speechWeight(sentence);
    if (covered > heard) break;
    resumeAt += sentence.length;
  }
  return text.slice(resumeAt).trim();
}
