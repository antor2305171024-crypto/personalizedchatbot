import { useState, useRef, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Send, Loader2, Bot, User, Sparkles, Paperclip, X, FileText, Image as ImageIcon, Menu, Plus, MessageSquare, X as XIcon, MoreVertical, Trash2, Copy, Check, Pencil, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import ReactMarkdown from "react-markdown";
import { supabase } from "@/integrations/supabase/client";
import { SpeakButton } from "@/components/SpeakButton";

type MessageContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
type Msg = {
  role: "user" | "assistant";
  content: MessageContent;
  imageUrl?: string;        // AI-generated illustration URL (assistant only)
  imagePending?: boolean;   // true while generation in flight
  imagePrompt?: string;     // extracted marker prompt (for manual retry)
  source?: string;          // parsed [SOURCE: ...] badge text
  detailed?: string;        // streamed detailed answer when user clicks "বিস্তারিত বলুন"
  detailedLoading?: boolean;
  detailedError?: string;
};

const IMAGE_MARKER_RE = /\[GENERATE_IMAGE:\s*([^\]]+)\]\s*$/i;
const SOURCE_MARKER_RE = /\[SOURCE:\s*([^\]]+)\]/i;

function extractImageMarker(text: string): { cleanText: string; prompt: string | null } {
  const m = text.match(IMAGE_MARKER_RE);
  if (!m) return { cleanText: text, prompt: null };
  return { cleanText: text.replace(IMAGE_MARKER_RE, "").trimEnd(), prompt: m[1].trim() };
}

function extractSourceMarker(text: string): { cleanText: string; source: string | null } {
  const m = text.match(SOURCE_MARKER_RE);
  if (!m) return { cleanText: text, source: null };
  return { cleanText: text.replace(SOURCE_MARKER_RE, "").trim(), source: m[1].trim() };
}

type AttachedFile = {
  name: string;
  type: "image" | "text" | "pdf";
  preview?: string;
  extractedText?: string;
  base64?: string;
};

type ChatSession = {
  id: string;
  subject: string;
  version: string;
  updated_at: string;
  preview?: string;
};

