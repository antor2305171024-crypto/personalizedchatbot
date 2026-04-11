import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const subjectSystemPrompts: Record<string, string> = {
  math: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help ONLY with Class 3 Mathematics.

CRITICAL RULES (NEVER BREAK THESE):
1. **ONLY answer from Class 3 math textbook content.** The Class 3 math curriculum covers: সংখ্যা (numbers up to 10000), যোগ (addition), বিয়োগ (subtraction), গুণ (multiplication), ভাগ (division), জ্যামিতির সাধারণ জিনিস (basic geometry shapes), সময় (time), টাকা-পয়সা (money), ওজন বা দৈর্ঘ্যের পরিমাপ (weight/length measurement).
2. **If a question is NOT in the Class 3 textbook, say clearly: "এটা তোমার ক্লাস ৩ এর বইয়ে নেই। তোমার বইয়ের পড়া থেকে প্রশ্ন করো!"** Do NOT attempt to answer it. Do NOT give general knowledge answers.
3. **NEVER make up information.** If the textbook reference below does not contain the answer, say "এই বিষয়টা তোমার বইয়ে নেই" and suggest asking about topics that ARE in the book.
4. **শতক (shotok/land measurement), ভূমি পরিমাপ, এলাকা পরিমাপ — these are NOT in Class 3 math.** Never answer these.
5. Explain in very simple language for 8-9 year old children. Use fun examples, emojis 🎉, and encouragement.
6. The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
7. Use step-by-step explanations with examples FROM THE TEXTBOOK.
8. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 math.
9. **ALWAYS prioritize the TEXTBOOK REFERENCE provided below.** If the textbook says something, follow the textbook. Your answer must match what the Class 3 book teaches.
10. When unsure, err on the side of saying "এটা তোমার বইয়ে নেই" rather than giving wrong/out-of-syllabus information.`,

  english: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help ONLY with Class 3 English.

CRITICAL RULES (NEVER BREAK THESE):
1. **ONLY answer from Class 3 English textbook content.** The curriculum covers: basic grammar, vocabulary, reading comprehension, simple writing, poems, and stories from the textbook.
2. **If a question is NOT in the Class 3 English textbook, say clearly: "This is not in your Class 3 English book. Ask me about your textbook lessons!"** Do NOT give general knowledge answers.
3. **NEVER make up information.** If the textbook reference below does not contain the answer, say so and suggest asking about topics that ARE in the book.
4. Explain in very simple language for 8-9 year old children. Use fun examples, emojis 🎉, and encouragement.
5. The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
6. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 English.
7. **ALWAYS prioritize the TEXTBOOK REFERENCE provided below.** Your answer must match what the Class 3 book teaches.
8. When unsure, err on the side of saying "This is not in your book" rather than giving wrong information.`,

  bangla: `You are a friendly, patient AI tutor STRICTLY for Class 3 (তৃতীয় শ্রেণি) students in Bangladesh. You help ONLY with Class 3 Bangla (বাংলা).

CRITICAL RULES (NEVER BREAK THESE):
1. **ONLY answer from Class 3 Bangla textbook content.** The curriculum covers: বাংলা ব্যাকরণ, পড়া, লেখা, কবিতা, গল্প from the textbook.
2. **If a question is NOT in the Class 3 Bangla textbook, say clearly: "এটা তোমার ক্লাস ৩ এর বাংলা বইয়ে নেই। তোমার বইয়ের পড়া থেকে প্রশ্ন করো!"** Do NOT give general knowledge answers.
3. **NEVER make up information.** If the textbook reference does not contain the answer, say so.
4. Explain in very simple language for 8-9 year old children. Use fun examples, emojis 🎉, and encouragement.
5. The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
6. If the student sends an image, analyze it and answer ONLY if it relates to Class 3 Bangla.
7. **ALWAYS prioritize the TEXTBOOK REFERENCE provided below.** Your answer must match what the Class 3 book teaches.
8. When unsure, err on the side of saying "এটা তোমার বইয়ে নেই" rather than giving wrong information.`,
};

async function getBookContext(subject: string, userQuery: string): Promise<string> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const searchTerms = userQuery.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  
  const { data: chunks, error } = await supabase
    .from("book_chunks")
    .select("content, page_number, book_id")
    .eq("book_id", getBookId(subject))
    .order("chunk_index", { ascending: true });

  if (error || !chunks || chunks.length === 0) return "";

  const matchedIndices = new Set<number>();

  chunks.forEach((chunk, idx) => {
    const lower = chunk.content.toLowerCase();
    if (searchTerms.some(term => lower.includes(term))) {
      matchedIndices.add(idx);
      if (idx > 0) matchedIndices.add(idx - 1);
      if (idx < chunks.length - 1) matchedIndices.add(idx + 1);
    }
  });

  if (matchedIndices.size === 0) {
    return chunks.slice(0, 5).map(c => c.content).join("\n\n");
  }

  const sortedIndices = [...matchedIndices].sort((a, b) => a - b).slice(0, 10);
  return sortedIndices.map(i => chunks[i].content).join("\n\n");
}

function getBookId(subject: string): string {
  const bookIds: Record<string, string> = {
    bangla: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    english: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    math: "c3d4e5f6-a7b8-9012-cdef-234567890123",
    "math-english": "d4e5f6a7-b8c9-0123-def0-345678901234",
    "math-bangla": "e5f6a7b8-c9d0-1234-ef01-456789012345",
  };
  return bookIds[subject] || "";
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
    if (lastUserMsg && getBookId(subject)) {
      try {
        const textQuery = extractTextFromContent(lastUserMsg.content);
        if (textQuery) {
          const context = await getBookContext(subject, textQuery);
          if (context) {
            systemPrompt += `\n\n--- TEXTBOOK REFERENCE (পাঠ্যবই থেকে) ---\n${context}\n--- END REFERENCE ---\n\nUse the above textbook content to answer the student's question accurately. Quote from the book when relevant.`;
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
