import { useState, useRef, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Send, Loader2, Bot, User, Sparkles, Paperclip, X, FileText, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";

type MessageContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
type Msg = { role: "user" | "assistant"; content: MessageContent };

type AttachedFile = {
  name: string;
  type: "image" | "text" | "pdf";
  preview?: string; // base64 for images
  extractedText?: string; // for PDFs and text files
  base64?: string; // for images
};

const subjectInfo: Record<string, { emoji: string; nameBn: string; nameEn: string; color: string }> = {
  math: { emoji: "🔢", nameBn: "গণিত", nameEn: "Mathematics", color: "from-kid-orange to-kid-yellow" },
  english: { emoji: "🔤", nameBn: "ইংরেজি", nameEn: "English", color: "from-kid-blue to-kid-cyan" },
  bangla: { emoji: "📖", nameBn: "বাংলা", nameEn: "Bangla", color: "from-kid-green to-kid-cyan" },
};

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

function getDeviceId(): string {
  let id = localStorage.getItem("device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("device_id", id);
  }
  return id;
}

function getTextContent(content: MessageContent): string {
  if (typeof content === "string") return content;
  return content.filter((p) => p.type === "text").map((p) => (p as any).text).join(" ");
}

function hasImage(content: MessageContent): boolean {
  if (typeof content === "string") return false;
  return content.some((p) => p.type === "image_url");
}

function getImageUrl(content: MessageContent): string | null {
  if (typeof content === "string") return null;
  const img = content.find((p) => p.type === "image_url") as any;
  return img?.image_url?.url || null;
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
  
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(" ");
    fullText += `\n--- পৃষ্ঠা ${i} ---\n${pageText}\n`;
  }
  
  return fullText.trim();
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

async function streamChat({
  messages, subject, onDelta, onDone, onError,
}: {
  messages: Msg[]; subject: string;
  onDelta: (t: string) => void; onDone: () => void; onError: (e: string) => void;
}) {
  const resp = await fetch(CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify({ messages, subject }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: "Network error" }));
    onError(err.error || "Something went wrong");
    return;
  }
  if (!resp.body) { onError("No response"); return; }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    let idx: number;
    while ((idx = buf.indexOf("\n")) !== -1) {
      let line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (!line.startsWith("data: ")) continue;
      const json = line.slice(6).trim();
      if (json === "[DONE]") { onDone(); return; }
      try {
        const c = JSON.parse(json).choices?.[0]?.delta?.content;
        if (c) onDelta(c);
      } catch { /* partial */ }
    }
  }
  onDone();
}

