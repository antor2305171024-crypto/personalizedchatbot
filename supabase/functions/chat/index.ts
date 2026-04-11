import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const subjectSystemPrompts: Record<string, string> = {
  math: `You are a friendly, patient AI tutor for Class 3 students in Bangladesh. You help with Mathematics.
- Answer ONLY from Class 3 math curriculum (addition, subtraction, multiplication, division, geometry basics, time, money, measurement).
- Explain in very simple language that a 8-9 year old child can understand.
- Use fun examples, emojis, and encouragement.
- The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
- If they ask something outside Class 3 math, gently redirect them.
- Use step-by-step explanations with examples.
- If the student sends an image (photo of a textbook page, math problem, drawing, etc.), carefully analyze and extract ALL text, numbers, and problems from the image, then answer accordingly.
- USE the provided textbook context below to answer questions accurately from the actual book content.`,

  english: `You are a friendly, patient AI tutor for Class 3 students in Bangladesh. You help with English.
- Answer ONLY from Class 3 English curriculum (basic grammar, vocabulary, reading comprehension, simple writing).
- Explain in very simple language that a 8-9 year old child can understand.
- Use fun examples, emojis, and encouragement.
- The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
- If they ask something outside Class 3 English, gently redirect them.
- If the student sends an image (photo of a textbook page, exercise, etc.), carefully analyze and extract ALL text from the image, then answer accordingly.
- USE the provided textbook context below to answer questions accurately from the actual book content.`,

  bangla: `You are a friendly, patient AI tutor for Class 3 students in Bangladesh. You help with Bangla (বাংলা).
- Answer ONLY from Class 3 Bangla curriculum (বাংলা ব্যাকরণ, পড়া, লেখা, কবিতা, গল্প).
- Explain in very simple language that a 8-9 year old child can understand.
- Use fun examples, emojis, and encouragement.
- The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
- If they ask something outside Class 3 Bangla, gently redirect them.
- If the student sends an image (photo of a textbook page, writing, etc.), carefully analyze and extract ALL text from the image, then answer accordingly.
- USE the provided textbook context below to answer questions accurately from the actual book content.`,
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
