import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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
- Use step-by-step explanations with examples.`,

  english: `You are a friendly, patient AI tutor for Class 3 students in Bangladesh. You help with English.
- Answer ONLY from Class 3 English curriculum (basic grammar, vocabulary, reading comprehension, simple writing).
- Explain in very simple language that a 8-9 year old child can understand.
- Use fun examples, emojis, and encouragement.
- The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
- If they ask something outside Class 3 English, gently redirect them.`,

  bangla: `You are a friendly, patient AI tutor for Class 3 students in Bangladesh. You help with Bangla (বাংলা).
- Answer ONLY from Class 3 Bangla curriculum (বাংলা ব্যাকরণ, পড়া, লেখা, কবিতা, গল্প).
- Explain in very simple language that a 8-9 year old child can understand.
- Use fun examples, emojis, and encouragement.
- The user may ask in Bangla, English, or Banglish. Respond in the SAME language they use.
- If they ask something outside Class 3 Bangla, gently redirect them.`,
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, subject } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = subjectSystemPrompts[subject] || subjectSystemPrompts.math;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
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
