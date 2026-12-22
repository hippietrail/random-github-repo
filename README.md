![random-github-repo banner](banner.jpg)

# random-github-repo

A tiny Manifest V3 Chrome extension that adds a dice (`🎲`) to GitHub's UI that takes you to a random one of your own public repos.

## Features

- **Native UI**: Adds a dice button in the top bar (between Inbox and your avatar) and a `🎲 Random repo` link next to "Customize your pins".
- **Zero-auth & stale-safe**: Fetches via the public GitHub REST API and caches in `localStorage`, falling back to stale cache if you're out of API credits.
- **No repeats**: Remembers your last 25 rolls so you don't land on the same repo twice in a row.
- **Tooltip diagnostics**: Hover any dice to check cache age, remaining API credits, and rate-limit reset countdown (`⏳`).
- **Zero bloat**: Just `manifest.json` and `content.js`—no build steps or dependencies.

## Usage

- **Click**: Jump to a random public repo.
- **Shift + Click**: Force a fresh API fetch.

## Install

1. Clone or download this repo.
2. Go to `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
