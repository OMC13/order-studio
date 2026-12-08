<p align="center"><img src="docs/icon.png" width="120" alt="Order Studio logo"></p>
<h1 align="center">Order Studio</h1>
<p align="center"><b>A local, private workspace for freelancers and creative studios on Windows.</b><br>
Clients · projects · tasks · Kanban boards · quick notes · finance · invoices with your signature & stamp · a visual work map · works with Claude.</p>

<p align="center">
  <a href="https://github.com/OMC13/order-studio/releases/latest"><img src="https://img.shields.io/github/v/release/OMC13/order-studio?label=download&color=3525CD" alt="Latest release"></a>
  <a href="https://github.com/OMC13/order-studio/releases"><img src="https://img.shields.io/github/downloads/OMC13/order-studio/total?color=6A2EE8" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-2E9BFF" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license">
  <a href="https://ba9chich.com/en/omarcherifx33"><img src="https://img.shields.io/badge/support-Ba9chich-e8557a" alt="Support on Ba9chich"></a>
</p>

## ⬇️ Download

<table align="center">
  <tr><th>Version</th><th>Download</th><th>Requirements</th></tr>
  <tr>
    <td><b>⭐ Installer (recommended)</b><br><sub>Installs in seconds, no admin rights, updates itself</sub></td>
    <td align="center"><a href="https://github.com/OMC13/order-studio/releases/latest/download/OrderStudio-Setup-x64.exe"><img src="https://img.shields.io/badge/Download-Setup%20.exe-3525CD?style=for-the-badge&logo=windows&logoColor=white" alt="Download the installer"></a></td>
    <td>Windows 10 / 11 (64-bit)</td>
  </tr>
  <tr>
    <td><b>Portable</b><br><sub>Unzip and run <code>OrderStudio.exe</code>, nothing installed</sub></td>
    <td align="center"><a href="https://github.com/OMC13/order-studio/releases/latest/download/OrderStudio-Portable-x64.zip"><img src="https://img.shields.io/badge/Download-Portable%20.zip-555E6B?style=flat-square&logo=windows&logoColor=white" alt="Download the portable version"></a></td>
    <td>Windows 10 / 11 (64-bit)</td>
  </tr>
  <tr>
    <td><b>Source code</b><br><sub>For developers only</sub></td>
    <td align="center"><a href="https://github.com/OMC13/order-studio/archive/refs/heads/main.zip"><img src="https://img.shields.io/badge/Download-Source%20.zip-555E6B?style=flat-square&logo=github&logoColor=white" alt="Download the source code"></a></td>
    <td>Node.js 22</td>
  </tr>
</table>

<p align="center"><sub>Not sure? Take the <b>purple button</b>. Then open the file and follow the steps.<br>
Windows may say <i>“Windows protected your PC”</i> the first time, because Order Studio isn't signed with a paid certificate: click <b>More info → Run anyway</b>.</sub></p>

<p align="center">
  <img src="docs/screenshot-dashboard.png" width="49%" alt="Dashboard (light)">
  <img src="docs/screenshot-workmap.png" width="49%" alt="Work map (dark)">
</p>

<p align="center">Created by <b>Omar Chereef</b>, a designer and motion designer from Tunisia who builds tools with AI.</p>

---

## ✨ What's inside

### 🧭 Everything about your work, in one place
- **Clients** with photo or icon, contacts, social links, tax ID and a local folder — status updates itself (*Potential → Active → Inactive*).
- **Projects** with type, price, deadline, priority, cover, links and files. Status is automatic: *Active* while tasks are open, *Completed* when they're done.
- **Tasks** as a board, a list or a timeline, with priorities and due dates.
- **Custom sort orders** saved by name, multi-select, long-press, right-click menus on everything.

### 🗺️ Work map
A living map of your clients, their projects, tasks and notes. Zoom with the wheel, pan with the middle button (or Ctrl + drag), **drag anything to rearrange it**, box-select several items, show everything or only clients / projects / tasks / notes, and click an item to see its details on the side. A mini map keeps you oriented when you have many clients.

