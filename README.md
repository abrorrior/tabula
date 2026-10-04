# Tabula

Big, beautiful link tiles on your Chrome new tab page, organized into groups, with a tiny export file you can keep anywhere.

Status: early (0.x). Not in the Chrome Web Store yet.

## Install

The steps are the same on Windows, macOS and Linux.

1. Download `tabula-<version>-chrome.zip` from the [latest release](https://github.com/abrormaksudov/tabula/releases/latest) and unzip it into a folder you will keep. Chrome loads Tabula from that folder every time.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the folder.
3. Turn off any other new tab extension (only one extension can own the new tab page).

## Update

1. Export a backup first (**⋮ → Export backup**).
2. Replace the folder's contents with the new release.
3. In `chrome://extensions`, click the reload icon on Tabula.

## Keep your data safe

- Clicking **Remove** on the extension in `chrome://extensions` deletes all your tiles.
- Always load Tabula from the same folder. A different folder counts as a new extension with an empty setup.
- Export a backup regularly.

## Build from source

Needs [Bun](https://bun.sh). Run `bun install && bun run build`, then load `.output/chrome-mv3` as above.

## Privacy

Everything stays on your computer. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
