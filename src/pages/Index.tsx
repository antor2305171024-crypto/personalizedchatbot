import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { BookOpen, Star, Sparkles } from "lucide-react";

const FloatingEmoji = ({ emoji, className }: { emoji: string; className: string }) => (
  <motion.span
    className={`absolute text-3xl md:text-5xl select-none pointer-events-none ${className}`}
    animate={{ y: [0, -15, 0], rotate: [0, 10, -10, 0] }}
    transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
  >
    {emoji}
  </motion.span>
);

const Index = () => {
  const navigate = useNavigate();

  const handleVersionSelect = (version: "bangla" | "english") => {
    navigate(`/home?version=${version}`);
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Floating decorations */}
      <FloatingEmoji emoji="📚" className="top-[10%] left-[5%]" />
      <FloatingEmoji emoji="✏️" className="top-[15%] right-[8%]" />
      <FloatingEmoji emoji="🎒" className="bottom-[20%] left-[10%]" />
      <FloatingEmoji emoji="🌟" className="top-[40%] right-[5%]" />
      <FloatingEmoji emoji="🎨" className="bottom-[15%] right-[12%]" />
      <FloatingEmoji emoji="📐" className="top-[60%] left-[3%]" />

      {/* Colorful top wave */}
      <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />

      <div className="flex flex-col items-center justify-center min-h-screen px-4 py-8">
        {/* Logo / Title */}
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="mb-6"
        >
          <div className="w-24 h-24 md:w-32 md:h-32 rounded-full bg-gradient-to-br from-kid-blue to-kid-purple flex items-center justify-center shadow-2xl">
            <BookOpen className="w-12 h-12 md:w-16 md:h-16 text-primary-foreground" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-center mb-10"
        >
          <h1 className="text-3xl md:text-5xl font-extrabold text-foreground mb-3 font-display">
            পড়াশোনার বন্ধু 
            <motion.span
              className="inline-block ml-2"
              animate={{ rotate: [0, 15, -15, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              🤖
            </motion.span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground font-body">
            Class 3 • AI Learning Assistant
          </p>
          <div className="flex items-center justify-center gap-1 mt-2">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className="w-5 h-5 fill-kid-yellow text-kid-yellow" />
            ))}
          </div>
        </motion.div>

        {/* Version Selection */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="text-lg md:text-xl font-semibold text-foreground mb-6 font-display"
        >
          তোমার ভার্সন বেছে নাও! 🎯
        </motion.p>

        <div className="flex flex-col sm:flex-row gap-6 w-full max-w-lg">
          {/* Bangla Version */}
          <motion.button
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.6, type: "spring" }}
            whileHover={{ scale: 1.05, y: -5 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleVersionSelect("bangla")}
            className="flex-1 group relative rounded-2xl p-6 md:p-8 bg-gradient-to-br from-kid-green to-kid-cyan text-primary-foreground shadow-xl hover:shadow-2xl transition-shadow cursor-pointer border-4 border-transparent hover:border-primary-foreground/20"
          >
            <Sparkles className="absolute top-3 right-3 w-6 h-6 opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="text-5xl md:text-6xl mb-4">🇧🇩</div>
            <h2 className="text-2xl md:text-3xl font-extrabold mb-2 font-display">বাংলা ভার্সন</h2>
            <p className="text-sm md:text-base opacity-90 font-body">বাংলা মাধ্যমের বই</p>
          </motion.button>

          {/* English Version */}
          <motion.button
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.7, type: "spring" }}
            whileHover={{ scale: 1.05, y: -5 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => handleVersionSelect("english")}
            className="flex-1 group relative rounded-2xl p-6 md:p-8 bg-gradient-to-br from-kid-blue to-kid-purple text-primary-foreground shadow-xl hover:shadow-2xl transition-shadow cursor-pointer border-4 border-transparent hover:border-primary-foreground/20"
          >
            <Sparkles className="absolute top-3 right-3 w-6 h-6 opacity-60 group-hover:opacity-100 transition-opacity" />
            <div className="text-5xl md:text-6xl mb-4">🌍</div>
            <h2 className="text-2xl md:text-3xl font-extrabold mb-2 font-display">English Version</h2>
            <p className="text-sm md:text-base opacity-90 font-body">English Medium Books</p>
          </motion.button>
        </div>

        {/* Footer */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="mt-10 text-sm text-muted-foreground font-body"
        >
          ✨ Powered by AI • Made with ❤️ for Students
        </motion.p>
      </div>
    </div>
  );
};

export default Index;
