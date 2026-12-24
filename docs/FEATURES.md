# Moonlite Feature Reference

Moonlite covers the everyday Mainsail features with a much smaller browser footprint.

---

## 1. Dashboard (`src/lib/components/Dashboard.svelte`)

The dashboard uses 4, 3, 2 or 1 columns depending on the width of the content area (≥ 1700, ≥ 890, ≥ 700 px, narrower). The default layout of every column count is balanced so the columns end at about the same height; the diagram below is the 3-column default.

* **Customize dashboard** (Settings → Dashboard) switches to edit mode: every card becomes a tile that can be dragged between columns (mouse anywhere on the tile, touch by the grip so the page still scrolls), the eye button or the *Hidden cards* tray hides it, **Reset** returns this column count to the default.
* Each column count keeps its own layout. Cards added later (a newly enabled plugin) go to the shortest column.
* A click on the empty part of a card header collapses the card to its header; its buttons keep working.
* Layouts, collapsed cards and plugin switches are stored in the Moonraker database (`moonlite` namespace, key `settings`) of the printer that serves the page, with a copy in `localStorage`. A browser writes only the parts it changed and reads the rest again when its tab comes to the front, so an old tab does not undo changes made elsewhere.

### Plugins (`src/lib/plugins.svelte.ts`)

| Plugin | Brings | Needs |
| :--- | :--- | :--- |
| Camera | Camera card | An enabled webcam in Moonraker (added in Mainsail/Fluidd or as `[webcam]` in `moonraker.conf`), or an address saved in the card earlier |
| Spoolman | Spoolman card | Moonraker `spoolman` component |
| System | System card, header warnings, versions pane in Configuration | — |
| Maintenance | Maintenance card, header reminder | Moonraker `history` component |
| History | History tab | — |
| Bed Mesh | Bed Mesh tab | — |
| Calibration | Calibration tab | — |

Plugins are switched on and off in Settings → Plugins. Their components are separate chunks: a disabled plugin, or a card hidden in the current layout, is never downloaded.

```
+-----------------------------------------------------------------------------------------+
| [Header]: Status | Printer Switcher | Language Menu | Print Lock | Emergency STOP        |
+-----------------------------------------------------------------------------------------+
| [Sidebar] | Col 1 (Status & Toolhead) | Col 2 (Temps, Fans, Spool) | Col 3 (Extruder, Cam, Log) |
|           |                           |                            |                            |
| 📊 Dash   | [StatusCard] (Standby/Act)| [TempCard] (Canvas Graph)  | [ControlsCard] (Extruder)  |
| 📁 Files  | [JogCard] (Toolhead & Z)  | [MiscCard] (Fans & Lights) | [CameraCard] (On-demand)   |
| ⏱️ History|                           | [SpoolmanCard] (3-Spoke)   | [ConsoleCard] (G-code)     |
| 🗺️ Mesh   |                           |                            |                            |
| ⚙️ Config |                           | [MacrosCard] (Buttons)     |                            |
+-----------------------------------------------------------------------------------------+
```

---

## 2. Core Dashboard Widgets

### 2.1. StatusCard (`src/lib/components/StatusCard.svelte`)
Adapts dynamically based on Klipper's print state:

* **Standby Mode (Printer Idle)**:
  - Hides empty telemetry grids and old print models.
  - Automatically loads and displays the **5 newest uploaded G-code files**.
  - Shows 3D preview thumbnail, filename, filament length/weight, and estimated print duration.
  - Includes a 1-click **Play / Start Print** button for instant print execution.
* **Active Print Mode (`printing`, `paused`)**:
  - Displays the enlarged 3D render thumbnail (190px centered preview with drop shadow).
  - Displays circular progress percentage and estimated time of arrival (ETA). The time (`src/lib/printTime.ts`) is the slicer's estimate corrected by the median of the last 30 finished prints, plus the usual preparation before the first extrusion. Near the end the place in the file takes over, so the time left does not reach zero early.
  - **Preparation**: until the first extrusion the card says what the printer is doing (homing, heating with the temperatures, cleaning, Z tilt, bed mesh). The step comes from HelixScreen's `HELIX_PHASE_…` macros (`_HELIX_STATE`); without them only the heating is recognised.
  - Displays layer progress (e.g. `Layer 72 of 201`; from `SET_PRINT_STATS_INFO` when the slicer emits it, otherwise estimated from Z), print speed %, and extrusion flow %.
  - **Parts on the bed** (`PartsMap.svelte`), when the file labels two or more objects (`EXCLUDE_OBJECT_DEFINE`, needs `[exclude_object]` in `printer.cfg`): a map of the bed and a list of the parts with the one being printed and the cancelled ones marked. A click on a part, after a confirmation, sends `EXCLUDE_OBJECT NAME=…` and the rest of the job goes on. For the last remaining part the whole print is cancelled instead, because Klipper would otherwise run the file to its end without printing. The section can be collapsed.
  - Header actions:
    - `⏸ Pause` when printing.
    - `▶️ Resume` and `⏹ Cancel Print` when paused.
