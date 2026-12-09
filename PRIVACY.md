# Privacy Policy — AwayDoomscrollin' Browser

Version 1.0.0 · Last updated: 9 December 2026

## Summary

Everything AwayDoomscrollin' Browser does happens in your browser. It has no
telemetry, analytics, advertising, tracking, remote configuration or remote
code, and it never sends requests to AwayDoomscrollin' or Resolve Community
servers.

## What the extension looks at

The extension only runs on its declared Instagram, TikTok and YouTube origins.
On those pages it:

- reads the page address and the structure of the page (for example, which
  elements are feeds, links or video players) to tell an endless feed apart
  from something the user opened on purpose;
- reads YouTube's canonical URL to recognise an actual Short, without using
  video length;
- watches wheel, touch and scrolling-key input on TikTok feeds so it can stop
  the feed; and
- adds and removes its own covers on the page.

While the extension menu is open, it checks whether the active tab is one of
the supported sites, to open that platform's settings and to offer a reload
when protection has not started in that tab yet. The browser
reveals the address only for the supported sites; nothing is stored.

It does not read or store the contents of posts, messages or comments, form
values, account names or passwords.

## Data collection and transmission

The extension does not send data to AwayDoomscrollin', Resolve Community, or
any analytics or advertising provider. No installation identifier is created
and no telemetry endpoint is contacted.

Instagram, TikTok and YouTube keep making their own network requests,
independently of the extension. Links in the extension to
`awaydoomscrollin.com`, `resolvecommunity.com` or Polar open those websites,
and their own privacy policies apply.

## Local storage and deletion

The following values are kept only in the browser's extension storage:

- whether Instagram, TikTok and YouTube protection are each turned on;
- the selected mode (Strict or Balanced) for each platform;
- the language chosen for the extension menu;
- how many times a feed was stopped, in total and for each platform;
- for the last 35 days, how many feeds were stopped on each day, for each
  platform and in each hour of the day (counts only, never addresses or
  pages), so the menu can show this week's chart and the busiest hour;
- the platform and time of the last ten blocks, for the "Recent blocks"
  list; and
- when all three platforms were last turned on, for the day streak (cleared
  when any platform is turned off).

All values are deleted when the user clears the extension's data or removes the
extension. They are not treated as confidential storage and never contain
sensitive information.

## Developer diagnostics

For troubleshooting, a developer can turn on a diagnostics log for a single tab
by setting a flag in that tab's session storage. It is off by default, writes
timings and page types only to that tab's console, and stores or sends nothing.

## Permissions

- **Instagram, TikTok and YouTube site access:** needed to recognise feeds,
  notice single-page navigation into short-form feeds, read YouTube's canonical
  URL, cover feeds and stop scrolling. If the browser withholds this access,
  protection cannot start on its own; the menu explains this and offers a
  permission request limited to the supported sites.
- **Storage:** needed to keep the settings and statistics listed above between
  browser sessions.

The extension does not request access to other websites, browsing history,
tabs on other sites, downloads, cookies, location, clipboard, camera or
microphone.

## Changes

Any future data collection or network behaviour must be added to the source
code, this policy and both browser-store disclosures before it is released. A
store update must never quietly introduce telemetry.

## Contact

Privacy and security questions may be sent to support@awaydoomscrollin.com.
