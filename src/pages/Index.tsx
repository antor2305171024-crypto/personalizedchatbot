import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { BookOpen, Sparkles, Send, Loader2, Bot, X, GraduationCap, Paperclip, FileText, Copy, Check, Pencil, Image as ImageIcon, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReactMarkdown from "react-markdown";
import kidsSchool from "@/assets/kids-school.png";
import landingBg from "@/assets/landing-bg.png";
import { SpeakButton } from "@/components/SpeakButton";
import { supabase } from "@/integrations/supabase/client";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

type MessageContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
type Msg = {
  role: "user" | "assistant";
  content: MessageContent;
  imageUrl?: string;
  imagePending?: boolean;
  imagePrompt?: string;
  source?: string;
  detailed?: string;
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

function cleanRenderedText(text: string): string {
  return text
    .replace(/\[SOURCE:[^\]]*\]/gi, "")
    .replace(/\[GENERATE_IMAGE:[^\]]*\]/gi, "")
    .replace(/^\s*(সংক্ষিপ্ত\s*(উত্তর)?\s*মোড|short\s*(answer)?\s*mode|বিস্তারিত\s*মোড|detailed\s*mode)\s*:?\s*\n+/i, "")
    .trim();
}

function getTextContent(content: MessageContent): string {
  if (typeof content === "string") return content;
  return content.filter((p) => p.type === "text").map((p) => (p as any).text).join(" ");
}

function getImageUrl(content: MessageContent): string | null {
  if (typeof content === "string") return null;
  const img = content.find((p) => p.type === "image_url") as any;
  return img?.image_url?.url || null;
}

async function streamChat({
  messages,
  subject,
  mode,
  onDelta,
  onDone,
  onError,
}: {
  messages: Msg[];
  subject: string;
  mode?: "detailed";
  onDelta: (t: string) => void;
  onDone: () => void;
  onError: (e: string) => void;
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
  if (!resp.body) {
    onError("No response");
    return;
  }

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
      if (json === "[DONE]") {
        onDone();
        return;
      }
      try {
        const c = JSON.parse(json).choices?.[0]?.delta?.content;
        if (c) onDelta(c);
      } catch {}
    }
  }

  onDone();
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button onClick={handleCopy} className="p-1 rounded-md hover:bg-white/20 text-white/60 hover:text-white transition-colors" title="Copy">
      {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
    </button>
  );
};

// Animated floating bubble
const FloatingBubble = ({ emoji, className, delay = 0, duration = 4 }: { emoji: string; className: string; delay?: number; duration?: number }) => (
  <motion.div
    className={`absolute text-3xl md:text-4xl select-none pointer-events-none ${className}`}
    initial={{ opacity: 0, scale: 0 }}
    animate={{ opacity: 0.7, scale: 1, y: [0, -15, 0] }}
    transition={{
      opacity: { delay, duration: 0.6 },
      scale: { delay, type: "spring", stiffness: 200 },
      y: { delay: delay + 0.5, duration, repeat: Infinity, ease: "easeInOut" },
    }}
  >
    {emoji}
  </motion.div>
);

// Bouncing dots for typing indicator
const TypingDots = () => (
  <div className="flex gap-1.5 items-center px-4 py-3">
    {[0, 1, 2].map((i) => (
      <motion.div
        key={i}
        className="w-2.5 h-2.5 rounded-full bg-primary"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
      />
    ))}
  </div>
);