* **Messages of the printer**: the text of the last `M117` in every mode, with a button that clears it on the printer too, and Klipper's reason when a print ends with an error.
* **Pause at a layer** (`LayerPause.svelte`): stops before a chosen layer or at the next one, to insert a nut or change the colour; with an `M600` macro it can start a filament change instead. It uses `SET_PAUSE_AT_LAYER` / `SET_PAUSE_NEXT_LAYER` of `mainsail.cfg` (hidden on printers without them), so it works with the page closed. A pause left over from the last print is also shown while idle, where it can be removed.
* **Complete / Cancelled Mode**:
  - Displays 🧹 **Clear (Reset)** button: sends `SDCARD_RESET_FILE` to Klipper to return the interface to Standby mode.
  - Displays 🖨️ **Reprint** button: starts the same file again with one click.

### 2.2. SpoolmanCard (`src/lib/components/SpoolmanCard.svelte`)
Placed at the bottom of Column 2 (under Fans and Macros):
* Connects directly to the Spoolman database via Moonraker's proxy.
* Visual presentation modeled after Mainsail:
  - Top tag: `#{spool_id} | {VENDOR_NAME}`
  - Filament title: Bold filament name (e.g. `PETG White`)
  - Subtitle: Material, remaining weight, full spool weight (`net_weight`, else `filament.weight`, else `initial_weight`; in Spoolman 1.x `initial_weight` includes the empty spool), and remaining length (e.g. `PETG | 565g / 1kg | 191m`). Fields Spoolman does not report are hidden.
  - **Authentic 3-Spoke Spool Graphic**: An SVG spool with 3 curved windows cut into the flange displaying the exact filament hex color (`#F5F5F5`).
  - Remaining filament progress bar.
  - Recommended Nozzle and Bed temperatures (e.g. `255°C / 80°C`).
* **Choose spool** (pencil in the header): searchable list of all spools, last used first, empty ones at the end. A click makes a spool active in Moonraker (`server.spoolman.post_spool_id`), which then books the used filament on it; "No spool" stops the booking.
* **Check before a print**: every print start asks first and says when the print will be done. The question warns when the active spool has less filament left than the slicer's weight for the file, or when the file is sliced for another material. It also warns when the filament sensor is on and sees no filament, when the file is sliced for another nozzle than `nozzle_diameter` in `printer.cfg`, and when it is sliced for a printer model none of the finished prints used (from 5 prints on). A Spoolman that does not answer within 3 s is ignored.

### 2.3. TempCard (`src/lib/components/TempCard.svelte`)
* Monitors Extruder, Heater Bed, and every `temperature_sensor` / `temperature_host` the printer defines.
* Preset buttons per heater, `PLA (210/60)`, `PETG (235/75)` and `ABS (250/105)` by default, and `OFF`. The pencil in the card header opens an editor for names and temperatures (a heater left empty gets no button); the presets are stored with the other settings and are the same for all printers.
* **Canvas Chart**:
  - 60 samples taken every 2 seconds (≈ 2 minutes of history).
  - Direct 2D canvas drawing, sharp on HiDPI screens.
  - The canvas is cleared and repainted on every sample.

### 2.4. JogCard (`src/lib/components/JogCard.svelte`)
* Toolhead coordinate readout (X, Y, Z).
* Jog rows: X/Y `±1`, `±10`, `±100 mm`; Z `±0.1`, `±1`, `±25 mm`.
* Homing buttons: `ALL (G28)`, `X`, `Y`, `Z`, `Z-TILT` (only with a `[z_tilt]` section in the config), `M84 (Motors Off)`.
* Live Babystepping (Z-Offset): `±0.005`, `±0.01`, `±0.025`, `±0.05 mm`, with the current offset next to the title.
* **Save** adds the current offset to the config (`Z_OFFSET_APPLY_PROBE`, or `Z_OFFSET_APPLY_ENDSTOP` when Z homes on a physical endstop). It works during a print, so an offset found on the first layer is kept even if the end macro resets it; writing it to `printer.cfg` waits until the print is over (see below).
* Speed factor slider (20% – 250%, applied on release).
* Live acceleration and speed limits (`MotionLimits.svelte`, `SET_VELOCITY_LIMIT`), capped at the values of `[printer]` in the config; the arrow button restores those. Slicers usually set the acceleration throughout the file, so during a print that field holds only until the next such line, which the card says; the speed limit stays.
* Interlocked with the **Print Lock**: moves and homing are disabled while printing (allowed while paused); `Z-TILT` and `M84` are disabled while printing or paused.

