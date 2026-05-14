# SilverBullet plug for drawio diagrams

This plug adds [draw.io](https://www.drawio.com/) support to Silverbullet.

https://github.com/user-attachments/assets/09564ef5-d2e0-4500-9b1d-8a70b5ccacd5

## Installation

Recommended: install via Library Manager using this project's release `PLUG.md`.

Manual install also works by adding the release asset to the plugs array in your CONFIG page:

```lua
config.set {
  plugs = {
  "ghr:CnTeng/silverbullet-drawio/drawio.plug.js"
  }
}
```

Run Plugs: Update command and off you go!

## Build

This plug follows the official `silverbullet-plug-template` flow and builds with local Node tooling.

```bash
npm install
npm run build
```

The final plug bundle is written to `dist/drawio.plug.js`.
The generated panel script is written to `dist/assets/drawioframe.js`.

## Release

A GitHub Actions workflow builds and uploads these release assets automatically when a GitHub Release is published:

- `PLUG.md`
- `drawio.plug.js`

The workflow is defined in [.github/workflows/release.yml](/home/yufei/Sources/plugins/silverbullet-drawio/.github/workflows/release.yml).

Library Manager can then install from:

- `ghr:CnTeng/silverbullet-drawio/PLUG.md`

Library Manager will read `PLUG.md`, then fetch `drawio.plug.js` from the same release based on the `files:` frontmatter.

For a local dry run before publishing:

```bash
npm run build:release
```

This writes:

- `dist/PLUG.md`
- `dist/drawio.plug.js`

## Usage

### Create New Diagram

Run `Draw.io Create SVG diagram` and type in the file name.

An SVG attachment will be added to the page and the Draw.io editor will open immediately.

### Edit Existing Diagram

Attach your SVG diagram to the page `![FlowChart](FlowChart.svg)`.

Run `Draw.io Edit diagram`.

If multiple diagrams are present in a page, you will be prompted to choose one.
