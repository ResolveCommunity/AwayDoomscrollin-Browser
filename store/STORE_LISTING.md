# Store listing — AwayDoomscrollin' Browser 1.0.0

Every text below describes version 1.0.0 exactly. Copy it field by field into
the Chrome Web Store and Firefox Add-ons (AMO) dashboards. The Turkish and
English texts were written separately, not translated word for word.

Character limits are given for each field; the counts are for the text as
written here.

---

## 1. Name (both stores, from the extension itself)

The stores take the name from the extension's manifest
(`src/common/_locales/*/messages.json`, key `extensionName`), so it is already
set in the package.

| Language | Name | Characters (limit 75 / 50 on AMO) |
|---|---|---|
| Turkish | AwayDoomscrollin' Akışa Son | 27 |
| English | AwayDoomscrollin' Feed Blocker | 30 |

The same names as the Android app on Google Play ("AwayDoomscrollin' Akışa
Son" / "AwayDoomscrollin' Feed Blocker"), so both products are found under one
name. The words people search for (Reels, TikTok, Shorts, Instagram, YouTube,
short video) are in the summary and the description.

## 2. Short description

Chrome Web Store "Summary" also comes from the manifest (`extensionDescription`,
limit 132).

- **Turkish (131):** Instagram, TikTok ve YouTube'daki sonsuz akışlara perde çeker. Mesajlar açık kalır. Her platform için Sert ya da Dengeli Mod seçin.
- **English (132):** Covers endless feeds on Instagram, TikTok and YouTube with a curtain. Messages stay open. Pick Strict or Balanced Mode per platform.

AMO "Summary" (limit 250):

- **Turkish (250):** Instagram, TikTok ve YouTube'daki sonsuz kısa video akışlarının üstüne perde çeker; siteleri kapatmaz, mesajlar açık kalır. Her platform için Sert ya da Dengeli Mod seçin, engellemelerinizi ve gün serinizi menüden izleyin. Açık kaynaklı ve reklamsız.
- **English (236):** Covers the endless short-video feeds on Instagram, TikTok and YouTube with a curtain; the sites keep working and messages stay open. Choose Strict or Balanced Mode per platform and follow your blocks and day streak. Open source, no ads.

---

## 3. Full description — Turkish

Use the same text on both stores.

```
AwayDoomscrollin', Instagram, TikTok ve YouTube'daki sonsuz kısa video akışlarının üstüne perde çeker. Süre sınırı ya da bekleme ekranı koymaz, siteleri kapatmaz: yalnızca sizi içine çeken akış perdenin arkasında kalır. Mesajlarınız, aramanız ve ayarlarınız her zaman çalışır.

HER PLATFORM İÇİN BİR MOD

Sert Mod (önerilen): Akışlar tamamen kapanır, yalnızca mesajlar açık kalır.
• Instagram'da hiçbir gönderi, Reels ya da hikâye açılmaz; size mesajla gönderilenler de. Profil ızgaraları örtülür.
• TikTok'ta hiçbir video açılmaz; size gönderilenler de. Arama sonuçları ve profil videoları da örtülür.
• YouTube'da ana sayfa, Abonelikler ve Shorts kapanır. Aradığınız uzun bir video öneri, otomatik oynatma, oynatma listesi, yorum ve canlı sohbet olmadan oynar.

Dengeli Mod: Akışlar kapanır ama tek seferde bir içerik açabilirsiniz.
• Bir gönderi, bir Reels, bir kişinin hikâyesi, bir TikTok videosu ya da bir YouTube videosu veya Shorts açılır.
• Açtığınız içerik tek başına oynar; ardından başka bir şey başlamaz.
• Profiller, arama ve abonelikler açık kalır.

Hangi modun neyi kapatıp neyi açık bıraktığını eklentideki "Neler durduruluyor?" sayfası platform platform listeler.

EKLENTİ MENÜSÜNDE

• Bugün yapılan engelleme sayısı, günün en yoğun saati ve son engellemeler
• Gün serisi: üç platform da korunduğu sürece kaç gündür devam ettiğini gösterir. Bir platformu kapatırsanız sıfırlanır.
• Analiz: bugün, bu hafta, bu ay ve tüm zamanlarda yapılan engellemeler, platform dağılımı, haftalık grafik ve en yoğun saat
• Her platform için ayrı açma kapama ve mod seçimi
• Türkçe ve İngilizce arayüz

KORUMAYI KAPATMAK

Bir platformu kapatmak istediğinizde eklenti önce sorar ve "Yine de kapat" düğmesi beş saniye sonra çalışır. Kaydırma isteği çoğu zaman bu sürede geçer.

GİZLİLİK

Eklenti ücretsiz ve GPL-3.0 lisansıyla açık kaynaklıdır. Reklam, analitik, telemetri ya da uzaktan kod içermez ve hiçbir sunucuya bağlanmaz. Ayarlarınız ve engelleme sayılarınız yalnızca bu tarayıcıda saklanır. Hesap adlarınızı, mesajlarınızı ya da gezinme geçmişinizi okumaz.

BİLMENİZ GEREKENLER

• Eklenti, siteleri hangi dilde kullandığınızdan bağımsız çalışır.
• Instagram, TikTok ya da YouTube sayfalarını değiştirdiğinde eklenti bir akışı kaçırabilir ya da örtmemesi gereken bir şeyi örtebilir. Bunları güncellemelerle düzeltiyoruz; fark ederseniz support@awaydoomscrollin.com adresine yazın.
• Android için ayrı bir AwayDoomscrollin' uygulaması da var. Eklentiyle bağlantılı değildir; kendi izinleri, ayarları ve gizlilik politikası vardır: https://awaydoomscrollin.com/tr/
• Eklentinin Instagram (Meta), TikTok (ByteDance) ya da YouTube (Google) ile bir bağlantısı yoktur ve bu şirketler tarafından desteklenmez.

Resolve Community tarafından geliştirilir.
Kaynak kodu: https://github.com/ResolveCommunity/AwayDoomscrollin-Browser
```

## 4. Full description — English

```
AwayDoomscrollin' covers the endless short-video feeds on Instagram, TikTok and YouTube with a curtain. It sets no time limits or waiting screens and doesn't block the sites: only the feed that pulls you in stays behind the curtain. Your messages, search and settings always work.

A MODE FOR EACH PLATFORM

Strict Mode (recommended): feeds close completely; only messages stay open.
• On Instagram, no post, Reel or story opens, not even one sent to you in a message. Profile grids are covered.
• On TikTok, no video opens, not even one sent to you. Search results and profile videos are covered too.
• On YouTube, Home, Subscriptions and Shorts are closed. A long video you search for plays without recommendations, autoplay, playlists, comments or live chat.

Balanced Mode: feeds close, but you can open one thing at a time.
• One post, one Reel, one person's story, one TikTok video, or one YouTube video or Short.
• What you open plays on its own; nothing starts after it.
• Profiles, search and subscriptions stay open.

The extension's "What gets stopped" page lists, platform by platform, what each mode closes and what it leaves open.

IN THE EXTENSION MENU

• Today's blocks, today's busiest hour and your most recent blocks
• Day streak: how many days in a row all three platforms have been protected. Turning one off resets it.
• Analytics: blocks today, this week, this month and of all time, the split by platform, a weekly chart and the busiest hour
• An on/off switch and a mode for each platform
• English and Turkish interface

TURNING PROTECTION OFF

When you turn a platform off, the extension asks first, and "Turn off anyway" only works after five seconds. The urge to scroll usually passes in that time.

PRIVACY

The extension is free and open source under the GPL-3.0 license. It has no ads, analytics, telemetry or remote code, and it connects to no server. Your settings and block counts are stored only in this browser. It does not read your account names, messages or browsing history.

GOOD TO KNOW

• The extension works whatever language you use the sites in.
• When Instagram, TikTok or YouTube change their pages, the extension may miss a feed or cover something it shouldn't. We fix these in updates; if you notice one, write to support@awaydoomscrollin.com.
• There is also a separate AwayDoomscrollin' app for Android. It is not connected to the extension and has its own permissions, settings and privacy policy: https://awaydoomscrollin.com/en/
• The extension is not affiliated with or endorsed by Instagram, TikTok or YouTube, or by Meta, ByteDance or Google.

Made by Resolve Community.
Source code: https://github.com/ResolveCommunity/AwayDoomscrollin-Browser
```

---

## 5. Release notes for 1.0.0

Paste into AMO "Release notes" (and the website changelog if it has one).

**Turkish**

```
• Yeni ad: AwayDoomscrollin' Akışa Son, Android uygulamasıyla aynı.
• Akışların üstüne simgesiz, sade bir perde çekilir; mesajlar her zaman açık kalır.
• Her platform için iki mod: Sert Mod yalnızca mesajları açık bırakır; Dengeli Mod tek seferde bir içerik açmanıza izin verir.
• YouTube'da Sert Mod'da Abonelikler, yorumlar ve canlı sohbet de kapanır; iki modda da öneriler ve otomatik oynatma gizlenir.
• Yeni menü: bugünkü engellemeler, gün serisi, Analiz (bugün, bu hafta, bu ay, tüm zamanlar) ve "Neler durduruluyor?" sayfası.
• Kurulum sayfasında her platform için mod seçimi.
• Bir platformu kapatmadan önce beş saniyelik bekleme.
• Eklenti artık hesap adlarını okumuyor. Sayılar tarayıcıda, aynı anda açık birden fazla sekmede de doğru tutuluyor.
• Masaüstü Firefox için yapılmıştır; Firefox for Android'de artık sunulmuyor.
```

**English**

```
• New name: AwayDoomscrollin' Feed Blocker, the same as the Android app.
• Feeds are covered by a plain curtain without icons; messages always stay open.
• Two modes for each platform: Strict Mode leaves only messages open; Balanced Mode lets you open one thing at a time.
• On YouTube, Strict Mode also closes Subscriptions, comments and live chat; both modes hide recommendations and autoplay.
• New menu: today's blocks, a day streak, Analytics (today, this week, this month, all time) and a "What gets stopped" page.
• Choose a mode for each platform during setup.
• A five-second wait before a platform can be turned off.
• The extension no longer reads account names. Counts stay correct even with several tabs open at once.
• Made for desktop Firefox; the add-on is no longer offered for Firefox for Android.
```

---

## 6. Screenshots

Generated with `node scripts/store-screenshots.mjs` into
`store/screenshots/{tr,en}/` at 1280 × 800 (both stores accept this size). They
show the real extension pages, filled with sample numbers; each image says so
in small print, and the first one says it is a real screenshot.

| # | File | Headline (TR) | Headline (EN) |
|---|---|---|---|
| 1 | `1-curtain.png` | Akış yerine perde | A curtain instead of the feed |
| 2 | `2-home.png` | Bugün kaç akışın engellendiğini görün | See how many feeds were blocked today |
| 3 | `3-platforms.png` | Her platform için Sert ya da Dengeli | Strict or Balanced, for each platform |
| 4 | `4-analytics.png` | Haftanızı ve en yoğun saatinizi görün | See your week and your busiest hour |
| 5 | `5-guide.png` | Neyin açık kaldığını bilin | Know what stays open |
| 6 | `6-setup.png` | Kurulum bir dakika sürer | Setup takes a minute |

The first image is a real screenshot of Instagram with the feed covered
(`store/shots/curtain-{tr,en}.png`), taken in the browser with no personal
account details visible. The others show the extension's own pages with
sample numbers.

Chrome Web Store takes at most five screenshots: upload 1–5 there and leave
out `6-setup.png`. Firefox Add-ons takes all six.

Chrome Web Store also needs a small promo tile: `store/screenshots/{tr,en}/promo-440x280.png`.
The marquee promo tile (optional, used only if the store features the
extension) is `store/screenshots/{tr,en}/marquee-1400x560.png`.

---

## 7. Store settings to check

**Both stores**

- Homepage: `https://awaydoomscrollin.com/`
- Support e-mail: `support@awaydoomscrollin.com`
- Privacy policy: `https://awaydoomscrollin.com/en/privacy/`

**Firefox Add-ons**

- Tags: remove the ones that do not describe the extension (`anti tracker`,
  `dark mode`, `facebook`, `google`, `streaming`). Keep `social media`,
  `youtube` and `privacy`; add `productivity` if it is offered.
- Categories: keep "Social & Communication"; "Privacy & Security" and
  "Photos, Music & Videos" are less accurate.
- Data collection: `none` (already declared in the manifest).

**Chrome Web Store — Privacy practices tab**

- Single purpose: *AwayDoomscrollin' has a single purpose: to stop the endless
  short-video feeds on Instagram, TikTok and YouTube. It covers these feeds
  with a curtain while the sites themselves keep working, and messages always
  stay open. For each platform the user chooses Strict Mode, where only
  messages stay open, or Balanced Mode, where one post, Reel, story or video
  can be opened at a time and nothing plays after it.*
- Remote code: No.
- Data usage: no user data is collected; tick none of the categories.

## 8. Permission justification (Chrome Web Store)

- `storage`: Keeps the user's choices for each platform, on or off and the
  mode, the menu language, and local statistics: total and per-platform block
  counts, counts per day and hour for the last 35 days, the platform and time
  of the last ten blocks, and when all three platforms were last turned on,
  for the day streak. Nothing leaves the browser.
- Host permissions: The extension runs only on instagram.com, tiktok.com and
  youtube.com, including their m. sites. There it recognises feeds from the
  page address and structure, covers them in place, stops feed scrolling, and
  on YouTube reads the canonical video link to tell a Short from a normal
  video. In Balanced Mode a single post, Reel, story or video opens on its
  own; in Strict Mode none opens. All decisions are made in the browser, and
  no page content is stored or sent anywhere.

## 9. Store identity

- Developer / publisher: Resolve Community
- Product website: `https://awaydoomscrollin.com/`
- Developer website: `https://resolvecommunity.com/`
