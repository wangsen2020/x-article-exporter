# Changelog

## 2.10.1

- Simplified localized names and summaries after the store metadata review. Export, Copy Markdown and local author filtering remain available. No permission changes.

## 2.10.0

- Added one-click **Copy Markdown (Notion/Obsidian)** in the X post format menu and toolbar popup to copy clean Markdown directly to the clipboard.
- Added an **Author Filter** dropdown in the local archive (`options.html`) so users can quickly filter saved posts and articles by `@handle`.
- Updated extension titles and store summaries across all 7 locales to highlight 100% free usage without paywalls.

## 2.9.0

- Added a centered review prompt modal on X after 5 successful exports (repeating at most 3 times: 5th, 20th, and 35th exports).
- Included a 10-second hover-pausable countdown, top-right close button, backdrop/Escape dismissal, direct Chrome Web Store review link, and issue-feedback link.
- Supported light/dark X themes, RTL (`ar`) layout, and all 7 extension locales.

## 2.8.1

- Added the official **XExport** brand identity (`short_name: "XExport"`, updated all Chrome Web Store locale titles and summaries, added `zh_CN` locale strings, and updated the popup, visual guide, archive header, and README docs).

## 2.8.0

- Added optional on-demand Google Docs (`↗ Google Docs`) and Google Drive PDF (`↗ Google Drive (PDF)`) integration across the post format menu, popup, and local archive cards.
- Formatted exported Google Docs with narrow `36pt` margins and auto-fitted image widths (`720px` content frame), clickable quick-open toast links, and persistent cloud history links in Options.
- Added on-demand OAuth2 authorization (`identity` + non-sensitive `drive.file` scope) with clear recovery guidance if Drive API is not enabled.
- Redesigned the toolbar popup with compact status controls, a top-right Guide button, and a built-in 7-language interactive visual tutorial (`guide.html`) featuring red-box & arrow callout diagrams across all 7 export/import workflows.

## 2.7.1

- Open a localized welcome guide on xexport.goodexts.com on first install.
- Register a localized uninstall feedback page. Its address carries only the version, browser
  language, install date (when known) and fixed attribution parameters; no user identifiers.
- No new permissions.

## 2.7.0

- Grok Markdown: rewrite a long thread into a Markdown article with X's own Grok.
