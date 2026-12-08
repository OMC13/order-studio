# Order Studio

Local-first project, client & finance manager for freelancers — the rebuild of **Ordio**.
Everything runs on your computer: an Express + SQLite server and a React interface. No account, no cloud.

## Install (desktop app)

Run **`OrderStudio-Setup-2.0.0-x64.exe`**. It installs for your Windows account only (no admin rights), adds Start-menu and desktop
shortcuts and an uninstaller. Your data lives in `%APPDATA%\Order Studio\data` and is kept when you update or uninstall.
To bring your old Ordio data in: **Settings → Import from Ordio**.

Build it yourself (Node.js 22.13+; NSIS for the installer):

```bash
npm run setup
npm run dist:win        # → dist/Order Studio/OrderStudio.exe (portable folder)
npm run dist:installer  # → dist/OrderStudio-Setup-x.y.z-x64.exe
npm run app             # run the desktop app from source
```

## Run it in the browser (development)

**Windows — double-click `start.bat`.** The first run installs packages and builds the interface, then opens
http://localhost:3000.

Or from a terminal:

```bash
npm run setup      # install server + interface packages (first time)
npm run build      # build the interface
npm start          # → http://localhost:3000
```

While developing (hot reload on http://localhost:5173):

```bash
npm run dev
```

## Bring your Ordio data over

Your old database and uploaded images stay in the Ordio folder. To copy them in (Order Studio sits next to `Ordio`):

```bash
npm run import-ordio
# or with a custom path:
npm run import-ordio -- "D:\Home\Coding Projects\Ordio"
```

The schema is the same, so clients, projects, tasks, payments, links, files, saved sort orders and toolbar layouts all carry over.
Want sample data to play with instead? `npm run seed-demo` (only runs on an empty database).

In development, data lives in `server/data/` (database + uploads) — back it up.

The database uses Node's built-in `node:sqlite` (Node 22.13+), so there is no native module to compile.

## Connect Claude (MCP)

Order Studio ships an MCP server so Claude Desktop can work on your data — e.g. *"raise the price of all of Lina's active projects by 10%"*, *"use the photos in D:\Clients\Photos as client pictures"*, *"read D:\Freelance and create the clients and projects you find"*.

1. Open **Settings → Connect to Claude** and click **Connect Claude Desktop** (it writes the `order-studio` entry into `claude_desktop_config.json`; a `.bak` copy is kept).
2. Restart Claude Desktop. Keep Order Studio open (Claude starts it if it isn't).

Tools: overview, clients / projects / tasks / notes / payments / invoices / boards (list, get, create, update, delete), bulk project updates (price set / add / %), client photo & project cover from a local image, read-only folder listing. Every change goes through the app's own API, so automatic statuses still apply and open windows refresh live.

Dev: `node mcp/server.js` (needs the app running). Packaged builds use `resources/mcp/order-studio-mcp.cjs` via `OrderStudio.exe` in Node mode.

## Releases & updates

The app checks GitHub Releases of `OMC13/order-studio` (on start, then every 6 hours, or *Settings → Check for updates*). When a newer version exists, a **Update** button appears in the top bar: it downloads the installer and installs it silently, then reopens the app. Your data in `%APPDATA%\Order Studio` is never touched.

To publish a new version:

```bash
# 1. bump "version" in package.json (e.g. 2.2.1), then
git add . && git commit -m "Order Studio 2.2.1"
git push
git tag v2.2.1
git push origin v2.2.1
```

The *Release* workflow (`.github/workflows/release.yml`) builds `OrderStudio-Setup-<version>-x64.exe` on Windows and attaches it to the release.

## What's inside

| Area | Features |
|---|---|
| **Quick notes** | Fast notes with `@` tags for clients (with their photo), projects and tasks · important notes shown on the dashboard · pin, colours, search, filter by client · client pages show their notes |
| **Boards** | Trello-style boards: lists and cards you drag between lists, reorder lists, labels, due dates, checklists, client, cover, description · link a board to a project · star boards |
| **Dashboard** | Important notes, greeting, live stats, project timeline by deadline, "Up next" task stream with focus by client or project, active clients |
| **Projects** | Cards / compact / list / **board (drag between statuses)** · status, priority & type filters with counts · sort by name, date, deadline, tasks, progress, price · drag cards to create a custom order and save / update / delete named orders · long-press or *Select* for bulk delete · side drawer preview · spotlight project |
| **Project page** | Progress, brief, task breakdown (to do / done), files with preview (image, video, audio, PDF, editable text), links, payments, quick info, client folder, notes (Ctrl+S) |
| **Clients** | Cards / avatars / list · status filter · sort incl. lifetime value · custom orders · bulk delete · drawer · open local folder in Explorer |
| **Client page** | Profile, socials, stats, portfolio value, their projects with search / filter / sort / view |
| **Tasks** | Board (drag to complete) / list / timeline (overdue, today, this week, later…) · filters · project filter · bulk delete · productivity pulse |
| **Finance** | Income, pending, overdue, portfolio value · 12-month revenue chart · revenue by service type · distribution · top clients · payment history with record / edit / delete |
| **Everywhere** | Ctrl+K command palette, deadline notifications (48h), light & dark themes, English / Français / العربية (RTL), currency setting, customizable toolbars with saved layouts |

Automatic status rules are unchanged from Ordio: projects become Active / Completed / Inactive from their tasks
(Postponed and Canceled are manual), and client status follows their projects.

## Structure

```
server/            Express API + SQLite (routes/, database/)
client/src/
  components/      ui kit, layout, modals, drawers, cards, collection tools
  pages/           Dashboard, Projects, ProjectDetail, Clients, ClientDetail, Tasks, TaskDetail, Finance
  i18n/            translations (en, fr, ar)
  lib/             api, hooks, utils, constants, project types
scripts/           import-ordio, seed-demo
```
