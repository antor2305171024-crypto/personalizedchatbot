import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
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

type Props = {
  text: string;
  isBangla?: boolean;
  className?: string;
  iconClassName?: string;
  showLabel?: boolean;
  size?: "sm" | "md";
};

// Cache audio per text so re-clicks are instant
const audioCache = new Map<string, string>();

export const SpeakButton = ({
  text,
  isBangla = true,
  className,
  iconClassName,
  showLabel = true,
  size = "sm",
}: Props) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const playFromUrl = (url: string) => {
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      setIsPlaying(false);
      audioRef.current = null;
    };
    audio.onerror = () => {
      setIsPlaying(false);
      audioRef.current = null;
      toast({
        title: isBangla ? "Audio play হচ্ছে না" : "Audio failed",
        variant: "destructive",
      });
    };
    setIsPlaying(true);
    audio.play().catch((err) => {
      console.error("[SpeakButton] play error:", err);
      setIsPlaying(false);
    });
  };

  const handleSpeak = async () => {
    if (isPlaying) {
      stop();
      return;
    }
    const cleaned = cleanForSpeech(text);
    if (!cleaned) return;

    // Use cached audio if available
    const cached = audioCache.get(cleaned);
    if (cached) {
      playFromUrl(cached);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("text-to-speech", {
        body: { text: cleaned },
      });

      if (error) throw error;
      if (!data?.audioContent) throw new Error("No audio returned");

      // Convert base64 to blob URL
      const binary = atob(data.audioContent);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      audioCache.set(cleaned, url);

      playFromUrl(url);
    } catch (e) {
      console.error("[SpeakButton] TTS error:", e);
      toast({
        title: isBangla ? "Voice আনতে problem" : "Voice failed",
        description: isBangla
          ? "একটু পরে আবার try করো"
          : "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const iconSize = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";

  return (
    <button
      onClick={handleSpeak}
      disabled={isLoading}
      className={cn(
        "p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 disabled:opacity-60",
        className
      )}
      title={
        isPlaying
          ? isBangla ? "থামাও" : "Stop"
          : isBangla ? "শুনো" : "Listen"
      }
      aria-label={isPlaying ? "Stop speaking" : "Listen"}
      type="button"
    >
      {isLoading ? (
        <Loader2 className={cn(iconSize, "animate-spin", iconClassName)} />
      ) : isPlaying ? (
        <VolumeX className={cn(iconSize, "text-primary", iconClassName)} />
      ) : (
        <Volume2 className={cn(iconSize, iconClassName)} />
      )}
      {showLabel && (
        <span className="text-[10px] font-body">
          {isLoading
            ? isBangla ? "লোডিং..." : "Loading..."
            : isPlaying
            ? isBangla ? "থামাও" : "Stop"
            : isBangla ? "শুনো" : "Listen"}
        </span>
      )}
    </button>
  );
};

export default SpeakButton;
