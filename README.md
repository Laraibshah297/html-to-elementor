# html-to-elementor

Convert any HTML file into a **100% editable Elementor Flexbox Container JSON** template (`.elementor.json`) — directly from chat in **Claude Code**, **OpenAI Codex**, or **Google Antigravity**.

Zero npm dependencies. Works on Windows, macOS, and Linux (Node.js 18+).

---

## Quick Install (1 Command)

Clone this repo and run the installer once:

```bash
git clone https://github.com/Laraibshah297/html-to-elementor.git
cd html-to-elementor
node install.js
```

This installs the `html-to-elementor` skill globally for all three AI coding agents:

| Agent | Installed Skill Path |
| --- | --- |
| **Claude Code** | `~/.claude/skills/html-to-elementor/SKILL.md` |
| **OpenAI Codex** | `~/.codex/skills/html-to-elementor/SKILL.md` & `~/.agents/skills/html-to-elementor/SKILL.md` |
| **Antigravity** | `~/.gemini/config/skills/html-to-elementor/SKILL.md` |

To install for a single agent only:
```bash
node install.js --target claude
node install.js --target codex
node install.js --target antigravity
```

To uninstall:
```bash
node uninstall.js
```

---

## Usage in Chat (Claude, Codex, Antigravity)

1. Open any chat in **Claude Code**, **Codex**, or **Antigravity**.
2. Upload or attach your `.html` file.
3. Say: **"Convert this to Elementor"** (or *"isko elementor ma convert krdo"*).
4. The agent automatically runs the converter, validates the output, and gives you a ready-to-import `<filename>.elementor.json` file!

---

## Importing into WordPress Elementor

1. In WordPress, go to **Templates → Saved Templates → Import Templates** (or inside Elementor Editor, click the **Folder icon → Import Template**).
2. Upload the generated `.elementor.json` file.
3. Click **Insert** — every heading, paragraph, button, image, list, card, and container is natively editable in Elementor!

> **Note:** Make sure **Elementor → Settings → Features → Flexbox Container** is active (enabled by default in Elementor 3.16+).

---

## Direct CLI Usage

You can also run the converter directly from your terminal:

```bash
# Convert an HTML file
node bin/cli.js convert examples/sample-landing.html

# Custom output path and template title
node bin/cli.js convert page.html -o my-template.elementor.json --title "SaaS Landing Page"

# Validate an existing Elementor JSON file
node bin/cli.js validate my-template.elementor.json
```

Styles are read from inline `<style>` blocks, local `<link rel="stylesheet">` files and `@import` rules (paths are resolved relative to the HTML file). Remote stylesheets (`https://...`) and missing files are skipped, and the CLI prints a `Warning:` line for each so you know which styles are not in the template. When calling `convertHtmlToElementor()` from code, pass `{ baseDir }` to enable linked files; the result includes a `warnings` array.

---

## What Gets Converted to Native Editable Elementor Widgets?

| HTML Element | Elementor Element | Editable Properties |
| --- | --- | --- |
| `<section>`, `<header>`, `<footer>`, `<div>` (flex/grid) | `container` (Flexbox) | Direction, wrap, gap, justify, align, boxed/full width, padding, margin, background (color/gradient/image), border, radius, shadow, responsive tablet/mobile layout |
| `<h1>` – `<h6>` | `heading` | Title, HTML tag, color, font family/size/weight/line-height, alignment, responsive font sizes |
| `<p>`, inline text blocks | `text-editor` | Rich HTML content, text color, typography, alignment, spacing |
| `<button>`, styled `<a>` | `button` | Label, URL, external/nofollow, colors, gradient, typography, padding, border, radius |
| `<img>`, `<a><img></a>` | `image` | Image URL, alt text, width, border radius, custom link |
| `<ul>`, `<ol>` | `icon-list` | Editable list items, icons, links, text/icon colors, spacing |
| `<hr>` | `divider` | Color, weight, width |
| `<video>`, YouTube/Vimeo `<iframe>` | `video` | YouTube, Vimeo, or hosted URL |
| `<svg>`, `<form>`, `<table>`, `<canvas>` | `html` | Preserved safely as raw HTML (compatible with Elementor Free & Pro) |

---

## Running Tests

```bash
npm test
```
