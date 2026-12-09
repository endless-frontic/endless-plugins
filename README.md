# Endless plugins market index

Canonical URL: https://libertywing.github.io/endless-plugins/market-index.json

DSH plugin market index (format 1) for the Endless plugins. It is deployed by
GitHub Actions to GitHub Pages; the workflow validates the index before deploying.
The source of truth is the release workspace's `release/publish/` directory
(`market-index.json` + `scripts/`); copy those files here for each release.

DSH refuses index URLs with a redirect, query, or fragment, so link users at the
canonical file URL above, never at the repository root.
