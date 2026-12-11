# Tabula

Big, beautiful link tiles on your Chrome new tab page, organized into groups, with a tiny export file you can keep anywhere.

Status: early (0.x).

## Install

Install Tabula from the [Chrome Web Store](https://chromewebstore.google.com/detail/egmnpbamaakelhlegocpfjbbfjhpfhkj). Chrome keeps it up to date.

Turn off any other new tab extension: only one extension can own the new tab page.

### From a release zip

For trying a version before it reaches the store. The steps are the same on Windows, macOS and Linux.

1. Download `tabula-<version>-chrome.zip` from the [latest release](https://github.com/abrorrior/tabula/releases/latest) and unzip it into a folder you will keep. Chrome loads Tabula from that folder every time.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the folder.
3. Turn off the store version of Tabula, if you have it.

To update, export a backup first (**⋮ → Export backup**), replace the folder's contents with the new release, then click the reload icon on Tabula in `chrome://extensions`.

## Keep your data safe

- Clicking **Remove** on the extension in `chrome://extensions` deletes all your tiles.
- The store version and a zip version are separate extensions with separate tiles. Move tiles between them with **Export backup** and **Import**.
- Load a zip version from the same folder every time. A different folder counts as a new extension with an empty setup.
- Export a backup regularly.

## Build from source

Needs [Bun](https://bun.sh). Run `bun install && bun run build`, then load `.output/chrome-mv3` as above.

## Privacy

Everything stays on your computer. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