### 2.5. ControlsCard (`src/lib/components/ControlsCard.svelte`)
* Clean extruder controls card dedicated to extrusion flow, pressure advance and manual feed:
  - Flow rate (`M221`) slider: 50% – 150%, applied on release, plus ±1% buttons; works during a print.
  - Pressure advance: the advance and smooth time of the active extruder, live from Klipper. Edits stay a draft (marked "not applied") until ✓ or Enter sends `SET_PRESSURE_ADVANCE ADVANCE=… SMOOTH_TIME=…`; ✕ or Esc discards them. Values outside Klipper's limits (smooth time 0–0.2 s) cannot be applied. The change lasts until a Klipper restart.
  - Filament length presets: 1, 5, 10, 25, 50 mm.
  - Feedrate presets: 1, 2, 5, 10 mm/s.
  - Manual `Retract` and `Extrude` buttons (locked during active printing).

### 2.6. CameraCard (`src/lib/components/CameraCard.svelte`)
* Keeps the camera out of the way until needed:
  - Default state is **OFF**.
  - **Snapshot mode**: refreshes a single JPEG every 2 seconds instead of keeping a stream open.
  - **Live Stream mode**: shows the MJPEG stream; turning the camera off closes it.
  - The source path is editable; the snapshot URL is derived from it (`action=stream` → `action=snapshot`).

### 2.7. ConsoleCard (`src/lib/components/ConsoleCard.svelte`)
* Real-time G-code terminal for Moonraker and Klipper.
* Command input with history and shortcut pills (`STATUS`, `M105`, `GET_POSITION`, `M115`).
* Log limited to 100 messages with auto-scroll toggle and clear button.

### 2.8. MacrosCard (`src/lib/components/MacrosCard.svelte`, `MacroPicker.svelte`, `src/lib/macros.svelte.ts`)
* Buttons for the commands you choose: the printer's own `gcode_macro` sections plus three built-ins (`Z-TILT`, bed mesh calibration, motors off), which are the default selection.
* The pencil in the header opens the picker: search, checkboxes, and arrows that set the button order. The choice is stored per printer with the other settings in the Moonraker database.
* Not listed: macros whose name starts with `_` and macros that override a command (`rename_existing`).
* Parameters are read from the macro's template (`params.NAME`, `params['NAME']`). Such a button ends with `…` and opens a form; a literal `default(…)` is shown as the placeholder, and a field left empty is not sent, so the macro's own default applies. The values entered last are kept until the page is reloaded.
* A button shows a spinner until Klipper has finished the command.
* With the **Print Lock** on, all buttons are disabled while printing. While paused, macros work after a confirmation (e.g. a filament change); the built-ins stay blocked.

### 2.9. Unsaved config banner (`src/lib/components/PendingConfigBanner.svelte`)
* Shown above every tab while Klipper holds values that need `SAVE_CONFIG` (Z-offset, PID, input shaper, bed mesh). It lists the sections and short values; `✕` hides it until the list changes.
* **Save and restart** sends `SAVE_CONFIG`. It is disabled while a job is printing or paused, and while the config editor has unsaved edits.
* The config editor reloads an open file without edits after Klipper restarts, so it cannot write old values back.

---

### 2.10. MaintenanceCard (`src/lib/components/MaintenanceCard.svelte`, `src/lib/maintenance.svelte.ts`)
* Reminders counted in print hours (e.g. lubricate the rails every 200 h). The hours are `total_print_time` of the job history plus the running job.
* The pencil adds, renames and deletes reminders and sets the interval. A new one counts from the moment it is added; **Done** starts the counter over.
* When one is due, a chip in the header names it on every tab; a click opens the card.
* Stored per printer in the shared settings, key `maintenance`.

