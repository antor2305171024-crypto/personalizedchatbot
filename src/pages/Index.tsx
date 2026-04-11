import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { BookOpen, Star, Sparkles, Send, Loader2, Bot, X, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReactMarkdown from "react-markdown";
import kidsGoingToSchool from "@/assets/kids-going-to-school.png";
import kidReading from "@/assets/kid-reading.png";
import kidWriting from "@/assets/kid-writing.png";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

type Msg = { role: "user" | "assistant"; content: string };

// Floating cartoon character image
const FloatingCartoon = ({ src, alt, className, delay = 0, duration = 4, size = "w-20 h-20" }: { src: string; alt: string; className: string; delay?: number; duration?: number; size?: string }) => (
  <motion.img
    src={src}
    alt={alt}
    className={`absolute select-none pointer-events-none drop-shadow-lg ${size} object-contain ${className}`}
    initial={{ opacity: 0, scale: 0 }}
    animate={{ opacity: 1, scale: 1, y: [0, -12, 0] }}
    transition={{
      opacity: { delay, duration: 0.5 },
      scale: { delay, type: "spring", stiffness: 300 },
      y: { delay: delay + 0.5, duration, repeat: Infinity, ease: "easeInOut" },
    }}
  />
);

// Sparkle particle
const SparkleParticle = ({ delay, x, y }: { delay: number; x: string; y: string }) => (
  <motion.div
    className="absolute w-2 h-2 rounded-full bg-kid-yellow"
    style={{ left: x, top: y }}
    animate={{ opacity: [0, 1, 0], scale: [0, 1.5, 0] }}
    transition={{ duration: 2, delay, repeat: Infinity, ease: "easeInOut" }}
  />
);

// Bouncing dots for typing indicator
const TypingDots = () => (
  <div className="flex gap-1.5 items-center px-4 py-3">
    {[0, 1, 2].map((i) => (
      <motion.div
        key={i}
        className="w-2.5 h-2.5 rounded-full bg-kid-purple"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
      />
    ))}
  </div>
);

const Index = () => {
  const navigate = useNavigate();
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (chatOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [chatOpen]);

  const handleVersionSelect = (version: "bangla" | "english") => {
    navigate(`/home?version=${version}`);
  };

  const sendMessage = async () => {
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
        body: JSON.stringify({ messages: [...messages, userMsg], subject: "math" }),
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
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Sparkle particles */}
      {[...Array(8)].map((_, i) => (
        <SparkleParticle
          key={i}
          delay={i * 0.5}
          x={`${10 + (i * 7) % 80}%`}
          y={`${5 + (i * 11) % 85}%`}
        />
      ))}

      {/* Floating cartoon characters instead of emojis */}
      <FloatingCartoon src={kidReading} alt="পড়ছে" className="top-[8%] left-[3%] hidden md:block" delay={0} duration={3.5} size="w-24 h-24" />
      <FloatingCartoon src={kidWriting} alt="লিখছে" className="top-[15%] right-[5%] hidden md:block" delay={0.3} duration={4} size="w-20 h-20" />
      <FloatingCartoon src={kidReading} alt="পড়ছে" className="bottom-[15%] left-[5%] hidden md:block" delay={0.6} duration={3.8} size="w-16 h-16" />
      <FloatingCartoon src={kidWriting} alt="লিখছে" className="bottom-[20%] right-[8%] hidden md:block" delay={0.9} duration={4.2} size="w-18 h-18" />

      {/* Rainbow top bar */}
      <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />

      <div className="flex flex-col items-center justify-center min-h-screen px-4 py-8 relative z-10">
        {/* Hero cartoon illustration */}
        <motion.div
          initial={{ scale: 0, y: 50 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="mb-4"
        >
          <motion.img
            src={kidsGoingToSchool}
            alt="স্কুলে যাচ্ছে বাচ্চারা"
            className="w-48 h-48 md:w-64 md:h-64 object-contain drop-shadow-2xl"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-center mb-6"
        >
          <h1 className="text-4xl md:text-6xl font-extrabold text-foreground mb-2 font-display">
            পড়াশোনার বন্ধু
            <motion.span
              className="inline-block ml-3 origin-bottom-right"
              animate={{ rotate: [0, 14, -8, 14, -4, 10, 0] }}
              transition={{ duration: 2.5, repeat: Infinity, repeatDelay: 1 }}
            >
              👋
            </motion.span>
          </h1>
          <motion.p
            className="text-xl md:text-2xl text-muted-foreground font-body"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
          >
            ক্লাস ৩ • AI শিক্ষক • তোমার সেরা বন্ধু! ✨
          </motion.p>
          <motion.div
            className="flex items-center justify-center gap-1 mt-3"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.8, type: "spring" }}
          >
            {[...Array(5)].map((_, i) => (
              <motion.div
                key={i}
                animate={{ scale: [1, 1.3, 1] }}
                transition={{ duration: 1, delay: i * 0.15, repeat: Infinity, repeatDelay: 3 }}
              >
                <Star className="w-6 h-6 fill-kid-yellow text-kid-yellow drop-shadow" />
              </motion.div>
            ))}
          </motion.div>
        </motion.div>

        {/* Version Selection */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="text-xl md:text-2xl font-bold text-foreground mb-6 font-display"
        >
          তোমার ভার্সন বেছে নাও! 🎯
        </motion.p>

        <div className="flex flex-col sm:flex-row gap-6 w-full max-w-lg mb-8">
          {/* Bangla Version */}
          <motion.button
            initial={{ opacity: 0, x: -60, rotate: -5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ delay: 0.6, type: "spring", stiffness: 150 }}
            whileHover={{ scale: 1.08, y: -8, rotate: 2 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => handleVersionSelect("bangla")}
            className="flex-1 group relative rounded-3xl p-6 md:p-8 bg-gradient-to-br from-kid-green to-kid-cyan text-primary-foreground shadow-xl hover:shadow-2xl transition-shadow cursor-pointer border-4 border-transparent hover:border-primary-foreground/20 overflow-hidden"
          >
            <motion.div
              className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent"
              animate={{ x: ["-100%", "200%"] }}
              transition={{ duration: 3, repeat: Infinity, repeatDelay: 2 }}
            />
            <Sparkles className="absolute top-3 right-3 w-6 h-6 opacity-60 group-hover:opacity-100 transition-opacity" />
            <motion.div
              className="text-5xl md:text-7xl mb-3"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              🇧🇩
            </motion.div>
            <h2 className="text-2xl md:text-3xl font-extrabold mb-1 font-display">বাংলা ভার্সন</h2>
            <p className="text-sm md:text-base opacity-90 font-body">বাংলা মাধ্যমের বই 📖</p>
          </motion.button>

          {/* English Version */}
          <motion.button
            initial={{ opacity: 0, x: 60, rotate: 5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ delay: 0.7, type: "spring", stiffness: 150 }}
            whileHover={{ scale: 1.08, y: -8, rotate: -2 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => handleVersionSelect("english")}
            className="flex-1 group relative rounded-3xl p-6 md:p-8 bg-gradient-to-br from-kid-blue to-kid-purple text-primary-foreground shadow-xl hover:shadow-2xl transition-shadow cursor-pointer border-4 border-transparent hover:border-primary-foreground/20 overflow-hidden"
          >
            <motion.div
              className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent"
              animate={{ x: ["-100%", "200%"] }}
              transition={{ duration: 3, delay: 1, repeat: Infinity, repeatDelay: 2 }}
            />
            <Sparkles className="absolute top-3 right-3 w-6 h-6 opacity-60 group-hover:opacity-100 transition-opacity" />
            <motion.div
              className="text-5xl md:text-7xl mb-3"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2, delay: 0.3, repeat: Infinity }}
            >
              🌍
            </motion.div>
            <h2 className="text-2xl md:text-3xl font-extrabold mb-1 font-display">English Version</h2>
            <p className="text-sm md:text-base opacity-90 font-body">English Medium Books 📚</p>
          </motion.button>
        </div>

        {/* Footer */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="text-sm text-muted-foreground font-body"
        >
          ✨ Powered by AI • Made with ❤️ for Students
        </motion.p>
      </div>

      {/* Floating Chat Button */}
      <AnimatePresence>
        {!chatOpen && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setChatOpen(true)}
            className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full bg-gradient-to-br from-kid-purple to-kid-blue shadow-2xl flex items-center justify-center text-primary-foreground"
          >
            <motion.div
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              <MessageCircle className="w-7 h-7" />
            </motion.div>
            <motion.div
              className="absolute -top-1 -right-1 w-5 h-5 bg-kid-red rounded-full flex items-center justify-center"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <span className="text-[10px] text-primary-foreground font-bold">!</span>
            </motion.div>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.8 }}
            transition={{ type: "spring", damping: 20, stiffness: 200 }}
            className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] z-50 bg-card border-2 border-kid-purple/30 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            style={{ maxHeight: "min(70vh, 520px)" }}
          >
            {/* Chat Header */}
            <div className="bg-gradient-to-r from-kid-purple to-kid-blue p-4 flex items-center gap-3 shrink-0">
              <div className="w-10 h-10 rounded-full bg-primary-foreground/20 flex items-center justify-center">
                <Bot className="w-6 h-6 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-primary-foreground font-bold font-display text-base">পড়াশোনার বন্ধু 🤖</h3>
                <p className="text-primary-foreground/80 text-xs font-body">আমাকে যেকোনো কিছু জিজ্ঞেস করো!</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setChatOpen(false)}
                className="rounded-full text-primary-foreground hover:bg-primary-foreground/20 shrink-0"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex gap-2"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-kid-purple to-kid-blue flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-primary-foreground" />
                </div>
                <div className="bg-muted rounded-2xl rounded-tl-sm px-3 py-2.5 max-w-[80%]">
                  <p className="text-foreground text-sm font-body leading-relaxed">
                    হ্যালো! 👋😊 আমি তোমার পড়াশোনার বন্ধু! আমাকে যেকোনো প্রশ্ন করো — গণিত, ইংরেজি, বাংলা — আমি সাহায্য করবো! 🎓✨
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
                      className="text-xs bg-kid-purple/10 text-kid-purple border border-kid-purple/20 rounded-full px-3 py-1.5 hover:bg-kid-purple/20 transition-colors font-body"
                    >
                      {q}
                    </button>
                  ))}
                </motion.div>
              )}

              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-2 ${m.role === "user" ? "justify-end" : ""}`}
                >
                  {m.role === "assistant" && (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-kid-purple to-kid-blue flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-primary-foreground" />
                    </div>
                  )}
                  <div
                    className={`rounded-2xl px-3 py-2.5 max-w-[80%] text-sm font-body ${
                      m.role === "user"
                        ? "bg-gradient-to-r from-kid-blue to-kid-purple text-primary-foreground rounded-tr-sm"
                        : "bg-muted text-foreground rounded-tl-sm"
                    }`}
                  >
                    {m.role === "assistant" ? (
                      <div className="prose prose-sm max-w-none dark:prose-invert [&>p]:mb-1.5 [&>ul]:mb-1.5 [&>ol]:mb-1.5">
                        <ReactMarkdown>{m.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <p>{m.content}</p>
                    )}
                  </div>
                </motion.div>
              ))}

              {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
                <div className="flex gap-2">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-kid-purple to-kid-blue flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-primary-foreground" />
                  </div>
                  <div className="bg-muted rounded-2xl rounded-tl-sm">
                    <TypingDots />
                  </div>
                </div>
              )}
              <div ref={scrollRef} />
            </div>

            {/* Chat Input */}
            <div className="p-3 border-t border-border shrink-0">
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                  placeholder="তোমার প্রশ্ন লেখো..."
                  className="flex-1 bg-muted rounded-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-kid-purple/50 font-body"
                />
                <Button
                  onClick={sendMessage}
                  disabled={isLoading || !input.trim()}
                  size="icon"
                  className="rounded-full bg-gradient-to-r from-kid-purple to-kid-blue text-primary-foreground shrink-0 w-10 h-10"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Index;
