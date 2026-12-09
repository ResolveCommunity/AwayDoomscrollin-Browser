# Contributing

Bug reports, ideas and pull requests are welcome. For a security issue, follow
[SECURITY.md](SECURITY.md) instead of opening an issue.

## Reporting a bug

Most bugs are a feed that slips through or something covered that should stay
open. Sites change often, so these reports help the most. Please include:

- the browser and its version, and the extension version from the menu's
  About page;
- the site, the mode (Strict or Balanced) and whether you were signed in;
- what you did, what happened and what you expected.

Describe pages by their type, for example "a profile's Reels tab" or "YouTube
search results", rather than pasting addresses that contain account names. Do
not post messages, account names or screenshots that show other people.

## Suggesting a change

Describe the problem first, then your idea. The extension covers feeds and
leaves the rest of each site working, so ideas that keep messages, search and
chosen videos usable fit best.

## Working on the code

You need Node.js 20.15 or later; there are no dependencies to install.

```bash
npm run verify
```

This runs the tests, builds `dist/chrome` and `dist/firefox` and checks both
packages. README.md explains how to load a build in each browser.

To see what the extension decides on a page, open the developer console on
that tab, run `sessionStorage.setItem("awayDoomscrollinDebug", "1")` and reload.
The log stays in that tab's console.

Some rules keep the extension working and its privacy promises true:

- Detect pages from their address and structure, never from text on the page,
  so the extension works in every language.
- Add no network requests, remote code or analytics.
- If a change stores something new, list it in PRIVACY.md, the README, the
  privacy page inside the extension and the store listing.
- Change the English and Turkish texts together, in plain language. Each one is
  written on its own, not translated word for word.
- Test on the real site in both modes, signed in and signed out when it
  matters.

## Pull requests

Keep each pull request to one change, explain how you tested it and make sure
`npm run verify` passes. By contributing, you agree that your work is licensed
under GPL-3.0-only, like the rest of the project.
