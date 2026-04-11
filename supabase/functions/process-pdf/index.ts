import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function chunkText(text: string, maxChars = 1500): string[] {
  const paragraphs = text.split(/\n\s*\n/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (current.length + trimmed.length > maxChars && current.length > 0) {
      chunks.push(current.trim());
      current = trimmed;
    } else {
      current += (current ? "\n\n" : "") + trimmed;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

// Simple PDF text extraction - reads text objects from PDF
async function extractTextFromPdf(pdfBytes: Uint8Array): Promise<string> {
  // Use a basic approach: decode the PDF and extract text between BT/ET markers
  const text = new TextDecoder("latin1").decode(pdfBytes);
  const textParts: string[] = [];

  // Extract text from PDF text objects
  const btEtRegex = /BT\s([\s\S]*?)ET/g;
  let match;
  while ((match = btEtRegex.exec(text)) !== null) {
    const block = match[1];
    // Extract text from Tj, TJ, ' and " operators
    const tjRegex = /\(([^)]*)\)\s*Tj/g;
    let tjMatch;
    while ((tjMatch = tjRegex.exec(block)) !== null) {
      textParts.push(tjMatch[1]);
    }
    // TJ array
    const tjArrayRegex = /\[([^\]]*)\]\s*TJ/g;
    let tjArrMatch;
    while ((tjArrMatch = tjArrayRegex.exec(block)) !== null) {
      const arrContent = tjArrMatch[1];
      const strRegex = /\(([^)]*)\)/g;
      let strMatch;
      while ((strMatch = strRegex.exec(arrContent)) !== null) {
        textParts.push(strMatch[1]);
      }
    }
  }

  // If no text found via PDF parsing, try to find readable text directly
  if (textParts.length === 0) {
    // Fallback: extract any readable ASCII sequences
    const readable = text.match(/[\x20-\x7E\u0980-\u09FF]{10,}/g);
    if (readable) return readable.join("\n");
    return "";
  }

  return textParts.join(" ").replace(/\\n/g, "\n").replace(/\\r/g, "");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { subject, title, filePath } = await req.json();

    if (!subject || !title || !filePath) {
      return new Response(JSON.stringify({ error: "Missing subject, title, or filePath" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Download the PDF from storage
    const { data: fileData, error: dlErr } = await supabase.storage
      .from("textbooks")
      .download(filePath);

    if (dlErr || !fileData) {
      console.error("Download error:", dlErr);
      return new Response(JSON.stringify({ error: "Failed to download PDF" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Extract text
    const pdfBytes = new Uint8Array(await fileData.arrayBuffer());
    let extractedText = await extractTextFromPdf(pdfBytes);

    // If PDF text extraction didn't work well, try using AI to describe/extract
    if (extractedText.length < 50) {
      // Use Lovable AI to extract text from the PDF content
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (LOVABLE_API_KEY) {
        const base64 = btoa(String.fromCharCode(...pdfBytes.slice(0, 50000)));
        const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{
              role: "user",
              content: `Extract ALL text content from this PDF file. Return only the raw text, preserving structure. The content is a Class 3 textbook for subject: ${subject}. If it contains Bangla text, preserve it exactly.\n\nPDF base64 (partial): ${base64.slice(0, 30000)}`
            }],
          }),
        });
        if (aiResp.ok) {
          const aiData = await aiResp.json();
          const aiText = aiData.choices?.[0]?.message?.content;
          if (aiText && aiText.length > extractedText.length) {
            extractedText = aiText;
          }
        }
      }
    }

    if (extractedText.length < 10) {
      return new Response(JSON.stringify({ error: "Could not extract text from PDF. The PDF may be scanned/image-based." }), {
        status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Insert book record
    const { data: book, error: bookErr } = await supabase
      .from("books")
      .insert({ subject, title, file_path: filePath })
      .select("id")
      .single();

    if (bookErr) {
      console.error("Book insert error:", bookErr);
      return new Response(JSON.stringify({ error: "Failed to save book" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Chunk and store
    const chunks = chunkText(extractedText);
    const chunkRows = chunks.map((content, i) => ({
      book_id: book.id,
      chunk_index: i,
      content,
      page_number: null,
    }));

    // Insert in batches of 50
    for (let i = 0; i < chunkRows.length; i += 50) {
      const batch = chunkRows.slice(i, i + 50);
      const { error: chunkErr } = await supabase.from("book_chunks").insert(batch);
      if (chunkErr) {
        console.error("Chunk insert error:", chunkErr);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      bookId: book.id,
      chunksCount: chunks.length,
      textLength: extractedText.length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("process-pdf error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