### 2.11. MiscCard (`src/lib/components/MiscCard.svelte`)
* Part fan slider, chamber light switch, hotend and board fan speeds; each is shown only when the printer has it.
* Filament sensor: its reading and a switch (`SET_FILAMENT_SENSOR`). Klipper turns the sensor on again at every start.

### 2.12. Restart and power (`src/lib/components/KlippyBanner.svelte`, `PowerButtons.svelte`)
* While Klipper is not ready a banner above every tab says why and offers **Restart Klipper** (`FIRMWARE_RESTART`), e.g. after an emergency stop. When the Klipper process itself is not running for a while, the button restarts its service.
* The power button of the System card opens **Restart Klipper**, **Reboot the computer** and **Shut down**. Each asks first, and all are refused while a job is printing or paused. A shutdown with a hot nozzle warns to let it cool down before cutting the power.
* **Updates** (`UpdatesDialog.svelte`, `src/lib/updates.svelte.ts`): the System card says how many programs and system packages Moonraker's update manager could update. The dialog lists the versions and what is new, updates one item at a time after a confirmation and shows the output. **Go back** returns a program to the version before its last update. Everything is refused while a job is printing or paused. A repository with local changes is only reported, not touched.
* Once Klipper has stopped, a job that was printing counts as lost, so it no longer blocks the restart.

### 2.13. Tab title and sounds (`src/lib/printAlerts.svelte.ts`)
* While a job is loaded the browser tab shows its progress and the time left, e.g. `45% · 1h 20m · Moonlite`; `⏸`, `✓` and `⚠` mark a paused, finished and failed print.
* A short generated sound when a print ends, pauses (not when this tab asked for the pause) or fails, including a Klipper shutdown during a print. Switched per browser in Settings → Sounds. Browsers allow sound only after a click on the page; system notifications are not used because they need HTTPS.

## 3. Dedicated Navigation Tabs

### 3.1. Print History Tab (`src/lib/components/HistoryTab.svelte`)
* **Statistics KPI Cards**:
  - Total print time (e.g. `940h 7m`).
  - Longest print duration.
  - Average print time (`Print Time - Ø`).
  - Total filament consumed in meters/km.
  - Total job count.
* **Completion Rate Donut Chart**:
  - Pure SVG vector donut displaying percentage of successful jobs vs cancelled/error jobs.
* **Daily Activity Bar Chart**:
  - Interactive histogram of recent days with toggle between `Filament (m)` and `Print Time (h)`.
* **Filament by month** (`FilamentUsage.svelte`, `src/lib/filamentUse.ts`): weight per month and material over the whole history; a cancelled print counts what it used. When spools have a price in Spoolman, the months and a table column show the cost. `≥` means that some of the filament has no price or no known spool.
* **Searchable & Paginated Table**:
  - Filters: `All`, `Completed`, `Cancelled` (over the last 200 jobs).
  - Search: Real-time search across filenames, slicers, and filaments (over the last 200 jobs).
  - Row items: 3D preview thumbnail, filename, status badge, start time, estimated vs actual duration with delta, filament usage, and slicer version.
  - 1-click **Reprint** (disabled when the file no longer exists) and **Delete** actions.
* **Photos** (`PhotoViewer.svelte`): a column with the picture a Moonraker plugin attached to the job (`auxiliary_data` entry `photos`; HelixScreen takes one when a print ends). A click opens it large, ←/→ go through the jobs in the table. Without such pictures the column does not appear.

### 3.2. G-Code Files Tab (`src/lib/components/FilesTab.svelte`)
* File manager for files stored in Klipper's `gcodes/` root (including subfolders); refreshes automatically when files change.
* Search and sort by Date, Name, or Size.
* Cards view with 3D model thumbnails, slicer tags, and direct print/delete actions.
* **Folders**: create, rename and delete (empty) folders, rename files and move the selected ones. A click on a folder shows only its files, and uploads go there. Moonraker would silently replace a file of the same name, so Moonlite looks first and leaves such files where they are. The print counters follow a renamed file by its `uuid`; the History tab keeps the old name, so its Reprint button is off for moved files.
* **Clean up**: a filter shows the files that were neither printed nor uploaded for a month, 3 months or half a year, with their total size and the date of the last print. They are deleted like any other selection, after a confirmation that names the count and the size.
* Upload several G-code files at once with the button, or drop them anywhere on the page, on every tab (`src/lib/uploads.svelte.ts`, `Uploads.svelte`). Files go one after another with a progress bar and a cancel button; a refusal of Moonraker (e.g. the file is being printed) is shown with its reason.

