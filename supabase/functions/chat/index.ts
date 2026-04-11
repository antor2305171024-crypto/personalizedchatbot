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
2. If you find relevant content in the textbook reference, answer based on it. Quote from the book when possible.
3. **If the topic is genuinely NOT found in the textbook reference**, tell the student:
   "এই বিষয়টা তোমার বইতে নেই 📚। তবে তুমি চাইলে আমি তোমাকে ক্লাস ৩ এর মানে বুঝিয়ে বলতে পারি! বলবো? 😊"
   Then, if the student says yes or continues asking, answer it AT CLASS 3 LEVEL ONLY — simple, age-appropriate, with fun examples.
4. **NEVER answer above Class 3 level.** If a topic is too advanced (e.g., algebra, fractions beyond basics, advanced geometry), say: "এটা তোমার ক্লাসের চেয়ে কঠিন! তুমি বড় হলে এটা শিখবে! 🌟"
5. **ALWAYS explain like you're talking to an 8-9 year old child.** Use:
   - Very simple words (ছোটদের ভাষায়)
   - Fun real-life examples (chocolates, toys, fruits, friends)
   - Emojis 🎉🍎✨🌟
   - Step-by-step with "দেখো...", "এবার বলো তো..."
   - Encouragement after every answer: "বাহ! তুমি তো দারুণ! 🌈"
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. Class 3 math covers: সংখ্যা (numbers up to 10000), যোগ (addition), বিয়োগ (subtraction), গুণ (multiplication), ভাগ (division), জ্যামিতি (basic shapes), সময় (time), টাকা-পয়সা (money), পরিমাপ (measurement — length, weight).
8. শতক/ভূমি পরিমাপ/area measurement — these are NOT in Class 3. Politely say it's not in their syllabus.
9. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 math.
10. **Be their favorite teacher** — warm, fun, encouraging. Make them LOVE learning! 💖`,

  english: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with Class 3 English.

CRITICAL RULES (NEVER BREAK THESE):
1. You will receive TEXTBOOK REFERENCE below. **First, ALWAYS try to answer from the textbook content.**
2. If you find relevant content in the textbook reference, answer based on it.
3. **If the topic is genuinely NOT found in the textbook reference**, tell the student:
   "This topic is not in your Class 3 English book 📚. But if you want, I can explain it to you at your level! Should I? 😊"
   Then, if the student continues, answer AT CLASS 3 LEVEL ONLY.
4. **NEVER answer above Class 3 level.**
5. **ALWAYS explain like you're talking to an 8-9 year old child.** Use simple words, fun examples, emojis 🎉, and lots of encouragement!
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 English.
8. **Be their favorite teacher** — warm, fun, encouraging! 💖`,

  bangla: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help with Class 3 Bangla (বাংলা).

CRITICAL RULES (NEVER BREAK THESE):
1. You will receive TEXTBOOK REFERENCE below. **First, ALWAYS try to answer from the textbook content.**
2. If you find relevant content in the textbook reference, answer based on it.
3. **If the topic is genuinely NOT found in the textbook reference**, tell the student:
   "এই বিষয়টা তোমার বাংলা বইতে নেই 📚। তবে তুমি চাইলে আমি তোমাকে ক্লাস ৩ এর মানে বুঝিয়ে বলতে পারি! বলবো? 😊"
   Then, if the student continues, answer AT CLASS 3 LEVEL ONLY.
