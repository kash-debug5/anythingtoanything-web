# Anything to Anything (ATA): design spec for the website

## Pages

| Page | What it holds |
| --- | --- |
| `/` | The converter, category pills, the tool grid, three ways to work, how files are handled |
| `/convert/`, `/heic-to-jpg/` and others like it | Drop any file, then pick what it should become. The named pages start with a pair chosen |
| `/<tool>/` | File button and sample, then the guide: three steps, answers, related tools |
| Workspace | Replaces the tool page once a file is open. Thumbnails left, options right, action at the foot |
| Result | Large download button, then tools that can take the result on |
| `/workflows/`, `/run/?flow=` | Build a chain of tools, and run one |
| `/help/`, `/security/`, `/about/` | Answers, file handling, background |
| `/pricing/` | One price, free, shown as a till receipt |
| `/privacy/`, `/terms/` | Plain-language pages with the date they last changed |
| `/me/` | Personal page, kept out of search engines |

The header holds Merge, Split, Compress, a Convert menu, an All tools menu, the finder (`/`) and My ATA.

Categories: Organize, Optimize, Convert to PDF, Convert from PDF, Edit, Security, Insights.

## Core workflow

`select -> arrange / set options -> processing -> result -> continue to another tool`

Five workspaces cover everything:

1. **Files**: one card per file, sortable (merge, compress, rotate, convert)
2. **Pages**: one card per page, selectable or sortable (split, remove, extract, organize)
3. **Stage**: one large page to place things on (edit, sign, redact, crop, forms)
4. **Compare**: two documents side by side
5. **Convert**: any mix of files left, target formats right. The formats are paper tabs in groups: the likely ones first,
   the rest under their kind. Only targets that every chosen file can reach are shown

Under the tabs, one sentence says what happens to the quality. Above the button, one line gives the size of a first-time
download. Both must match what the code does.

## Concept

Files are sheets of coloured copier paper. Converting a file means passing a sheet
through a seam: on one side it is one format, on the other side it is another.
Three things carry the idea and everything else stays quiet:

1. **The converter is the headline.** "Turn PDF into Word" fills the hero. Each half of
   the ground takes the paper colour of its format, and one sheet sits across the seam.
2. **Type that changes shape.** Anybody has a width axis from 50 to 150. Short words
   stretch and long words condense to fill the same space.
3. **Every tool has a paper colour**, used on its icon, its card on hover, its landing
   screen and its processing screen.

## Colour

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#f2f3f5` | Page |
| `--surface` | `#ffffff` | Cards, header, sidebar |
| `--line` | `#dcdee6` | Hairlines |
| `--ink` | `#15173a` | Headings, icon line work (blue-black ink) |
| `--ink-2` | `#4b4e70` | Body, descriptions |
| `--pen` | `#2233e6` | Primary action (ballpoint blue) |
| `--pen-soft` | `#e6e9ff` | Selection |

Paper stocks: pink `#ffb0c4` (PDF, Organize), sky `#9fd0ff` (Word), mint `#93e0b5` (Excel, Optimize),
tangerine `#ffab7a` (PowerPoint), canary `#ffdb57` (JPG, Insights),
lilac `#cdbcff` (Text, Edit), aqua `#8fdde0` (Markdown, Security), buff `#e8d6ab` (HTML, PDF/A).
Text on any stock is `--ink`.

## Typography

- Display: Anybody Variable (weight and width axes), for the hero, page titles and wordmark
- Text: Hanken Grotesk Variable. Both are self-hosted

| Role | Value |
| --- | --- |
| Family | Anybody, Hanken Grotesk |
| Headline | Up to 150px, 800 or heavier, stretched to fit |
| Subtitle | 19/1.55 |
| Card title | 17/1.25, 650 |
| Body | 16/1.55 |
| File button | 24, 650 |

## Spacing, shape, grid

4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96.

| Part | Value |
| --- | --- |
| Header | 64px, sticky |
| Tool grid at 1440 | 6 columns |
| Grid gap, page gutters | 12px, 32px (16px on phones) |
| Tool card | Radius 16 |
| File button | 84px high, radius 14, 48px side padding |
| Header button | Radius 8 |
| Phone grid | 2 columns, icon above title |

- Grid: 6 columns at 1280+, 4 at 960+, 3 at 700+, 2 below. Paper sheets have a 2px radius and a folded corner
- Sidebar 380px. Under 900px it becomes a bottom sheet with the action always visible

## Motion

- Hero: the seam sweeps across the sheet when a format changes. It cycles until first touched
- Opening a tool: the card's icon grows into the tool page's icon (View Transitions)
- Processing: the sheet feeds through the seam as progress advances
- All of it is removed under `prefers-reduced-motion`

## The guide under each tool

- The first screen stops 88px short of the window's height, so the guide's heading shows and invites a scroll
- Steps are three sheets with a folded corner in the tool's paper colour, numbered because their order matters
- Answers sit beside their heading on wide screens. Tool names inside them are links
- Every sentence must be true of that tool, including what it cannot do

## Accessibility

- The file button is a native input, so it works by keyboard and before the scripts have loaded
- Text contrast at least 4.5:1, visible focus ring, 44px touch targets on phones
- Sorting works by pointer, touch and keyboard. Reduced motion is respected
