# Vendored Material 3 Expressive

Source copied from [ShinChven/m3-expressive](https://github.com/ShinChven/m3-expressive)
at commit `bff5bc3`, with its `copy-m3.mjs` script:

```bash
node .agents/skills/m3-expressive/scripts/copy-m3.mjs --target ./src/m3 \
  --components Button,ButtonGroup,Chip,Select,TextField,Menu,AppBar,Card,List,Dialog,Snackbar,Selection,Progress,LoadingIndicator,Tooltip
```

Nothing is installed from npm. To keep it that way, the copy differs from
upstream in these places:

- `theme/` (ThemeProvider, dynamic color) is removed: it needs
  `@material/material-color-utilities`. The static 2025 baseline scheme in
  `styles/baseline-scheme.css` is used instead; the app sets
  `data-m3-theme="light" | "dark"` on `<html>` to pin a mode.
- `styles/fonts.css` is removed: it needs `@fontsource-variable/roboto-flex`
  and `material-symbols`. Text falls back to the system font stack in
  `styles/tokens.css`.
- `components/Icon.tsx` draws the glyphs listed in `components/iconPaths.ts`
  as inline SVG instead of Material Symbols ligatures
  (`styles/components/icon.css` has the matching rule). Add a path there for
  every new icon name.
- `index.ts` no longer exports the removed theme modules.

When updating from upstream, re-run the copy script into a scratch folder and
carry these changes over.
