# Nekoban

Yet another Sokoban, this time with **Neko** pushing the boxes.

*Sokoban para o navegador com o Neko, o gato clássico de desktop. Interface em português e inglês.*

**Play it now:** [claudiodrews.github.io/nekoban](https://claudiodrews.github.io/nekoban/)

**On Omarchy:** add it to Game Vibes with `omarchy games vibes install https://github.com/ClaudioDrews/omarchy-nekoban-game` ([more below](#play-it-on-omarchy)).

<p align="center">
  <img src="screenshots/desktop.png" alt="Nekoban on a desktop: the board on the left, stats and labeled actions with their keys on the right" width="640">
</p>
<p align="center">
  <img src="screenshots/menu.png" alt="Nekoban home screen on a phone" width="220">
  &nbsp;&nbsp;
  <img src="screenshots/jogo.png" alt="Neko in a Microban level on a phone, with the direction pad" width="220">
</p>

Nekoban is the Sokoban you know: push every box onto a target, and you can never pull. It plays in the browser on phones, tablets, laptops and desktops, and it adapts to each: touch controls on a phone, keyboard and mouse on a computer. The star is Neko, the cat from the old desktop programs, and there are some optional AI features: a solver that gives hints and solves levels, a duel against the computer, and a theme generator.

## How to play

- **Online:** open [claudiodrews.github.io/nekoban](https://claudiodrews.github.io/nekoban/). Served over HTTPS, it can be added to a phone's home screen.
- **On Omarchy:** install it in Game Vibes, where it follows your desktop theme. See [Play it on Omarchy](#play-it-on-omarchy).
- **Offline:** download [`docs/nekoban-offline.html`](docs/nekoban-offline.html) (~5 MB) and double-click it. It is a single file with every level inside: it works without internet or a server, and you can copy or send it on its own. It is also on the site, at `/nekoban-offline.html`.

It works in current browsers (the catalog is unpacked with `DecompressionStream`).

## Play it on Omarchy

On [Omarchy](https://omarchy.org), Nekoban is a **Game Vibes** game, next to the others in the app launcher (`Super` + `Space`). Open the Omarchy menu, go to **Install › Gaming › Game Vibes** and paste `https://github.com/ClaudioDrews/omarchy-nekoban-game`. You can also install it from a terminal:

```bash
omarchy games vibes install https://github.com/ClaudioDrews/omarchy-nekoban-game
```

<p align="center">
  <img src="screenshots/omarchy-gamevibes.png" alt="Nekoban in the Game Vibes list, with its icon of Neko peeking over a crate" width="640">
</p>
<p align="center">
  <img src="screenshots/omarchy-level-dark.png" alt="A level in the Tokyo Night theme" width="400">
  &nbsp;
  <img src="screenshots/omarchy-level-light.png" alt="The same level in the Catppuccin Latte theme" width="400">
</p>

In Game Vibes, Nekoban takes its colours from your Omarchy theme, dark or light, and has a board theme drawn from it. `Esc` on the title screen or the home menu, or `Q` on the pause screen, takes you back to the Game Vibes list, and `M` mutes. A level you leave halfway reopens where you left it. `omarchy games vibes update` keeps it up to date, and `omarchy games vibes remove nekoban` removes it.

The game is installed from [ClaudioDrews/omarchy-nekoban-game](https://github.com/ClaudioDrews/omarchy-nekoban-game). That repository holds only the built game and its icon, made from this one.

## Features

- **Two languages:** English and Brazilian Portuguese, picked from the browser's language.
- **Over 44,000 levels** from three collections (borgar.net, sourcecode.se and Felix Schindler), grouped by collection and pack, from easiest to hardest (or in the author's order).
- **Journey:** the whole catalog in order of difficulty, resuming from the first level you have not solved.
- **Search** by level name, collection, or the level's own ASCII drawing.
- **Level details:** where a level comes from, how many collections include it, and its difficulty when the source gives one.
- **Records and history:** best times, most-tried levels and recent games.
- **Level editor** in ASCII (XSB format), with your levels kept under *My levels*.
- **Local A\* solver:** *Hint* suggests the next step, and *Solve* shows the full solution and plays it back.
- **Themes:** six built-in ones (Classic, Neon, Candy, Space, Lava, Minimal) and new ones generated with AI.
- **AI duel** in split screen: you against the local solver or a language model.
- **Controls for every screen:**
  - *Phone:* direction pad, tap to walk, drag to push, pinch to zoom, all with one hand.
  - *Desktop:* on a wide screen, a side panel shows the stats and every action with its key. The mouse wheel zooms the board, and hovering a cell previews Neko's path to it.
  - *Keyboard:* the whole game, menus included, works without a mouse (see below).
  - The on-screen controls show only while you use touch; *Settings* can keep them always on or off.

All progress stays in your browser (`localStorage`). There is no server and no account.

### Keyboard

Press `?` on any screen to see its shortcuts.

| Key | In a level |
| --- | --- |
| Arrows / WASD | Move Neko |
| Z / U / Backspace | Undo |
| Y | Redo |
| R | Restart the level |
| H | Hint |
| + / − | Zoom in / out |
| 0 | Reset the zoom |
| Esc / P | Pause |

| Key | In the menus |
| --- | --- |
| Tab / Shift+Tab | Next / previous control |
| Arrows | Move the focus around the screen |
| Enter / Space | Activate |
| Esc | Go back |

## AI features (optional)

The whole game works without any setup: hints, solutions and the duel opponent use the local A\* solver.

With an [OpenRouter](https://openrouter.ai) key (in *Settings* or *Themes → OpenRouter*) you can also:

- **Duel a language model.** The default text model is `google/gemini-2.5-flash`, and you can change it.
- **Generate themes.** Describe a style, and the generator makes two calls to an image model (default `google/gemini-2.5-flash-image`): one for the tile sheet (4×2 tiles of 64 px) and one for Neko (4×8 frames of 32 px, 24 poses). You can also download the guides, copy the prompts and make the sheets with another tool.

The key is stored only in your browser and sent straight to OpenRouter; the calls are billed to your account there.

## Development

The project is plain JavaScript (ES modules) with no runtime dependencies. [Vite](https://vite.dev) runs the local server and the build. It needs Node.js 20.19 or newer.

```bash
npm ci
npm run dev     # local server with live reload
npm run build   # docs/ (web version) and docs/nekoban-offline.html
```

`npm run build:web` and `npm run build:offline` build only one of the two. The `docs/` folder is generated by the build and committed for GitHub Pages: run `npm run build` before publishing changes.

### Omarchy Game Vibes

On [Omarchy](https://omarchy.org), Nekoban can be played from Game Vibes, the launcher for the games in `~/Games/vibes/`:

```bash
npm run build           # the offline page the Game Vibes version is made from
npm run install:vibes   # writes vibes/index.html and vibes/icon.svg, and copies them to ~/Games/vibes/nekoban/
```

`npm run build:vibes` writes `vibes/` without installing, and `npm run release:vibes` copies the build into `../omarchy-nekoban-game`, a clone of the repository that Omarchy users install from. Opened by Game Vibes (`index.html#palette=…`), the game follows the desktop's colours with an Omarchy theme, `Esc` on the title screen or the home menu goes back to the Game Vibes list, `Q` on the pause screen goes back mid-level, `M` mutes, and the level in progress is saved on every move and reopened where it was left. Opened any other way, the page behaves like the offline version.

The code in `src/` was rebuilt from the build of the published version. The level catalog (`public/catalog/`) is ready-made data: the scripts that generated it are not in this repository. Interface strings live in `src/i18n/` (one JSON file per language); the prompts sent to AI models stay in English in `src/ai/prompts.js`.

### Layout

```
src/
├── main.js            entry point: mounts the app and opens the home screen
├── app.js             top bar, screen stack, navigation and keyboard shortcuts
├── input-mode.js      tells touch from keyboard and mouse, for the on-screen controls
├── i18n/              interface strings in English and Brazilian Portuguese
├── screens/           screens: home, levels, game, editor, themes, records, settings
├── game/              board rules (move, push, undo) and sounds
├── render/            canvas renderer, effects and Neko's animation
├── solver/            A* solver (in a Web Worker), deadlock analysis and hints
├── ai/                OpenRouter client, AI prompts and AI players
├── catalog/           loading and querying the level catalog
├── levels/            XSB format, packs and the Journey sequence
├── themes.js          built-in and custom themes
├── storage.js         settings, progress and records in localStorage
└── assets/            theme sprite sheets and guides
scripts/
└── build-offline.mjs  builds the single-file version
```

## Credits

- **Levels:** [borgar.net](https://borgar.net), [sourcecode.se](https://www.sourcecode.se) and [Felix Schindler](https://felix-schindler.github.io). Each level still belongs to its author.
- **Neko:** sprites from xneko by Masayuki Koba, the X11 version of the classic desktop cat.
- **Solver:** a JavaScript reimplementation of the approach of Festival, Yaron Shoham's solver, using the port [dangarfield/sokoban-solver](https://github.com/dangarfield/sokoban-solver) as a reference.

## License

The Nekoban code is released under the [MIT license](LICENSE). The levels and the Neko sprites are not covered by it and remain with their authors.

Made by Claudio Drews.
