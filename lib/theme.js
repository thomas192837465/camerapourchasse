export function themeToCssVars(theme) {
  return `:root{
    --green-900:${theme.green900};
    --green-800:${theme.green800};
    --green-700:${theme.green700};
    --green-600:${theme.green600};
    --green-500:${theme.green500};
    --green-100:${theme.green100};
    --green-50:${theme.green50};
    --gold:${theme.gold};
    --ink:${theme.ink};
    --ink-soft:${theme.inkSoft};
    --ink-faint:${theme.inkFaint};
    --bg:${theme.bg};
    --card:${theme.card};
    --border:${theme.border};
    --accent:${theme.accent};
    --accent-hover:${theme.accentHover};
    --accent-ink:${theme.accentInk};
    --forest:${theme.forest};
  }`;
}