const Index = () => {
  const navigate = useNavigate();
  const [chatExpanded, setChatExpanded] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [attachedImage, setAttachedImage] = useState<{ name: string; base64: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Global paste listener - auto-expand chat and attach image from anywhere on the page
  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (!file) return;
          try {
            const base64 = await fileToBase64(file);
            setAttachedImage({ name: file.name || "screenshot.png", base64 });
            if (!chatExpanded) {
              setChatExpanded(true);
              setTimeout(() => inputRef.current?.focus(), 200);
            }
          } catch (err) {
            console.error("Paste error:", err);
          }
          return;
        }
      }
    };
    document.addEventListener("paste", handleGlobalPaste);
    return () => document.removeEventListener("paste", handleGlobalPaste);
  }, [chatExpanded]);

  useEffect(() => {
    if (!chatExpanded) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (chatBoxRef.current && !chatBoxRef.current.contains(e.target as Node)) {
        setChatExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [chatExpanded]);

  const handleVersionSelect = (version: "bangla" | "english") => {
    navigate(`/home?version=${version}`);
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) return;
        try {
          const base64 = await fileToBase64(file);
          setAttachedImage({ name: file.name || "screenshot.png", base64 });
        } catch (err) {
          console.error("Paste error:", err);
        }
        return;
      }
    }
  };

  const requestImage = async (msgIndex: number, prompt: string) => {
    setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, imagePending: true, imagePrompt: prompt } : m)));
    try {
      const { data, error } = await supabase.functions.invoke("generate-image", {
        body: { prompt, subject: "all" },
      });
      if (error) throw error;
      const url = (data as { imageUrl?: string; error?: string })?.imageUrl;
      if (!url) throw new Error((data as { error?: string })?.error || "No image URL");
      setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, imageUrl: url, imagePending: false } : m)));
    } catch (e) {
      console.error("Image generation failed:", e);
      setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, imagePending: false } : m)));
    }
  };

  const requestDetailed = async (msgIndex: number) => {
    let priorMessages: Msg[] = [];
    setMessages((prev) => {
      priorMessages = prev.slice(0, msgIndex + 1).map((m) => ({ role: m.role, content: m.content }));
      return prev.map((m, i) =>
        i === msgIndex ? { ...m, detailedLoading: true, detailedError: undefined, detailed: "" } : m
      );
    });

    let detailedSoFar = "";
    try {
      await streamChat({
        messages: [
          ...priorMessages,
          { role: "user", content: "এই উত্তরটা আরও বিস্তারিত করে বুঝিয়ে বলো — উদাহরণ, ধাপে ধাপে ব্যাখ্যা সহ।" },
        ],
        subject: "all",
        mode: "detailed",
        onDelta: (chunk) => {
          detailedSoFar += chunk;
          setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, detailed: detailedSoFar } : m)));
        },
        onDone: () => {
          const { cleanText: noImg } = extractImageMarker(detailedSoFar);
          const { cleanText } = extractSourceMarker(noImg);
          setMessages((prev) =>
            prev.map((m, i) =>
              i === msgIndex ? { ...m, detailed: cleanRenderedText(cleanText), detailedLoading: false } : m
            )
          );
        },
        onError: (e) => {
          setMessages((prev) =>
            prev.map((m, i) => (i === msgIndex ? { ...m, detailedLoading: false, detailedError: e } : m))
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
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text && !attachedImage) return;
    if (isLoading) return;
    setInput("");

    let userContent: MessageContent;
    if (attachedImage) {
      const parts: MessageContent = [];
      if (text) parts.push({ type: "text", text });
      else parts.push({ type: "text", text: "এই ছবিটি দেখো এবং সাহায্য করো" });
      parts.push({ type: "image_url", image_url: { url: attachedImage.base64 } });
      userContent = parts;
    } else {
      userContent = text;
    }

    const userMsg: Msg = { role: "user", content: userContent };
    setMessages((prev) => [...prev, userMsg]);
    setAttachedImage(null);
    setIsLoading(true);

    let assistantSoFar = "";
    const upsert = (chunk: string) => {
      assistantSoFar += chunk;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant")
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
        return [...prev, { role: "assistant", content: assistantSoFar }];
      });
    };

    try {
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: [...messages, userMsg], subject: "all" }),
      });

      if (!resp.ok || !resp.body) {
        upsert("😔 কিছু সমস্যা হয়েছে, আবার চেষ্টা করো!");
        setIsLoading(false);
        return;
      }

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
          if (json === "[DONE]") break;
          try {
            const c = JSON.parse(json).choices?.[0]?.delta?.content;
            if (c) upsert(c);
          } catch {}
        }
      }

      // Stream done — extract image marker and trigger generation
      if (assistantSoFar) {
        const { cleanText, prompt: imgPrompt } = extractImageMarker(assistantSoFar);
        if (imgPrompt) {
          setMessages((prev) => {
            const out = [...prev];
            const lastIdx = out.length - 1;
            if (out[lastIdx]?.role === "assistant") {
              out[lastIdx] = { ...out[lastIdx], content: cleanText, imagePrompt: imgPrompt };
            }
            return out;
          });
          // Fire image generation
          setMessages((prev) => {
            const lastIdx = prev.length - 1;
            if (prev[lastIdx]?.role === "assistant") {
              requestImage(lastIdx, imgPrompt);
            }
            return prev;
          });
        }
      }
    } catch {
      upsert("❌ সমস্যা হয়েছে!");
    }
    setIsLoading(false);
  };

  const quickQuestions = [
    "২ + ৩ কত? 🤔",
    "ABC শেখাও! 🔤",
    "বাংলা বর্ণমালা বলো 📖",
    "আমাকে একটি গল্প বলো 📚",
  ];

  return (
    <div className="h-screen relative overflow-hidden flex flex-col">
      {/* Blurred background image */}
      <div
        className="absolute inset-0 -z-10 bg-contain bg-center bg-no-repeat scale-90 bg-white"
        style={{ backgroundImage: `url(${landingBg})`, filter: "blur(4px) saturate(1.05)" }}
      />
      {/* Soft overlay for readability */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-white/30 via-white/20 to-white/30" />
      {/* Decorative circles */}
      <div className="absolute top-[-100px] left-[-100px] w-[300px] h-[300px] rounded-full opacity-30" style={{ background: "radial-gradient(circle, #c4b5fd, transparent)" }} />
      <div className="absolute bottom-[-80px] right-[-80px] w-[250px] h-[250px] rounded-full opacity-25" style={{ background: "radial-gradient(circle, #a7f3d0, transparent)" }} />
      <div className="absolute top-[30%] right-[-50px] w-[200px] h-[200px] rounded-full opacity-20" style={{ background: "radial-gradient(circle, #fecaca, transparent)" }} />

      {/* Floating emojis */}
      <FloatingBubble emoji="📚" className="top-[10%] left-[8%]" delay={0} duration={3.5} />
      <FloatingBubble emoji="✏️" className="top-[20%] right-[10%]" delay={0.3} duration={4} />
      <FloatingBubble emoji="🎒" className="bottom-[25%] left-[5%]" delay={0.6} duration={3.8} />
      <FloatingBubble emoji="🎓" className="top-[50%] left-[3%] hidden md:block" delay={1.2} duration={3.6} />

      {/* Rainbow top bar */}
      <div className="absolute top-0 left-0 right-0 h-1.5" style={{ background: "linear-gradient(to right, #ff6b6b, #ffd93d, #6bcb77, #4d96ff, #9b59b6)" }} />

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center px-4 py-6 relative z-10 overflow-y-auto">
        {/* Hero section - compact */}
        <motion.div
          initial={{ scale: 0, y: 50 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="mb-3"
        >
          <motion.img
            src={kidsSchool}
            alt="স্কুলে যাচ্ছে বাচ্চারা"
            className="w-28 h-28 md:w-40 md:h-40 object-contain drop-shadow-2xl"
            width={512}
            height={512}
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-center mb-4"
        >
          <h1 className="text-3xl md:text-5xl font-extrabold text-foreground mb-1" style={{ textShadow: "1px 2px 6px rgba(100,80,160,0.15)" }}>
            পড়াশোনার বন্ধু
            <motion.span
              className="inline-block ml-2 origin-bottom-right"
              animate={{ rotate: [0, 14, -8, 14, -4, 10, 0] }}
              transition={{ duration: 2.5, repeat: Infinity, repeatDelay: 1 }}
            >
              👋
            </motion.span>
          </h1>
          <motion.p
            className="text-base md:text-xl text-muted-foreground font-semibold"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            ক্লাস ৩ • AI শিক্ষক • তোমার সেরা বন্ধু! ✨
          </motion.p>
        </motion.div>

        {/* Version Selection */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="text-lg md:text-xl font-bold text-foreground mb-4"
        >
          তোমার ভার্সন বেছে নাও! 🎯
        </motion.p>

        {/* Version Cards */}
        <div className="flex flex-col sm:flex-row gap-4 w-full max-w-lg mb-6">
          {/* Bangla */}
          <motion.button
            initial={{ opacity: 0, x: -60, rotate: -5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ delay: 0.8, type: "spring", stiffness: 150 }}
            whileHover={{ scale: 1.05, y: -5 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleVersionSelect("bangla")}
            className="flex-1 group relative rounded-2xl p-5 md:p-6 shadow-2xl cursor-pointer border-3 border-white/20 hover:border-white/40 transition-all overflow-hidden"
            style={{ background: "linear-gradient(135deg, #11998e, #38ef7d)" }}
          >
            <motion.div
              className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-transparent"
              animate={{ x: ["-100%", "200%"] }}
              transition={{ duration: 3, repeat: Infinity, repeatDelay: 2 }}
            />
            <Sparkles className="absolute top-3 right-3 w-5 h-5 text-white opacity-60 group-hover:opacity-100 transition-opacity" />
            <motion.div
              className="text-4xl md:text-5xl mb-2"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              🇧🇩
            </motion.div>
            <h2 className="text-xl md:text-2xl font-extrabold text-white mb-1 drop-shadow">বাংলা ভার্সন</h2>
            <p className="text-sm text-white/90">বাংলা মাধ্যমের বই 📖</p>
          </motion.button>

          {/* English */}
          <motion.button
            initial={{ opacity: 0, x: 60, rotate: 5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ delay: 0.9, type: "spring", stiffness: 150 }}
            whileHover={{ scale: 1.05, y: -5 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleVersionSelect("english")}
            className="flex-1 group relative rounded-2xl p-5 md:p-6 shadow-2xl cursor-pointer border-3 border-white/20 hover:border-white/40 transition-all overflow-hidden"
            style={{ background: "linear-gradient(135deg, #4facfe, #00f2fe)" }}
          >
            <motion.div
              className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-transparent"
              animate={{ x: ["-100%", "200%"] }}
              transition={{ duration: 3, delay: 1, repeat: Infinity, repeatDelay: 2 }}
            />
            <Sparkles className="absolute top-3 right-3 w-5 h-5 text-white opacity-60 group-hover:opacity-100 transition-opacity" />
            <motion.div
              className="text-4xl md:text-5xl mb-2"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2, delay: 0.3, repeat: Infinity }}
            >
              🌍
            </motion.div>
            <h2 className="text-xl md:text-2xl font-extrabold text-white mb-1 drop-shadow">English Version</h2>
            <p className="text-sm text-white/90">English Medium Books 📚</p>
          </motion.button>
        </div>

        {/* Inline Chat Box */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.0, type: "spring", damping: 20 }}
          className={`w-full mb-4 ${chatExpanded ? "max-w-lg" : "max-w-sm"}`}
        >
          <AnimatePresence mode="wait">
            {!chatExpanded ? (
              <motion.div
                key="collapsed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-full shadow-2xl border-2 border-purple-200 p-1.5 cursor-pointer"
                onClick={() => {
                  setChatExpanded(true);
                  setTimeout(() => inputRef.current?.focus(), 200);
                }}
              >
                <div className="flex items-center gap-2 px-4 py-2">
                  <Bot className="w-5 h-5 text-purple-500 shrink-0" />
                  <span className="text-gray-400 text-sm flex-1">আমাকে যে কোন কিছু জিজ্ঞাসা করতে পারো .. ✍️</span>
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white"
                    style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}
                  >
                    <Send className="w-4 h-4" />
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                ref={chatBoxRef}
                key="expanded"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ type: "spring", damping: 20 }}
                className="bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border-2 border-purple-200"
                style={{ height: "min(50vh, 380px)" }}
              >
                {/* Chat Header */}
                <div className="p-3 flex items-center gap-3 shrink-0" style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}>
                  <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-bold text-sm">পড়াশোনার বন্ধু 🤖</h3>
                    <p className="text-white/80 text-xs">আমাকে যেকোনো কিছু জিজ্ঞেস করো!</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setChatExpanded(false)}
                    className="rounded-full text-white hover:bg-white/20 shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </Button>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0 bg-gray-50">
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex gap-2"
                  >
                    <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}>
                      <Bot className="w-3.5 h-3.5 text-white" />
                    </div>
                    <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 max-w-[80%] shadow-sm">
                      <p className="text-gray-800 text-sm leading-relaxed">
                        হ্যালো! 👋😊 আমাকে যেকোনো প্রশ্ন করো — গণিত, ইংরেজি, বাংলা! 🎓✨
                      </p>
                    </div>
                  </motion.div>

                  {messages.length === 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 }}
                      className="flex flex-wrap gap-2"
                    >
                      {quickQuestions.map((q, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            setInput(q);
                            setTimeout(() => sendMessage(), 100);
                          }}
                          className="text-xs bg-purple-50 text-purple-700 border border-purple-200 rounded-full px-3 py-1.5 hover:bg-purple-100 transition-colors"
                        >
                          {q}
                        </button>
                      ))}
                    </motion.div>
                  )}

                  {messages.map((m, i) => {
                    const rawText = getTextContent(m.content);
                    const { cleanText: textWithoutImage } = extractImageMarker(rawText);
                    const textContent = cleanRenderedText(textWithoutImage);
                    const inlineSource = !m.source && m.role === "assistant"
                      ? rawText.match(/\[SOURCE:\s*([^\]]+)\]/i)?.[1]?.trim()
                      : null;
                    const displaySource = m.source || inlineSource || undefined;

                    return (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex gap-2 ${m.role === "user" ? "justify-end" : ""}`}
                      >
                        {m.role === "assistant" && (
                          <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}>
                            <Bot className="w-3.5 h-3.5 text-white" />
                          </div>
                        )}
                        <div className="group">
                          <div
                            className={`rounded-2xl px-3 py-2 max-w-[80%] text-sm leading-relaxed shadow-sm ${
                              m.role === "user"
                                ? "rounded-tr-sm text-white"
                                : "rounded-tl-sm bg-white text-gray-800"
                            }`}
                            style={m.role === "user" ? { background: "linear-gradient(135deg, #667eea, #764ba2)" } : undefined}
                          >
                            {m.role === "assistant" ? (
                              <>
                                <ReactMarkdown
                                  components={{
                                    p: ({ children }) => <p className="mb-1 last:mb-0">{children}</p>,
                                    strong: ({ children }) => <strong className="font-bold text-purple-700">{children}</strong>,
                                    ul: ({ children }) => <ul className="list-disc pl-4 mb-1">{children}</ul>,
                                    ol: ({ children }) => <ol className="list-decimal pl-4 mb-1">{children}</ol>,
                                    li: ({ children }) => <li className="mb-0.5">{children}</li>,
                                  }}
                                >
                                  {textContent}
                                </ReactMarkdown>
                                {m.imagePending && (
                                  <div className="mt-2 flex items-center gap-2 text-xs text-purple-600">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>ছবি আঁকছি... 🎨</span>
                                  </div>
                                )}
                                {m.imageUrl && !m.imagePending && (
                                  <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="block mt-2">
                                    <img
                                      src={m.imageUrl}
                                      alt="AI illustration"
                                      className="max-w-full rounded-lg border border-purple-200 shadow-sm hover:shadow-md transition-shadow"
                                    />
                                  </a>
                                )}
                                {displaySource && (
                                  <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-kid-cyan/10 border border-kid-cyan/30 px-2.5 py-1 text-[11px] text-kid-cyan">
                                    <span>📖</span>
                                    <span className="font-medium">{displaySource}</span>
                                  </div>
                                )}
                                {!m.detailed && !m.detailedLoading && textContent && !textContent.startsWith("❌") && (
                                  <button
                                    onClick={() => requestDetailed(i)}
                                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-kid-cyan/30 bg-kid-cyan/10 px-3 py-1.5 text-xs font-medium text-kid-cyan hover:bg-kid-cyan/20 transition-colors"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>বিস্তারিত বলুন</span>
                                  </button>
                                )}
                                {m.detailedLoading && !m.detailed && (
                                  <div className="mt-2 flex items-center gap-2 text-xs text-purple-600">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>বিস্তারিত লেখা হচ্ছে...</span>
                                  </div>
                                )}
                                {m.detailed && (
                                  <div className="mt-3 border-t border-purple-100 pt-3">
                                    <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-purple-700">
                                      <Sparkles className="w-3 h-3" />
                                      <span>বিস্তারিত</span>
                                    </div>
                                    <ReactMarkdown
                                      components={{
                                        p: ({ children }) => <p className="mb-1 last:mb-0">{children}</p>,
                                        strong: ({ children }) => <strong className="font-bold text-purple-700">{children}</strong>,
                                        ul: ({ children }) => <ul className="list-disc pl-4 mb-1">{children}</ul>,
                                        ol: ({ children }) => <ol className="list-decimal pl-4 mb-1">{children}</ol>,
                                        li: ({ children }) => <li className="mb-0.5">{children}</li>,
                                      }}
                                    >
                                      {m.detailed}
                                    </ReactMarkdown>
                                    {m.detailedLoading && (
                                      <div className="mt-1 flex items-center gap-1 text-xs text-purple-600">
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      </div>
                                    )}
                                  </div>
                                )}
                                {m.detailedError && (
                                  <div className="mt-2 text-xs text-red-500">
                                    ❌ {m.detailedError}
                                    <button
                                      onClick={() => requestDetailed(i)}
                                      className="ml-2 underline hover:no-underline"
                                    >
                                      আবার চেষ্টা করো
                                    </button>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                {getImageUrl(m.content) && (
                                  <img src={getImageUrl(m.content)!} alt="attached" className="max-w-[200px] rounded-lg mb-1" />
                                )}
                                {rawText}
                              </>
                            )}
                          </div>
                          <div className={`flex gap-1 mt-0.5 transition-opacity ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                            {m.role === "assistant" ? (
                              <>
                                <CopyButton text={textContent} />
                                <SpeakButton text={textContent} isBangla={true} />
                                {!m.imagePending && (
                                  <button
                                    onClick={() => {
                                      const p = m.imagePrompt || extractImageMarker(rawText).prompt || textContent.slice(0, 200);
                                      requestImage(i, p);
                                    }}
                                    className="p-1.5 rounded-full bg-kid-cyan/10 hover:bg-kid-cyan/20 border border-kid-cyan/30 text-kid-cyan transition-colors flex items-center gap-1"
                                    title={m.imageUrl ? "আরেকটা ছবি আঁকো" : "ছবি এঁকে দাও"}
                                  >
                                    <ImagePlus className="w-3 h-3" />
                                    <span className="text-[10px] font-semibold">{m.imageUrl ? "আরেকটা" : "ছবি আঁকো"}</span>
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <CopyButton text={rawText} />
                                <button
                                  onClick={() => setInput(rawText)}
                                  className="p-1 rounded-md hover:bg-white/20 text-white/60 hover:text-white transition-colors"
                                  title="Edit"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}

                  {isLoading && messages[messages.length - 1]?.role === "user" && <TypingDots />}
                  <div ref={scrollRef} />
                </div>

                {/* Chat Input */}
                <div className="p-3 border-t border-gray-200 bg-white shrink-0">
                  {attachedImage && (
                    <div className="flex items-center gap-2 mb-2 px-2 py-1.5 bg-purple-50 rounded-lg text-xs text-purple-700">
                      <img src={attachedImage.base64} alt="preview" className="w-10 h-10 rounded object-cover" />
                      <span className="truncate flex-1">📷 {attachedImage.name}</span>
                      <button onClick={() => setAttachedImage(null)} className="hover:text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {selectedFile && !attachedImage && (
                    <div className="flex items-center gap-2 mb-2 px-2 py-1.5 bg-purple-50 rounded-lg text-xs text-purple-700">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate flex-1">{selectedFile.name}</span>
                      <button onClick={() => setSelectedFile(null)} className="hover:text-red-500">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendMessage();
                    }}
                    className="flex gap-2 items-center"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.type.startsWith("image/")) {
                          const base64 = await fileToBase64(file);
                          setAttachedImage({ name: file.name, base64 });
                        } else {
                          setSelectedFile(file);
                        }
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center hover:bg-gray-100 text-gray-500 hover:text-purple-600 transition-colors"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <input
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onPaste={handlePaste}
                      placeholder="আমাকে যে কোন কিছু জিজ্ঞাসা করতে পারো .. ✍️"
                      className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-gray-50 text-gray-800 placeholder:text-gray-400"
                      disabled={isLoading}
                    />
                    <Button
                      type="submit"
                      size="icon"
                      disabled={isLoading || (!input.trim() && !attachedImage)}
                      className="rounded-full w-9 h-9 shrink-0 text-white"
                      style={{ background: "linear-gradient(135deg, #667eea, #764ba2)" }}
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </Button>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Footer - fixed at bottom of screen */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
        className="fixed bottom-0 left-0 right-0 text-sm text-gray-600 text-center py-3 z-50 bg-white/60 backdrop-blur-sm"
      >
        ✨ Powered by AI • Made with Team InferX ❤️ For Elementary Students
      </motion.p>
    </div>
  );
};

export default Index;