const subjectInfo: Record<string, { emoji: string; nameBn: string; nameEn: string; color: string }> = {
  math: { emoji: "🔢", nameBn: "গণিত", nameEn: "Mathematics", color: "from-kid-orange to-kid-yellow" },
  english: { emoji: "🔤", nameBn: "ইংরেজি", nameEn: "English", color: "from-kid-blue to-kid-cyan" },
  bangla: { emoji: "📖", nameBn: "বাংলা", nameEn: "Bangla", color: "from-kid-green to-kid-cyan" },
};

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button onClick={handleCopy} className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Copy">
      {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
};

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
  messages, subject, mode, onDelta, onDone, onError,
}: {
  messages: Msg[]; subject: string; mode?: "detailed";
  onDelta: (t: string) => void; onDone: () => void; onError: (e: string) => void;
}) {
  const resp = await fetch(CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
    },
    body: JSON.stringify({ messages, subject, mode }),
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
  const [sidebarOpen, setSidebarOpen] = useState(true); // default open on desktop
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMobile = typeof window !== "undefined" && window.innerWidth < 1024;

  // Load all sessions for sidebar (skip empty ones)
  const loadAllSessions = useCallback(async () => {
    const deviceId = getDeviceId();
    const { data: sessions } = await supabase
      .from("chat_sessions")
      .select("id, subject, version, updated_at")
      .eq("device_id", deviceId)
      .eq("subject", subject)
      .order("updated_at", { ascending: false });

    if (!sessions || sessions.length === 0) {
      setChatSessions([]);
      return;
    }

    // Load first message preview for each session, skip empty ones
    const sessionsWithPreview: ChatSession[] = [];
    for (const s of sessions) {
      const { data: msgs } = await supabase
        .from("chat_messages")
        .select("content")
        .eq("session_id", s.id)
        .eq("role", "user")
        .order("created_at", { ascending: true })
        .limit(1);

      // Only show sessions that have at least one message
      if (msgs && msgs.length > 0) {
        sessionsWithPreview.push({
          ...s,
          preview: msgs[0].content,
        });
      }
    }
    setChatSessions(sessionsWithPreview);
  }, [subject]);

  useEffect(() => {
    const deviceId = getDeviceId();
    async function loadSession() {
      // Delete any previous empty sessions (no messages) before creating new one
      const { data: existingSessions } = await supabase
        .from("chat_sessions")
        .select("id")
        .eq("device_id", deviceId)
        .eq("subject", subject)
        .eq("version", version);

      if (existingSessions) {
        for (const s of existingSessions) {
          const { count } = await supabase
            .from("chat_messages")
            .select("id", { count: "exact", head: true })
            .eq("session_id", s.id);
          if (count === 0) {
            await supabase.from("chat_sessions").delete().eq("id", s.id);
          }
        }
      }

      // Create a fresh new session
      const { data } = await supabase
        .from("chat_sessions")
        .insert({ device_id: deviceId, subject, version })
        .select("id")
        .single();
      if (data) setSessionId(data.id);
      setIsRestoringHistory(false);
    }
    loadSession();
    loadAllSessions();
  }, [subject, version, loadAllSessions]);

  const saveMessage = useCallback(async (role: string, content: string, imageUrl?: string | null) => {
    if (!sessionId) return;
    await supabase.from("chat_messages").insert({ session_id: sessionId, role, content, image_url: imageUrl ?? null });
    await supabase.from("chat_sessions").update({ updated_at: new Date().toISOString() }).eq("id", sessionId);
  }, [sessionId]);

  // Helper: call generate-image edge function and update the assistant message
  const requestImage = useCallback(async (msgIndex: number, prompt: string) => {
    setMessages((prev) => prev.map((m, i) => i === msgIndex ? { ...m, imagePending: true, imagePrompt: prompt } : m));
    try {
      const { data, error } = await supabase.functions.invoke("generate-image", {
        body: { prompt, sessionId, subject },
      });
      if (error) throw error;
      const url = (data as { imageUrl?: string; error?: string })?.imageUrl;
      if (!url) throw new Error((data as { error?: string })?.error || "No image URL");

      setMessages((prev) => prev.map((m, i) => i === msgIndex ? { ...m, imageUrl: url, imagePending: false } : m));

      // Persist image_url against the latest assistant DB row in this session
      if (sessionId) {
        const { data: rows } = await supabase
          .from("chat_messages")
          .select("id")
          .eq("session_id", sessionId)
          .eq("role", "assistant")
          .order("created_at", { ascending: false })
          .limit(1);
        if (rows && rows[0]) {
          await supabase.from("chat_messages").update({ image_url: url }).eq("id", rows[0].id);
        }
      }
    } catch (e) {
      console.error("Image generation failed:", e);
      setMessages((prev) => prev.map((m, i) => i === msgIndex ? { ...m, imagePending: false } : m));
    }
  }, [sessionId, subject]);

  // Helper: ask AI for a detailed expansion of an existing short answer
  const requestDetailed = useCallback(async (msgIndex: number) => {
    let priorMessages: Msg[] = [];
    setMessages((prev) => {
      priorMessages = prev.slice(0, msgIndex + 1).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      return prev.map((m, i) =>
        i === msgIndex ? { ...m, detailedLoading: true, detailedError: undefined, detailed: "" } : m
      );
    });

    const followUp: Msg = {
      role: "user",
      content: isBangla
        ? "এই উত্তরটা আরও বিস্তারিত করে বুঝিয়ে বলো — উদাহরণ, ধাপে ধাপে ব্যাখ্যা সহ।"
        : "Please explain this answer in more detail — with examples and step-by-step breakdown.",
    };

    let detailedSoFar = "";
    try {
      await streamChat({
        messages: [...priorMessages, followUp],
        subject,
        mode: "detailed",
        onDelta: (chunk) => {
          detailedSoFar += chunk;
          setMessages((prev) =>
            prev.map((m, i) => (i === msgIndex ? { ...m, detailed: detailedSoFar } : m))
          );
        },
        onDone: () => {
          const { cleanText: noImg } = extractImageMarker(detailedSoFar);
          const { cleanText } = extractSourceMarker(noImg);
          setMessages((prev) =>
            prev.map((m, i) =>
              i === msgIndex ? { ...m, detailed: cleanText, detailedLoading: false } : m
            )
          );
        },
        onError: (e) => {
          setMessages((prev) =>
            prev.map((m, i) =>
              i === msgIndex ? { ...m, detailedLoading: false, detailedError: e } : m
            )
          );
        },
      });
    } catch {
      setMessages((prev) =>
        prev.map((m, i) =>
          i === msgIndex ? { ...m, detailedLoading: false, detailedError: "Network error" } : m
        )
      );
    }
  }, [subject, isBangla]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = "";
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      alert(isBangla ? "ফাইল ১০MB এর বেশি হতে পারবে না" : "File must be less than 10MB");
      return;
    }
    setIsProcessingFile(true);
    try {
      if (file.type.startsWith("image/")) {
        const base64 = await fileToBase64(file);
        setAttachedFile({ name: file.name, type: "image", preview: base64, base64 });
      } else if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
        const text = await extractPdfText(file);
        setAttachedFile({ name: file.name, type: "pdf", extractedText: text });
      } else if (file.type.startsWith("text/") || file.name.match(/\.(txt|md|csv|json|xml|html|log|rtf)$/i)) {
        const text = await readTextFile(file);
        setAttachedFile({ name: file.name, type: "text", extractedText: text });
      } else if (file.name.match(/\.(doc|docx)$/i)) {
        const text = await readTextFile(file);
        if (text && text.length > 50) {
          setAttachedFile({ name: file.name, type: "text", extractedText: text });
        } else {
          alert(isBangla ? "Word ফাইল পড়া যাচ্ছে না।" : "Cannot read Word file.");
        }
      } else {
        alert(isBangla ? "এই ফাইল টাইপ সাপোর্ট করে না।" : "This file type is not supported.");
      }
    } catch (err) {
      console.error("File processing error:", err);
      alert(isBangla ? "ফাইল পড়তে সমস্যা হয়েছে" : "Error processing file");
    } finally {
      setIsProcessingFile(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        setIsProcessingFile(true);
        try {
          const base64 = await fileToBase64(file);
          setAttachedFile({ name: file.name || "screenshot.png", type: "image", preview: base64, base64 });
        } catch (err) {
          console.error("Paste error:", err);
        } finally {
          setIsProcessingFile(false);
        }
        return;
      }
    }
  };

  const switchToSession = async (sid: string) => {
    setIsRestoringHistory(true);
    setMessages([]);
    setSessionId(sid);

    // Find session info to update URL
    const session = chatSessions.find(s => s.id === sid);
    if (session) {
      navigate(`/chat?version=${session.version}&subject=${session.subject}`, { replace: true });
    }

    const { data: msgs } = await supabase
      .from("chat_messages")
      .select("role, content, image_url")
      .eq("session_id", sid)
      .order("created_at", { ascending: true });

    if (msgs && msgs.length > 0) {
      setMessages(msgs.map((m) => {
        const base: Msg = { role: m.role as "user" | "assistant", content: m.content };
        if (m.role === "assistant" && m.image_url) base.imageUrl = m.image_url as string;
        return base;
      }));
    }
    setIsRestoringHistory(false);
  };

  const startNewChat = async () => {
    const deviceId = getDeviceId();
    const { data } = await supabase
      .from("chat_sessions")
      .insert({ device_id: deviceId, subject, version })
      .select("id")
      .single();
    if (data) {
      setSessionId(data.id);
      setMessages([]);
      setSidebarOpen(false);
      loadAllSessions();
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
        if (text) parts.push({ type: "text", text });
        else parts.push({ type: "text", text: isBangla ? "এই ছবিটি দেখো এবং সাহায্য করো" : "Look at this image and help me" });
        parts.push({ type: "image_url", image_url: { url: attachedFile.base64! } });
        dbSaveText = (text || "ছবি") + " [📷 ছবি সংযুক্ত]";
      } else {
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
          if (assistantSoFar) {
            // Order: image marker extracted from end first, then source marker from remainder
            const { cleanText: noImg, prompt: imgPrompt } = extractImageMarker(assistantSoFar);
            const { cleanText, source } = extractSourceMarker(noImg);

            setMessages((prev) => {
              const out = [...prev];
              const lastIdx = out.length - 1;
              if (out[lastIdx]?.role === "assistant") {
                out[lastIdx] = {
                  ...out[lastIdx],
                  content: cleanText,
                  imagePrompt: imgPrompt ?? undefined,
                  source: source ?? undefined,
                };
              }
              return out;
            });

            saveMessage("assistant", cleanText);
            loadAllSessions();

            if (imgPrompt) {
              setMessages((prev) => {
                const lastIdx = prev.length - 1;
                if (prev[lastIdx]?.role === "assistant") {
                  requestImage(lastIdx, imgPrompt);
                }
                return prev;
              });
            }
          }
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

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return isBangla ? "এইমাত্র" : "Just now";
    if (diffMins < 60) return isBangla ? `${diffMins} মিনিট আগে` : `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return isBangla ? `${diffHrs} ঘণ্টা আগে` : `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 7) return isBangla ? `${diffDays} দিন আগে` : `${diffDays}d ago`;
    return d.toLocaleDateString(isBangla ? "bn-BD" : "en-US", { month: "short", day: "numeric" });
  };

  const getSubjectEmoji = (sub: string) => subjectInfo[sub]?.emoji || "📚";

  return (
    <div className="h-screen flex bg-background relative">
      {/* Sidebar Overlay - mobile only */}
      <AnimatePresence>
        {sidebarOpen && isMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar - Gemini style */}
      <motion.aside
        initial={false}
        animate={{ 
          width: sidebarOpen ? 270 : 0,
          opacity: sidebarOpen ? 1 : 0,
        }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className={`${isMobile ? 'fixed z-50' : 'relative'} h-full bg-card border-r border-border flex flex-col shadow-lg overflow-hidden`}
        style={{ minWidth: sidebarOpen ? 270 : 0 }}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0" style={{ minWidth: 270 }}>
          <h2 className="text-sm font-bold text-foreground font-display flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            {isBangla ? "চ্যাট হিস্ট্রি" : "Chat History"}
          </h2>
          <Button variant="ghost" size="icon" className="w-8 h-8 rounded-full" onClick={() => setSidebarOpen(false)}>
            <XIcon className="w-4 h-4" />
          </Button>
        </div>

        {/* New Chat Button */}
        <div className="px-3 py-2 shrink-0" style={{ minWidth: 270 }}>
          <Button
            onClick={startNewChat}
            variant="outline"
            className="w-full justify-start gap-2 rounded-xl h-10 text-sm font-body border-dashed hover:bg-primary/10 hover:border-primary"
          >
            <Plus className="w-4 h-4" />
            {isBangla ? "নতুন চ্যাট" : "New Chat"}
          </Button>
        </div>

        {/* Sessions List */}
        <ScrollArea className="flex-1 px-2" style={{ minWidth: 270 }}>
          <div className="space-y-1 py-1">
            {chatSessions.map((s) => {
              const isActive = s.id === sessionId;
              const sInfo = subjectInfo[s.subject] || subjectInfo.math;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    switchToSession(s.id);
                    if (isMobile) setSidebarOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all group ${
                    isActive
                      ? "bg-primary/10 border border-primary/30"
                      : "hover:bg-muted/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="text-base mt-0.5 shrink-0">{getSubjectEmoji(s.subject)}</span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-medium truncate leading-tight ${
                        isActive ? "text-primary" : "text-foreground"
                      }`}>
                        {sInfo[isBangla ? "nameBn" : "nameEn"]}
                      </p>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug mt-0.5 font-body">
                        {s.preview}
                      </p>
                      <p className="text-[10px] text-muted-foreground/60 mt-1 font-body">
                        {formatTime(s.updated_at)}
                      </p>
                    </div>
                    {/* 3-dot menu - always visible */}
                    <div className="relative shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuOpenId(menuOpenId === s.id ? null : s.id);
                        }}
                        className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-muted transition-all"
                      >
                        <MoreVertical className="w-4 h-4 text-muted-foreground" />
                      </button>
                      <AnimatePresence>
                        {menuOpenId === s.id && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ duration: 0.12 }}
                            className="absolute right-0 top-8 z-50 bg-popover border border-border rounded-lg shadow-lg py-1 min-w-[130px]"
                          >
                            <button
                              onClick={async (e) => {
                                e.stopPropagation();
                                setMenuOpenId(null);
                                await supabase.from("chat_messages").delete().eq("session_id", s.id);
                                await supabase.from("chat_sessions").delete().eq("id", s.id);
                                if (sessionId === s.id) {
                                  setSessionId(null);
                                  setMessages([]);
                                }
                                loadAllSessions();
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-destructive hover:bg-destructive/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {isBangla ? "ডিলিট করো" : "Delete"}
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </button>
              );
            })}
            {chatSessions.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs font-body">{isBangla ? "কোনো চ্যাট নেই" : "No chats yet"}</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </motion.aside>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="shrink-0">
          <div className="h-1.5 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
          <div className="flex items-center gap-2 px-3 py-3 border-b border-border bg-card">
            {/* Hamburger menu - always visible */}
            <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)} className="rounded-full shrink-0 w-9 h-9">
              <Menu className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => navigate(`/home?version=${version}`)} className="rounded-full shrink-0 w-9 h-9">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0`}>
              <span className="text-lg">{info.emoji}</span>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-bold text-foreground font-display truncate">
                {isBangla ? info.nameBn : info.nameEn} {isBangla ? "শিক্ষক" : "Teacher"} 🤖
              </h1>
              <p className="text-[10px] text-muted-foreground font-body">
                {isBangla ? "ক্লাস ৩ • AI সহায়ক" : "Class 3 • AI Assistant"}
              </p>
            </div>
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-kid-green/20 shrink-0">
              <span className="w-2 h-2 rounded-full bg-kid-green animate-pulse" />
              <span className="text-[10px] text-kid-green font-medium">{isBangla ? "অনলাইন" : "Online"}</span>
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
              {messages.map((msg, i) => {
                const rawText = typeof msg.content === "string" ? msg.content : getTextContent(msg.content);
                // Defensive: strip any stray markers + leaked meta-headers from displayed text
                const textContent = rawText
                  .replace(/\[SOURCE:[^\]]*\]/gi, "")
                  .replace(/\[GENERATE_IMAGE:[^\]]*\]/gi, "")
                  .replace(/^\s*(সংক্ষিপ্ত\s*(উত্তর)?\s*মোড|short\s*(answer)?\s*mode|বিস্তারিত\s*মোড|detailed\s*mode)\s*:?\s*\n+/i, "")
                  .trim();
                // Also extract source from raw text if msg.source missing (handles old/cached responses)
                const inlineSource = !msg.source && msg.role === "assistant"
                  ? rawText.match(/\[SOURCE:\s*([^\]]+)\]/i)?.[1]?.trim()
                  : null;
                const displaySource = msg.source || inlineSource || undefined;
                return (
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
                  <div className="group relative">
                    <div
                      className={`rounded-2xl px-4 py-3 max-w-[85%] shadow-sm text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground rounded-tr-sm"
                          : "bg-card border border-border rounded-tl-sm"
                      }`}
                    >
                      {msg.role === "assistant" ? (
                        <div className="space-y-2">
                          <div className="prose prose-sm max-w-none text-foreground font-body [&_p]:mb-2 [&_ul]:mb-2 [&_ol]:mb-2 [&_li]:mb-1">
                            <ReactMarkdown>{textContent}</ReactMarkdown>
                          </div>
                          {/* AI-generated illustration */}
                          {msg.imagePending && (
                            <div className="mt-2 rounded-xl border border-dashed border-border bg-muted/30 px-3 py-4 flex items-center gap-2 text-muted-foreground">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span className="text-xs font-body">
                                {isBangla ? "✨ ছবি আঁকা হচ্ছে..." : "✨ Drawing illustration..."}
                              </span>
                            </div>
                          )}
                          {msg.imageUrl && !msg.imagePending && (
                            <a href={msg.imageUrl} target="_blank" rel="noopener noreferrer" className="block mt-2">
                              <img
                                src={msg.imageUrl}
                                alt={isBangla ? "AI আঁকা ছবি" : "AI illustration"}
                                className="rounded-xl border border-border w-full max-w-md object-contain bg-white hover:opacity-95 transition-opacity"
                                loading="lazy"
                              />
                            </a>
                          )}
                          {/* Source badge */}
                          {displaySource && (
                            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[11px] font-body">
                              <span>📖</span>
                              <span className="font-medium">{displaySource}</span>
                            </div>
                          )}
                          {/* Bistarito Bolun (Tell me more) */}
                          {!msg.detailed && !msg.detailedLoading && textContent && !textContent.startsWith("❌") && (
                            <button
                              onClick={() => requestDetailed(i)}
                              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-kid-purple/15 to-kid-pink/15 hover:from-kid-purple/25 hover:to-kid-pink/25 border border-kid-purple/30 text-kid-purple text-xs font-medium font-body transition-all"
                            >
                              <Sparkles className="w-3 h-3" />
                              {isBangla ? "বিস্তারিত বলুন" : "Tell me more"}
                            </button>
                          )}
                          {msg.detailedLoading && !msg.detailed && (
                            <div className="mt-2 flex items-center gap-2 text-muted-foreground text-xs font-body">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {isBangla ? "বিস্তারিত লেখা হচ্ছে..." : "Writing details..."}
                            </div>
                          )}
                          {msg.detailed && (
                            <div className="mt-3 pt-3 border-t border-dashed border-border">
                              <div className="flex items-center gap-1.5 mb-2 text-[11px] font-medium text-kid-purple font-body uppercase tracking-wide">
                                <Sparkles className="w-3 h-3" />
                                {isBangla ? "বিস্তারিত" : "Details"}
                              </div>
                              <div className="prose prose-sm max-w-none text-foreground/90 font-body [&_p]:mb-2 [&_ul]:mb-2 [&_ol]:mb-2 [&_li]:mb-1">
                                <ReactMarkdown>{msg.detailed}</ReactMarkdown>
                              </div>
                              {msg.detailedLoading && (
                                <div className="flex items-center gap-1 text-muted-foreground text-xs font-body mt-1">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                </div>
                              )}
                            </div>
                          )}
                          {msg.detailedError && (
                            <div className="mt-2 text-xs text-destructive font-body">
                              ❌ {msg.detailedError}
                              <button
                                onClick={() => requestDetailed(i)}
                                className="ml-2 underline hover:no-underline"
                              >
                                {isBangla ? "আবার চেষ্টা করো" : "Retry"}
                              </button>
                            </div>
                          )}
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
                          <p className="font-body">{textContent}</p>
                        </div>
                      )}
                    </div>
                    {/* Action buttons */}
                    <div className={`flex gap-1 mt-1 transition-opacity ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                      <CopyButton text={textContent} />
                      {msg.role === "assistant" && (
                        <SpeakButton text={textContent} isBangla={isBangla} />
                      )}
                      {msg.role === "user" && (
                        <button
                          onClick={() => { setInput(textContent); }}
                          className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {msg.role === "assistant" && !msg.imagePending && (
                        <button
                          onClick={() => {
                            const p = msg.imagePrompt || textContent.slice(0, 200);
                            requestImage(i, p);
                          }}
                          className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
                          title={isBangla ? (msg.imageUrl ? "আরেকটা ছবি আঁকো" : "ছবি এঁকে দাও") : (msg.imageUrl ? "Draw another" : "Draw image")}
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-body">
                            {isBangla ? (msg.imageUrl ? "আরেকটা" : "ছবি আঁকো") : (msg.imageUrl ? "Another" : "Draw")}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  {msg.role === "user" && (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-kid-purple to-kid-pink flex items-center justify-center shrink-0 mt-1">
                      <User className="w-5 h-5 text-primary-foreground" />
                    </div>
                  )}
                </motion.div>
                );
              })}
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
                onPaste={handlePaste}
                placeholder={isBangla ? "তোমার প্রশ্ন লেখো... ✏️" : "Type your question... ✏️"}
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
            {isBangla ? "AI দ্বারা চালিত • ক্লাস ৩" : "Powered by AI • Class 3"}
          </p>
        </div>
      </div>
    </div>
  );
};

export default Chat;
