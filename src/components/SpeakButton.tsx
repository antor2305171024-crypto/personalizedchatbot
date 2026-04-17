import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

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

function hasBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

type Props = {
  text: string;
  isBangla?: boolean;
  className?: string;
  iconClassName?: string;
  showLabel?: boolean;
  size?: "sm" | "md";
};

// Pick the best available voice for a language
function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const langLower = lang.toLowerCase();
  // Exact match first (e.g. bn-BD, bn-IN)
  let v = voices.find((x) => x.lang.toLowerCase() === langLower);
  if (v) return v;
  // Prefix match (e.g. "bn")
  const prefix = langLower.split("-")[0];
  v = voices.find((x) => x.lang.toLowerCase().startsWith(prefix));
  if (v) return v;
  return null;
}

export const SpeakButton = ({
  text,
  isBangla: isBanglaProp = true,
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

  // Cleanup on unmount
  useEffect(() => () => stop(), [stop]);

  // Preload voices (some browsers load them async)
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const sv = window.speechSynthesis;
    sv.getVoices();
    const handler = () => sv.getVoices();
    sv.addEventListener?.("voiceschanged", handler);
    return () => sv.removeEventListener?.("voiceschanged", handler);
  }, []);

  const handleSpeak = () => {
    if (isPlaying) {
      stop();
      return;
    }

    if (typeof window === "undefined" || !window.speechSynthesis) {
      toast({
        title: isBanglaProp ? "Voice support নেই" : "Voice not supported",
        description: isBanglaProp
          ? "তোমার browser এতে support করে না"
          : "Your browser doesn't support speech",
        variant: "destructive",
      });
      return;
    }

    const cleaned = cleanForSpeech(text);
    if (!cleaned) return;

    const sv = window.speechSynthesis;
    sv.cancel(); // clear any queued speech

    const utter = new SpeechSynthesisUtterance(cleaned);
    const isBn = hasBangla(cleaned);
    utter.lang = isBn ? "bn-BD" : "en-US";
    utter.rate = isBn ? 0.9 : 1.0;
    utter.pitch = 1.0;
    utter.volume = 1.0;

    const voices = sv.getVoices();
    const voice = pickVoice(voices, utter.lang);
    if (voice) utter.voice = voice;

    utter.onend = () => {
      setIsPlaying(false);
      utterRef.current = null;
    };
    utter.onerror = (ev) => {
      console.error("[SpeakButton] speech error:", ev);
      setIsPlaying(false);
      utterRef.current = null;
    };

    utterRef.current = utter;
    setIsPlaying(true);
    sv.speak(utter);
  };

  const iconSize = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";

  return (
    <button
      onClick={handleSpeak}
      className={cn(
        "p-1 rounded-md transition-all duration-200 flex items-center gap-1 hover:scale-110",
        isPlaying
          ? "bg-kid-cyan/20 text-kid-cyan animate-pulse ring-2 ring-kid-cyan/40"
          : "text-muted-foreground hover:bg-kid-cyan/10 hover:text-kid-cyan",
        className
      )}
      title={
        isPlaying
          ? isBanglaProp ? "থামাও" : "Stop"
          : isBanglaProp ? "শুনো" : "Listen"
      }
      aria-label={isPlaying ? "Stop speaking" : "Listen"}
      type="button"
    >
      {isPlaying ? (
        <VolumeX className={cn(iconSize, "text-kid-cyan animate-wiggle", iconClassName)} />
      ) : (
        <Volume2 className={cn(iconSize, "transition-transform group-hover:scale-110", iconClassName)} />
      )}
      {showLabel && (
        <span className={cn("text-[10px] font-body font-semibold", isPlaying && "text-kid-cyan")}>
          {isPlaying
            ? isBanglaProp ? "থামাও" : "Stop"
            : isBanglaProp ? "শুনো" : "Listen"}
        </span>
      )}
    </button>
  );
};

export default SpeakButton;
