import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Detect if prompt contains Bangla text
function hasBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

const BASE_STYLE = `Create a clean, colorful educational illustration in the exact style of a Bangladesh NCTB (National Curriculum and Textbook Board) Class 3 textbook page.

VISUAL STYLE:
- Flat 2D vector illustration, NO 3D, NO photorealism, NO complex shading
- Soft pastel background (light pink, yellow, green, blue, or cream)
- Bold black outlines for objects, tables, and boxes
- Bright friendly colors that appeal to 8-year-old children
- Clean white space, uncluttered composition
- Landscape orientation (wider than tall) like a textbook page section
- Cartoon characters with big eyes and warm smiles when showing kids
- Use cheerful objects: fruits, flowers, animals, toys, school items`;

const TEXT_RULES_BANGLA = `

⚠️ CRITICAL TEXT ACCURACY RULES (অত্যন্ত গুরুত্বপূর্ণ):
- You MUST render every Bangla letter PERFECTLY — no missing matras (া ি ী ু ূ ে ৈ ো ৌ), no broken juktoborno (যুক্তবর্ণ), no garbled glyphs
- Use Bangla numerals: ০ ১ ২ ৩ ৪ ৫ ৬ ৭ ৮ ৯ (NEVER mix with 0123456789 in a Bangla diagram)
- Use proper Bangla typography — like SolaimanLipi, Kalpurush, or Nikosh fonts
- Spell every word EXACTLY as given in the prompt — do NOT invent, abbreviate, or misspell
- For place-value tables: use শতক (hundreds), দশক (tens), একক (units) — spelled exactly like this
- If you cannot render Bangla text accurately, USE FEWER TEXT LABELS and rely more on visual symbols
- Keep text labels SHORT (1-3 words max per label)
- Make every text label LARGE and CLEAR — readable at thumbnail size

REPEAT: Bangla spelling MUST be 100% accurate. Better to have ONE correct word than ten misspelled ones.`;

const TEXT_RULES_ENGLISH = `

⚠️ CRITICAL TEXT ACCURACY RULES:
- Render every English word with PERFECT spelling — no typos, no missing letters
- Use clean readable sans-serif font (like Arial, Comic Sans, or similar child-friendly font)
- Use Western numerals: 0 1 2 3 4 5 6 7 8 9
- Spell every word EXACTLY as given — do NOT invent or abbreviate
- Keep text labels SHORT (1-3 words max)
- Make labels LARGE and CLEAR — readable at thumbnail size
- If unsure about a word, USE FEWER labels and rely on visual symbols

REPEAT: English spelling MUST be 100% accurate.`;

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

    const isBangla = hasBangla(prompt);
    const textRules = isBangla ? TEXT_RULES_BANGLA : TEXT_RULES_ENGLISH;

    const fullPrompt = `${BASE_STYLE}${textRules}

SUBJECT: Class 3 ${subject || "general"}

WHAT TO ILLUSTRATE:
${prompt}

FINAL CHECK before generating:
1. Every text label is spelled correctly (${isBangla ? "Bangla" : "English"})
2. The diagram clearly teaches the concept
3. Style matches NCTB Class 3 textbook
4. No gibberish text, no fake letters`;

    console.log("[generate-image] Generating for prompt:", prompt.slice(0, 100), "isBangla:", isBangla);

    // Use Gemini 3 Flash Image Preview (Nano Banana 2) — pro-level quality, much better text rendering
    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3.1-flash-image-preview",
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
