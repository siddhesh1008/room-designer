<div align="center">

<img src="docs/room-night.webp" width="300" alt="A cosy 3D home office at night, lit by two lamps">

# Room Designer

**Design a room in 3D. Add it to Home Assistant. Tap the lamps.**

A drag-and-drop room builder that turns into a live Home Assistant dashboard<br>with one button. No add-ons, no custom cards, no image uploads.

[Watch the demo](#see-it-in-action) &nbsp;·&nbsp; [Get started](#get-started) &nbsp;·&nbsp; [Add it to Home Assistant](#add-it-to-home-assistant) &nbsp;·&nbsp; [How it works](#how-it-works)

</div>

<br>

## See it in action

<div align="center">

<a href="docs/demo.mp4"><img src="docs/demo.webp" width="100%" alt="Demo: an empty room is furnished by dragging, with a sofa for four and a coffee table resized to fit, turned all the way around while the walls in the way fade; a second room becomes a workspace with a computer desk, workbench, pegboard and cube shelf; then the living room is switched to night and added to Home Assistant with one button, where tapping the lamps lights the room and turning up the thermostat makes the radiator glow and the windows change from a clear night to rain, snow and a storm"></a>

<sub>From an empty room to a live Home Assistant dashboard in 76 seconds.</sub>

<a href="docs/demo.mp4"><b>Open the full-quality video</b></a>

</div>

<br>

## Three rooms to start from

<table>
  <tr>
    <td width="33%"><img src="docs/room-day.webp" alt="Living room on a sunny day"></td>
    <td width="33%"><img src="docs/room-dusk.webp" alt="Bedroom at dusk, with rain outside"></td>
    <td width="33%"><img src="docs/room-night.webp" alt="Home office at night, with snow outside"></td>
  </tr>
  <tr>
    <td align="center"><b>Living room</b><br><sub>on a sunny day</sub></td>
    <td align="center"><b>Bedroom</b><br><sub>on a rainy evening</sub></td>
    <td align="center"><b>Home office</b><br><sub>on a snowy night</sub></td>
  </tr>
</table>

Or begin with an empty room and make it yours:

- **Furnish it.** Drag in 28 items, from sofas and beds to lamps, radiators and windows. Turn, recolour and duplicate them.
- **Make it fit.** Pull the round handles to resize a piece, or type its width, depth and height in centimetres to match your real furniture. Sofas come for two, three or four people.
- **Build a workspace.** Pair a desk and its computer with an engineer's workbench, a pegboard and a cube shelf. The pegboard and shelf come in the same sizes as IKEA SKÅDIS and KALLAX.
- **Add your hobbies.** Roll in a gaming chair, or set up a 3D printer modelled on the Bambu Lab X2D at its real size, with or without its AMS. Connect the printer's light to switch it, or its progress sensor to show how far a print is.
- **Decorate the tables.** Drag a lamp, plant or 3D printer onto any table or cube shelf, including the plain empty one, and it stands on top. Move the table and everything on it comes along.
- **See every side.** Turn the room all the way around. Walls in the way step aside, so you can furnish all four.
- **Set the scene.** Change the size, wall colour, floor and viewing angle, and choose day, dusk or night.
- **Light it.** Switch every lamp on and off as you design, and pick its light colour.
- **Connect it.** Give a lamp its entity, such as `light.sofa_lamp`, and it becomes a button on your dashboard.
- **Heat it.** Hang a radiator under the window and connect its thermostat, such as tado. It shows the room's temperature, glows while it's heating, and opens the thermostat when tapped.
- **Look outside.** Choose your town, and the windows show the real sun, clouds, fog, rain, storms or snow while you design. No account needed.
- **Keep it.** Save a room as a preset with its own name and open it again from **Start from…**. Download presets as files to back them up or share them, and import them in any browser.
- **Try it first.** Click through the finished card before you copy anything.

<br>

## The weather outside your window

Choose your town under **Weather in the windows**, and they show what it's like outside right now. If you open Room Designer from Aura, your town comes along.

A finished Home Assistant card uses your weather entity instead, such as `weather.forecast_home`, and also shows the outside temperature. Set it under **Weather on your Home Assistant card**.

<table>
  <tr>
    <td width="25%"><img src="docs/weather-sunny.webp" alt="A window with sun and a small cloud outside"></td>
    <td width="25%"><img src="docs/weather-rain.webp" alt="The same window with rain outside"></td>
    <td width="25%"><img src="docs/weather-storm.webp" alt="The same window at dusk with lightning outside"></td>
    <td width="25%"><img src="docs/weather-snow.webp" alt="The same window at night with snow outside"></td>
  </tr>
  <tr>
    <td align="center"><b>Sunny</b></td>
    <td align="center"><b>Rain</b></td>
    <td align="center"><b>Thunderstorm</b></td>
    <td align="center"><b>Snow</b></td>
  </tr>
</table>

There are also views for clear nights, clouds and fog.

<br>

## Get started

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Then open **http://localhost:5183**.

<br>

## Add it to Home Assistant

1. Choose **Add to Home Assistant** and enter the address you use to open it, such as `http://homeassistant.local:8123`.
2. Sign in on Home Assistant's own page, with an administrator account.
3. Check the suggested match for each lamp and device, then choose **Add dashboard**.

Your room appears in the sidebar as its own dashboard. Add it again after a change and the same dashboard is updated. Dashboards you made yourself are never touched.

> [!NOTE]
> Room Designer never sees your password. It talks directly from your browser to your Home Assistant, and forgets the connection when you close the tab.

<details>
<summary><b>Prefer to copy and paste?</b></summary>
<br>

1. Select a lamp, TV or sensor in your room and enter its **Home Assistant entity**.
2. Choose **Copy YAML**.
3. In Home Assistant, edit a dashboard and add a card. Open the **By card** tab and choose **Manual**.
4. Replace the text there with your YAML, then save.

To fill the screen instead, choose **Whole dashboard** before copying, and paste it into the **Raw configuration editor** of a **new, empty dashboard**. It replaces everything already there.

</details>

<br>

## Add it to Aura

[Aura](https://github.com/siddhesh1008/aura) shows all your rooms together as a live 3D dashboard.

1. Choose **Add to Aura** and enter the address you use to open it, such as `http://localhost:8099`. If you came here from Aura, it's already filled in.
2. Aura opens in a new tab with your room. Choose **Add room**.

Changed the room later? Do the same again and choose **Update room**.

<br>

## How it works

Each light gets its own picture, containing only the glow it adds. Home Assistant's built-in [picture elements card](https://www.home-assistant.io/dashboards/picture-elements/) stacks the glows of the lights that are on.

<table>
  <tr>
    <td width="25%"><img src="docs/layer-base.webp" alt="The room with its lamps off"></td>
    <td width="25%"><img src="docs/layer-lamp-1.webp" alt="Only the light added by the first lamp, on black"></td>
    <td width="25%"><img src="docs/layer-lamp-2.webp" alt="Only the light added by the second lamp, on black"></td>
    <td width="25%"><img src="docs/layer-result.webp" alt="The room with both lamps on"></td>
  </tr>
  <tr>
    <td align="center"><b>Room</b></td>
    <td align="center"><b>+ one lamp</b></td>
    <td align="center"><b>+ another</b></td>
    <td align="center"><b>= your dashboard</b></td>
  </tr>
</table>

Ten lights have 1,024 on and off combinations, but need only ten glow pictures. They are stored inside the dashboard itself, about 200 KB for a typical room, so there is nothing to upload.

<br>

## Shortcuts

| Key | Action |
| :-- | :-- |
| <kbd>R</kbd> | Turn the selected item |
| <kbd>D</kbd> | Duplicate it |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> | Move it in small steps |
| <kbd>Delete</kbd> | Remove it |
| <kbd>⌘ Z</kbd> / <kbd>Ctrl Z</kbd> | Undo (add <kbd>Shift</kbd> to redo) |
| Double-click a lamp | Switch it on or off |
| Pull a round handle | Resize the selected item |
| Drag the background | Change the viewing angle |
| Scroll, pinch, or <kbd>+</kbd> and <kbd>−</kbd> | Zoom in and out |
| Double-click anything else | Zoom in on it |
| <kbd>Shift</kbd> and drag, right-drag, or two fingers | Move around while zoomed in |
| <kbd>0</kbd> or <kbd>Home</kbd> | Back to the home view, showing the whole room |

<br>

## Good to know

- The heating glow needs a recent version of Home Assistant. Older ones still show the temperature.
- The dashboard shows the room from the side you're viewing when you export it. Things on the hidden walls are left out, and the app tells you which.
- The weather comes from [Open-Meteo](https://open-meteo.com), which is free for personal use. Your browser sends it only what you search for and the town's position. The town is saved in your browser, not in your rooms or presets.
- Weather shows as still pictures, and the room's own daylight stays as you designed it.
- Zooming only changes what you see while designing. Exported pictures always show the whole room.
- Lights show as on or off. Live brightness and colour changes don't appear in the picture.
- Home Assistant won't save more than 4 MB at once. The export lowers its picture quality if it gets close.
- Your design and presets are saved in the browser you made them in. Preset files include the entity names you connected.
- If you host Room Designer on an HTTPS site, it can only connect to a Home Assistant address that also uses HTTPS.

<details>
<summary><b>For developers</b></summary>
<br>

Built with React, Three.js and TypeScript. All the furniture is drawn in code, so there are no 3D model files to license.

| File | What it does |
| :-- | :-- |
| `src/model.ts` | Furniture catalogue, room rules and templates |
| `src/scene/furniture.ts` | Furniture shapes |
| `src/scene/engine.ts` | 3D view, dragging and picture export |
| `src/scene/zoom.ts` | Zoom calculations, the same file as in Aura |
| `src/export/yaml.ts` | Dashboard output and entity parsing |
| `src/ha/client.ts` | Home Assistant sign-in and dashboard setup |
| `src/live.ts`, `src/outside.ts` | Live weather for the windows |
| `src/aura.ts` | Link that sends a room to Aura |
| `src/ha/match.ts` | Entity suggestions |

```bash
npm test          # room and export tests
npm run build     # static site in dist/
```

</details>

<br>

## License

[MIT](LICENSE) © 2026 Siddhesh Salunkhe

<sub>IKEA, KALLAX and SKÅDIS are trademarks of Inter IKEA Systems B.V., and Bambu Lab is a trademark of its owner. Room Designer isn't connected to or endorsed by either. The names only show what the sizes and shapes are based on.</sub>
