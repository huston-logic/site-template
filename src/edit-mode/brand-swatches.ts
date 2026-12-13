// The colors Edit mode's Style screen offers as swatches (build 6, D3). Import-free. Each list is judged against the site's own
// palette when it is shown (the Worker's state answer, the try-it `brand.json`), so a swatch that would make text hard to read
// is marked and refused with the nearest readable shade, never hidden: the last of each list is a pale shade on purpose, so
// the refusal can be seen. The first of each list is the template's own color.

/** Brand colors: the template blue, then seven others (the last is too pale on the template's pages). */
export const BRAND_SWATCHES: readonly string[] = ["#1e4fa3", "#1f6b3a", "#0f766e", "#6d28d9", "#be123c", "#334155", "#9a3412", "#f5e663"];

/** Accent colors: the template rust, then seven others (the last is too light for error text on white). */
export const ACCENT_SWATCHES: readonly string[] = ["#9a3412", "#b91c1c", "#a21caf", "#0f766e", "#1d4ed8", "#166534", "#7c2d12", "#fb923c"];
