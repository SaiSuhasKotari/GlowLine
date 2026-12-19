# Update the existing GlowLine repository

Use Git Bash in your existing clone. Keep the ZIP outside the repository.
Start with a clean working tree. If you have edits, preserve them before switching branches.

```bash
git status
git switch main
git pull --ff-only origin main
git switch -c feature/studio-auth-cache
```

Extract the ZIP separately. Copy the contents into the existing repository, including .github. Keep .git and private .env files. If your main has advanced beyond ef88e88, compare edits before overwriting. Review each change.

```bash
git status --short
git diff --stat
git add .github docs studio README.md HLD.md
git diff --cached --check
git diff --cached --name-only
```

Check that no secret files or generated files are staged. The .env.example files are templates.

```bash
git commit -m "Require Studio JWTs, validate inputs and exercise project caching with Redis"
git push -u origin feature/studio-auth-cache
```

Open a pull request into main. Describe the change in your own words. Check the diff and the Studio checks workflow. Request a real review if available. Resolve any failures on this branch, then merge. Save the PR, workflow run and merged commit URLs as evidence. Do not claim a review that did not take place.

```bash
git switch main
git pull --ff-only origin main
git log -1 --oneline
```

Validate the updated main commit in Kalvium. This Studio change needs no desktop release tag.
