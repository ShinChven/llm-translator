import { IconButton, LoadingIndicator } from "../m3";
import type { Speaker } from "./use-speech";

interface SpeakButtonProps {
  /** Distinguishes this button from every other one sharing the speaker. */
  id: string;
  label: string;
  text: string;
  language?: string;
  speaker: Speaker;
}

export function SpeakButton({
  id,
  label,
  text,
  language,
  speaker,
}: SpeakButtonProps) {
  const active = speaker.activeId === id;
  const loading = active && speaker.pending;
  const title = active ? `Stop reading ${label}` : `Read ${label} aloud`;

  return (
    <IconButton
      className="speak-button"
      disabled={!text.trim() || !speaker.ready}
      icon="volume_up"
      label={title}
      selected={active}
      selectedIcon={
        loading ? <LoadingIndicator aria-hidden size={24} /> : "stop"
      }
      tooltip
      onClick={() => speaker.toggle(id, text, language)}
    />
  );
}
