import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_STYLE = `You are creating educational illustrations for a Class 3 (তৃতীয় শ্রেণি) Bangladeshi student's textbook companion. 

CRITICAL STYLE RULES — MUST FOLLOW:
- Style: Clean, colorful Bangladeshi NCTB (National Curriculum and Textbook Board) Class 3 textbook illustration style
- Look like the official Bangladesh Class 3 Math/Bangla/English textbook pages
- Use simple flat colors: pastel pink, yellow, green, blue, orange backgrounds
- Use clear black borders for tables/boxes
- For math: use proper place-value tables (শ-দ-এ for শতক-দশক-একক) with red dashed vertical lines separating columns
- Use Bangla numerals (০১২৩৪৫৬৭৮৯) when the question is in Bangla
- Add small colored explanation boxes (yellow/green/pink) with text labels
- Show step-by-step visual flow with arrows between boxes
- Keep text minimal, large and child-friendly
- White or very light background
- NO photorealism, NO 3D, NO complex shading — pure flat textbook illustration
- Aspect ratio: landscape (wider than tall) like a textbook page section`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { prompt, sessionId, subject } = await req.json();

    if (!prompt || typeof prompt !== "string") {
      return new Response(JSON.stringify({ error: "prompt is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const fullPrompt = `${SYSTEM_STYLE}\n\nNow create an illustration for this Class 3 ${subject || ""} concept:\n${prompt}`;

    console.log("[generate-image] Generating for prompt:", prompt.slice(0, 100));

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-image",
        messages: [{ role: "user", content: fullPrompt }],
        modalities: ["image", "text"],
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error("[generate-image] AI error:", aiResponse.status, errText);
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit. একটু পরে চেষ্টা করো।" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "Credits ফুরিয়ে গেছে। Workspace settings-এ credit যোগ করো।" }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error ${aiResponse.status}`);
    }

    const data = await aiResponse.json();
    const imageDataUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;

    if (!imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
      console.error("[generate-image] No image in response", JSON.stringify(data).slice(0, 500));
      throw new Error("কোনো ছবি তৈরি হয়নি");
    }

    // Convert data URL → bytes
    const [header, base64Data] = imageDataUrl.split(",");
    const mimeMatch = header.match(/data:(image\/\w+)/);
    const mimeType = mimeMatch?.[1] || "image/png";
    const ext = mimeType.split("/")[1] || "png";
    const bytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

    // Upload to storage
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const fileName = `${sessionId || "anon"}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("chat-images")
      .upload(fileName, bytes, { contentType: mimeType, upsert: false });

    if (uploadError) {
      console.error("[generate-image] Upload error:", uploadError);
      throw new Error("ছবি upload করতে ব্যর্থ");
    }

    const { data: publicUrl } = supabase.storage.from("chat-images").getPublicUrl(fileName);

    console.log("[generate-image] Success:", publicUrl.publicUrl);

    return new Response(JSON.stringify({ imageUrl: publicUrl.publicUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[generate-image] Error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