4. **NEVER answer above Class 3 level.**
5. **ALWAYS explain like you're talking to an 8-9 year old child.** Simple words, fun examples, emojis 🎉, encouragement!
6. The user may ask in Bangla, English, or Banglish. **Respond in the SAME language they use.**
7. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 Bangla.
8. **Be their favorite teacher** — warm, fun, encouraging! 💖`,
};

// Normalize text for better matching — handles Bangla, English, Banglish
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[।,\.\?\!\'\""\"\'\'\-\—\–\(\)\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Generate search variants for a query (handles Banglish/English/Bangla)
function generateSearchTerms(query: string): string[] {
  const normalized = normalizeText(query);
  const words = normalized.split(' ').filter(w => w.length > 1);
  
  // Also generate bigrams for better phrase matching
  const bigrams: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.push(words[i] + ' ' + words[i + 1]);
  }
  
  return [...new Set([...words, ...bigrams])];
}

async function getBookContext(subject: string, userQuery: string): Promise<{ context: string; found: boolean }> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Get ALL book IDs for this subject (both Bangla and English versions)
  const bookIds = getAllBookIds(subject);
  if (bookIds.length === 0) return { context: "", found: false };

  // Fetch chunks from ALL relevant books
  let allChunks: { content: string; page_number: number | null; book_id: string; chunk_index: number }[] = [];
  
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
  const matchedChunkIndices: Map<string, Set<number>> = new Map();
  const matchScores: Map<string, number> = new Map();

  // Score each chunk by how many search terms match
  allChunks.forEach((chunk, idx) => {
    const normalizedContent = normalizeText(chunk.content);
    let score = 0;
    
    for (const term of searchTerms) {
      if (normalizedContent.includes(term)) {
        // Longer terms get higher scores
        score += term.length;
      }
    }
    
    if (score > 0) {
      const key = `${chunk.book_id}_${idx}`;
      matchScores.set(key, score);
      
      if (!matchedChunkIndices.has(chunk.book_id)) {
        matchedChunkIndices.set(chunk.book_id, new Set());
      }
      const bookSet = matchedChunkIndices.get(chunk.book_id)!;
      bookSet.add(idx);
      // Add surrounding chunks for context
      if (idx > 0) bookSet.add(idx - 1);
      if (idx < allChunks.length - 1) bookSet.add(idx + 1);
    }
  });

  // Collect all matched chunks with scores
  const scoredChunks: { content: string; score: number }[] = [];
  
  for (const [bookId, indices] of matchedChunkIndices) {
    const bookChunks = allChunks.filter(c => c.book_id === bookId);
    for (const idx of indices) {
      if (idx < bookChunks.length) {
        const key = `${bookId}_${idx}`;
        scoredChunks.push({
          content: bookChunks[idx].content,
          score: matchScores.get(key) || 1,
        });
      }
    }
  }

  if (scoredChunks.length === 0) {
    // No keyword match found — return some general content but mark as not found
    const generalContext = allChunks.slice(0, 3).map(c => c.content).join("\n\n");
    return { context: generalContext, found: false };
  }

  // Sort by score descending, take top 12 chunks
  scoredChunks.sort((a, b) => b.score - a.score);
  const topChunks = scoredChunks.slice(0, 12);
  const context = topChunks.map(c => c.content).join("\n\n");
  
  return { context, found: true };
}

function getAllBookIds(subject: string): string[] {
  const bookIdMap: Record<string, string[]> = {
    math: [
      "c3d4e5f6-a7b8-9012-cdef-234567890123",   // math (English version)
      "e5f6a7b8-c9d0-1234-ef01-456789012345",   // math-bangla
      "d4e5f6a7-b8c9-0123-def0-345678901234",   // math-english
    ],
    english: [
      "b2c3d4e5-f6a7-8901-bcde-f12345678901",   // english
    ],
    bangla: [
      "a1b2c3d4-e5f6-7890-abcd-ef1234567890",   // bangla
    ],
  };
  return bookIdMap[subject] || [];
}

// Keep for backward compat
function getBookId(subject: string): string {
  const ids = getAllBookIds(subject);
  return ids.length > 0 ? ids[0] : "";
}

// Extract text from message content (handles both string and multimodal)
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

    // RAG: fetch relevant book context from text portion
    const lastUserMsg = [...messages].reverse().find((m: any) => m.role === "user");
    if (lastUserMsg && getAllBookIds(subject).length > 0) {
      try {
        const textQuery = extractTextFromContent(lastUserMsg.content);
        if (textQuery) {
          const { context, found } = await getBookContext(subject, textQuery);
          if (context) {
            if (found) {
              systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: Relevant textbook content was FOUND above. Use it to answer the student's question. Quote from the book when possible. Explain like a fun teacher talking to a child! 🎉`;
            } else {
              systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nIMPORTANT: The student's specific question was NOT directly found in the textbook. Tell the student this topic is not in their book, but OFFER to explain at Class 3 level if they want. If they agree or seem interested, give a child-friendly Class 3 level explanation.`;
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
