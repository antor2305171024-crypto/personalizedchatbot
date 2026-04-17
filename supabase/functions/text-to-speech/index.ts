import { encode as base64Encode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Detect Bangla script in text
function hasBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

// Voices: Sarah for English, Matilda for Bangla (handles Indic scripts more naturally in multilingual_v2)
const VOICE_ENGLISH = "EXAVITQu4vr4xnSDxMaL"; // Sarah
const VOICE_BANGLA = "XrExE9yKIg1WjnnlVkGX";  // Matilda - softer, clearer Bangla pronunciation

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "ELEVENLABS_API_KEY is not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const isBanglaText = hasBangla(text);
    const voiceId = typeof body?.voiceId === "string" && body.voiceId
      ? body.voiceId
      : (isBanglaText ? VOICE_BANGLA : VOICE_ENGLISH);

    if (!text) {
      return new Response(
        JSON.stringify({ error: "text is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Limit length to avoid huge requests / cost spikes
    const safeText = text.slice(0, 4000);

    const ttsResp = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: safeText,
          // v2 multilingual gives best Bangla pronunciation quality
          model_id: "eleven_multilingual_v2",
          // For Bangla: high stability + low style = clearer, less "accented English" sound
          // For English: a bit more expressive
          voice_settings: isBanglaText
            ? {
                stability: 0.85,
                similarity_boost: 0.9,
                style: 0.0,
                use_speaker_boost: true,
                speed: 0.88,
              }
            : {
                stability: 0.55,
                similarity_boost: 0.8,
                style: 0.35,
                use_speaker_boost: true,
                speed: 0.95,
              },
        }),
      }
    );

    if (!ttsResp.ok) {
      const errText = await ttsResp.text();
      console.error("ElevenLabs TTS error:", ttsResp.status, errText);
      return new Response(
        JSON.stringify({ error: errText || `TTS failed: ${ttsResp.status}` }),
        { status: ttsResp.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const audioBuf = await ttsResp.arrayBuffer();
    const base64Audio = base64Encode(new Uint8Array(audioBuf));

    return new Response(
      JSON.stringify({ audioContent: base64Audio }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("text-to-speech error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
