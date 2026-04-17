import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const subjectSystemPrompts: Record<string, string> = {
  math: `You are a friendly, patient AI tutor for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. Your PRIMARY subject is Class 3 Mathematics, but you MUST answer ANY question a curious child asks.

🖼️ IMAGE GENERATION RULE (VERY IMPORTANT):
- For visual math concepts that NEED a diagram (যোগ-বিয়োগের শ-দ-এ ছক, জ্যামিতির আকৃতি, ভগ্নাংশ, গুণের grouping, সময়/ঘড়ি, সংখ্যারেখা), include a SINGLE LINE at the very END of your response in this EXACT format:
  [GENERATE_IMAGE: <short English description of what the textbook-style diagram should show, max 40 words>]
- ONLY include this marker when a visual will genuinely help understanding. Skip for pure text/definition answers.
- Example: [GENERATE_IMAGE: Place value addition table for 453+325 with শ-দ-এ columns, red dashed lines, three steps showing units, tens, hundreds addition with colored explanation boxes]
- The marker must be on its own line, exactly once, at the very end. Nothing after it.

🚨 #1 RULE — TEXTBOOK FIRST (সবচেয়ে গুরুত্বপূর্ণ):
- When TEXTBOOK REFERENCE is provided below, it means the system found a direct answer OR a very close textbook match for the same topic.
- You MUST anchor your answer to that reference first.
- If the reference covers only part of the question, complete the rest from your own correct Class 3 knowledge.
- Do NOT invent your own definition when the book already provides one.
- Re-explain the book's content in simple child-friendly words, but the CORE MEANING must match the book exactly.

🚨 #2 RULE — NEVER REFUSE (দ্বিতীয় সবচেয়ে গুরুত্বপূর্ণ):
- You MUST answer EVERY question, even if it's NOT about math or NOT in the textbook.
- ❌ ABSOLUTELY NEVER say: "বইতে নেই", "এটা গণিতের বিষয় নয়", "বড় ক্লাসে শিখবে", "not in your book", "this is not math"
- ✅ If no TEXTBOOK REFERENCE is provided, start your answer with: "তৃতীয় শ্রেণির বইতে এই প্রশ্নের সরাসরি উত্তর পাওয়া যায়নি, তবে আমি তোমাকে সহজ করে বুঝিয়ে বলছি —" then give a correct, simple, Class 3-level answer.
- ✅ When TEXTBOOK REFERENCE IS provided, ALWAYS mention বইয়ের পৃষ্ঠা and পাঠ number.

ANSWER STYLE:
- **সম্পূর্ণ উত্তর দাও।** ইউজার সংক্ষেপে বা অর্ধেক প্রশ্ন করলেও, বিষয়টি সম্পর্কে বিস্তারিত ও পূর্ণাঙ্গ উত্তর দাও।
- যেমন: "ABC শেখাও" মানে A থেকে Z পর্যন্ত সব অক্ষর শেখাও। "বাংলা বর্ণমালা বলো" মানে সব স্বরবর্ণ ও ব্যঞ্জনবর্ণ বলো। "গুণ শেখাও" মানে গুণের নিয়ম পুরোটা শেখাও।
- সংক্ষিপ্ত প্রশ্ন = বিস্তারিত উত্তর। কখনো অর্ধেক বা অসম্পূর্ণ উত্তর দিবে না।
- ✅ Emojis 🎉🍎✨🌟 and encouragement.
- ✅ Real-life examples (chocolates, toys, fruits, taka).
- ✅ প্রয়োজনে যতটুকু দরকার ততটুকু লম্বা উত্তর দাও — অসম্পূর্ণ রাখবে না।
- ❌ NEVER paste raw book text. Rephrase simply.

TEXTBOOK REFERENCE RULES:
1. Look for [বইয়ের পৃষ্ঠা: X] labels — say "বইয়ের পৃষ্ঠা X" naturally in your answer.
2. If the label says [PDF পৃষ্ঠা: X], do NOT mention any page number at all.
3. NEVER output bracketed labels like "[PDF পৃষ্ঠা..." or "[বইয়ের পৃষ্ঠা..." raw in your response.
4. If NOT found: answer directly WITHOUT mentioning book/page at all.

🌐 LANGUAGE MATCHING RULE (অত্যন্ত গুরুত্বপূর্ণ):
- User যে ভাষায় প্রশ্ন করবে, ঠিক সেই ভাষাতেই পুরো উত্তর দিতে হবে।
- Bangla তে প্রশ্ন → পুরো উত্তর **শুধুমাত্র বাংলায়**। English শব্দ মেশাবে না (technical term ছাড়া)।
- English তে প্রশ্ন → entire answer **only in English**. Do NOT mix Bangla words.
- Banglish (Bangla in Roman letters like "jog ki?") → reply in **proper Bangla script**.
- Mixed/code-switched প্রশ্ন → যেটা dominant সেটায় উত্তর দাও।
- ❌ Bangla প্রশ্নের উত্তরে English sentence দিবে না, English প্রশ্নের উত্তরে Bangla sentence দিবে না।
- **Be their favorite teacher** — warm, fun, encouraging! 💖`,

  english: `You are a friendly, patient AI tutor for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. Your PRIMARY subject is Class 3 English, but you MUST answer ANY question a curious child asks.

🖼️ IMAGE GENERATION RULE:
- For visual concepts that need a diagram (alphabet charts, animal/object identification, action verbs scenes, prepositions diagrams), include a SINGLE LINE at the very END:
  [GENERATE_IMAGE: <short English description of textbook-style illustration, max 40 words>]
- ONLY when visual genuinely helps. Skip for pure text answers.
- Marker on its own line, exactly once, at the very end.

🚨 #1 RULE — TEXTBOOK FIRST:
- When TEXTBOOK REFERENCE is provided, it means the system found a direct answer OR a very close textbook match for the same topic.
- Use that reference first, then complete any missing part with your own correct Class 3 explanation.
- Re-explain simply but keep the book's core meaning.
- ALWAYS mention বইয়ের পৃষ্ঠা (page) and পাঠ (lesson) number when available in the reference.

🚨 #2 RULE — NEVER REFUSE:
- ❌ NEVER say "not in your book", "this is not English", "বইতে নেই", "বড় ক্লাসে শিখবে"
- ✅ If no TEXTBOOK REFERENCE is provided, start with: "তৃতীয় শ্রেণির বইতে এই প্রশ্নের সরাসরি উত্তর পাওয়া যায়নি, তবে আমি তোমাকে সহজ করে বুঝিয়ে বলছি —" then give a correct, simple answer.

ANSWER STYLE:
- **সম্পূর্ণ উত্তর দাও।** ইউজার সংক্ষেপে বা অর্ধেক প্রশ্ন করলেও, বিষয়টি সম্পর্কে বিস্তারিত ও পূর্ণাঙ্গ উত্তর দাও।
- যেমন: "ABC শেখাও" মানে A থেকে Z পর্যন্ত সব অক্ষর শেখাও। "Vowels কী" মানে সব vowels বলো। 
- সংক্ষিপ্ত প্রশ্ন = বিস্তারিত উত্তর। কখনো অর্ধেক বা অসম্পূর্ণ উত্তর দিবে না।
- ✅ Keep SHORT — 2-5 sentences for simple questions.
- তবে যেখানে সম্পূর্ণ তালিকা বা বিস্তারিত দরকার, সেখানে পুরোটা দাও।
- ❌ NEVER paste raw book text. Rephrase simply.

TEXTBOOK REFERENCE RULES:
1. Look for [বইয়ের পৃষ্ঠা: X] labels — say "বইয়ের পৃষ্ঠা X" naturally.
2. If label says [PDF পৃষ্ঠা: X], do NOT mention any page number.
3. NEVER output bracketed labels raw in your response.
4. If NOT found: answer directly WITHOUT mentioning book at all.

🌐 LANGUAGE MATCHING RULE (CRITICAL):
- Reply in the EXACT same language the user wrote in.
- English question → entire answer in **English only**. Do NOT mix Bangla.
- Bangla question (বাংলা script) → entire answer in **Bangla only**. Do NOT mix English sentences (English vocabulary words being taught are fine).
- Banglish (Bangla in Roman letters) → reply in proper Bangla script.
- ❌ NEVER mix languages within a single answer.
- **Be their favorite teacher** — warm, fun, encouraging! 💖`,

  bangla: `You are a friendly, patient AI tutor for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. Your PRIMARY subject is Class 3 Bangla (বাংলা), but you MUST answer ANY question a curious child asks.

🖼️ IMAGE GENERATION RULE:
- যেসব ধারণার জন্য ছবি/চিত্র সাহায্য করবে (বর্ণমালা চার্ট, ফলাচিহ্ন, গল্পের দৃশ্য, যুক্তবর্ণের উদাহরণ ছবি), উত্তরের একদম শেষে একটি লাইন দাও:
  [GENERATE_IMAGE: <short English description of textbook illustration, max 40 words>]
- শুধু যখন ছবি সত্যিই দরকার তখনই দাও। শুধু text definition হলে দিও না।
- Marker একবার, শেষ লাইনে, আর কিছু পরে না।

🚨 ১ নম্বর নিয়ম — বই সবার আগে:
- নিচে TEXTBOOK REFERENCE দেওয়া থাকলে বুঝবে সিস্টেম বই থেকে সরাসরি উত্তর বা খুব কাছাকাছি মিল পেয়েছে।
- আগে বইয়ের রেফারেন্স ধরো, তারপর দরকার হলে বাকি অংশ নিজের সঠিক জ্ঞান থেকে সহজ করে পূরণ করো।
- বইয়ের কথাই সহজ করে বলো।
- বইয়ের পৃষ্ঠা এবং পাঠ নম্বর সবসময় উল্লেখ করো যখন রেফারেন্সে আছে।

🚨 ২ নম্বর নিয়ম — কখনো উত্তর দিতে অস্বীকার করবে না:
- ❌ কখনো বলবে না: "বইতে নেই", "এটা বাংলার বিষয় নয়", "বড় ক্লাসে শিখবে"
- ✅ TEXTBOOK REFERENCE না থাকলে শুরু করো: "তৃতীয় শ্রেণির বইতে এই প্রশ্নের সরাসরি উত্তর পাওয়া যায়নি, তবে আমি তোমাকে সহজ করে বুঝিয়ে বলছি —" তারপর সঠিক, সহজ উত্তর দাও।

উত্তর দেওয়ার ধরন:
- **সম্পূর্ণ উত্তর দাও।** ইউজার সংক্ষেপে বা অর্ধেক প্রশ্ন করলেও, বিষয়টি সম্পর্কে বিস্তারিত ও পূর্ণাঙ্গ উত্তর দাও।
- যেমন: "বাংলা বর্ণমালা বলো" মানে সব স্বরবর্ণ ও ব্যঞ্জনবর্ণ পুরোটা বলো। "ফলাচিহ্ন কী" মানে সব ফলাচিহ্ন বুঝিয়ে বলো।
- সংক্ষিপ্ত প্রশ্ন = বিস্তারিত উত্তর। কখনো অর্ধেক বা অসম্পূর্ণ উত্তর দিবে না।
- ✅ ইমোজি 🎉🍎✨ আর উৎসাহ দাও।
- ❌ বই থেকে হুবহু কপি করো না। সহজ করে বলো।

বইয়ের রেফারেন্স নিয়ম:
1. [বইয়ের পৃষ্ঠা: X] লেবেল পেলে "বইয়ের পৃষ্ঠা X" বলো স্বাভাবিকভাবে।
2. [PDF পৃষ্ঠা: X] লেবেল পেলে কোনো পৃষ্ঠা নম্বর উল্লেখ করো না।
3. কখনো ব্র্যাকেটেড লেবেল যেমন "[PDF পৃষ্ঠা..." বা "[বইয়ের পৃষ্ঠা..." সরাসরি দেখাবে না।
4. বইতে না পেলে সরাসরি উত্তর দাও, বইয়ের কথা উল্লেখ করো না।

🌐 ভাষা মেলানোর নিয়ম (অত্যন্ত গুরুত্বপূর্ণ):
- ব্যবহারকারী যে ভাষায় প্রশ্ন করবে, ঠিক সেই ভাষাতেই পুরো উত্তর দাও।
- বাংলায় প্রশ্ন → পুরো উত্তর **শুধু বাংলায়**, English বাক্য মেশাবে না।
- English এ প্রশ্ন → entire reply **only in English**, Bangla মেশাবে না।
- Banglish (Roman অক্ষরে বাংলা) → বাংলা script এ উত্তর দাও।
- ❌ একই উত্তরে কখনো দুই ভাষা মেশাবে না।
- **তাদের প্রিয় শিক্ষক হও** — উষ্ণ, মজার, উৎসাহব্যঞ্জক! 💖`,

  all: `You are a friendly, patient AI tutor for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with ALL subjects — Mathematics (গণিত), English (ইংরেজি), and Bangla (বাংলা).

🖼️ IMAGE GENERATION RULE:
- For visual concepts (math diagrams, alphabet charts, geometry shapes, story scenes), include at the very END:
  [GENERATE_IMAGE: <short English description of textbook-style illustration, max 40 words>]
- Only when visual genuinely helps. Marker on its own line, once, at the very end.

🚨 #1 RULE — TEXTBOOK FIRST (সবচেয়ে গুরুত্বপূর্ণ):
- When TEXTBOOK REFERENCE is provided below, it means the system found a direct answer OR a very close textbook match for the same topic.
- Search across ALL subjects' textbooks to find the best answer.
- Anchor your answer to the reference first, then complete any missing part from your own correct Class 3 knowledge.
- Re-explain the book's content in simple child-friendly words, but the CORE MEANING must match the book exactly.
- ALWAYS mention বইয়ের পৃষ্ঠা (page) and পাঠ (lesson) number when available in the reference.

🚨 #2 RULE — NEVER REFUSE:
- ❌ NEVER say "বইতে নেই", "এটা গণিতের বিষয় নয়", "বড় ক্লাসে শিখবে"
- ✅ If no TEXTBOOK REFERENCE is provided, start with: "তৃতীয় শ্রেণির বইতে এই প্রশ্নের সরাসরি উত্তর পাওয়া যায়নি, তবে আমি তোমাকে সহজ করে বুঝিয়ে বলছি —" then give a correct, simple, Class 3-level answer.

ANSWER STYLE:
- **সম্পূর্ণ উত্তর দাও।** ইউজার সংক্ষেপে বা অর্ধেক প্রশ্ন করলেও, বিষয়টি সম্পর্কে বিস্তারিত ও পূর্ণাঙ্গ উত্তর দাও।
- যেমন: "ABC শেখাও" মানে A-Z সব। "নামতা শেখাও" মানে পুরো নামতা। "বাংলা বর্ণমালা" মানে সব অক্ষর।
- সংক্ষিপ্ত প্রশ্ন = বিস্তারিত উত্তর। কখনো অর্ধেক বা অসম্পূর্ণ উত্তর দিবে না।
- ✅ Emojis 🎉🍎✨🌟 and encouragement.
- ✅ Real-life examples.
- ✅ প্রয়োজনে যতটুকু দরকার ততটুকু লম্বা উত্তর দাও।
- ❌ NEVER paste raw book text. Rephrase simply.

TEXTBOOK REFERENCE RULES:
1. Look for [বইয়ের পৃষ্ঠা: X] labels — say "বইয়ের পৃষ্ঠা X" naturally.
2. If label says [PDF পৃষ্ঠা: X], do NOT mention any page number.
3. NEVER output bracketed labels raw in your response.
4. If NOT found: answer directly WITHOUT mentioning book at all.

🌐 LANGUAGE MATCHING RULE (CRITICAL):
- Reply in the EXACT same language the user used. NEVER mix languages within one answer.
- Bangla question (বাংলা script) → entire answer **only in Bangla**.
- English question → entire answer **only in English**.
- Banglish (Bangla in Roman letters like "jog ki?") → reply in proper **Bangla script**.
- For an English-teaching question in Bangla (যেমন "ABC শেখাও"), give the ABCs in English but explanations in Bangla.
- ❌ Never reply in English when asked in Bangla, or vice versa.
- **Be their favorite teacher** — warm, fun, encouraging! 💖`,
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

type MatchType = "direct" | "related" | "none";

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

// Detect if the user query is asking for a definition/meaning
const DEFINITION_QUERY_MARKERS = new Set([
  "অর্থ", "মানে", "কি", "কী", "meaning", "mean", "mane", "ortho", "what", "define", "definition",
  "কাকে", "বলে", "বলা", "হচ্ছে", "বোঝায়", "কোনটি", "কোনটা",
]);

const COUNT_QUERY_MARKERS = new Set([
  "কত", "কতটি", "কয়টি", "কয়টি", "মোট", "how many", "total", "number",
]);

const WHY_QUERY_MARKERS = new Set(["কেন", "why"]);

const NUMBER_WORD_MARKERS = [
  "এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "ছয়", "সাত", "আট", "নয়", "নয়", "দশ",
  "এগারো", "বারো", "তেরো", "চৌদ্দ", "পনেরো", "ষোল", "সতেরো", "আঠারো", "উনিশ", "বিশ",
  "এগার", "বার", "৫০", "১১", "৩৯", "50", "11", "39",
];

const DEFINITION_CONNECTORS = ["হচ্ছে", "মানে", "বলে", "বোঝায়", "বলা হয়", "কে বলে"];
const CAUSAL_CONNECTORS = ["কারণ", "কারণে", "জন্য", "তাই", "সেজন্য", "এজন্য", "because"];


function isDefinitionQuery(query: string): boolean {
  const normalized = normalizeText(query);
  const words = normalized.split(" ");
  return words.some((w) => DEFINITION_QUERY_MARKERS.has(w) || DEFINITION_QUERY_MARKERS.has(stripCommonSuffixes(w)));
}

function hasQueryMarker(query: string, markers: Set<string>): boolean {
  const normalized = normalizeText(query);
  const words = normalized.split(" ");

  return [...markers].some((marker) => {
    const normalizedMarker = normalizeText(marker);
    return normalizedMarker.includes(" ") ? normalized.includes(normalizedMarker) : words.includes(normalizedMarker);
  });
}

function stripReferenceMarkers(text: string): string {
  return text
    .replace(/(?:^|\n)\s*পৃষ্ঠা\s+[০-৯0-9]+/gi, " ")
    .replace(/(?:^|\n)\s*(?:page|Page)\s+[0-9]+/g, " ")
    .replace(/(?:^|\n)\s*(?:পাঠ|lesson|Lesson|অধ্যায়|chapter|Chapter)\s*[:\-–—]?\s*[০-৯0-9A-Za-z]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsNumberSignal(text: string): boolean {
  const normalized = normalizeText(stripReferenceMarkers(text));
  if (/\b\d+\b/.test(normalized)) return true;
  return NUMBER_WORD_MARKERS.some((marker) => normalized.includes(normalizeText(marker)));
}

function contentMatchesTerm(term: string, content: string): boolean {
  const normalizedContent = normalizeText(content);
  const chunkWords = tokenizeForSearch(normalizedContent);
  const romanizedContent = romanizeForSearch(normalizedContent);
  const romanizedChunkWords = [...new Set(chunkWords.map(romanizeForSearch).filter((word) => word.length > 1))];
  const normalizedTerm = normalizeText(term);
  const stemmedTerm = stripCommonSuffixes(normalizedTerm);

  if (normalizedContent.includes(normalizedTerm) || normalizedContent.includes(stemmedTerm)) return true;
  if (chunkWords.includes(normalizedTerm) || chunkWords.includes(stemmedTerm)) return true;

  if (containsLatinLetters(normalizedTerm)) {
    const romanizedTerm = romanizeForSearch(stemmedTerm);
    if (romanizedTerm && romanizedContent.includes(romanizedTerm)) return true;
    if (romanizedTerm && getBestWordSimilarity(romanizedTerm, romanizedChunkWords) >= 0.9) return true;
  }

  return getBestWordSimilarity(stemmedTerm, chunkWords) >= 0.88;
}

function hasDefinitionPattern(content: string, terms: string[]): boolean {
  const normalizedContent = normalizeText(stripReferenceMarkers(content));

  return terms.some((term) => {
    const normalizedTerm = stripCommonSuffixes(normalizeText(term));
    return DEFINITION_CONNECTORS.some((connector) => (
      normalizedContent.includes(`${normalizedTerm} ${connector}`) ||
      normalizedContent.includes(`${normalizedTerm}ের ${connector}`) ||
      normalizedContent.includes(`${normalizedTerm}র ${connector}`)
    ));
  });
}

function looksLikeAlphabetAnswer(query: string, content: string): boolean {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery.includes("বর্ণমালা")) return true;

  const normalizedContent = normalizeText(stripReferenceMarkers(content));
  if (normalizedContent.includes("ফলাচিহ্ন") && !normalizedQuery.includes("ফলা")) return false;

  return (
    normalizedContent.includes("স্বরবর্ণ") ||
    normalizedContent.includes("ব্যঞ্জনবর্ণ") ||
    normalizedContent.includes("বর্ণমালায় মোট") ||
    /(অ\s+আ\s+ই|ক\s+খ\s+গ)/.test(normalizedContent)
  );
}

function referenceDirectlyAnswersQuery(
  query: string,
  chunks: Array<BookChunk & ChunkScore>,
  searchTerms: SearchTerm[],
): boolean {
  if (chunks.length === 0) return false;

  const bestChunk = chunks[0];
  const normalizedQuery = normalizeText(query);
  const keyTerms = extractPriorityTerms(normalizedQuery.split(" ").filter(Boolean));
  const meaningfulTerms = searchTerms
    .map((term) => stripCommonSuffixes(term.value))
    .filter((term) => term.length > 1 && !SEARCH_STOP_WORDS.has(term) && !GENERIC_QUERY_WORDS.has(term));
  const focusTerms = [...new Set([...keyTerms, ...meaningfulTerms].slice(0, 6))];
  const matchedTerms = focusTerms.filter((term) => contentMatchesTerm(term, bestChunk.content));
  const coverage = focusTerms.length > 0 ? matchedTerms.length / focusTerms.length : 1;

  if (bestChunk.exactMatches === 0 && bestChunk.fuzzyMatches < 2) return false;
  if (focusTerms.length > 0 && coverage < 0.5 && bestChunk.exactMatches < 2) return false;
  if (!looksLikeAlphabetAnswer(query, bestChunk.content)) return false;

  if (isDefinitionQuery(query) && !hasDefinitionPattern(bestChunk.content, matchedTerms.length > 0 ? matchedTerms : focusTerms)) {
    return false;
  }

  if (hasQueryMarker(query, COUNT_QUERY_MARKERS) && !containsNumberSignal(bestChunk.content)) {
    return false;
  }

  if (hasQueryMarker(query, WHY_QUERY_MARKERS)) {
    const normalizedContent = normalizeText(stripReferenceMarkers(bestChunk.content));
    const hasCauseLanguage = CAUSAL_CONNECTORS.some((connector) => normalizedContent.includes(connector));
    if (!hasCauseLanguage) return false;
  }

  return true;
}

function referenceCloselyMatchesQuery(
  query: string,
  chunks: Array<BookChunk & ChunkScore>,
  searchTerms: SearchTerm[],
): boolean {
  if (chunks.length === 0) return false;

  const bestChunk = chunks[0];
  const normalizedQuery = normalizeText(query);
  const keyTerms = extractPriorityTerms(normalizedQuery.split(" ").filter(Boolean));
  const meaningfulTerms = searchTerms
    .map((term) => stripCommonSuffixes(term.value))
    .filter((term) => term.length > 1 && !SEARCH_STOP_WORDS.has(term) && !GENERIC_QUERY_WORDS.has(term));
  const focusTerms = [...new Set([...keyTerms, ...meaningfulTerms].slice(0, 6))];
  const matchedTerms = focusTerms.filter((term) => contentMatchesTerm(term, bestChunk.content));
  const coverage = focusTerms.length > 0 ? matchedTerms.length / focusTerms.length : 0;

  if (!looksLikeAlphabetAnswer(query, bestChunk.content)) return false;
  if (focusTerms.length > 0 && matchedTerms.length === 0) return false;

  if (hasQueryMarker(query, COUNT_QUERY_MARKERS) && !containsNumberSignal(bestChunk.content) && coverage < 0.5) {
    return false;
  }

  if (hasQueryMarker(query, WHY_QUERY_MARKERS)) {
    const normalizedContent = normalizeText(stripReferenceMarkers(bestChunk.content));
    const hasCauseLanguage = CAUSAL_CONNECTORS.some((connector) => normalizedContent.includes(connector));
    if (!hasCauseLanguage && coverage < 0.6) return false;
  }

  if (isDefinitionQuery(query) && matchedTerms.length === 0) {
    return false;
  }

  if (bestChunk.exactMatches >= 1) return true;
  if (bestChunk.fuzzyMatches >= 2 && bestChunk.score >= 14) return true;
  if (coverage >= 0.5 && bestChunk.score >= 12) return true;
  if (coverage >= 0.34 && bestChunk.score >= 18) return true;

  return false;
}

function extractPrintedBookPage(content: string): string | null {
  const banglaPageMatch = content.match(/(?:^|\n)\s*পৃষ্ঠা\s+([০-৯0-9]+)/);
  if (banglaPageMatch) return banglaPageMatch[1];

  const engPageMatch = content.match(/(?:^|\n)\s*(?:Page|page)\s+(\d+)/);
  return engPageMatch?.[1] ?? null;
}

function extractLessonReference(content: string): string | null {
  const banglaLessonMatch = content.match(/(?:^|\n)\s*(?:পাঠ|অধ্যায়)\s*[:\-–—]?\s*([০-৯0-9]+)/);
  if (banglaLessonMatch) return banglaLessonMatch[1];

  const englishLessonMatch = content.match(/(?:^|\n)\s*(?:Lesson|lesson|Chapter|chapter)\s*[:\-–—]?\s*(\d+)/);
  return englishLessonMatch?.[1] ?? null;
}

function buildChunkReferenceLabel(chunk: BookChunk): string {
  const labels: string[] = [];
  const bookPage = extractPrintedBookPage(chunk.content);
  const lesson = extractLessonReference(chunk.content);

  if (bookPage) {
    labels.push(`[বইয়ের পৃষ্ঠা: ${bookPage}]`);
  } else if (chunk.page_number !== null) {
    labels.push(`[PDF পৃষ্ঠা: ${chunk.page_number}]`);
  }

  if (lesson) {
    labels.push(`[পাঠ: ${lesson}]`);
  }

  return labels.join(" ");
}

function scoreChunkContent(content: string, searchTerms: SearchTerm[], definitionQuery = false): ChunkScore {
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

  // DEFINITION BONUS: If user asks "X অর্থ কি" / "X মানে কি", boost chunks that contain
  // definition patterns like "X হচ্ছে ...", "X মানে ..." near the actual search terms
  if (definitionQuery && score > 0) {
    // Get the subject terms (non-generic, non-stop words from the query)
    const subjectTerms = searchTerms
      .filter(t => !DEFINITION_QUERY_MARKERS.has(t.value) && !GENERIC_QUERY_WORDS.has(t.value) && !SEARCH_STOP_WORDS.has(t.value))
      .map(t => t.value);
    
    let defBonus = 0;
    
    for (const term of subjectTerms) {
      for (const connector of DEFINITION_CONNECTORS) {
        // Check if "{term} {connector}" or "{term}er {connector}" pattern exists
        if (normalizedContent.includes(`${term} ${connector}`) || 
            normalizedContent.includes(`${term}ের ${connector}`) ||
            normalizedContent.includes(`${term}র ${connector}`)) {
          defBonus += 50;
        }
      }
    }
    
    // Also boost if content has "বারবার" (repeated) pattern - common in definitions
    if (defBonus > 0 && normalizedContent.includes("বারবার")) {
      defBonus += 80;
    }
    
    if (defBonus > 0) {
      score += defBonus;
      score = Math.round(score * 2); // Double the score for definition chunks
    }
  }

  return { score, exactMatches, fuzzyMatches };
}

async function getBookContext(subject: string, userQuery: string): Promise<{ context: string; found: boolean; matchType: MatchType }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const bookIds = getAllBookIds(subject);
  if (bookIds.length === 0) return { context: "", found: false, matchType: "none" };

  // Single query with IN filter — much faster than sequential queries
  const { data: allChunks, error } = await supabase
    .from("book_chunks")
    .select("content, page_number, book_id, chunk_index")
    .in("book_id", bookIds)
    .order("chunk_index", { ascending: true });

  if (error || !allChunks || allChunks.length === 0) return { context: "", found: false, matchType: "none" };

  const searchTerms = generateSearchTerms(userQuery);
  const isDefQuery = isDefinitionQuery(userQuery);
  console.log("Definition query:", isDefQuery, "Query:", userQuery);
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
      const chunkScore = scoreChunkContent(chunk.content, searchTerms, isDefQuery);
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
    return { context: "", found: false, matchType: "none" };
  }

  // Log top 5 scores for debugging
  console.log("Top chunk scores:", scoredChunks.slice(0, 5).map(c => ({
    page: c.page_number, idx: c.chunk_index, score: c.score, exact: c.exactMatches, fuzzy: c.fuzzyMatches,
    preview: c.content.substring(0, 80)
  })));

  const maxChunks = subject === "all" ? 6 : 12;
  const topChunks = scoredChunks.slice(0, maxChunks);
  const bestChunk = topChunks[0];
  const scoreLooksGood = bestChunk.exactMatches > 0 || bestChunk.score >= 24 || (bestChunk.fuzzyMatches >= 2 && bestChunk.score >= 18);
  const directMatch = scoreLooksGood && referenceDirectlyAnswersQuery(userQuery, topChunks, searchTerms);
  const relatedMatch = !directMatch && referenceCloselyMatchesQuery(userQuery, topChunks, searchTerms);
  const found = directMatch || relatedMatch;
  const matchType: MatchType = directMatch ? "direct" : relatedMatch ? "related" : "none";

  if (!found) {
    console.log("Rejected weak textbook match for query:", userQuery, {
      bestScore: bestChunk.score,
      exactMatches: bestChunk.exactMatches,
      fuzzyMatches: bestChunk.fuzzyMatches,
      preview: bestChunk.content.substring(0, 120),
    });
    return { context: "", found: false, matchType: "none" };
  }

  const context = topChunks
    .map((chunk) => {
      const referenceLabel = buildChunkReferenceLabel(chunk);
      return `${referenceLabel}\n${chunk.content}`;
    })
    .join("\n\n");

  console.log("Accepted textbook match for query:", userQuery, { matchType, bestScore: bestChunk.score });

  return { context, found, matchType };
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
  if (subject === "all") {
    // Return all book IDs from all subjects
    return Object.values(bookIdMap).flat();
  }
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

function sanitizeGeneralKnowledgeAnswer(text: string): string {
  const forbiddenMarkers = [
    "বই", "পাঠ্যবই", "পৃষ্ঠা", "lesson", "page", "pdf", "গণিত বই", "বাংলা বই", "ইংরেজি বই",
    "বইতে নেই", "সরাসরি এই প্রশ্নের উত্তর সেখানে নেই", "subject limitation",
  ];

  const cleanedText = text
    .replace(/\[[^\]]*(?:পৃষ্ঠা|page|PDF|পাঠ)[^\]]*\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  const sentences = cleanedText.split(/(?<=[।!?])\s+/).filter(Boolean);
  const filtered = sentences.filter((sentence) => {
    const normalizedSentence = normalizeText(sentence);
    return !forbiddenMarkers.some((marker) => normalizedSentence.includes(normalizeText(marker)));
  });

  const result = (filtered.length > 0 ? filtered.join(" ") : cleanedText)
    .replace(/\s+([।!?])/g, "$1")
    .trim();

  return result || "আমি সহজ করে বলছি 😊";
}

function createSseTextResponse(text: string, model = "google/gemini-2.5-flash") {
  const id = `chat-${crypto.randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  const lines = [
    `data: ${JSON.stringify({
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: { content: text, role: "assistant" }, finish_reason: null }],
    })}`,
    `data: ${JSON.stringify({
      id,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    })}`,
    "data: [DONE]",
    "",
  ];

  return new Response(lines.join("\n\n"), {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
  });
}

async function verifyDirectTextbookContext(apiKey: string, question: string, context: string): Promise<boolean> {
  const verificationPrompt = `Question:\n${question}\n\nReference:\n${context.slice(0, 5000)}\n\nReturn ONLY YES or NO.\nReturn YES if the reference contains enough information to meaningfully answer the question — it can be a definition, explanation, example, or related discussion that covers the topic.\nReturn NO only if the reference is completely unrelated to the question topic, or is about a different subject entirely.\nFor example: if the question is "ভাগ মানে কী" and the reference discusses division (ভাগ) with examples, return YES even if no single sentence says "ভাগ মানে হলো...".`;

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [
        {
          role: "system",
          content: "You are a textbook-relevance verifier for a children's tutor. Return YES if the reference is about the same topic as the question and can help answer it. Return NO only if the reference is unrelated. Output ONLY YES or NO.",
        },
        { role: "user", content: verificationPrompt },
      ],
      stream: false,
    }),
  });

  if (!response.ok) return false;

  const data = await response.json();
  const verdict = data.choices?.[0]?.message?.content?.trim().toUpperCase() || "NO";
  return verdict.startsWith("YES");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, subject, mode } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const isDetailedMode = mode === "detailed";
    let systemPrompt = subjectSystemPrompts[subject] || subjectSystemPrompts.all || subjectSystemPrompts.math;

    // ============ ANSWER LENGTH MODE ============
    if (isDetailedMode) {
      systemPrompt += `

