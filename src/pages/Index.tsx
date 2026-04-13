import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { BookOpen, Sparkles, Send, Loader2, Bot, X, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReactMarkdown from "react-markdown";
import kidsSchool from "@/assets/kids-school.png";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

type Msg = { role: "user" | "assistant"; content: string };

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
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chatBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
    <div className="min-h-screen relative overflow-hidden" style={{ background: "linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%)" }}>
      {/* Decorative circles */}
      <div className="absolute top-[-100px] left-[-100px] w-[300px] h-[300px] rounded-full opacity-20" style={{ background: "radial-gradient(circle, #ffd700, transparent)" }} />
      <div className="absolute bottom-[-80px] right-[-80px] w-[250px] h-[250px] rounded-full opacity-20" style={{ background: "radial-gradient(circle, #00d2ff, transparent)" }} />
      <div className="absolute top-[30%] right-[-50px] w-[200px] h-[200px] rounded-full opacity-15" style={{ background: "radial-gradient(circle, #ff6b6b, transparent)" }} />

      {/* Floating emojis */}
      <FloatingBubble emoji="📚" className="top-[10%] left-[8%]" delay={0} duration={3.5} />
      <FloatingBubble emoji="✏️" className="top-[20%] right-[10%]" delay={0.3} duration={4} />
      <FloatingBubble emoji="🎒" className="bottom-[25%] left-[5%]" delay={0.6} duration={3.8} />
      <FloatingBubble emoji="🎓" className="top-[50%] left-[3%] hidden md:block" delay={1.2} duration={3.6} />

      {/* Rainbow top bar */}
      <div className="absolute top-0 left-0 right-0 h-1.5" style={{ background: "linear-gradient(to right, #ff6b6b, #ffd93d, #6bcb77, #4d96ff, #9b59b6)" }} />

      <div className="flex flex-col items-center min-h-screen px-4 py-6 pb-12 relative z-10">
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
  );
};

export default Index;
