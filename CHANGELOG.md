# Changelog

All notable changes to AwayDoomscrollin' Browser are listed here.

## 1.0.0 — 9 December 2026

### What the modes cover

The two modes now have one rule each:

- **Strict Mode leaves only messages open.** No Instagram post, Reel or Story
  opens, not even one sent to you in a message, and every profile grid is
  covered, your own and Saved included. No TikTok video opens, including one
  sent to you. On YouTube, Home and Subscriptions are covered, every Short is
  blocked and playlists are dropped; a long video you search for plays on its
  own, without comments or live chat.
- **Balanced Mode lets you open one thing at a time.** One Instagram post or
  Reel (a Reel always opens in the post viewer, never in the scrolling Reels
  viewer), one person's Story or one highlight (when the viewer moves on to
  someone else, it closes), one TikTok video or one YouTube video or Short.
  Profiles, Saved, search and subscriptions stay open. Previews in Instagram
  messages are visible.
- In both modes, nothing plays after the item you opened: the post viewer
  cannot step to the next item, and YouTube's recommendations, autoplay,
  next button and end-of-video grid are hidden. YouTube Home is now covered
  in Balanced Mode too, and a YouTube Mix (an endless generated playlist) is
  dropped in both modes.
- YouTube notifications no longer cover normal video thumbnails; only
  notifications that link to a Short are covered.

### Browsers

- The extension is made for desktop Chrome and Firefox. It is no longer listed
  for Firefox for Android, which it was never built or tested for.

### Fixes

- Stops recorded at the same moment in several tabs no longer overwrite each
  other; the background script records them one after another.
- The toolbar tooltip showed no number in "… of 3 platforms protected".
- The on-page "Go to TikTok home" and "Go to regular YouTube" buttons led to
  stopped pages; they now open TikTok messages and YouTube's You page.
- A redirect (for example leaving a Mix, or a Short opened through a normal
  video link) could keep restarting on YouTube and leave the page stuck
  loading. Each redirect now starts once.
- TikTok: playlist cards on profiles are covered in Strict Mode like the
  videos next to them.
- TikTok: a photo post is treated as a single item like a video. Before, its
  viewer could step on to the next video.
- YouTube: with recommendations hidden, the empty side column is removed so
  the video widens; it stays when a playlist you chose is playing.
- Detection no longer depends on the language of the site's interface.
- Feeds, Instagram Stories and TikTok cards no longer flash for a moment while
  switching pages.
- YouTube Home and TikTok Explore show their explanation on screen instead of a
  blank black page.
  This also holds when signed out or with watch history off, when YouTube
  shows only a small prompt on Home.
- YouTube: the channel name of a covered search result no longer shows through
  the cover.
- Shorts in YouTube search results were rendered as an empty gap; they now show
  as covered cards.
- Covered videos (for example on Instagram hashtag pages) no longer keep
  playing silently in the background.
- TikTok LIVE cards in search results are covered like other video cards.
- Removed a horizontal scrollbar on YouTube watch pages.
- A Shorts rule could be dropped entirely by browsers without `:has()` support.
- YouTube: the end-of-video recommendation grid (also opened by scrolling in
  fullscreen) and the paused "more videos" strip are hidden.
- YouTube: a long video is no longer covered just because its card links to a
  Short somewhere; only a card whose own thumbnail opens a Short counts.
- Instagram: the post viewer no longer steps to the next or previous item with
  its edge arrows or the arrow keys. This stepping reached Reels that the
  profile grid covers.
- TikTok: when watching a single video, the side panel's "Creator videos" grid
  is hidden, so one video cannot lead to the next by tapping.

### Design

- Covers are text only, as in the Android app: the shield icon is gone, the
  title is calmer and the line about what stays open is in the app's cyan.
  Covered cards (for example Shorts in search) are plain black.
- Story rings are covered with round discs instead of square boxes.
- Covers take the corner radius of the card they hide and show a thin edge, so
  they stay visible on black backgrounds.
- Shelves of YouTube Shorts show an explanation instead of an empty block.

### Menu

- Texts on the page (covers and the turn-off question) now follow the language
  chosen in the menu, not only the browser's language.
- The extension is now called "AwayDoomscrollin' Feed Blocker" (Turkish:
  "AwayDoomscrollin' Akışa Son"), the same names as the Android app.
- Four tabs: Home, Platforms, Analytics and About, in a wider menu with
  larger text (13 px at least). The first-run page was redesigned too: each
  platform is a card with its own switch and mode.
- The header shows the day streak: days in a row with all three platforms
  protected. Turning any one off resets it. Home shows whether protection is
  on, above today's number.
- Titles and numbers use Manrope, bundled with the extension (SIL Open Font
  License 1.1; nothing is loaded from the web).
- Home: the fix when something is wrong ("Turn protection on", "Allow
  supported sites"); today's count with today's busiest hour; and the last
  stopped feeds ("Today 22:14"), as in the Android app. A tab opened before
  an install or update offers a reload.
- Platforms opens on the open tab's platform. Each platform is turned on and
  off with a switch; turning it off asks first, and "Turn off" only works
  after five seconds, shown by a line that fills under "Turn off anyway"
  (also on the page itself). Strict Mode is marked as
  recommended; each mode says in one line what it does, and the "Stopped /
  Still available" lists follow the mode.
- Analytics opens on This week (Home already shows today) and shows Today,
  This week, This month (from the 1st) or All time, a Monday-to-Sunday chart
  and the busiest hour. Only counts per day and hour (for 35 days) and the
  platform and time of the last ten stops are stored.
- "What gets stopped" at the bottom of Platforms opens a page inside the
  extension that lists, for each platform and mode, what is stopped and what
  stays open. It ships with the extension, so it always matches the version.
- About: a plain list of links with line icons.
- All English and Turkish text was rewritten in plain language and matches
  the Android app: the modes are "Sert Mod" and "Dengeli Mod", the count is of
  "engelleme" (blocks), turning a platform off warns that the day streak
  resets, and on a tie the busiest hour is the earlier one. TikTok's "For You"
  is called "Sana Özel" as in TikTok's own Turkish interface.

### Performance

- On Instagram, the extension's work on an idle page dropped from about 6 ms
  to about 2.6 ms per check.

### Privacy

- The privacy policy lists every stored value, including the menu language,
  the daily counts and when all three platforms were last turned on (for the
  day streak). The extension reads no account names.

## 0.3.0

- First public release.
