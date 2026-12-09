# AwayDoomscrollin' Feed Blocker

A browser extension for Chrome and Firefox that covers the endless feeds on
Instagram, TikTok and YouTube with a curtain. The sites keep working: your
messages, search and settings stay open, and only the feed that pulls you in
stays behind the curtain. There is no time limit.

Free and open source under the GPL-3.0 license. No ads, analytics or
telemetry, and nothing leaves your browser.

## Install

- **Chrome and Chromium-based browsers** (Edge, Brave, Opera, Vivaldi):
  [Chrome Web Store](https://chromewebstore.google.com/detail/nlnbeidkmlhlfggihfhmghennoalfgcg)
  - Chrome 105 or later
- **Firefox:** [Firefox Add-ons](https://addons.mozilla.org/addon/awaydoomscrollin/)
  - Firefox 140 or later

Both browsers give the extension access to Instagram, TikTok and YouTube when
you install it, and a setup page opens where you choose a mode for each
platform. If that access is later turned off in the browser's extension
settings, protection cannot start; the menu then says so and offers to allow it
again.

## How it works

- **The feed closes.** When a feed opens, a curtain covers it. In Strict Mode,
  opening something that is closed (a post, a video, a Short) takes you to a
  page without a feed instead: your messages on Instagram and TikTok, the You
  page on YouTube.
- **Nothing plays after what you opened.** The post viewer does not step to the
  next item, and YouTube's recommendations, autoplay, next button and
  end-of-video grid are hidden.
- **Turning off takes five seconds.** When you turn a platform off in the
  menu, or from the card that TikTok's feed shows, the button only works
  after five seconds. The urge to scroll usually passes in that time.
- **You see what was stopped.** The menu shows today's blocks and busiest hour,
  the last few blocks, a weekly chart, and a day streak: the days in a row on
  which all three platforms were protected. Turning any platform off resets
  the streak.

Detection uses the address and the structure of the page, not the words on it,
so it works whatever language you use the sites in. The menu is available in
English and Turkish.

## What each mode covers

Every platform has two modes. **Strict Mode** closes the feeds completely and
leaves only messages open. **Balanced Mode** closes the feeds but lets you open
one thing at a time. Strict Mode is the default and the recommended one; you
can change the mode for each platform in the menu, under Platforms.

### Instagram

| | Stopped | Still open |
|---|---|---|
| **Strict** | Feeds, stories, posts and Reels, every profile grid (including posts sent to you in messages) | Messages, account search and settings |
| **Balanced** | Home, Explore and Reels feeds; moving on to the next item | Messages, profiles, Saved, search, and one post, Reel, story or highlight at a time |

### TikTok

| | Stopped | Still open |
|---|---|---|
| **Strict** | Feeds, search results, profile videos, playlists and videos sent to you | Messages and settings |
| **Balanced** | For You, Following, Explore, LIVE and moving on to the next video | Messages, search, profiles and one video at a time |

### YouTube

| | Stopped | Still open |
|---|---|---|
| **Strict** | Home, Subscriptions, Shorts, recommendations, autoplay, playlists, comments and live chat | Search, channels, You and long videos, one at a time |
| **Balanced** | Home, Shorts shelves, recommendations next to videos, autoplay and Mixes | Search, subscriptions, channels, You, your playlists and one video or Short at a time |

The same lists are in the extension itself: open the menu, go to Platforms and
choose "What gets stopped".

## Privacy

Everything happens in your browser. The extension makes no network requests of
its own and creates no identifier. It stores only:

- which platforms are protected, and the mode for each;
- the menu language;
- block counts: in total, per platform, and per day and hour for the last
  35 days (numbers only, never addresses);
- the platform and time of the last ten blocks; and
- when all three platforms were last turned on, for the day streak.

It does not read or store posts, messages, comments, account names or
passwords. Removing the extension deletes all of it. Read
[PRIVACY.md](PRIVACY.md) for the full policy.

### Permissions

| Permission | Why |
|---|---|
| Access to `instagram.com`, `tiktok.com` and `youtube.com` (including their mobile `m.` sites) | To recognise feeds, cover them and stop scrolling. The extension runs on no other site. |
| `storage` | To keep the settings and counts listed above between browser sessions. |

## Good to know

- **It is a nudge, not a lock.** Anyone using the browser can turn protection
  off (after five seconds) or remove the extension. It is meant for people who
  want to stop themselves, not as a parental control.
- **Sites change.** When Instagram, TikTok or YouTube change their pages, the
  extension may miss a feed or cover something it shouldn't, until an update
  catches up. Keep the extension up to date, and tell us when you notice one.
- **Tabs opened before installing** or updating start being protected after a
  reload. The menu offers the reload when it sees such a tab.
- **Only the browser.** The extension does not affect the Instagram, TikTok or
  YouTube apps on your phone. The separate
  [AwayDoomscrollin' app](https://awaydoomscrollin.com/en/) does that on
  Android. It is not connected to the extension and has its own settings and
  privacy policy.

## Build from source

You need Node.js 20.15 or later. There are no dependencies to install.

```bash
npm run verify
```

This runs the tests, builds both browsers into `dist/chrome` and
`dist/firefox`, checks the built packages, and writes
`dist/awaydoomscrollin-chrome-v<version>.zip` and
`dist/awaydoomscrollin-firefox-v<version>.zip`.

To try a build without the stores:

- **Chrome:** open `chrome://extensions`, turn on Developer mode, choose
  "Load unpacked" and select `dist/chrome`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, choose "Load
  Temporary Add-on" and select `dist/firefox/manifest.json`.

### Project layout

| Path | What it holds |
|---|---|
| `src/common/content/` | The scripts that run on the sites: page rules (`route-rules.js`), covers and blocking (`content.js`, `content.css`) |
| `src/common/background/` | Counts blocks and keeps the toolbar badge up to date |
| `src/common/popup/` | The menu |
| `src/common/onboarding/` | The setup page shown after installing |
| `src/common/guide/` | The "What gets stopped" page |
| `src/common/privacy/` | The privacy page inside the extension |
| `src/common/_locales/` | English and Turkish texts |
| `src/manifests/` | The Chrome and Firefox manifests |
| `scripts/` | Build, packaging, build checks and store images |
| `test/` | Page rules, background counting scenarios and policy checks |
| `store/` | Store listing texts and screenshots |

## Feedback

- Bugs and feeds that slip through: [GitHub issues](https://github.com/ResolveCommunity/AwayDoomscrollin-Browser/issues)
  or support@awaydoomscrollin.com
- Security issues: see [SECURITY.md](SECURITY.md)
- How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md)
- Changes in each version: [CHANGELOG.md](CHANGELOG.md)

## License

Copyright (C) 2026 Resolve Community

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, version 3 of the License, known as GPL-3.0-only. See [LICENSE](LICENSE) for
the full text. The bundled Manrope font is under the
[SIL Open Font License 1.1](src/common/fonts/OFL.txt) instead.

[Resolve Community](https://resolvecommunity.com/en/) makes AwayDoomscrollin'.
AwayDoomscrollin' is not affiliated with or endorsed by Instagram, TikTok or
YouTube, or by Meta, ByteDance or Google.