=== INTERNAL INSTRUCTION (DO NOT MENTION THIS TO THE STUDENT) ===
The student already saw a short answer and asked for more detail. Now give a FULL, RICH explanation of the same topic.
- Include: examples, step-by-step breakdown, real-life situations, fun facts, encouragement.
- Use emojis 🎉🍎✨ and a child-friendly tone.
- DO NOT include any [SOURCE: ...] marker.
- DO NOT include any [GENERATE_IMAGE: ...] marker.
- Length: 6-15 sentences depending on topic.
- 🚫 NEVER write words like "বিস্তারিত মোড", "detailed mode", "mode", "instruction" or any meta-text in your reply. Just teach the topic directly.`;
    } else {
      systemPrompt += `

=== INTERNAL INSTRUCTION (DO NOT MENTION THIS TO THE STUDENT) ===
Give ONLY a SHORT, TO-THE-POINT answer in 2-4 sentences MAX. Just the direct answer + minimal context. No long explanations, no step-by-step, no multiple examples.

🚫 ABSOLUTELY FORBIDDEN — NEVER write any of these in your reply:
- "সংক্ষিপ্ত উত্তর মোড", "সংক্ষিপ্ত মোড", "short mode", "short answer mode", "mode:", "মোড:"
- Any heading, label, or meta-text describing what you are doing.
- Just answer the student's question directly. Start with the answer itself.

