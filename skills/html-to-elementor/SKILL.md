---
name: html-to-elementor
description: >-
  Convert an uploaded or local HTML file into a 100% editable Elementor Flexbox
  Container JSON template (.elementor.json) ready to import into WordPress
  Elementor. Use whenever the user uploads or references an HTML file and wants
  it converted to Elementor, Elementor JSON, or an editable WordPress/Elementor
  template.
---

# HTML to Elementor Converter Skill

Convert any HTML file into a clean, native, fully editable **Elementor 3.x Flexbox Container JSON** template (`.elementor.json`) that imports directly into WordPress Elementor.

## When to Trigger

Activate this skill whenever the user:
- Uploads or attaches an `.html` / `.htm` file and asks to convert it to Elementor
- Asks to turn HTML/CSS into an editable Elementor template or `.json` file
- Provides HTML code in chat and wants an Elementor-importable file

## Workflow

### Step 1: Locate or Save the Input HTML
- If the user uploaded/attached an `.html` file, use its file path directly.
- If the user pasted raw HTML directly into chat, save it to a temporary `.html` file (e.g., `input.html` in the current working directory).
- If the HTML links to a local external stylesheet (`<link rel="stylesheet" href="...">`) that exists next to the file, inline its CSS into a `<style>` block before converting so all styles are preserved.

### Step 2: Run the Converter CLI
Execute the converter script:

```bash
node "{{CLI_PATH}}" convert "<path-to-input.html>"
```

Optional flags:
- `-o "<output.elementor.json>"` — custom output path (default: `<name>.elementor.json` next to the input file)
- `--title "My Landing Page"` — override the Elementor template title
- `--type page|section` — template type (default: `page`)

### Step 3: Verify Output
The CLI automatically validates the generated JSON (unique 7-char hex IDs, valid `elType`/`widgetType`, non-empty `content`, top-level `container` structure).
Check the printed widget breakdown:
- Native editable widgets: `heading`, `text-editor`, `button`, `image`, `icon-list`, `divider`, `video`
- `html` widgets are only used as a safe fallback for raw `<svg>`, `<form>`, `<table>`, or `<canvas>` elements.

If the user asks for any visual tweaks after conversion (e.g., changing colors, fonts, spacing, or converting a specific section), you can edit the generated `.elementor.json` directly and re-validate with:

```bash
node "{{CLI_PATH}}" validate "<output.elementor.json>"
```

### Step 4: Deliver the File to the User
Provide:
1. The path/link to the generated `.elementor.json` file.
2. A brief summary of converted containers and native widgets.
3. Quick import instructions for WordPress Elementor:
   - Go to **WordPress Admin → Templates → Saved Templates → Import Templates** (or inside Elementor Editor: click the **Folder icon → Import Template**).
   - Upload the `.elementor.json` file and click **Insert**.
   - Make sure **Elementor → Settings → Features → Flexbox Container** is active (enabled by default in Elementor 3.16+).
