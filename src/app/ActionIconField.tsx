import { useRef, useState, type KeyboardEvent } from "react";
import { Button, Dialog, IconButton, Text, TextField } from "../m3";
import { actionIconLabel, searchActionIcons } from "../shared/action-icons";

interface ActionIconFieldProps {
  value: string;
  onChange: (icon: string) => void;
}

/**
 * Shows the action's icon; clicking it opens a searchable grid of the Material
 * icons an action can use.
 */
export function ActionIconField({ value, onChange }: ActionIconFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);

  const icons = searchActionIcons(query);
  // One tab stop for the whole grid: the current icon, or the first match.
  const tabStop = icons.some((icon) => icon.name === value)
    ? value
    : icons[0]?.name;

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <IconButton
        aria-haspopup="dialog"
        className="action-icon-button"
        icon={value}
        label={`Icon: ${actionIconLabel(value)}. Choose another`}
        size="md"
        tooltip
        variant="tonal"
        onClick={() => setOpen(true)}
      />

      <Dialog
        className="action-icon-dialog"
        headline="Choose icon"
        open={open}
        onClose={close}
        actions={
          <Button variant="text" onClick={close}>
            Cancel
          </Button>
        }
      >
        <TextField
          className="action-icon-search"
          data-autofocus=""
          fullWidth
          label="Search icons"
          leadingIcon="search"
          value={query}
          variant="outlined"
          onValueChange={setQuery}
        />
        {icons.length > 0 ? (
          <div
            aria-label="Icons"
            className="action-icon-grid"
            ref={gridRef}
            role="group"
            onKeyDown={(event) => moveGridFocus(event, gridRef.current)}
          >
            {icons.map(({ name }) => (
              <IconButton
                key={name}
                icon={name}
                label={actionIconLabel(name)}
                selected={name === value}
                // A standard toggle only tints the icon; the current one needs more.
                variant={name === value ? "filled" : "standard"}
                tabIndex={name === tabStop ? 0 : -1}
                tooltip
                onClick={() => {
                  onChange(name);
                  close();
                }}
              />
            ))}
          </div>
        ) : (
          <Text
            className="action-icon-empty"
            color="on-surface-variant"
            variant="body-medium"
          >
            No icons match “{query.trim()}”.
          </Text>
        )}
      </Dialog>
    </>
  );
}

/** Arrow keys move by one icon or one row; Home and End jump to the ends. */
function moveGridFocus(
  event: KeyboardEvent<HTMLDivElement>,
  grid: HTMLDivElement | null,
): void {
  if (!grid) return;
  const items = [...grid.querySelectorAll<HTMLElement>(".m3-icon-button")];
  const current = items.findIndex((item) => item.contains(document.activeElement));
  if (current < 0) return;

  // Tooltips wrap each button, so rows are found by on-screen position.
  const top = (item: HTMLElement) => Math.round(item.getBoundingClientRect().top);
  const firstRow = top(items[0]!);
  const columns = Math.max(
    1,
    items.filter((item) => top(item) === firstRow).length,
  );
  const rtl = getComputedStyle(grid).direction === "rtl";
  const step: Record<string, number> = {
    ArrowRight: rtl ? -1 : 1,
    ArrowLeft: rtl ? 1 : -1,
    ArrowDown: columns,
    ArrowUp: -columns,
  };

  let next: number;
  if (event.key in step) next = current + step[event.key]!;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = items.length - 1;
  else return;

  event.preventDefault();
  items[Math.min(items.length - 1, Math.max(0, next))]!.focus();
}
