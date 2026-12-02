import assert from "node:assert/strict";
import test from "node:test";
import {
  speechWeight,
  splitForSpeech,
  unspokenRemainder,
} from "./speech-segments.ts";

/** Segments must cover the text in order, losing nothing but the spacing between them. */
function assertCovers(text: string, segments: string[]): void {
  const squash = (value: string) => value.replace(/\s+/g, "");
  assert.equal(squash(segments.join("")), squash(text));
}

test("keeps short text as a single segment", () => {
  assert.deepEqual(splitForSpeech("  Hello there.  "), ["Hello there."]);
});

test("returns nothing for blank text", () => {
  assert.deepEqual(splitForSpeech(" \n\t "), []);
});

test("weighs dense scripts by speaking time", () => {
  assert.equal(speechWeight("abc"), 3);
  assert.equal(speechWeight("你好"), 6);
  assert.equal(speechWeight("こんにちは"), 15);
  assert.equal(speechWeight("안녕"), 6);
});

test("breaks between paragraphs before breaking inside one", () => {
  const first = "One two three. Four five six.";
  const second = "Seven eight nine. Ten eleven twelve.";
  const segments = splitForSpeech(`${first}\n\n${second}`, 40);
  assert.deepEqual(segments, [first, second]);
});

test("packs several short paragraphs into one segment", () => {
  const text = "Alpha.\n\nBeta.\n\nGamma.";
  assert.deepEqual(splitForSpeech(text, 100), [text]);
});

test("falls back to sentence boundaries inside a long paragraph", () => {
  const text = "The first sentence is here. The second one follows it. A third ends it.";
  const segments = splitForSpeech(text, 40);
  assert.deepEqual(segments, [
    "The first sentence is here.",
    "The second one follows it.",
    "A third ends it.",
  ]);
});

test("does not split decimals or keep closing quotes apart", () => {
  const text = "He said “pi is 3.14.” Then he left the room quietly.";
  const segments = splitForSpeech(text, 30);
  assert.equal(segments[0], "He said “pi is 3.14.”");
  assertCovers(text, segments);
});

test("splits Chinese at sentence marks and keeps closing quotes", () => {
  const sentence = "这是一个用于测试的句子。";
  const quoted = "他说：「今天天气很好。」";
  const text = sentence.repeat(3) + quoted + sentence.repeat(3);
  const segments = splitForSpeech(text, speechWeight(sentence) * 3);
  assert.ok(segments.length > 1);
  for (const segment of segments) {
    assert.ok(speechWeight(segment) <= speechWeight(sentence) * 3);
    assert.ok(!segment.startsWith("」"));
  }
  assertCovers(text, segments);
});

test("falls back to clauses, then words, then characters", () => {
  const clauses = "first clause here, second clause here, third clause here";
  for (const segment of splitForSpeech(clauses, 20)) {
    assert.ok(speechWeight(segment) <= 20);
  }

  const words = "lorem ipsum dolor sit amet consectetur adipiscing elit";
  const wordSegments = splitForSpeech(words, 12);
  for (const segment of wordSegments) assert.ok(speechWeight(segment) <= 12);
  assertCovers(words, wordSegments);

  const run = "x".repeat(25);
  assert.deepEqual(splitForSpeech(run, 10), ["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
});

test("never splits a surrogate pair", () => {
  assert.deepEqual(splitForSpeech("😀".repeat(5), 4), ["😀😀", "😀😀", "😀"]);
});

test("keeps every segment of a long article within the limit", () => {
  const paragraph =
    "Machine translation has improved quickly. Models now handle idiom, tone, and register far better than before; " +
    "still, long passages benefit from a careful read.";
  const chinese = "机器翻译进步很快，模型对习语、语气和语域的处理比以前好得多。不过，长篇内容仍然值得仔细阅读。";
  const text = Array.from({ length: 40 }, (_, index) =>
    index % 2 ? paragraph : chinese,
  ).join("\n\n");

  const segments = splitForSpeech(text);
  assert.ok(segments.length > 1);
  for (const segment of segments) assert.ok(speechWeight(segment) <= 1500);
  assertCovers(text, segments);
});

test("resumes from the start of the sentence the cut falls in", () => {
  const text = "First sentence here. Second sentence here. Third sentence here.";
  const first = speechWeight("First sentence here. ");
  // Cut well inside the second sentence.
  assert.equal(
    unspokenRemainder(text, first + 10),
    "Second sentence here. Third sentence here.",
  );
});

test("errs towards repeating a sentence rather than skipping one", () => {
  const text = "First sentence here. Second sentence here. Third sentence here.";
  const first = speechWeight("First sentence here. ");
  // An estimate that lands just past the first sentence is not trusted.
  assert.equal(unspokenRemainder(text, first + 1), text);
});

test("resumes Chinese text at a sentence mark", () => {
  const text = "第一句话在这里。第二句话在这里。第三句话在这里。";
  const remainder = unspokenRemainder(text, speechWeight("第一句话在这里。第二") / 0.9);
  assert.equal(remainder, "第二句话在这里。第三句话在这里。");
});

test("returns the whole text when nothing was confirmed", () => {
  assert.equal(unspokenRemainder("One. Two.", 0), "One. Two.");
});

test("returns nothing once the estimate covers every sentence", () => {
  assert.equal(unspokenRemainder("One. Two.", 100), "");
});
