# Yapify

A desktop app for Yapper with themes, plugins and badges built in.

## Getting Yapify.exe

You don't build anything yourself. Upload the files in this repo and GitHub builds the app by itself.

1. Upload everything (see the steps below) and wait 5 to 10 minutes.
2. Open the **Releases** section on the right side of this repo's main page.
3. Download **Yapify.exe** from the newest release.

Put `Yapify.exe` in its own folder. On the first run it creates `plugins`, `themes` and `config.json` next to itself.
Your login and settings are kept in `%APPDATA%\Yapify`.

## Updates

Yapify checks this repo's Releases. When a newer version exists, Settings > Yapify > Info shows **Update now**.
It downloads the new Yapify.exe, checks it against its checksum, and only then replaces itself and restarts.
Every new upload needs a higher version number in `yapify-core.js` (`YAPIFY_VERSION`) or it won't be offered as an update.

## Plugins and themes

They are packed in `seed.zip` (the build unpacks it). Edit them in the folders next to the exe and press Reload in the Yapify window.

## Settings (`config.json`)

- `updateRepo` and `badgesRepo`: this repo, as `owner/name`
- `presenceUrl` and `presenceKey`: your presence server for songs on profiles (see `server/README.txt`)

## Scanning

Upload `Yapify.exe` to virustotal.com. A few generic detections are common for any unsigned program that unpacks itself.