### 🗂️ Kanban boards linked to projects
Trello-style boards with labels, checklists, covers and due dates. Link a board to a project and its **tasks become cards**: drop a card in *Done* and the task is completed automatically.

<p align="center">
  <img src="docs/screenshot-board.png" width="49%" alt="Board linked to a project">
  <img src="docs/screenshot-notes.png" width="49%" alt="Quick notes">
</p>

### 📝 Quick notes
Sticky notes with colours, pins and *important* flags. Tag a client, a project or a task with **@**, and important notes show up on the dashboard.

### 🧾 Invoices with your signature & stamp
Create invoices for a client or project in a clean A4 layout (French or English): number and barcode, client box with tax ID, lines with VAT, totals, **amount in words**, and your **signature and stamp placed automatically**. Export to **PDF** in one click; marking an invoice *Paid* records the payment in Finance.

### 💰 Finance
Income by **day, week or month**, payments with status (received, pending, overdue), revenue by service type and top clients.

<p align="center">
  <img src="docs/screenshot-invoice.png" width="49%" alt="Invoice editor with live preview">
  <img src="docs/screenshot-finance.png" width="49%" alt="Finance (dark)">
</p>

### 🎛️ Your dashboard, your way
Show, hide, reorder and resize the dashboard blocks: key numbers, timeline, up next, important notes, active and potential clients (circle view).

### 🤖 Works with Claude (MCP)
*Settings → Connect to Claude* adds Order Studio to Claude Desktop. Then you can ask things like *“raise the price of all of Lina's active projects by 10%”*, *“use the photos in D:\Clients\Photos as client pictures”* or *“read D:\Freelance and create the clients and projects you find”*. Every change goes through the app's own rules and appears live.

### 🔄 Always up to date
Order Studio checks this repository's releases and shows an **Update** button when a new version is out. One click downloads and installs it, with no administrator rights needed. Your data is kept.

### 🔒 Local and private
No account, no cloud. Everything lives in one SQLite file in `%APPDATA%\Order Studio\data`, with a daily backup of the last 7 days. English, Français and العربية (RTL), light and dark themes, a custom title bar.

---

## 💜 Support Order Studio
Order Studio is free and open source, and I build it in my spare time. If it helps you, you can support its development with a small tip on **[Ba9chich](https://ba9chich.com/en/omarcherifx33)**. Every bit helps me keep improving it and building more free tools.

You can also ⭐ **star this repository**, report bugs, suggest ideas in [Issues](https://github.com/OMC13/order-studio/issues), and share Order Studio with a friend.

---

## 🛠️ Build from source
Requirements: Node.js 22+ (and NSIS to build the installer).

```bash
npm run setup             # install everything (root + client)
npm run dev               # run in the browser (API on :3000, UI on :5173)
npm run app               # run the desktop app
npm run dist:win          # → dist/Order Studio/OrderStudio.exe (portable)
npm run dist:installer    # → dist/OrderStudio-Setup-x.y.z-x64.exe (needs NSIS: choco install nsis / apt install nsis)
```

**Releasing:** raise `version` in `package.json` and push to `main`. The GitHub Action builds the installer and the portable zip, creates the tag and publishes the release (with the text from `RELEASE_NOTES.md`). Every installed copy of Order Studio then gets an update notification.

```
Electron (main) ─ starts ─► Express API on 127.0.0.1 ─► SQLite (node:sqlite)
   ├─ updater.js   GitHub Releases updates                  ├─ routes/   clients, projects, tasks, boards, notes, finance, invoices…
   └─ window       React + Vite UI (client/)                └─ events    live refresh (SSE)
MCP server (mcp/) ─ HTTP ─► the same local API   (Claude Desktop)
```
The local API listens only on `127.0.0.1`.

## Credits
Created by **Omar Chereef** · [Ba9chich](https://ba9chich.com/en/omarcherifx33) · [Instagram](https://www.instagram.com/omar_chereef/) · [TikTok](https://www.tiktok.com/@omar_chereef)

Built with [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vitejs.dev/), [Tailwind CSS](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion/), [dnd kit](https://dndkit.com/), [Recharts](https://recharts.org/), [Lucide](https://lucide.dev/) and the [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk).

## License
MIT © Omar Chereef