### 3.3. Bed Mesh Visualizer (`src/lib/components/BedMeshTab.svelte`)
* 2D heatmap of the probed mesh (back of the bed at the top) with min/max/variance.
* Color gradient showing high spots (warm red/yellow) and low spots (cool blue).
* Saved profile switching (`BED_MESH_PROFILE LOAD`).
* One-click calibration (`BED_MESH_CALIBRATE`); the heatmap reloads when it finishes.

### 3.4. Calibration Tab (`src/lib/components/CalibrationTab.svelte`, `src/lib/calibration.svelte.ts`)
* **Bed screws** (`[screws_tilt_adjust]`): runs `SCREWS_TILT_CALCULATE` and shows the turns for every screw at its place on the bed; screws within 0.05 mm of the base screw are green.
* **Heater PID**: `PID_CALIBRATE` for every heater of the config, with the current and the newly found coefficients. The target is limited to 10 °C below the heater's `max_temp`.
* **Input shaper** (`[resonance_tester]`): `SHAPER_CALIBRATE` for X, Y or both. The comparison of the shapers is collected from Klipper's console output and is lost on a page reload; the raw data stays in `/tmp` on the printer, out of Moonraker's reach, so there is no chart.
* Unhomed axes are homed first. Every run asks before it starts, only one runs at a time, and all are disabled while a job is printing or paused, whatever the Print Lock says.
* PID and shaper results wait for `SAVE_CONFIG` in the banner described in 2.9.

### 3.5. Configuration Tab (`src/lib/components/ConfigTab.svelte`)
* Editor for printer configuration files (`printer.cfg`, macros, etc.).
* **Save**, and **Save & Restart** (`FIRMWARE_RESTART`, refused while printing or paused).
* Warns before discarding unsaved changes (switching files, switching tabs, closing the page).
* **Review before saving** (`ConfigReview.svelte`, `src/lib/lineDiff.ts`): shows the lines that change compared with the file on the printer at that moment, and says when it was changed there since it was opened.
* **Copies** (`src/lib/configFiles.ts`): before every write the current file is stored in `moonlite-backups/` in the config folder (the last 10 per file). The list also offers `<file>.bak…` and Klipper's `printer-<date>.cfg`; a click shows the difference and can bring that version back.
* **Find** (`EditorSearch.svelte`): Ctrl/Cmd+F in the editor, Enter and Shift+Enter go through the matches.
* **Logs** (`LogFiles.svelte`): a panel under the file list to download the printer's log files. `klippy.log` and `moonraker.log` come first, rotated older ones open on request.

---

## 4. Several Printers (`src/lib/printers.svelte.ts`, `src/lib/components/PrinterSwitcher.svelte`)

* The header shows the current printer's name and address; its menu lists the printer behind the page plus any added ones, each with a state dot and text (printing %, paused, idle, Klipper not ready, offline). Other printers are polled every 10 s, and only while more than one printer is saved.
* **Add / edit**: IP or host name, optional port (80 = the printer's nginx) and name (defaults to the printer's host name). The address is checked first (`/server/info`); when it fails the form explains the `cors_domains` entry the other printer needs, and a second click saves it anyway.
* Switching drops everything learned from the previous printer (status, temperature graph, console, system info, spool) and recreates the page content, so no data of one printer is ever shown for another. Unsaved config edits ask for confirmation first.
* The list is stored in the Moonraker database (`moonlite` namespace) of the printer that serves the page, with a copy in `localStorage`. The selected printer goes into the URL (`?printer=<id>`) and the tab title; with several printers the Emergency STOP button also names the printer it acts on.
* The camera address is remembered per printer. An address saved by the old header editor becomes a list entry on first start.

## 5. Multilingual System (i18n)

Moonlite features a zero-dependency reactive i18n engine ([i18n.svelte.ts](../src/lib/i18n.svelte.ts)) supporting 4 languages with instant switching via an SVG globe dropdown in the header:

1. **English (EN)**
2. **Русский (RU)**
3. **Polski (PL)**
4. **Biełaruskaja Łacinka (BE)**:
   - Formatted in strict classical Belarusian Latin script (*Kłasičnaja Biełaruskaja Łacinka*):
   - Example translations: *Čakańnie (Idle)*, *Drukujecca*, *Kirovańnie*, *Pauza*, *Zastałosia*, *Fiłamient*, *Skasavać druk*.
