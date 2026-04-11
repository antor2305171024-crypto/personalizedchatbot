import { useSearchParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { BookOpen, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import banglaCover from "@/assets/bangla-book-cover.png";
import englishCover from "@/assets/english-book-cover.png";
import mathCover from "@/assets/math-book-cover.png";
import mathCoverEn from "@/assets/math-book-cover-en.png";

const subjects = {
  bangla: [
    { id: "math", emoji: "🔢", name: "গণিত", color: "from-kid-orange to-kid-yellow", cover: mathCover },
    { id: "english", emoji: "🔤", name: "ইংরেজি", color: "from-kid-blue to-kid-cyan", cover: englishCover },
    { id: "bangla", emoji: "📖", name: "বাংলা", color: "from-kid-green to-kid-cyan", cover: banglaCover },
  ],
  english: [
    { id: "math", emoji: "🔢", name: "Mathematics", color: "from-kid-orange to-kid-yellow", cover: mathCoverEn },
    { id: "english", emoji: "🔤", name: "English", color: "from-kid-blue to-kid-cyan", cover: englishCover },
    { id: "bangla", emoji: "📖", name: "Bangla", color: "from-kid-green to-kid-cyan", cover: banglaCover },
  ],
};

const Home = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const version = (searchParams.get("version") as "bangla" | "english") || "bangla";
  const isBangla = version === "bangla";
  const subjectList = subjects[version];

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Top color bar */}
      <div className="h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} className="rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-kid-blue to-kid-purple flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-foreground font-display">
                {isBangla ? "তোমার সাবজেক্ট বেছে নাও! 🎯" : "Choose Your Subject! 🎯"}
              </h1>
              <p className="text-sm text-muted-foreground font-body">
                {isBangla ? "ক্লাস ৩ • বাংলা ভার্সন" : "Class 3 • English Version"}
              </p>
            </div>
          </div>
        </div>

        {/* Subject Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {subjectList.map((subject, i) => (
            <motion.button
              key={subject.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 * i, type: "spring" }}
              whileHover={{ scale: 1.05, y: -8 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate(`/chat?version=${version}&subject=${subject.id}`)}
              className="rounded-2xl p-6 shadow-xl hover:shadow-2xl transition-shadow cursor-pointer flex flex-col items-center"
            >
              {subject.cover ? (
                <img src={subject.cover} alt={subject.name} className="w-48 h-64 object-cover rounded-lg shadow-md mb-3" />
              ) : (
                <div className="text-6xl mb-4">{subject.emoji}</div>
              )}
              <h2 className="text-xl font-extrabold font-display text-foreground">{subject.name}</h2>
            </motion.button>
          ))}
        </div>

        {/* Quick actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mt-10 p-6 rounded-2xl bg-card border border-border shadow-lg"
        >
          <h3 className="text-lg font-bold text-foreground mb-4 font-display">
            {isBangla ? "🧩 কুইজ খেলো!" : "🧩 Play Quiz!"}
          </h3>
          <Button
            onClick={() => navigate(`/quiz?version=${version}`)}
            className="bg-gradient-to-r from-kid-purple to-kid-pink text-primary-foreground rounded-xl px-6 py-3 font-display text-base hover:opacity-90"
          >
            {isBangla ? "কুইজ শুরু করো 🚀" : "Start Quiz 🚀"}
          </Button>
        </motion.div>
      </div>
    </div>
  );
};

export default Home;