# Changelog

All notable changes to Tabula are listed here. Versions follow [Semantic Versioning](https://semver.org).

## [Unreleased]

### New Features

- **Archive** — put a tile or a whole group away without deleting it: the tile's new **Archive** button, or **Archive** in a group's menu; **⋮ → Archive** lists them to restore or delete forever. Search finds archived tiles too, under **In archive**, and bookmarks export puts them in an **Archive** folder
- **Faster screenshots** — the next three pages load in the background while one is captured, so slow sites hold up the run less
- **Why a screenshot failed** — a tile whose screenshot failed shows a small **!**; point at it to see why and when, for example "the site didn't answer"

### Fixes

- **Screenshots work on Linux again** — on desktops with Wayland, such as Ubuntu 26.04, every screenshot failed; the screenshot window now stays in front while it works, because Wayland does not draw hidden windows
- **Screenshots no longer get stuck** — a site that does not answer, for example one that needs a network you are not on, now counts as failed after about 20 seconds and the run goes on; **Stop** ends a run right away

## [0.1.0] - 2026-10-04

First public release.

### New Features

#### Tiles and groups

- **Link tiles** — big tiles on the new tab page, each showing a screenshot of the site or a colored letter; Ctrl/Cmd-click opens a tile in a new tab
- **Groups** — tiles live in groups shown as tabs; rename, reorder and delete groups, and switch between them with the arrow keys
- **Drag to reorder** — drag tiles and group tabs; neighbours glide out of the way while you drag
- **Search** — find tiles across all groups by title or address; press `/` to jump to the search box
- **Undo** — deleting a tile or group, or importing, can be undone for 10 seconds

#### Screenshots

- **Site screenshots** — **⋮ → Add missing screenshots** captures every tile without one; **↻** on a tile retakes it. Chrome asks for permission the first time

#### Appearance

- **Theme** — System, Light or Dark, in the **⋮** menu
- **Appearance panel** — **⋮ → Appearance** sets tiles per row, where titles appear, and page width
- **Panorama tile style** — tiles stand on a curved wall instead of a flat grid
- **Background effects** — Spotlight, Magnet, Stars, Trail and Horizon react to the mouse; off by default

#### Backup and bookmarks

- **Backup** — **⋮ → Export backup** saves your whole setup as a small `.json` file; **Import** restores it
- **Bookmarks** — **Import** also reads bookmarks files exported from Chrome or Firefox; **⋮ → Export bookmarks** saves your groups as a bookmarks file

#### Privacy

- **Nothing leaves your computer** — Tabula makes no network requests of its own; it opens your tile addresses only while taking screenshots you asked for
