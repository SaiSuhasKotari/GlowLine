# Git workflow

## Update the existing GitHub repository

Keep the existing repository's `.git` folder. Extract the new source ZIP, copy its project files into the folder you already cloned for `GlowLine`, and allow files to be replaced. Do not copy `.git`, `node_modules`, `dist`, or `installer-output` from another folder. Then run this from the existing repository folder:

```bash
git status --short
git diff --check
git add -A
git commit -m "feat: update lyric constellations and edge glow"
git push origin main
```

After the source push succeeds, the new installer workflow can be triggered with the version tag that matches `package.json`:

```bash
git tag v1.2.4
git push origin v1.2.4
```

Check **GitHub → Actions** for a successful build, then check **Releases** for the setup file. Do not reuse the existing `v1.1.0` tag.

Use a short feature branch for each visible change. Keep local secrets and generated build output out of commits.

```bash
git switch main
git pull --ff-only
git switch -c feat/scene-preset-editor

# Make one focused change, then inspect it.
git status --short
git diff --check
git diff

git add studio/client/src studio/api docs
git commit -m "feat: add AI scene preset editor"

# Review the branch before merging.
git log --oneline --decorate -5
git switch main
git merge --no-ff feat/scene-preset-editor
```

Commit messages use `feat:`, `fix:`, `docs:`, or `chore:` prefixes. Keep `.env`, API keys, `node_modules`, and build artifacts untracked. Do not push secrets or commit the local `.env` file.
