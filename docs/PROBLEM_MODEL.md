# Problem model

## The problem

GlowLine already reacts to music, but planning a listening set and keeping its visual identity organized are separate tasks. A listener may want one group of tracks and visual presets for a quiet evening, and a different group for a party. Preset settings also have more fields than a fixed relational row should need.

## Users and needs

The first Studio version is a single-user coursework prototype. Its user needs to:

1. Create named listening projects.
2. Keep a timeline of tracks played for each project.
3. Describe a visual mood in ordinary language.
4. Receive a usable visual preset, inspect it, change its name or intensity, then save, edit, or delete it.
5. Find clear evidence for the project architecture and engineering rubric.

## Domain model

| Entity | Main fields | Why it exists |
|---|---|---|
| Studio user | UUID, email | Local owner for the single-user prototype |
| Project | UUID, owner FK, name, description | Groups sessions and presets around a listening goal |
| Listening session | UUID, project FK, title, artist, source, played time | Relational history that can be counted and queried with its project |
| Scene preset | Mongo ObjectId, owner, project, name, prompt, scene config | Flexible visual settings that can evolve independently |
| AI suggestion | Name, mood brief, validated scene config | Draft output; the user approves before persistence |

## Rules and validation

- A project name is 2–80 characters and unique for the local owner.
- A preset belongs to an existing project and has a unique name within that project.
- Preset styles and motion values come from explicit allowlists.
- A color is a six-digit hex value. Intensity is between 0.2 and 1.
- A prompt is 8–500 characters. Generated output is parsed and schema-validated before it is returned.
- AI output is only a draft. It is not saved until the user selects **Save preset**.

## Scope boundaries

The Studio does not authenticate multiple users, stream audio, or control the Windows overlay. The desktop app remains its own Electron process. The companion focuses on project planning and preset data so every database has a clear responsibility.
