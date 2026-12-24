# ⚡ Moonlite

**Ultra-lightweight, zero-memory-leak web interface for Klipper 3D printers.**

Built on a **Sovol SV06 ACE** but usable with any Klipper + Moonraker printer, and aimed at embedded slicer webviews (like OrcaSlicer's Device tab), Moonlite delivers a Mainsail-style user experience with a deliberately small runtime footprint: no polling loops, bounded buffers and no charting libraries.

![Moonlite dashboard: print status with recent files, temperatures, toolhead jog, extruder, camera, fans, Spoolman and G-code console](./docs/images/dashboard.webp)

---

## 🚀 Why Moonlite?

When monitoring long 3D prints via OrcaSlicer's built-in browser or macOS WebKit tabs, full-featured interfaces like Mainsail or Fluidd have been observed (on the author's setup) to grow to several GB of RAM over a long print, causing system-wide lag.

Moonlite is written from the ground up in **Svelte 5** and **TypeScript**:

* **Leak-Resistant Visuals**: Native HTML5 Canvas for temperature curves (bounded 60-sample buffer) and plain SVG for the status donut and activity charts. No Chart.js, no ApexCharts, no D3.js.
* **On-Demand Camera**: The camera is off by default. When turned on it either refreshes a JPEG snapshot every 2 seconds or shows the live MJPEG stream.
* **Tiny Footprint**: The JS loaded at start is **~112 kB gzipped**; plugins (camera, Spoolman, system, maintenance, history, bed mesh, calibration) are separate chunks loaded only when enabled and shown.

---

## ✨ Features at a Glance

* **Customizable Dashboard**: 4, 3, 2 or 1 columns by available width. **Customize dashboard** (Settings) lets you drag cards between columns and hide them, separately for every column count; a click on a card header collapses it. Layouts are stored on the printer and shared by every browser.
* **Built-in Plugins**: Camera, Spoolman, System, Maintenance, History, Bed Mesh and Calibration can be switched off in Settings; a disabled plugin is never downloaded, and the Spoolman and camera cards hide themselves on printers without the Moonraker `spoolman` component or a webcam.
* **Dynamic Standby Mode**: When printer is idle, automatically displays the **5 newest uploaded G-code files** with full slicer metadata, filament usage, and instant 1-click print buttons.
* **Active Print Monitor**: Centered 3D model render thumbnail, circular progress, layer progress, an ETA corrected by how long the last prints really took, speeds, and extrusion flow.
* **Preparation Steps & Messages**: See whether the printer is heating, cleaning the nozzle or probing the bed before a print, and the `M117` texts of your macros.
* **Cancel a Single Part**: A map of the bed shows the labelled parts of the running print; click the one that came loose and the others keep printing (`EXCLUDE_OBJECT`).
* **Pause at a Layer**: Stop before a chosen layer to insert a nut or a magnet, or start a filament change there.
* **Completed Print Actions**: Mainsail-style 🧹 **Clear (Reset)** button (`SDCARD_RESET_FILE`) and 🖨️ **Reprint** button.
* **Spoolman Integration**: Live active filament tracking with an authentic 3-spoke vector spool graphic reflecting real filament hex color, remaining weight/length, and recommended nozzle/bed temperatures. Pick the active spool from the list; before a print Moonlite warns when it holds too little filament or another material.
* **Tab Title & Sounds**: Print progress and time left in the browser tab title, and a short sound when a print ends, pauses or fails.
* **Maintenance Reminders**: Jobs like lubricating the rails, counted in print hours, with a reminder in the header when one is due.
* **Print History Tab**: Mainsail-style statistics with KPI summary, Donut completion rate, daily activity bars, filament by month and material with its cost (prices from Spoolman), searchable table, photos of the finished parts (taken by HelixScreen), and 1-click reprint/delete.
* **Calibration**: Bed screws drawn on a bed map with the turns they need, PID tuning for every heater, and input shaper tests with a comparison table.
* **Toolhead & Babystepping**: Jog buttons, live Z-offset adjustments (`±0.005` … `±0.05 mm`) that can be saved to the config, live acceleration and speed limits, and a Print Lock that blocks moves, homing, motors-off and calibration macros during a print.
* **Flow & Pressure Advance**: Flow rate (`M221`) slider with ±1% steps and live pressure advance / smooth time editing (`SET_PRESSURE_ADVANCE`), usable while printing.
* **Macros**: Pick the printer's macros you want as buttons and put them in order; macros with parameters open a small form with their defaults.
* **Checks Before a Print**: A warning when the file is sliced for another nozzle, printer model or material, or needs more filament than the spool has.
* **Filament Sensor**: Switch the runout sensor on and off; a print start warns when it sees no filament.
* **G-code Console**: Real-time terminal with command history.
* **Folders**: Sort G-code files into folders, rename and move them.
* **File Clean-up**: Find the G-code files nobody printed for months and delete them together.
* **Drag & Drop Upload**: Drop G-code files anywhere on the page; progress and cancel included.
* **Bed Mesh Heatmap**: 2D bed mesh heatmap with profile switching and 1-click calibration.
* **Configuration Editor**: Integrated editor for `printer.cfg` and other config files with search, Save and Save & `FIRMWARE_RESTART`. It shows the changed lines before saving and keeps copies to go back to. Also a panel to download the log files.
* **Multilingual (i18n)**: English (EN), Русский (RU), Polski (PL), and strict classical Biełaruskaja Łacinka (BE) with an SVG globe selector.
* **Several Printers**: A printer switcher in the header with the live state of every printer (printing %, idle, offline). The list is stored in the Moonraker database of the printer that serves the page, so an address is entered once and shows up in every browser; `?printer=<id>` in the URL pins a tab or a bookmark to one printer.
* **Updates**: See what is new in Klipper, Moonraker and other programs, update them one by one and go back when an update went wrong.
* **Safety Lock & Emergency Stop**: Emergency stop (`M112`) in the header acts on the first click, without a confirmation dialog. Afterwards a banner offers the restart of Klipper; the System card can also reboot or shut down the computer of the printer.

