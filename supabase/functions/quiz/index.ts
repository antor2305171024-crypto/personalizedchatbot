import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function getAllBookIds(subject: string): string[] {
  const bookIdMap: Record<string, string[]> = {
    math: [
      "c3d4e5f6-a7b8-9012-cdef-234567890123",
      "e5f6a7b8-c9d0-1234-ef01-456789012345",
      "d4e5f6a7-b8c9-0123-def0-345678901234",
    ],
    english: ["b2c3d4e5-f6a7-8901-bcde-f12345678901"],
    bangla: ["a1b2c3d4-e5f6-7890-abcd-ef1234567890"],
  };
  return bookIdMap[subject] || [];
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { subject, chapterName, version } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const bookIds = getAllBookIds(subject);
    if (bookIds.length === 0) {
      return new Response(JSON.stringify({ error: "No books found" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch chunks that match the chapter
    let relevantContent = "";
    for (const bookId of bookIds) {
      const { data: chunks } = await supabase
        .from("book_chunks")
        .select("content, page_number")
        .eq("book_id", bookId)
        .order("chunk_index", { ascending: true });

      if (chunks) {
        // Search for chunks related to this chapter
        const chapterChunks = chunks.filter(c => 
          c.content.toLowerCase().includes(chapterName.toLowerCase()) ||
          c.content.includes(chapterName)
        );
        
        const selectedChunks = chapterChunks.length > 0 ? chapterChunks.slice(0, 8) : chunks.slice(0, 5);
        relevantContent += selectedChunks.map(c => c.content).join("\n\n");
      }
    }

    const isBangla = version === "bangla";
    const lang = isBangla ? "বাংলায়" : "in English";

    const prompt = `You are a strict Class 3 exam paper setter for Bangladesh (NCTB curriculum). Generate exactly 5 MCQ questions DIRECTLY from the textbook content provided below about "${chapterName}".

TEXTBOOK CONTENT:
${relevantContent.slice(0, 8000)}

CRITICAL RULES:
1. Generate exactly 5 multiple choice questions ${lang}
2. Each question MUST come directly from the textbook content above — ask about specific facts, definitions, examples, exercises, fill-in-the-blanks, and key concepts mentioned in the text
3. Questions should be like REAL EXAM questions — the kind that appear in school exams, half-yearly tests, and annual exams
4. Types of questions to include (mix these):
   - সঠিক উত্তর বাছাই করো (Choose the correct answer) — factual recall from the text
   - শূন্যস্থান পূরণ করো (Fill in the blank) — from sentences in the text
   - কোনটি সঠিক? (Which is correct?) — testing understanding of concepts
   - অনুশীলনী থেকে (From exercises) — if exercises exist in the content, use them!
5. Each question must have 4 options (ক/খ/গ/ঘ for Bangla, A/B/C/D for English)
6. Make wrong options PLAUSIBLE — not obviously silly. They should be tricky enough to test real understanding
7. DO NOT ask generic/obvious questions like "কোন শ্রেণিতে পড়ে?" — ask CONTENT-SPECIFIC questions
8. In explanation, use "বইয়ের পৃষ্ঠা" (book page number) NOT "PDF Page". Look for "বইয়ের পৃষ্ঠা" in the content to find the correct page number

RESPOND IN THIS EXACT JSON FORMAT (no other text):
{
  "questions": [
    {
      "question": "প্রশ্ন / Question text here?",
      "options": ["option1", "option2", "option3", "option4"],
      "correctIndex": 0,
      "explanation": "Short explanation with page/lesson reference"
    }
  ]
}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const t = await response.text();
      console.error("AI error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    
    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("No JSON in response:", content);
      return new Response(JSON.stringify({ error: "Invalid quiz response" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const quiz = JSON.parse(jsonMatch[0]);

    return new Response(JSON.stringify(quiz), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("quiz error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