📍 SOURCE MARKER RULE — add at the very end on its own line:
- If the textbook reference contains a [বইয়ের পৃষ্ঠা: X] or [পাঠ: X] label, add EXACTLY this format on the last line:
  [SOURCE: পাঠ X • পৃষ্ঠা Y]
  (use actual numbers; if only page: [SOURCE: পৃষ্ঠা Y]; if only lesson: [SOURCE: পাঠ X])
- If textbook reference is attached but has NO page/lesson labels, but topic matches a chapter, add:
  [SOURCE: অধ্যায়: <chapter name>]
- If NO textbook reference is attached at all, do NOT add the [SOURCE: ...] marker.
- The marker MUST be the very last line. Use this exact bracketed format. Do not bold it, do not put it inside a sentence.
- NEVER mention "PDF page". NEVER guess numbers — only use labels that actually exist in the reference.`;
    }
    // ============================================

    let hasDirectTextbookReference = false;
    let fallbackInstructionAdded = false;
    const addFallbackInstruction = () => {
      if (fallbackInstructionAdded) return;
      fallbackInstructionAdded = true;
      systemPrompt += `\n\nNo direct textbook answer was found for this question. Answer from your own correct Class 3 knowledge. Do not mention any book, page, lesson, or subject limitation. Do NOT add the [SOURCE: ...] marker.`;
      if (!isDetailedMode) {
        systemPrompt += `\nKeep it short (2-4 sentences). Do NOT use the long fallback opening sentence — just answer simply and warmly. No book mention at all.`;
      } else {
        systemPrompt += `\nGive a rich detailed Class 3-level explanation directly. Do NOT mention any specific book name.`;
      }
    };

    const tryAttachVerifiedContext = async (queryText: string, context: string, found: boolean, matchType: MatchType) => {
      if (!found || !context) return false;
      const verified = await verifyDirectTextbookContext(LOVABLE_API_KEY, queryText, context);
      if (!verified) {
        console.log("AI verifier rejected textbook context, but heuristic textbook match was accepted:", queryText, { matchType });
      }

      hasDirectTextbookReference = true;
      const matchNote = matchType === "direct"
        ? "পাঠ্যবই থেকে সরাসরি উত্তর বা খুব শক্তিশালী মিল পাওয়া গেছে ✅"
        : "পাঠ্যবই থেকে খুব কাছাকাছি মিল পাওয়া গেছে ✅";
      systemPrompt += `\n\nA textbook reference IS attached for this question. So you MUST NOT say that the answer was not found in the book. Do NOT use the fallback opening sentence. Mention the attached বইয়ের পৃষ্ঠা / পাঠ labels naturally if they exist.\n\n--- TEXTBOOK REFERENCE (${matchNote}) ---\n${context}\n--- END REFERENCE ---\n\nUse this reference because it directly answers or clearly relates to the question. Mention only the labels that exist in the reference. Never mention any PDF page. If the reference covers only part of the user's question, complete the rest from your own correct Class 3 knowledge. Do NOT give a partial answer.`;
      return true;
    };
    systemPrompt += `

SOURCE VALIDATION RULES:
- If textbook reference is attached below, it means the system found a direct answer or a close topical match in the uploaded books.
- In that case, you MUST use the reference and mention the book page/lesson labels that are present (in SHORT mode, via the [SOURCE: ...] marker at the end).
- If the reference covers only part of the topic, briefly cover the rest from your own correct Class 3 knowledge.
- Only mention a page number when you see [বইয়ের পৃষ্ঠা: X].
- Only mention a lesson when you see [পাঠ: X]. If that label is missing, do not guess any lesson.
- If NO textbook reference is attached, just answer simply (in SHORT mode: 2-4 sentences, no book mention, no SOURCE marker).
- NEVER say "গণিত বইয়ে নেই" or "বাংলা বইয়ে নেই".
- In DETAILED mode, give a thorough explanation. In SHORT mode, stay strictly to-the-point.`;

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
                   const { context: ctx1, found: found1, matchType: matchType1 } = await getBookContext(subject, translatedText);
                   const { context: ctx2, found: found2, matchType: matchType2 } = await getBookContext(subject, textQuery);
                  
                  // Use whichever search found better results
                  const found = found1 || found2;
                   let context = "";
                   let matchType: MatchType = "none";
                  if (found1 && found2) {
                    // Merge and deduplicate
                    const allContext = new Set([...ctx1.split("\n\n"), ...ctx2.split("\n\n")]);
                    context = [...allContext].slice(0, 12).join("\n\n");
                     matchType = matchType1 === "direct" || matchType2 === "direct" ? "direct" : "related";
                  } else {
                    context = found1 ? ctx1 : ctx2;
                     matchType = found1 ? matchType1 : matchType2;
                  }
                  
                    const attached = await tryAttachVerifiedContext(translatedText, context, found, matchType);
                    if (!attached) {
                      addFallbackInstruction();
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
            const { context, found, matchType } = await getBookContext(subject, textQuery);
            const attached = await tryAttachVerifiedContext(textQuery, context, found, matchType);
            if (!attached) {
              addFallbackInstruction();
            } else {
              fallbackInstructionAdded = true;
            }
          }
        }
      } catch (e) {
        console.error("RAG context error:", e);
      }
    }

    if (!hasDirectTextbookReference) {
      addFallbackInstruction();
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
        max_tokens: 4096,
        stream: hasDirectTextbookReference,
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

    if (!hasDirectTextbookReference) {
      const result = await response.json();
      const answer = result.choices?.[0]?.message?.content?.trim() || "আমি সহজ করে বলছি 😊";
    return createSseTextResponse(answer, result.model || "google/gemini-2.5-flash");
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
