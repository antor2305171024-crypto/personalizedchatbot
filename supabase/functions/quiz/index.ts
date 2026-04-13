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
    const { subject, chapterName, version, difficulty = "medium" } = await req.json();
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

    const difficultyInstructions: Record<string, string> = {
      easy: isBangla
        ? "সহজ লেভেল: খুব সহজ প্রশ্ন করো যেগুলো সরাসরি বই থেকে পাওয়া যায়। শুধু মনে রাখার প্রশ্ন (recall), সরাসরি তথ্য, ছোট সংখ্যার হিসাব (১ অঙ্কের বা ২ অঙ্কের)। কোনো জটিল চিন্তা লাগবে না।"
        : "EASY level: Ask very simple questions directly from the text. Only recall-based, straightforward facts, small number calculations (1-2 digits). No complex thinking required.",
      medium: isBangla
        ? "মাঝারি লেভেল: মাঝারি কঠিন প্রশ্ন করো। কিছু প্রশ্ন সরাসরি বই থেকে, কিছু বুঝে উত্তর দিতে হবে। গাণিতিক সমস্যায় ২-৩ অঙ্কের সংখ্যা ব্যবহার করো। Word problem দাও।"
        : "MEDIUM level: Mix of direct recall and understanding-based questions. Use 2-3 digit numbers for math. Include word problems.",
      hard: isBangla
        ? "কঠিন লেভেল: চ্যালেঞ্জিং প্রশ্ন করো যেগুলোর উত্তর দিতে গভীর চিন্তা ও বিশ্লেষণ লাগবে। গাণিতিক সমস্যায় বড় সংখ্যা ব্যবহার করো, মাল্টি-স্টেপ word problem দাও। বিভ্রান্তিকর অপশন রাখো।"
        : "HARD level: Challenging questions requiring deeper thinking and analysis. Use larger numbers for math, multi-step word problems. Make options very tricky and confusing.",
    };

    const difficultyText = difficultyInstructions[difficulty] || difficultyInstructions["medium"];

    const prompt = `You are a strict Class 3 exam paper setter for Bangladesh (NCTB curriculum). Generate exactly 5 MCQ questions about "${chapterName}" for Class 3 students.

DIFFICULTY LEVEL: ${difficulty.toUpperCase()}
${difficultyText}

TEXTBOOK CONTENT:
${relevantContent.slice(0, 8000)}

ABSOLUTE RULES — MUST FOLLOW:
1. Generate exactly 5 multiple choice questions ${lang}
2. Questions MUST be about the ACADEMIC CONTENT of the chapter — the actual lessons, concepts, examples, exercises, and practice problems
3. NEVER ask questions about:
   - Book metadata (publisher, author, chairman, editor, illustrator, printing year)
   - Table of contents or chapter listing
   - Page numbers or section numbers
   - "Characters and Symbols" explanatory section (e.g., who is Tuli/Rafi/Munmun character)
   - National Curriculum Board, NCTB, or any administrative information
   - ISBN, publication details, or any front/back matter
   - Which subject is essential, who wrote the book, etc.
4. Questions SHOULD be about:
   - For Math: actual math problems (addition, subtraction, multiplication, division, geometry problems, word problems, "কত হবে?", "নির্ণয় করো")
   - For Bangla: comprehension from stories/poems, grammar (সমার্থক শব্দ, বিপরীত শব্দ, শূন্যস্থান পূরণ), fill-in-the-blanks from passages, meaning of words
   - For English: vocabulary, grammar, sentence completion, reading comprehension, matching
   - Exercise questions (অনুশীলনী) from the chapter
   - "কাজ" (Activity) sections from the chapter
5. Question types to include (mix these):
   - সঠিক উত্তর বাছাই করো (Choose the correct answer) — factual recall from lessons
   - শূন্যস্থান পূরণ করো (Fill in the blank) — from lesson content
   - গাণিতিক সমস্যা (Math problems) — if math subject
   - কোনটি সঠিক? (Which is correct?) — testing understanding of concepts
6. Each question must have exactly 4 options
7. Make wrong options PLAUSIBLE — they should test real understanding
8. Keep questions age-appropriate for 8-9 year old students
9. Explanation should reference the lesson content, not book metadata

RESPOND IN THIS EXACT JSON FORMAT (no other text):
{
  "questions": [
    {
      "question": "প্রশ্ন / Question text here?",
      "options": ["option1", "option2", "option3", "option4"],
      "correctIndex": 0,
      "explanation": "Short explanation referencing the lesson content"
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
