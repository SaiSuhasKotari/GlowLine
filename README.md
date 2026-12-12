# GlowLine

**A Windows music visualizer with synced lyrics and music-reactive screen effects.**

[Download the latest Windows installer](https://github.com/SaiSuhasKotari/GlowLine/releases/latest)

GlowLine includes a Windows desktop app and GlowLine Studio, a companion project for organizing listening sessions and designing visual presets.

## Features

- Displays synced lyrics and music-reactive screen effects.
- Supports media sessions from Spotify, Apple Music, Amazon Music, and YouTube Music.
- Lets you customize glow styles, colors, and visual presets.
- Includes GlowLine Studio, a React interface backed by an Express API.
- Uses PostgreSQL for project and session data, and MongoDB for visual presets.
- Generates preset suggestions through the OpenAI API when configured.

## Install GlowLine

1. Open the [latest release](https://github.com/SaiSuhasKotari/GlowLine/releases/latest).
2. Download `GlowLine Setup 1.1.0.exe`.
3. Open the installer and follow the setup steps.

GlowLine is a Windows desktop application.

## Run the desktop app from source

Requirements: Node.js and npm.

From the project’s root folder, run:

```bash
npm ci
npm start
