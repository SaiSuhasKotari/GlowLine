# Git workflow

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
