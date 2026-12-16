# GlowLine Product Requirements Document

## Overview

GlowLine is a Windows music visualizer that displays synchronized lyrics and screen-edge effects. GlowLine Studio is a companion web application for organizing listening projects, recording sessions, and designing reusable visual presets.

## Problem

Listeners who customize visual effects need a way to keep track of listening sessions and reuse visual settings. The desktop visualizer provides the listening experience while Studio organizes projects and presets.

## Users

- **Listener:** Runs the desktop visualizer with a supported music player.
- **Studio owner:** Creates projects, records sessions, reviews AI suggestions, and manages presets.
- **Viewer:** Can view permitted Studio data when account protection is enabled.

## Goals

1. Display synchronized lyrics and reactive visual effects for supported music sessions.
2. Let users customize visual scenes, including Vinyl Record.
3. Organize listening sessions into named projects.
4. Generate a draft preset from a text description and let the user review it before saving.
5. Keep project data and private uploads scoped to the current owner.

## Functional requirements

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| FR1 | Music session detection | Supported Spotify, Apple Music, Amazon Music, and YouTube Music sessions can trigger the desktop effects. Other audio should not trigger them. |
| FR2 | Scene customization | The listener can select available effects and adjust their visual settings. |
| FR3 | Projects and sessions | A user can create a project and add a listening session with a title and music source. The project view shows its sessions. |
| FR4 | Presets | A user can save, view, edit, and delete a validated preset linked to an existing project. |
| FR5 | AI suggestions | With an API key configured, Studio can generate a structured draft from a prompt. Saving requires a user action. |
| FR6 | Reference notes | With an embedding provider configured, Studio can store notes and retrieve relevant notes for generation. |
| FR7 | Account protection | When authentication is enabled, protected requests require a valid token and server-side role checks. |
| FR8 | Images | Authorized users can upload supported images within the size and storage limits and retrieve their own images. |

## Quality requirements

- Validate request bodies and return useful HTTP errors.
- Keep API keys and signing secrets on the server.
- Show loading and error feedback in Studio.
- Limit repeated requests and enforce upload size and type checks.
- Record AI token usage and estimated costs where the provider supplies usage data.

## Scope and constraints

The desktop app and Studio run separately. Studio does not directly control the desktop overlay or stream music. Local preview can use a single owner without login. Live AI features require a configured provider key. Deployment templates require external services and configuration.

## Success checks

- Create a project and add a session, then reopen the project to see its history.
- Generate a draft with a configured AI key, review it, and save a preset.
- Confirm invalid requests and unauthorized operations return appropriate errors.
- Verify the desktop effects with supported and unsupported playback sources on Windows.