---

## 🛠️ Quick Start

### 1. Requirements
* Node.js 18+ (tested on Node 20 & 22)
* Any printer running Klipper + Moonraker (e.g. Sovol SV06 ACE)

### 2. Local Development
```bash
git clone https://github.com/hexc0de/moonlite.git
cd moonlite
npm install
npm run dev
```
Open `http://localhost:5173/` in your browser. In development the UI connects directly to Moonraker on port 7125 of the host given by `VITE_PRINTER_HOST` (copy `.env.example` to `.env.local`), or of the page's own host. Other printers are added from the printer switcher in the header.

> Talking to Moonraker directly from `localhost:5173` is a cross-origin request: add the dev origin to `cors_domains` in `moonraker.conf` if the connection is refused.

### 3. Production Build
```bash
npm run build
```
Builds the static application to `dist/`.

### 4. Type Check
```bash
npm run check
```

---

## 🚢 1-Click Deployment to Printer

Deploy Moonlite directly to your printer's Nginx server alongside Mainsail without interrupting active prints:

```bash
cp deploy.example.sh deploy.sh   # once; deploy.sh is gitignored, so set your own defaults in it
./deploy.sh 192.168.1.50
```

The script:
1. Builds the latest production bundle.
2. Synchronizes files via `rsync` to `/home/<user>/moonlite`.
3. Configures and enables an isolated Nginx site on **port 81** (from the template [`nginx/moonlite.conf`](./nginx/moonlite.conf)) that also proxies Moonraker (`/websocket`, `/server`, …) and the webcam (`/webcam/`), so the UI talks to the printer through its own origin — no CORS setup needed.
4. Reloads Nginx (`sudo systemctl reload nginx`).

Pass the printer address as an argument (or `PRINTER_HOST`) and override `PRINTER_USER` (default `pi`), `REMOTE_DIR`, `NGINX_PORT`, `MOONRAKER_UPSTREAM`, `WEBCAM_UPSTREAM` via environment variables, or change the defaults in your local `deploy.sh`.

Access your printer:
* **Moonlite**: `http://<printer-ip>:81/`
* **Mainsail** (untouched): `http://<printer-ip>/`

To use Moonlite in **OrcaSlicer**, simply set your printer's UI URL to `http://<printer-ip>:81/` in the device connection settings.

---

## 🖨️ Several Printers
Click the printer name in the header, then **Add printer**, and enter the IP or host name of another Moonraker (port 80 by default, so its own nginx serves the API and the webcam). The browser only lets Moonlite talk to another printer if that printer's Moonraker allows the page's origin. Add it to the other printer's `moonraker.conf` and restart Moonraker:

```ini
[authorization]
cors_domains:
    http://<printer-that-serves-moonlite>:81
```

Opening Moonlite through a `.local` host name works without this step when the other printer already lists `*.local` (the Moonraker default for Mainsail/Fluidd installs).

---

## 📖 In-Depth Documentation

Detailed guides and technical references are available in the [`docs/`](./docs/) directory:

* 🏗️ [**Architecture & Design Philosophy**](./docs/ARCHITECTURE.md): The WebKit memory problem and how the Svelte 5 client is built.
* 🚀 [**Deployment Guide**](./docs/DEPLOYMENT.md): Detailed Nginx and SSH configuration.
* 📋 [**Feature Reference**](./docs/FEATURES.md): Comprehensive breakdown of all components and tabs.
* 🔌 [**Moonraker & Spoolman API Integrations**](./docs/API_INTEGRATIONS.md): JSON-RPC, WebSockets, and Spoolman endpoints.

---

## 📄 License

[MIT](./LICENSE) © Dzianis Tytsik. Designed and crafted for the 3D printing community.

Bundled icons: [Lucide](https://lucide.dev) (ISC) and [Material Design Icons](https://pictogrammers.com) (Apache 2.0); notices in [`src/lib/icons.ts`](./src/lib/icons.ts).
