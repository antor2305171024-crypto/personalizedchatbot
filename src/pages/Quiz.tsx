import { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Loader2, CheckCircle2, XCircle, Trophy, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { SpeakButton } from "@/components/SpeakButton";

type Question = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

const chapters: Record<string, { id: string; name: string }[]> = {
  math: [
    { id: "1", name: "সংখ্যা (Numbers)" },
    { id: "2", name: "যোগ (Addition)" },
    { id: "3", name: "বিয়োগ (Subtraction)" },
    { id: "4", name: "গুণ (Multiplication)" },
    { id: "5", name: "ভাগ (Division)" },
    { id: "6", name: "জ্যামিতি (Geometry)" },
    { id: "7", name: "সময় (Time)" },
    { id: "8", name: "টাকা-পয়সা (Money)" },
    { id: "9", name: "পরিমাপ (Measurement)" },
  ],
  english: [
    { id: "1", name: "Greetings & Introductions" },
    { id: "2", name: "My Friends & Family" },
    { id: "3", name: "Food & Fruits" },
    { id: "4", name: "Animals & Birds" },
    { id: "5", name: "Our School" },
    { id: "6", name: "Colors & Shapes" },
    { id: "7", name: "Days & Months" },
    { id: "8", name: "Stories & Rhymes" },
  ],
  bangla: [
    { id: "1", name: "আমাদের কথা (পাঠ ১)" },
    { id: "2", name: "আমাদের পরিবার (পাঠ ২)" },
    { id: "3", name: "ময়লার বাকসো (পাঠ ৩)" },
    { id: "4", name: "ফলাচিহ্ন / কারচিহ্ন (পাঠ ৪-৫)" },
    { id: "5", name: "ঘাসফড়িং আর পিঁপড়ার গল্প (পাঠ ৭)" },
    { id: "6", name: "আমি হব (পাঠ ৮)" },
    { id: "7", name: "আনন্দের দিন (পাঠ ১১)" },
    { id: "8", name: "নদীর দেশ (পাঠ ১৪)" },
    { id: "9", name: "আমার পণ (পাঠ ২২)" },
    { id: "10", name: "মুক্তিযুদ্ধ (পাঠ ২৫-২৬)" },
  ],
};

const subjectInfo: Record<string, { emoji: string; nameBn: string; nameEn: string; color: string }> = {
  math: { emoji: "🔢", nameBn: "গণিত", nameEn: "Mathematics", color: "from-amber-200 via-orange-200 to-yellow-200" },
  english: { emoji: "🔤", nameBn: "ইংরেজি", nameEn: "English", color: "from-sky-200 via-blue-200 to-cyan-200" },
  bangla: { emoji: "📖", nameBn: "বাংলা", nameEn: "Bangla", color: "from-emerald-200 via-teal-200 to-green-200" },
};

const Quiz = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const version = (searchParams.get("version") as "bangla" | "english") || "bangla";
  const isBangla = version === "bangla";

  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQ, setCurrentQ] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [quizDone, setQuizDone] = useState(false);

  const loadQuiz = async (subject: string, chapterName: string, difficulty: string) => {
    setLoading(true);
    setQuestions([]);
    setCurrentQ(0);
    setScore(0);
    setQuizDone(false);
    setSelectedAnswer(null);
    setAnswered(false);

    try {
      const { data, error } = await supabase.functions.invoke("quiz", {
        body: { subject, chapterName, version, difficulty },
      });

      if (error) throw error;
      if (data?.questions?.length > 0) {
        setQuestions(data.questions);
      }
    } catch (e) {
      console.error("Quiz load error:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = (index: number) => {
    if (answered) return;
    setSelectedAnswer(index);
    setAnswered(true);
    if (index === questions[currentQ].correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const nextQuestion = () => {
    if (currentQ + 1 >= questions.length) {
      setQuizDone(true);
    } else {
      setCurrentQ((q) => q + 1);
      setSelectedAnswer(null);
      setAnswered(false);
    }
  };

  const resetQuiz = () => {
    setSelectedSubject(null);
    setSelectedChapter(null);
    setSelectedDifficulty(null);
    setQuestions([]);
    setCurrentQ(0);
    setScore(0);
    setQuizDone(false);
    setSelectedAnswer(null);
    setAnswered(false);
  };

  const optionLabels = isBangla ? ["ক", "খ", "গ", "ঘ"] : ["A", "B", "C", "D"];

  // Subject selection
  if (!selectedSubject) {
    return (
      <div className="min-h-screen bg-background">
        <div className="h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
        <div className="max-w-2xl mx-auto px-4 py-8">
          <div className="flex items-center gap-3 mb-8">
            <Button variant="ghost" size="icon" onClick={() => navigate(`/home?version=${version}`)} className="rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold font-display text-foreground">
                {isBangla ? "🧩 কুইজ খেলো!" : "🧩 Play Quiz!"}
              </h1>
              <p className="text-sm text-muted-foreground">{isBangla ? "সাবজেক্ট বেছে নাও" : "Choose a subject"}</p>
            </div>
          </div>
          <div className="grid gap-4">
            {Object.entries(subjectInfo).map(([id, info]) => (
              <motion.button
                key={id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelectedSubject(id)}
                className={`rounded-2xl p-6 bg-gradient-to-r ${info.color} text-foreground shadow-md text-left flex items-center gap-4`}
              >
                <span className="text-4xl">{info.emoji}</span>
                <span className="text-xl font-bold font-display">{isBangla ? info.nameBn : info.nameEn}</span>
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Chapter selection
  if (!selectedChapter) {
    const subjectChapters = chapters[selectedSubject] || [];
    return (
      <div className="min-h-screen bg-background">
        <div className="h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
        <div className="max-w-2xl mx-auto px-4 py-8">
          <div className="flex items-center gap-3 mb-8">
            <Button variant="ghost" size="icon" onClick={() => setSelectedSubject(null)} className="rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold font-display text-foreground">
                {subjectInfo[selectedSubject]?.emoji} {isBangla ? "অধ্যায় বেছে নাও" : "Choose a Chapter"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {isBangla ? subjectInfo[selectedSubject]?.nameBn : subjectInfo[selectedSubject]?.nameEn}
              </p>
            </div>
          </div>
          <div className="grid gap-3">
            {subjectChapters.map((ch, i) => (
              <motion.button
                key={ch.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setSelectedChapter(ch.name);
                }}
                className="rounded-xl p-4 bg-card border border-border shadow-sm text-left hover:shadow-md transition-shadow flex items-center gap-3"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-kid-blue to-kid-purple flex items-center justify-center text-primary-foreground text-sm font-bold">
                  {i + 1}
                </span>
                <span className="font-medium text-foreground">{ch.name}</span>
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Difficulty selection
  if (!selectedDifficulty) {
    const difficulties = [
      { id: "easy", emoji: "🌱", nameBn: "সহজ", nameEn: "Easy", color: "from-green-200 via-emerald-200 to-teal-200", descBn: "সরাসরি বই থেকে সহজ প্রশ্ন", descEn: "Simple questions directly from the book" },
      { id: "medium", emoji: "⚡", nameBn: "মাঝারি", nameEn: "Medium", color: "from-amber-200 via-yellow-200 to-orange-200", descBn: "মাঝারি কঠিন, বুঝে উত্তর দিতে হবে", descEn: "Moderate difficulty, needs understanding" },
      { id: "hard", emoji: "🔥", nameBn: "কঠিন", nameEn: "Hard", color: "from-red-200 via-rose-200 to-pink-200", descBn: "চ্যালেঞ্জিং! গভীর চিন্তা লাগবে", descEn: "Challenging! Deep thinking required" },
    ];
    return (
      <div className="min-h-screen bg-background">
        <div className="h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
        <div className="max-w-2xl mx-auto px-4 py-8">
          <div className="flex items-center gap-3 mb-8">
            <Button variant="ghost" size="icon" onClick={() => setSelectedChapter(null)} className="rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold font-display text-foreground">
                {isBangla ? "🎯 লেভেল বেছে নাও" : "🎯 Choose Difficulty"}
              </h1>
              <p className="text-sm text-muted-foreground">{selectedChapter}</p>
            </div>
          </div>
          <div className="grid gap-4">
            {difficulties.map((d, i) => (
              <motion.button
                key={d.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setSelectedDifficulty(d.id);
                  loadQuiz(selectedSubject!, selectedChapter!, d.id);
                }}
                className={`rounded-2xl p-6 bg-gradient-to-r ${d.color} text-foreground shadow-md text-left flex items-center gap-4`}
              >
                <span className="text-4xl">{d.emoji}</span>
                <div>
                  <span className="text-xl font-bold font-display block">{isBangla ? d.nameBn : d.nameEn}</span>
                  <span className="text-sm opacity-70">{isBangla ? d.descBn : d.descEn}</span>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    );
  }


  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <Loader2 className="w-12 h-12 animate-spin text-kid-blue mx-auto mb-4" />
          <p className="text-lg font-display text-foreground">
            {isBangla ? "কুইজ তৈরি হচ্ছে... 🎯" : "Generating quiz... 🎯"}
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            {isBangla ? "AI তোমার জন্য প্রশ্ন বানাচ্ছে!" : "AI is creating questions for you!"}
          </p>
        </motion.div>
      </div>
    );
  }

  // Quiz done - show score
  if (quizDone) {
    const percentage = Math.round((score / questions.length) * 100);
    const emoji = percentage >= 80 ? "🏆" : percentage >= 60 ? "⭐" : percentage >= 40 ? "💪" : "📚";
    const message = isBangla
      ? percentage >= 80 ? "অসাধারণ! তুমি দারুণ! 🎉" : percentage >= 60 ? "ভালো হয়েছে! আরেকটু চেষ্টা করো! ⭐" : "চিন্তা নেই! আবার চেষ্টা করো! 💪"
      : percentage >= 80 ? "Amazing! You're a star! 🎉" : percentage >= 60 ? "Good job! Keep trying! ⭐" : "Don't worry! Try again! 💪";

    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-card border border-border rounded-2xl p-8 shadow-xl max-w-md w-full text-center"
        >
          <div className="text-6xl mb-4">{emoji}</div>
          <h2 className="text-2xl font-bold font-display text-foreground mb-2">
            {isBangla ? "কুইজ শেষ!" : "Quiz Complete!"}
          </h2>
          <p className="text-4xl font-bold text-kid-blue mb-2">
            {score}/{questions.length}
          </p>
          <p className="text-lg text-muted-foreground mb-6">{message}</p>
          <div className="flex gap-3 justify-center">
            <Button
              onClick={() => {
                setQuizDone(false);
                setCurrentQ(0);
                setScore(0);
                setSelectedAnswer(null);
                setAnswered(false);
                loadQuiz(selectedSubject, selectedChapter, selectedDifficulty || "medium");
              }}
              className="bg-gradient-to-r from-kid-blue to-kid-cyan text-primary-foreground rounded-xl"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              {isBangla ? "আবার খেলো" : "Play Again"}
            </Button>
            <Button onClick={resetQuiz} variant="outline" className="rounded-xl">
              {isBangla ? "অন্য অধ্যায়" : "Other Chapter"}
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // No questions
  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-lg text-foreground mb-4">{isBangla ? "কুইজ লোড হয়নি 😔" : "Quiz couldn't load 😔"}</p>
          <Button onClick={resetQuiz} variant="outline" className="rounded-xl">
            {isBangla ? "আবার চেষ্টা করো" : "Try Again"}
          </Button>
        </div>
      </div>
    );
  }

  // Quiz in progress
  const q = questions[currentQ];

  return (
    <div className="min-h-screen bg-background">
      <div className="h-2 bg-gradient-to-r from-kid-red via-kid-yellow via-kid-green via-kid-blue to-kid-purple" />
      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <Button variant="ghost" size="icon" onClick={resetQuiz} className="rounded-full">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-kid-yellow" />
            <span className="text-sm font-medium text-muted-foreground">
              {currentQ + 1}/{questions.length}
            </span>
          </div>
          <div className="flex items-center gap-1 bg-card border border-border rounded-full px-3 py-1">
            <Trophy className="w-4 h-4 text-kid-yellow" />
            <span className="text-sm font-bold text-foreground">{score}</span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full h-2 bg-muted rounded-full mb-6 overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-kid-blue to-kid-cyan rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${((currentQ + 1) / questions.length) * 100}%` }}
          />
        </div>

        {/* Question */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentQ}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
          >
            <div className="bg-card border border-border rounded-2xl p-6 shadow-lg mb-6">
              <div className="flex items-start justify-between gap-2">
                <p className="text-lg font-bold text-foreground font-display leading-relaxed flex-1">
                  {q.question}
                </p>
                <SpeakButton text={q.question} isBangla={isBangla} showLabel={false} size="md" className="shrink-0 mt-1" />
              </div>
            </div>

            {/* Options */}
            <div className="grid gap-3">
              {q.options.map((opt, i) => {
                let optionClass = "bg-card border border-border hover:border-kid-blue";
                if (answered) {
                  if (i === q.correctIndex) {
                    optionClass = "bg-green-50 border-2 border-green-500 dark:bg-green-950";
                  } else if (i === selectedAnswer && i !== q.correctIndex) {
                    optionClass = "bg-red-50 border-2 border-red-500 dark:bg-red-950";
                  } else {
                    optionClass = "bg-card border border-border opacity-50";
                  }
                }

                return (
                  <motion.button
                    key={i}
                    whileHover={!answered ? { scale: 1.02 } : {}}
                    whileTap={!answered ? { scale: 0.98 } : {}}
                    onClick={() => handleAnswer(i)}
                    disabled={answered}
                    className={`rounded-xl p-4 text-left flex items-center gap-3 shadow-sm transition-all ${optionClass}`}
                  >
                    <span className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-sm font-bold text-foreground shrink-0">
                      {optionLabels[i]}
                    </span>
                    <span className="text-foreground font-medium">{opt}</span>
                    {answered && i === q.correctIndex && (
                      <CheckCircle2 className="w-5 h-5 text-green-500 ml-auto shrink-0" />
                    )}
                    {answered && i === selectedAnswer && i !== q.correctIndex && (
                      <XCircle className="w-5 h-5 text-red-500 ml-auto shrink-0" />
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Explanation & Next */}
            {answered && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
                <div className="bg-card border border-border rounded-xl p-4 mb-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-muted-foreground flex-1">
                      <span className="font-bold text-foreground">{isBangla ? "ব্যাখ্যা:" : "Explanation:"}</span>{" "}
                      {q.explanation}
                    </p>
                    <SpeakButton text={q.explanation} isBangla={isBangla} showLabel={false} className="shrink-0" />
                  </div>
                </div>
                <Button
                  onClick={nextQuestion}
                  className="w-full bg-gradient-to-r from-kid-purple to-kid-pink text-primary-foreground rounded-xl py-3 font-display"
                >
                  {currentQ + 1 >= questions.length
                    ? isBangla ? "ফলাফল দেখো 🏆" : "See Results 🏆"
                    : isBangla ? "পরের প্রশ্ন ➡️" : "Next Question ➡️"}
                </Button>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Quiz;
