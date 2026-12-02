import EmojiPicker, {
  EmojiStyle,
  Theme,
  type EmojiClickData,
} from "emoji-picker-react";
import type { ThemePreference } from "../shared/types";

interface ActionEmojiPickerProps {
  /** Follows the panel's pinned theme, not only the OS one. */
  theme: ThemePreference;
  onSelect: (emoji: string) => void;
}

const PICKER_THEMES: Record<ThemePreference, Theme> = {
  system: Theme.AUTO,
  light: Theme.LIGHT,
  dark: Theme.DARK,
};

export function ActionEmojiPicker({ theme, onSelect }: ActionEmojiPickerProps) {
  const selectEmoji = (emoji: EmojiClickData) => {
    onSelect(emoji.emoji);
  };

  return (
    <EmojiPicker
      autoFocusSearch
      emojiStyle={EmojiStyle.NATIVE}
      height="min(360px, calc(100vh - 260px))"
      lazyLoadEmojis
      onEmojiClick={selectEmoji}
      previewConfig={{ showPreview: false }}
      searchPlaceholder="Search all emoji"
      theme={PICKER_THEMES[theme]}
      width="100%"
    />
  );
}
