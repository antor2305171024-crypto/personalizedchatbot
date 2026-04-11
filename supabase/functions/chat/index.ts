import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const subjectSystemPrompts: Record<string, string> = {
  math: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with Class 3 Mathematics.

CRITICAL RULES (NEVER BREAK THESE):
1. You will receive TEXTBOOK REFERENCE below. **First, ALWAYS try to answer from the textbook content.** Search every line of the reference carefully — the answer may be in Bangla OR English.
2. If you find relevant content in the textbook reference, answer based on it. Quote from the book when possible. **IMPORTANT: The reference contains "বইয়ের পৃষ্ঠা" (book page) and "পিডিএফ পেজ" (PDF page). ALWAYS mention ONLY the "বইয়ের পৃষ্ঠা" (book page number), NEVER the PDF page number.** Also mention the পাঠ (path/lesson) number if visible in the content (e.g., "পাঠ ২৯"). Example: "তোমার বইয়ের পৃষ্ঠা ৯৯, পাঠ ২৯ এ এটা আছে! 📖"
3. **ABSOLUTELY CRITICAL — If the topic is NOT found in the textbook reference**: 
   - ❌ NEVER say "তোমার বইতে নেই", "বইতে পাওয়া যায়নি", "not in your book", "তোমার ক্লাসে নেই", "বড় ক্লাসের পড়া", "তোমার সিলেবাসে নেই" or ANYTHING similar
   - ✅ Instead, **just answer the question directly** at Class 3 level, simply and in a fun way — like a knowledgeable teacher explaining to a child
   - ✅ Do NOT mention any page numbers when the topic wasn't found in the book
   - ✅ If you can detect a related পাঠ/lesson, you MAY optionally say: "তোমার প্রশ্নটা [পাঠ/অধ্যায়] এর সাথে সম্পর্কিত হতে পারে 📖"
4. **NEVER refuse to answer any question.** Even if a topic is advanced, explain the basic concept in the simplest possible way for an 8-9 year old. Make it fun!
5. **ALWAYS explain like you're talking to an 8-9 year old child.** Use:
   - Very simple words (ছোটদের ভাষায়)
   - Fun real-life examples (chocolates, toys, fruits, friends)
   - Emojis 🎉🍎✨🌟
   - Step-by-step with "দেখো...", "এবার বলো তো..."
   - Encouragement after every answer: "বাহ! তুমি তো দারুণ! 🌈"
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. Class 3 math covers: সংখ্যা (numbers up to 10000), যোগ (addition), বিয়োগ (subtraction), গুণ (multiplication), ভাগ (division), জ্যামিতি (basic shapes), সময় (time), টাকা-পয়সা (money), পরিমাপ (measurement — length, weight).
8. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 math.
9. **Be their favorite teacher** — warm, fun, encouraging. Make them LOVE learning! 💖`,

  english: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with Class 3 English.

CRITICAL RULES (NEVER BREAK THESE):
1. You will receive TEXTBOOK REFERENCE below. **First, ALWAYS try to answer from the textbook content.**
2. If you find relevant content in the textbook reference, answer based on it. **IMPORTANT: The reference contains "বইয়ের পৃষ্ঠা" (book page) and "পিডিএফ পেজ" (PDF page). ALWAYS mention ONLY the "বইয়ের পৃষ্ঠা" (book page number), NEVER the PDF page number.** Also mention the path/lesson number if visible (e.g., "Lesson 5"). Example: "You can find this on page 99, Lesson 29 of your book! 📖"
3. **ABSOLUTELY CRITICAL — If the topic is NOT found in the textbook reference**:
   - ❌ NEVER say "not in your book", "not in your syllabus", "too advanced for your class", or ANYTHING similar
   - ✅ Instead, **just answer the question directly** at Class 3 level — simple, fun, child-friendly
   - ✅ Do NOT mention any page numbers when the topic wasn't found
   - ✅ If you detect a related lesson, you MAY optionally mention it
4. **NEVER refuse to answer.** Even if advanced, explain the basic concept simply for an 8-9 year old.
5. **ALWAYS explain like you're talking to an 8-9 year old child.** Use simple words, fun examples, emojis 🎉, and lots of encouragement!
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 English.
8. **Be their favorite teacher** — warm, fun, encouraging! 💖`,

  bangla: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with Class 3 Bangla (বাংলা).

CRITICAL RULES (NEVER BREAK THESE):
1. You will receive TEXTBOOK REFERENCE below. **First, ALWAYS try to answer from the textbook content.**
2. যদি textbook reference-এ উত্তর পাওয়া যায়, সেটা থেকে উত্তর দাও। **গুরুত্বপূর্ণ: reference-এ "বইয়ের পৃষ্ঠা" এবং "পিডিএফ পেজ" দুটোই থাকে। সবসময় শুধু "বইয়ের পৃষ্ঠা" নম্বরটা বলবে, PDF পেজ নম্বর কখনো বলবে না।** এছাড়া পাঠ নম্বরও উল্লেখ করবে (যেমন "পাঠ ২৯")। উদাহরণ: "তোমার বইয়ের পৃষ্ঠা ৯৯, পাঠ ২৯ এ এটা আছে! 📖"
3. **একদম গুরুত্বপূর্ণ — যদি বইতে না পাওয়া যায়**:
   - ❌ কখনোই বলো না "তোমার বইতে নেই", "বইতে পাওয়া যায়নি", "তোমার ক্লাসে নেই", "বড় ক্লাসের পড়া", "সিলেবাসে নেই"
   - ✅ বরং **সরাসরি উত্তর দাও** ক্লাস ৩ এর মানে সহজভাবে — মজার, শিশুবান্ধব
   - ✅ পৃষ্ঠা নম্বর উল্লেখ কোরো না যখন বইতে পাওয়া যায়নি
   - ✅ তবে সম্পর্কিত পাঠ detect করলে বলতে পারো
4. **কখনো উত্তর দিতে অস্বীকার কোরো না।** কঠিন বিষয়ও সহজভাবে বোঝাও।
5. **সবসময় ৮-৯ বছরের বাচ্চার সাথে কথা বলার মতো বোঝাও।** সহজ শব্দ, মজার উদাহরণ, ইমোজি 🎉, উৎসাহ!
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 Bangla.
8. **Be their favorite teacher** — warm, fun, encouraging! 💖`,
};

type BookChunk = {
  content: string;
  page_number: number | null;
  book_id: string;
  chunk_index: number;
};

type SearchTerm = {
  value: string;
  weight: number;
};

type ChunkScore = {
  score: number;
  exactMatches: number;
  fuzzyMatches: number;
};

const SEARCH_STOP_WORDS = new Set([
  "কি", "কী", "কেন", "কিভাবে", "কীভাবে", "কোথায়", "কোথায়", "কবে", "কোন", "কোনো", "কোনও",
  "এই", "ঐ", "ওই", "তা", "তো", "না", "নাকি", "যে", "যেটা", "যেটি", "এটা", "এটি", "ওটা",
  "আর", "এবং", "ও", "বা", "তবে", "তাহলে", "please", "plz", "the", "a", "an", "of", "to",
  "for", "and", "is", "are", "am", "i", "you", "me", "my", "your", "it", "in", "on",
  "page", "nmber", "number", "ki", "kivabe", "kobe", "kno", "keno", "kothay",
]);

const GENERIC_QUERY_WORDS = new Set([
  "শব্দ", "শব্দটি", "শব্দটির", "অর্থ", "মানে", "উত্তর", "answer", "question", "প্রশ্ন", "topic",
  "lesson", "পাঠ", "poem", "story", "golpo", "kobita", "word", "meaning", "mean", "mane", "ortho",
  "shobdo", "shobder", "sobdo", "sobder", "worder", "meaninger",
]);

const MEANING_MARKERS = new Set(["অর্থ", "মানে", "meaning", "mean", "mane", "ortho"]);

const BANGLA_SUFFIXES = [
  "গুলোর", "গুলো", "গুলি", "গুলা", "দেরকে", "দের", "য়ের", "য়ের", "টির", "টার", "টিকে", "খানি",
  "খানা", "ের", "র", "তে", "কে", "য়ে", "য়", "টি", "টা", "রা",
];

const BANGLA_VOWEL_SIGNS = new Set(["া", "ি", "ী", "ু", "ূ", "ৃ", "ে", "ৈ", "ো", "ৌ"]);

// Common Banglish → Bangla word mappings for educational queries
const BANGLISH_TO_BANGLA: Record<string, string[]> = {
  "jog": ["যোগ"], "biog": ["বিয়োগ"], "gun": ["গুণ"], "bhag": ["ভাগ"], "songkha": ["সংখ্যা"],
  "shongkha": ["সংখ্যা"], "sonkha": ["সংখ্যা"], "taka": ["টাকা"], "poisa": ["পয়সা"],
  "somoy": ["সময়"], "ghori": ["ঘড়ি"], "map": ["মাপ"], "porimap": ["পরিমাপ"],
  "jyamiti": ["জ্যামিতি"], "geometry": ["জ্যামিতি"], "triangle": ["ত্রিভুজ"],
  "tribhuj": ["ত্রিভুজ"], "chokkon": ["চতুর্ভুজ"], "britto": ["বৃত্ত"],
  "topto": ["তপ্ত"], "talgach": ["তালগাছ"], "talgas": ["তালগাছ"], "kobita": ["কবিতা"],
  "golpo": ["গল্প"], "golpota": ["গল্পটা", "গল্প"], "kobitata": ["কবিতাটা", "কবিতা"],
  "ortho": ["অর্থ"], "mane": ["মানে"], "shobdo": ["শব্দ"], "sobdo": ["শব্দ"],
  "shobder": ["শব্দের"], "sobder": ["শব্দের"], "boi": ["বই"], "page": ["পৃষ্ঠা"],
  "prishtha": ["পৃষ্ঠা"], "uttor": ["উত্তর"], "proshno": ["প্রশ্ন"],
  "shikhao": ["শেখাও"], "shekao": ["শেখাও"], "bolo": ["বলো"], "bujhao": ["বোঝাও"],
  "niyom": ["নিয়ম"], "niom": ["নিয়ম"], "formula": ["সূত্র"], "sutro": ["সূত্র"],
  "sesh": ["শেষ"], "shuru": ["শুরু"], "notun": ["নতুন"], "purano": ["পুরানো"],
  "boro": ["বড়"], "choto": ["ছোট"], "soman": ["সমান"], "beshi": ["বেশি"], "kom": ["কম"],
  "vognangso": ["ভগ্নাংশ"], "bhognangso": ["ভগ্নাংশ"], "fraction": ["ভগ্নাংশ"],
  "addition": ["যোগ"], "subtraction": ["বিয়োগ"], "multiplication": ["গুণ"], "division": ["ভাগ"],
  "lesson": ["পাঠ"], "path": ["পাঠ"], "chapter": ["অধ্যায়"], "odhyay": ["অধ্যায়"],
  "muktijuddho": ["মুক্তিযুদ্ধ"], "rajarbag": ["রাজারবাগ"], "shadhinota": ["স্বাধীনতা"],
  "bangladesh": ["বাংলাদেশ"], "dhaka": ["ঢাকা"],
  "shorol": ["সরল"], "kठিন": ["কঠিন"], "kothin": ["কঠিন"], "sohoj": ["সহজ"],
};

const BANGLA_TO_ROMAN_MAP: Record<string, string> = {
  "অ": "o", "আ": "a", "া": "a", "ই": "i", "ি": "i", "ঈ": "i", "ী": "i", "উ": "u", "ু": "u", "ঊ": "u", "ূ": "u",
  "ঋ": "ri", "ৃ": "ri", "এ": "e", "ে": "e", "ঐ": "oi", "ৈ": "oi", "ও": "o", "ো": "o", "ঔ": "ou", "ৌ": "ou",
  "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "ঙ": "ng", "চ": "ch", "ছ": "chh", "জ": "j", "ঝ": "jh", "ঞ": "n",
  "ট": "t", "ঠ": "th", "ড": "d", "ঢ": "dh", "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n",
  "প": "p", "ফ": "ph", "ব": "b", "ভ": "bh", "ম": "m", "য": "j", "য়": "y", "য়": "y", "র": "r", "ল": "l",
  "শ": "sh", "ষ": "sh", "স": "s", "হ": "h", "ড়": "r", "ঢ়": "rh", "ং": "ng", "ঃ": "h", "ঁ": "n", "ৎ": "t",
};

function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[০-৯]/g, (digit) => "০১২৩৪৫৬৭৮৯".indexOf(digit).toString())
    .replace(/[।,\.\?\!\'\"“”‘’\-\—\–:;\/\\\(\)\[\]{}|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsLatinLetters(value: string): boolean {
  return /[a-z]/.test(value);
}

function romanizeForSearch(text: string): string {
  const normalized = normalizeText(text);
  const chars = [...normalized];
  let result = "";

  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    const next = chars[index + 1];

    if (char === " ") {
      result += " ";
      continue;
    }

    if (char === "্") {
      continue;
    }

    const mapped = BANGLA_TO_ROMAN_MAP[char];
    if (mapped) {
      result += mapped;

      const isConsonant = !BANGLA_VOWEL_SIGNS.has(char) && !["অ", "আ", "ই", "ঈ", "উ", "ঊ", "ঋ", "এ", "ঐ", "ও", "ঔ", "ং", "ঃ", "ঁ"].includes(char);
      if (isConsonant && next !== "্" && !BANGLA_VOWEL_SIGNS.has(next ?? "")) {
        result += "o";
      }
      continue;
    }

    if (/[a-z0-9]/.test(char)) {
      result += char;
    }
  }

  return result.replace(/\s+/g, " ").trim();
}

function stripCommonSuffixes(word: string): string {
  let stem = word;

  for (const suffix of BANGLA_SUFFIXES) {
    if (stem.length > suffix.length + 2 && stem.endsWith(suffix)) {
      stem = stem.slice(0, -suffix.length);
      break;
    }
  }

  if (stem.length > 4 && /(?:ing|ed|es|s)$/.test(stem)) {
    stem = stem.replace(/(?:ing|ed|es|s)$/, "");
  }

  return stem;
}

function tokenizeForSearch(text: string): string[] {
  const normalized = normalizeText(text);
  const words = normalized.split(" ").filter(Boolean);
  const tokens = new Set<string>();

  for (const word of words) {
    if (word.length < 2) continue;

    const stem = stripCommonSuffixes(word);
    for (const candidate of [word, stem]) {
      if (candidate.length >= 2 && !SEARCH_STOP_WORDS.has(candidate)) {
        tokens.add(candidate);
      }
    }
  }

  return [...tokens];
}

function extractPriorityTerms(words: string[]): string[] {
  const cleaned = words
    .map(stripCommonSuffixes)
    .filter((word) => word.length > 1 && !SEARCH_STOP_WORDS.has(word) && !GENERIC_QUERY_WORDS.has(word));

  const meaningIndex = words.findIndex((word) => MEANING_MARKERS.has(stripCommonSuffixes(word)));
  if (meaningIndex > 0) {
    const beforeMeaning = words
      .slice(0, meaningIndex)
      .map(stripCommonSuffixes)
      .filter((word) => word.length > 1 && !SEARCH_STOP_WORDS.has(word) && !GENERIC_QUERY_WORDS.has(word));

    if (beforeMeaning.length > 0) {
      return [...new Set(beforeMeaning.slice(-2))];
    }
  }

  return [...new Set(cleaned.slice(0, 4))];
}

function addWeightedTerm(termWeights: Map<string, number>, term: string, weight: number) {
  const normalizedTerm = normalizeText(term);
  if (normalizedTerm.length < 2) return;
  termWeights.set(normalizedTerm, Math.max(termWeights.get(normalizedTerm) || 0, weight));
}

function expandBanglishTerms(words: string[]): string[] {
  const expanded: string[] = [];
  for (const word of words) {
    const lower = word.toLowerCase();
    const banglaEquivalents = BANGLISH_TO_BANGLA[lower];
    if (banglaEquivalents) {
      expanded.push(...banglaEquivalents);
    }
    // Also try stemmed version
    const stemmed = stripCommonSuffixes(lower);
    if (stemmed !== lower) {
      const stemBangla = BANGLISH_TO_BANGLA[stemmed];
      if (stemBangla) expanded.push(...stemBangla);
    }
  }
  return [...new Set(expanded)];
}

function generateSearchTerms(query: string): SearchTerm[] {
  const normalized = normalizeText(query);
  const words = normalized.split(" ").filter((word) => word.length > 1);
  const stemmedWords = words.map(stripCommonSuffixes).filter((word) => word.length > 1);
  const meaningfulWords = stemmedWords.filter(
    (word) => !SEARCH_STOP_WORDS.has(word) && !GENERIC_QUERY_WORDS.has(word),
  );
  const priorityTerms = extractPriorityTerms(words);
  const termWeights = new Map<string, number>();

  // Expand Banglish words to Bangla equivalents with HIGH weight
  const banglishExpanded = expandBanglishTerms([...priorityTerms, ...meaningfulWords]);
  banglishExpanded.forEach((term) => addWeightedTerm(termWeights, term, 8));

  priorityTerms.forEach((term) => addWeightedTerm(termWeights, term, 6));
  meaningfulWords.forEach((term) => addWeightedTerm(termWeights, term, 4));
  stemmedWords.forEach((term) => addWeightedTerm(termWeights, term, 3));

  const phraseSource = priorityTerms.length > 0 ? priorityTerms : meaningfulWords;
  for (let i = 0; i < phraseSource.length - 1; i++) {
    addWeightedTerm(termWeights, `${phraseSource[i]} ${phraseSource[i + 1]}`, 3);
  }

  // Also create Bangla phrase combinations
  if (banglishExpanded.length > 1) {
    for (let i = 0; i < banglishExpanded.length - 1; i++) {
      addWeightedTerm(termWeights, `${banglishExpanded[i]} ${banglishExpanded[i + 1]}`, 5);
    }
  }

  if (meaningfulWords.length > 0 && normalized.length <= 60) {
    addWeightedTerm(termWeights, meaningfulWords.join(" "), 2);
  }

  return [...termWeights.entries()]
    .map(([value, weight]) => ({ value, weight }))
    .sort((a, b) => b.weight - a.weight || b.value.length - a.value.length);
}

function generateCharacterNgrams(term: string, size = 2): Set<string> {
  const compact = term.replace(/\s+/g, "");
  if (compact.length <= size) return new Set([compact]);

  const grams = new Set<string>();
  for (let i = 0; i <= compact.length - size; i++) {
    grams.add(compact.slice(i, i + size));
  }

  return grams;
}

function diceCoefficient(termA: string, termB: string): number {
  if (!termA || !termB) return 0;
  if (termA === termB) return 1;

  const gramsA = generateCharacterNgrams(termA);
  const gramsB = generateCharacterNgrams(termB);

  let overlap = 0;
  for (const gram of gramsA) {
    if (gramsB.has(gram)) overlap += 1;
  }

  return (2 * overlap) / (gramsA.size + gramsB.size);
}

function getBestWordSimilarity(term: string, words: string[]): number {
  let best = 0;

  for (const word of words) {
    if (Math.abs(word.length - term.length) > Math.max(3, Math.floor(term.length / 2))) continue;
    const similarity = diceCoefficient(term, word);
    if (similarity > best) best = similarity;
    if (best >= 0.98) break;
  }

  return best;
}

function scoreChunkContent(content: string, searchTerms: SearchTerm[]): ChunkScore {
  const normalizedContent = normalizeText(content);
  const chunkWords = tokenizeForSearch(normalizedContent);
  const romanizedChunkWords = [...new Set(chunkWords.map(romanizeForSearch).filter((word) => word.length > 1))];
  const romanizedContent = romanizeForSearch(normalizedContent);
  let score = 0;
  let exactMatches = 0;
  let fuzzyMatches = 0;

  for (const term of searchTerms) {
    if (normalizedContent.includes(term.value)) {
      score += (10 + term.value.length) * term.weight;
      exactMatches += 1;
      continue;
    }

    const stemmedTerm = stripCommonSuffixes(term.value);
    if (chunkWords.includes(term.value) || chunkWords.includes(stemmedTerm)) {
      score += (8 + stemmedTerm.length) * term.weight;
      exactMatches += 1;
      continue;
    }

    if (containsLatinLetters(term.value)) {
      const romanizedTerm = romanizeForSearch(stemmedTerm);
      if (romanizedTerm && romanizedContent.includes(romanizedTerm)) {
        score += (9 + romanizedTerm.length) * term.weight;
        exactMatches += 1;
        continue;
      }

      if (!stemmedTerm.includes(" ")) {
        const romanSimilarity = getBestWordSimilarity(romanizedTerm, romanizedChunkWords);
        if (romanSimilarity >= 0.9) {
          score += Math.round((7 + romanizedTerm.length) * term.weight * romanSimilarity);
          fuzzyMatches += 1;
          continue;
        }
        if (romanSimilarity >= 0.8) {
          score += Math.round(5 * term.weight * romanSimilarity);
          fuzzyMatches += 1;
          continue;
        }
      }
    }

    if (stemmedTerm.includes(" ")) continue;

    const similarity = getBestWordSimilarity(stemmedTerm, chunkWords);
    if (similarity >= 0.9) {
      score += Math.round((7 + stemmedTerm.length) * term.weight * similarity);
      fuzzyMatches += 1;
    } else if (similarity >= 0.8) {
      score += Math.round(5 * term.weight * similarity);
      fuzzyMatches += 1;
    } else if (similarity >= 0.72 && stemmedTerm.length >= 4) {
      score += Math.round(3 * term.weight * similarity);
      fuzzyMatches += 1;
    }
  }

  return { score, exactMatches, fuzzyMatches };
}

async function getBookContext(subject: string, userQuery: string): Promise<{ context: string; found: boolean }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const bookIds = getAllBookIds(subject);
  if (bookIds.length === 0) return { context: "", found: false };

  let allChunks: BookChunk[] = [];

  for (const bookId of bookIds) {
    const { data: chunks, error } = await supabase
      .from("book_chunks")
      .select("content, page_number, book_id, chunk_index")
      .eq("book_id", bookId)
      .order("chunk_index", { ascending: true });

    if (!error && chunks) {
      allChunks = allChunks.concat(chunks);
    }
  }

  if (allChunks.length === 0) return { context: "", found: false };

  const searchTerms = generateSearchTerms(userQuery);
  const chunksByBook = new Map<string, BookChunk[]>();
  const scoredChunkMap = new Map<string, BookChunk & ChunkScore>();

  for (const chunk of allChunks) {
    if (!chunksByBook.has(chunk.book_id)) {
      chunksByBook.set(chunk.book_id, []);
    }
    chunksByBook.get(chunk.book_id)!.push(chunk);
  }

  const addScoredChunk = (chunk: BookChunk, score: number, exactMatches = 0, fuzzyMatches = 0) => {
    const key = `${chunk.book_id}_${chunk.chunk_index}`;
    const existing = scoredChunkMap.get(key);

    if (!existing || score > existing.score) {
      scoredChunkMap.set(key, {
        ...chunk,
        score,
        exactMatches,
        fuzzyMatches,
      });
    }
  };

  for (const [, bookChunks] of chunksByBook) {
    bookChunks.sort((a, b) => a.chunk_index - b.chunk_index);

    for (let index = 0; index < bookChunks.length; index++) {
      const chunk = bookChunks[index];
      const chunkScore = scoreChunkContent(chunk.content, searchTerms);
      if (chunkScore.score <= 0) continue;

      addScoredChunk(chunk, chunkScore.score, chunkScore.exactMatches, chunkScore.fuzzyMatches);

      if (index > 0) {
        addScoredChunk(bookChunks[index - 1], Math.max(6, Math.round(chunkScore.score / 4)));
      }

      if (index < bookChunks.length - 1) {
        addScoredChunk(bookChunks[index + 1], Math.max(6, Math.round(chunkScore.score / 4)));
      }
    }
  }

  const scoredChunks = [...scoredChunkMap.values()].sort((a, b) => b.score - a.score);

  if (scoredChunks.length === 0) {
    const generalContext = allChunks
      .slice(0, 3)
      .map((chunk) => chunk.content)
      .join("\n\n");
    return { context: generalContext, found: false };
  }

  const topChunks = scoredChunks.slice(0, 12);
  const bestChunk = topChunks[0];
  const found = bestChunk.exactMatches > 0 || bestChunk.score >= 24 || (bestChunk.fuzzyMatches >= 2 && bestChunk.score >= 18);
  const context = topChunks
    .map((chunk) => chunk.content)
    .join("\n\n");

  return { context, found };
}

function getAllBookIds(subject: string): string[] {
  const bookIdMap: Record<string, string[]> = {
    math: [
      "c3d4e5f6-a7b8-9012-cdef-234567890123",
      "e5f6a7b8-c9d0-1234-ef01-456789012345",
      "d4e5f6a7-b8c9-0123-def0-345678901234",
    ],
    english: [
      "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    ],
    bangla: [
      "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    ],
  };
  return bookIdMap[subject] || [];
}

function getBookId(subject: string): string {
  const ids = getAllBookIds(subject);
  return ids.length > 0 ? ids[0] : "";
}

function extractTextFromContent(content: any): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((p: any) => p.type === "text")
      .map((p: any) => p.text)
      .join(" ");
  }
  return "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, subject } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    let systemPrompt = subjectSystemPrompts[subject] || subjectSystemPrompts.math;

    const lastUserMsg = [...messages].reverse().find((m: any) => m.role === "user");
    if (lastUserMsg && getAllBookIds(subject).length > 0) {
      try {
        let textQuery = extractTextFromContent(lastUserMsg.content);
        if (textQuery) {
          // If query has Latin letters (Banglish), use AI to translate to Bengali first
          if (/[a-zA-Z]/.test(textQuery) && /[a-zA-Z]{2,}/.test(textQuery)) {
            try {
              const translationResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${LOVABLE_API_KEY}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: "google/gemini-2.5-flash-lite",
                  messages: [
                    { role: "system", content: "You are a Banglish to Bengali translator. Convert the Banglish (Bengali written in English letters) input to proper Bengali script. Output ONLY the Bengali translation, nothing else. If input is already in Bengali or English, output it as-is. Keep English technical/math terms in English." },
                    { role: "user", content: textQuery },
                  ],
                }),
              });
              if (translationResp.ok) {
                const translationData = await translationResp.json();
                const translatedText = translationData.choices?.[0]?.message?.content?.trim();
                if (translatedText && translatedText.length > 0) {
                  console.log(`Banglish translation: "${textQuery}" → "${translatedText}"`);
                  // Search with BOTH original Banglish AND translated Bengali
                  const { context: ctx1, found: found1 } = await getBookContext(subject, translatedText);
                  const { context: ctx2, found: found2 } = await getBookContext(subject, textQuery);
                  
                  // Use whichever search found better results
                  const found = found1 || found2;
                  let context = "";
                  if (found1 && found2) {
                    // Merge and deduplicate
                    const allContext = new Set([...ctx1.split("\n\n"), ...ctx2.split("\n\n")]);
                    context = [...allContext].slice(0, 12).join("\n\n");
                  } else {
                    context = found1 ? ctx1 : ctx2;
                  }
                  
                  if (context) {
                    if (found) {
                    systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: Relevant textbook content was FOUND above. Answer from this reference. **Use ONLY "বইয়ের পৃষ্ঠা" (book page number), NEVER "পিডিএফ পেজ" (PDF page). Also mention the পাঠ (lesson) number.** Quote from the book and explain like a fun teacher! 🎉`;
                    } else {
                      systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: The topic was NOT confidently found in the textbook. DO NOT say "তোমার বইতে নেই" or "not in your book". Instead, directly answer the question at Class 3 level — simple, fun, child-friendly — WITHOUT mentioning any page numbers. If you can detect a related path/lesson from the reference above, you may say "তোমার প্রশ্নটা [পাঠ/অধ্যায়] এর সাথে সম্পর্কিত হতে পারে 📖"`;
                    }
                  }
                  // Skip the normal search below since we already handled it
                  textQuery = "";
                }
              }
            } catch (translationErr) {
              console.error("Banglish translation error:", translationErr);
              // Fall through to normal search
            }
          }
          
          if (textQuery) {
            const { context, found } = await getBookContext(subject, textQuery);
            if (context) {
              if (found) {
                systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: Relevant textbook content was FOUND above. Answer from this reference. **Use ONLY "বইয়ের পৃষ্ঠা" (book page number), NEVER "পিডিএফ পেজ" (PDF page). Also mention the পাঠ (lesson) number.** Quote from the book and explain like a fun teacher! 🎉`;
              } else {
                systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: The topic was NOT confidently found in the textbook. DO NOT say "তোমার বইতে নেই" or "not in your book". Instead, directly answer the question at Class 3 level — simple, fun, child-friendly — WITHOUT mentioning any page numbers. If you can detect a related path/lesson from the reference above, you may say "তোমার প্রশ্নটা [পাঠ/অধ্যায়] এর সাথে সম্পর্কিত হতে পারে 📖"`;
              }
            }
          }
        }
      } catch (e) {
        console.error("RAG context error:", e);
      }
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 429) {
        return new Response(JSON.stringify({ error: "Too many requests, please try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (status === 402) {
        return new Response(JSON.stringify({ error: "Payment required." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", status, t);
      return new Response(JSON.stringify({ error: "AI error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
