import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

// Strip markdown / emoji-heavy chars so TTS reads cleanly
function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_~#>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Detect dominant script: Bangla vs Latin → choose proper voice locale
function detectLang(text: string): "bn-BD" | "en-US" {
  const bnChars = (text.match(/[\u0980-\u09FF]/g) || []).length;
  const enChars = (text.match(/[A-Za-z]/g) || []).length;
  return bnChars >= enChars ? "bn-BD" : "en-US";
}

const FEMALE_HINTS =
  /female|woman|girl|sarah|lily|alice|matilda|samantha|victoria|karen|tessa|google.*female|zira|hazel|susan|fiona|moira|kanya|raveena/i;

// Try to find a voice for the requested locale; if none, fall back to ANY available voice
function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: "bn-BD" | "en-US"
): { voice: SpeechSynthesisVoice | null; matchedLang: boolean } {
  if (!voices.length) return { voice: null, matchedLang: false };
  const langPrefix = lang.split("-")[0]; // "bn" or "en"

  const exact = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(lang.toLowerCase())
  );
  const sameLang = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );

  // Indian Bangla (bn-IN) is acceptable fallback for Bangla
  const indianBangla =
    langPrefix === "bn"
      ? voices.filter((v) => v.lang.toLowerCase().startsWith("bn"))
      : [];

  const matched =
    exact.find((v) => FEMALE_HINTS.test(v.name)) ||
    exact[0] ||
    sameLang.find((v) => FEMALE_HINTS.test(v.name)) ||
    sameLang[0] ||
    indianBangla.find((v) => FEMALE_HINTS.test(v.name)) ||
    indianBangla[0];

  if (matched) return { voice: matched, matchedLang: true };

  // FALLBACK: use any English/female voice (will sound off but at least audible)
  const fallback =
    voices.find((v) => v.lang.toLowerCase().startsWith("en") && FEMALE_HINTS.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    voices.find((v) => FEMALE_HINTS.test(v.name)) ||
    voices[0];

  return { voice: fallback || null, matchedLang: false };
}

type Props = {
  text: string;
  isBangla?: boolean;
  className?: string;
  iconClassName?: string;
  showLabel?: boolean;
  size?: "sm" | "md";
};

export const SpeakButton = ({
  text,
  isBangla = true,
  className,
  iconClassName,
  showLabel = true,
  size = "sm",
}: Props) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    utterRef.current = null;
    setIsPlaying(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const handleSpeak = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      alert(
        isBangla
          ? "আপনার ব্রাউজার voice support করে না"
          : "Your browser does not support speech"
      );
      return;
    }
    if (isPlaying) {
      stop();
      return;
    }
    const cleaned = cleanForSpeech(text);
    if (!cleaned) return;

    const synth = window.speechSynthesis;
    synth.cancel();

    const lang = detectLang(cleaned);
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = lang;
    utter.rate = 0.9;
    utter.pitch = 1.15;
    utter.volume = 1;

    const assign = () => {
      const allVoices = synth.getVoices();
      const { voice, matchedLang } = pickVoice(allVoices, lang);
      if (voice) {
        utter.voice = voice;
        // If we couldn't find a matching language voice, override locale to the fallback voice's lang
        if (!matchedLang) utter.lang = voice.lang;
      }
      console.log("[SpeakButton]", {
        requestedLang: lang,
        chosenVoice: voice?.name,
        chosenVoiceLang: voice?.lang,
        matchedLang,
        totalVoices: allVoices.length,
      });
      utter.onend = () => {
        setIsPlaying(false);
        utterRef.current = null;
      };
      utter.onerror = (e) => {
        console.error("[SpeakButton] error:", e);
        setIsPlaying(false);
        utterRef.current = null;
      };
      utterRef.current = utter;
      setIsPlaying(true);
      synth.speak(utter);

      // Show one-time hint if no Bangla voice was found and Bangla was requested
      if (lang === "bn-BD" && !matchedLang) {
        const seen = sessionStorage.getItem("bn_voice_warned");
        if (!seen) {
          sessionStorage.setItem("bn_voice_warned", "1");
          setTimeout(() => {
            alert(
              "আপনার device এ Bangla voice নেই। ইংরেজি accent এ পড়া হচ্ছে।\n\nবাংলা voice পেতে:\n• Android: Settings → Language → Add Bangla\n• Windows: Settings → Time & Language → Speech → Add Bangla\n• iPhone: Settings → Accessibility → Spoken Content → Voices → বাংলা"
            );
          }, 100);
        }
      }
    };

    if (synth.getVoices().length === 0) {
      const handler = () => {
        synth.onvoiceschanged = null;
        assign();
      };
      synth.onvoiceschanged = handler;
      setTimeout(() => {
        if (!utterRef.current) assign();
      }, 300);
    } else {
      assign();
    }
  };

  const iconSize = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";

  return (
    <button
      onClick={handleSpeak}
      className={cn(
        "p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-primary transition-colors flex items-center gap-1",
        className
      )}
      title={
        isPlaying
          ? isBangla
            ? "থামাও"
            : "Stop"
          : isBangla
          ? "শুনো"
          : "Listen"
      }
      aria-label={isPlaying ? "Stop speaking" : "Listen"}
      type="button"
    >
      {isPlaying ? (
        <VolumeX className={cn(iconSize, "text-primary", iconClassName)} />
      ) : (
        <Volume2 className={cn(iconSize, iconClassName)} />
      )}
      {showLabel && (
        <span className="text-[10px] font-body">
          {isPlaying
            ? isBangla
              ? "থামাও"
              : "Stop"
            : isBangla
            ? "শুনো"
            : "Listen"}
        </span>
      )}
    </button>
  );
};

export default SpeakButton;
