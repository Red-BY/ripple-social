import { readFileSync } from "node:fs";
import {
  DataSet,
  englishDataset,
  englishRecommendedTransformers,
  parseRawPattern,
  RegExpMatcher,
} from "obscenity";

const blocklistPatterns = readFileSync(new URL("./blocklist.txt", import.meta.url), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));

const dataset = new DataSet<{ originalWord: string }>().addAll(englishDataset);
for (const raw of blocklistPatterns) {
  dataset.addPhrase((phrase) =>
    phrase.setMetadata({ originalWord: raw }).addPattern(parseRawPattern(raw)),
  );
}

const matcher = new RegExpMatcher({
  ...dataset.build(),
  ...englishRecommendedTransformers,
});

/** Whether user-supplied text matches the profanity filter (obscenity's English set + the repo blocklist). */
export function containsBannedText(text: string): boolean {
  // Underscores join words in Usernames ("kys_now"); read them as spaces so whole-word patterns still match.
  return matcher.hasMatch(text.replaceAll("_", " "));
}