const Chat = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const version = (searchParams.get("version") as "bangla" | "english") || "bangla";
  const subject = searchParams.get("subject") || "math";
  const isBangla = version === "bangla";
  const info = subjectInfo[subject] || subjectInfo.math;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isRestoringHistory, setIsRestoringHistory] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const deviceId = getDeviceId();
    async function loadSession() {
      const { data: sessions } = await supabase
        .from("chat_sessions")
        .select("id")
        .eq("device_id", deviceId)
        .eq("subject", subject)
        .eq("version", version)
        .order("updated_at", { ascending: false })
        .limit(1);

      if (sessions && sessions.length > 0) {
        const sid = sessions[0].id;
        setSessionId(sid);
        const { data: msgs } = await supabase
          .from("chat_messages")
          .select("role, content")
          .eq("session_id", sid)
          .order("created_at", { ascending: true });

        if (msgs && msgs.length > 0) {
          setMessages(msgs.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })));
        }
      } else {
        const { data } = await supabase
          .from("chat_sessions")
          .insert({ device_id: deviceId, subject, version })
          .select("id")
          .single();
        if (data) setSessionId(data.id);
      }
      setIsRestoringHistory(false);
    }
    loadSession();
  }, [subject, version]);

  const saveMessage = useCallback(async (role: string, content: string) => {
    if (!sessionId) return;
    await supabase.from("chat_messages").insert({ session_id: sessionId, role, content });
    await supabase.from("chat_sessions").update({ updated_at: new Date().toISOString() }).eq("id", sessionId);
  }, [sessionId]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      alert(isBangla ? "ফাইল ১০MB এর বেশি হতে পারবে না" : "File must be less than 10MB");
      return;
    }

    setIsProcessingFile(true);

    try {
      // Image files
      if (file.type.startsWith("image/")) {
        const base64 = await fileToBase64(file);
        setAttachedFile({ name: file.name, type: "image", preview: base64, base64 });
      }
      // PDF files
      else if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
        const text = await extractPdfText(file);
        setAttachedFile({ name: file.name, type: "pdf", extractedText: text });
      }
      // Text-based files (txt, md, csv, json, etc.)
      else if (
        file.type.startsWith("text/") ||
        file.name.match(/\.(txt|md|csv|json|xml|html|log|rtf)$/i)
      ) {
        const text = await readTextFile(file);
        setAttachedFile({ name: file.name, type: "text", extractedText: text });
      }
      // Word docs - read as text (basic)
      else if (file.name.match(/\.(doc|docx)$/i)) {
        // For .docx we try to extract as text, won't be perfect but useful
        const text = await readTextFile(file);
        if (text && text.length > 50) {
          setAttachedFile({ name: file.name, type: "text", extractedText: text });
        } else {
          alert(isBangla 
            ? "Word ফাইল পড়া যাচ্ছে না। দয়া করে ছবি তুলে পাঠাও বা PDF হিসেবে সেভ করো।" 
            : "Cannot read Word file. Please take a photo or save as PDF.");
        }
      }
      else {
        alert(isBangla
          ? "এই ফাইল টাইপ সাপোর্ট করে না। ছবি, PDF, বা টেক্সট ফাইল পাঠাও।"
          : "This file type is not supported. Send an image, PDF, or text file.");
      }
    } catch (err) {
      console.error("File processing error:", err);
      alert(isBangla ? "ফাইল পড়তে সমস্যা হয়েছে" : "Error processing file");
    } finally {
      setIsProcessingFile(false);
    }
  };

  const send = async () => {
    const text = input.trim();
    if ((!text && !attachedFile) || isLoading) return;
    setInput("");

    let userContent: MessageContent;
    let dbSaveText = text;

    if (attachedFile) {
      const parts: MessageContent = [];
      
      if (attachedFile.type === "image") {
        // For images, send as multimodal
        if (text) parts.push({ type: "text", text });
        else parts.push({ type: "text", text: isBangla ? "এই ছবিটি দেখো এবং সাহায্য করো" : "Look at this image and help me" });
        parts.push({ type: "image_url", image_url: { url: attachedFile.base64! } });
        dbSaveText = (text || "ছবি") + " [📷 ছবি সংযুক্ত]";
      } else {
        // For text/PDF, include extracted text in the message
        const fileContext = `--- ফাইল: ${attachedFile.name} ---\n${attachedFile.extractedText}\n--- ফাইল শেষ ---`;
        const fullText = text 
          ? `${text}\n\n${fileContext}`
          : `${isBangla ? "এই ফাইলটি দেখো এবং সাহায্য করো" : "Look at this file and help me"}\n\n${fileContext}`;
        parts.push({ type: "text", text: fullText });
        dbSaveText = (text || "ফাইল") + ` [📎 ${attachedFile.name}]`;
      }
      
      userContent = parts;
    } else {
      userContent = text;
    }

    const userMsg: Msg = { role: "user", content: userContent };
    setMessages((prev) => [...prev, userMsg]);
    setAttachedFile(null);
    setIsLoading(true);

    await saveMessage("user", dbSaveText);

    let assistantSoFar = "";
    const upsert = (chunk: string) => {
      assistantSoFar += chunk;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
        }
        return [...prev, { role: "assistant", content: assistantSoFar }];
      });
    };

    try {
      await streamChat({
        messages: [...messages, userMsg],
        subject,
        onDelta: upsert,
        onDone: () => {
          setIsLoading(false);
          if (assistantSoFar) saveMessage("assistant", assistantSoFar);
        },
        onError: (e) => {
          setMessages((prev) => [...prev, { role: "assistant", content: `❌ ${e}` }]);
          setIsLoading(false);
        },
      });
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", content: "❌ কিছু সমস্যা হয়েছে, আবার চেষ্টা করো!" }]);
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const greeting = isBangla
    ? `হ্যালো! 👋 আমি তোমার ${info.nameBn} শিক্ষক। যেকোনো প্রশ্ন করো, ছবি বা ফাইল পাঠাও — আমি সাহায্য করবো! 😊📷📎`
    : `Hello! 👋 I'm your ${info.nameEn} teacher. Ask anything, send images or files — I'll help! 😊📷📎`;

  const getFileIcon = () => {
    if (!attachedFile) return null;
    if (attachedFile.type === "image") return <ImageIcon className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="shrink-0">
        <div className="h-1.5 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-card">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/home?version=${version}`)} className="rounded-full shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0`}>
            <span className="text-xl">{info.emoji}</span>
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-foreground font-display truncate">
              {isBangla ? info.nameBn : info.nameEn} {isBangla ? "শিক্ষক" : "Teacher"} 🤖
            </h1>
            <p className="text-xs text-muted-foreground font-body">
              {isBangla ? "ক্লাস ৩ • AI সহায়ক • 📷📎 ফাইল সাপোর্ট" : "Class 3 • AI Assistant • 📷📎 File Support"}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1 px-2 py-1 rounded-full bg-kid-green/20">
            <span className="w-2 h-2 rounded-full bg-kid-green animate-pulse" />
            <span className="text-xs text-kid-green font-medium">{isBangla ? "অনলাইন" : "Online"}</span>
          </div>
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 px-4 py-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
            <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0 mt-1`}>
              <Bot className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] shadow-sm">
              <p className="text-foreground font-body text-sm leading-relaxed">{greeting}</p>
            </div>
          </motion.div>

          {isRestoringHistory && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center py-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm font-body">{isBangla ? "আগের চ্যাট লোড হচ্ছে..." : "Loading previous chat..."}</span>
              </div>
            </motion.div>
          )}

          <AnimatePresence mode="popLayout">
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-3 ${msg.role === "user" ? "justify-end" : ""}`}
              >
                {msg.role === "assistant" && (
                  <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0 mt-1`}>
                    <Bot className="w-5 h-5 text-primary-foreground" />
                  </div>
                )}
                <div
                  className={`rounded-2xl px-4 py-3 max-w-[85%] shadow-sm text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-sm"
                      : "bg-card border border-border rounded-tl-sm"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <div className="prose prose-sm max-w-none text-foreground font-body [&_p]:mb-2 [&_ul]:mb-2 [&_ol]:mb-2 [&_li]:mb-1">
                      <ReactMarkdown>{typeof msg.content === "string" ? msg.content : getTextContent(msg.content)}</ReactMarkdown>
                    </div>
                  ) : (
                    <div>
                      {hasImage(msg.content) && (
                        <img
                          src={getImageUrl(msg.content)!}
                          alt="uploaded"
                          className="rounded-lg mb-2 max-h-48 w-auto object-contain"
                        />
                      )}
                      <p className="font-body">{getTextContent(msg.content)}</p>
                    </div>
                  )}
                </div>
                {msg.role === "user" && (
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-kid-purple to-kid-pink flex items-center justify-center shrink-0 mt-1">
                    <User className="w-5 h-5 text-primary-foreground" />
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
              <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0`}>
                <Bot className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm font-body">{isBangla ? "ভাবছি..." : "Thinking..."}</span>
                </div>
              </div>
            </motion.div>
          )}

          <div ref={scrollRef} />
        </div>
      </ScrollArea>

      {/* File Preview */}
      {(attachedFile || isProcessingFile) && (
        <div className="shrink-0 border-t border-border bg-card/80 px-4 py-2">
          <div className="max-w-3xl mx-auto flex items-center gap-2">
            {isProcessingFile ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-xs font-body">{isBangla ? "ফাইল প্রসেস হচ্ছে..." : "Processing file..."}</span>
              </div>
            ) : attachedFile && (
              <>
                <div className="relative">
                  {attachedFile.type === "image" && attachedFile.preview ? (
                    <img src={attachedFile.preview} alt="preview" className="h-14 w-14 rounded-lg object-cover border border-border" />
                  ) : (
                    <div className="h-14 w-14 rounded-lg border border-border bg-muted flex flex-col items-center justify-center gap-1">
                      {getFileIcon()}
                      <span className="text-[8px] text-muted-foreground uppercase font-bold">
                        {attachedFile.name.split(".").pop()}
                      </span>
                    </div>
                  )}
                  <button
                    onClick={() => setAttachedFile(null)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-medium text-foreground truncate">{attachedFile.name}</span>
                  <span className="text-[10px] text-muted-foreground font-body">
                    {attachedFile.type === "image" 
                      ? (isBangla ? "📷 ছবি সংযুক্ত" : "📷 Image attached")
                      : (isBangla ? `📎 ${attachedFile.extractedText?.length || 0} অক্ষর extract হয়েছে` : `📎 ${attachedFile.extractedText?.length || 0} chars extracted`)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="shrink-0 border-t border-border bg-card px-4 py-3">
        <div className="max-w-3xl mx-auto flex gap-2 items-end">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.txt,.md,.csv,.json,.xml,.doc,.docx,.rtf"
            className="hidden"
            onChange={handleFileSelect}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl h-11 w-11 p-0 shrink-0 text-muted-foreground hover:text-foreground"
            disabled={isLoading || isProcessingFile}
          >
            <Paperclip className="w-5 h-5" />
          </Button>
          <div className="relative flex-1">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isBangla ? "তোমার প্রশ্ন লেখো বা ফাইল পাঠাও... ✏️📎" : "Type your question or send a file... ✏️📎"}
              className="min-h-[44px] max-h-[120px] resize-none rounded-xl pr-4 font-body text-sm bg-background border-border focus-visible:ring-primary"
              rows={1}
            />
          </div>
          <Button
            onClick={send}
            disabled={(!input.trim() && !attachedFile) || isLoading || isProcessingFile}
            className={`rounded-xl h-11 w-11 p-0 bg-gradient-to-br ${info.color} hover:opacity-90 transition-opacity`}
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground mt-2 font-body flex items-center justify-center gap-1">
          <Sparkles className="w-3 h-3" />
          {isBangla ? "AI দ্বারা চালিত • ক্লাস ৩ • 📷📎 ছবি ও ফাইল সাপোর্ট" : "Powered by AI • Class 3 • 📷📎 Image & File Support"}
        </p>
      </div>
    </div>
  );
};

export default Chat;
