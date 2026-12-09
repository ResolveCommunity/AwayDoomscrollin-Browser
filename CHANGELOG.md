# Changelog

## 1.0.0 (9 December 2026)

### Modes

- **Strict Mode leaves only messages open.** No Instagram post, Reel or story
  opens, not even one sent to you in a message, and every profile grid is
  covered. No TikTok video opens, including one sent to you. On YouTube, Home,
  Subscriptions and Shorts are closed; a long video you search for plays on
  its own, without playlists, comments or live chat.
- **Balanced Mode lets you open one thing at a time:** one Instagram post,
  Reel, story or highlight, one TikTok video, or one YouTube video or Short.
  Profiles, Saved, search and subscriptions stay open.
- In both modes, nothing plays after what you opened. The post viewer does not
  step to the next item, and YouTube's recommendations, autoplay, next button
  and end-of-video grid are hidden. YouTube Home and Mixes are closed in both
  modes.

### Menu and setup

- New name: AwayDoomscrollin' Feed Blocker (in Turkish, AwayDoomscrollin'
  Akışa Son), the same as the Android app.
- The menu has four tabs: Home, Platforms, Analytics and About.
- Home shows today's blocks, today's busiest hour, the latest blocks and the
  day streak: the days in a row on which all three platforms were protected.
  Turning any platform off resets it.
- Analytics shows today, this week, this month and all time, with a weekly
  chart and the busiest hour.
- Turning a platform off asks first, and "Turn off anyway" works only after
  five seconds, in the menu and on the card shown in TikTok's feed.
- A "What gets stopped" page lists, for each platform and mode, what is closed
  and what stays open.
- The setup page lets you choose a mode for each platform.
- Texts on the page follow the language chosen in the menu. All English and
  Turkish texts were rewritten.
- Titles and numbers use the Manrope font, which ships with the extension.

### Design

- Covers are text only, without an icon, and take the shape of the card they
  hide.
- Story rings are covered with round discs.
- Shelves of YouTube Shorts show an explanation instead of an empty block.

### Fixes

- Detection no longer depends on the language of the site.
- Blocks counted at the same moment in several tabs are no longer lost.
- The toolbar tooltip showed no number in "… of 3 platforms protected".
- The on-page "Go to TikTok home" and "Go to normal YouTube" buttons led to
  closed pages. They now open TikTok messages and YouTube's You page.
- A redirect on YouTube could keep repeating and leave the page loading.
- Feeds, Instagram stories and TikTok cards no longer flash while switching
  pages.
- YouTube Home and TikTok Explore show an explanation instead of a blank black
  page, also when signed out.
- Covered videos no longer keep playing silently in the background.
- YouTube: channel names no longer show through covers, Shorts in search
  results are covered cards instead of empty gaps, and a long video is no
  longer covered just because its card links to a Short. Notifications are
  covered only when they lead to a Short.
- YouTube: when recommendations are hidden, the video takes the empty side
  column. A horizontal scrollbar on watch pages was removed.
- TikTok: playlist cards, LIVE cards and photo posts are handled like videos,
  and the "Creator videos" panel is hidden while you watch a single video.
- Instagram: the post viewer no longer steps to the next item with its arrows
  or the arrow keys.

### Browsers

- Made for desktop Chrome and Firefox. The extension is no longer offered for
  Firefox for Android.

### Privacy

- The extension no longer reads account names. The privacy policy lists every
  value it stores.

## 0.3.0

- First public release.
