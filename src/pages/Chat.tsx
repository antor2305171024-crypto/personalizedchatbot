import { useState, useRef, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Send, Loader2, Bot, User, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import ReactMarkdown from "react-markdown";

type Msg = { role: "user" | "assistant"; content: string };

const subjectInfo: Record<string, { emoji: string; nameBn: string; nameEn: string; color: string }> = {
  math: { emoji: "🔢", nameBn: "গণিত", nameEn: "Mathematics", color: "from-kid-orange to-kid-yellow" },
  english: { emoji: "🔤", nameBn: "ইংরেজি", nameEn: "English", color: "from-kid-blue to-kid-cyan" },
  bangla: { emoji: "📖", nameBn: "বাংলা", nameEn: "Bangla", color: "from-kid-green to-kid-cyan" },
};

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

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
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput("");
    const userMsg: Msg = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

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
        onDone: () => setIsLoading(false),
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
    ? `হ্যালো! 👋 আমি তোমার ${info.nameBn} শিক্ষক। যেকোনো প্রশ্ন করো, আমি সাহায্য করবো! 😊`
    : `Hello! 👋 I'm your ${info.nameEn} teacher. Ask me anything and I'll help! 😊`;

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
              {isBangla ? "ক্লাস ৩ • AI সহায়ক" : "Class 3 • AI Assistant"}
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
          {/* Welcome */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
            <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${info.color} flex items-center justify-center shrink-0 mt-1`}>
              <Bot className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] shadow-sm">
              <p className="text-foreground font-body text-sm leading-relaxed">{greeting}</p>
            </div>
          </motion.div>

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
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="font-body">{msg.content}</p>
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

      {/* Input */}
      <div className="shrink-0 border-t border-border bg-card px-4 py-3">
        <div className="max-w-3xl mx-auto flex gap-2 items-end">
          <div className="relative flex-1">
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isBangla ? "তোমার প্রশ্ন লেখো... ✏️" : "Type your question... ✏️"}
              className="min-h-[44px] max-h-[120px] resize-none rounded-xl pr-4 font-body text-sm bg-background border-border focus-visible:ring-primary"
              rows={1}
            />
          </div>
          <Button
            onClick={send}
            disabled={!input.trim() || isLoading}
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
  );
};

export default Chat;
