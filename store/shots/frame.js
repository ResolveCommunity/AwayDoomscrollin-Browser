// One store image: a short headline on the left, a real extension page on the
// right. ?shot=curtain|home|platforms|analytics|guide|setup|promo|marquee&lang=tr|en
(function storeFrame() {
  "use strict";

  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") === "en" ? "en" : "tr";
  const shot = params.get("shot") || "home";
  document.documentElement.lang = lang;

  const copy = {
    tr: {
      note: "Örnek verilerle gösterilmiştir; ekranlar sonraki sürümlerde farklı görünebilir. Eklenti Instagram, TikTok ve YouTube ile bağlantılı değildir; ücretsiz ve açık kaynaktır, verileriniz yalnızca tarayıcınızda kalır.",
      realNote: "Gerçek ekran görüntüsüdür; Instagram'ın ve eklentinin görünümü güncellemelerle değişebilir. Eklenti Instagram, TikTok ve YouTube ile bağlantılı değildir.",
      curtain: ["Akış yerine perde", "Instagram, TikTok ve YouTube açık kalır; yalnızca sonsuz akışın üstüne perde çekilir. Mesajlar her zaman çalışır."],
      home: ["Bugün kaç akışın engellendiğini görün", "Günün en yoğun saati, son engellemeler ve gün seriniz tek bakışta."],
      platforms: ["Her platform için Sert ya da Dengeli", "Sert Mod yalnızca mesajları açık bırakır; Dengeli Mod tek seferde bir içerik açmanıza izin verir."],
      analytics: ["Haftanızı ve en yoğun saatinizi görün", "Bugün, bu hafta, bu ay ve tüm zamanlar; platform platform."],
      guide: ["Neyin açık kaldığını bilin", "Her platformda iki modun neyi kapatıp neyi açık bıraktığı tek sayfada."],
      setup: ["Kurulum bir dakika sürer", "Korunacak platformları ve modlarını ilk açılışta seçin."],
      promo: ["Sonsuz akışları engelleyin", "Mesajlar açık kalır."]
    },
    en: {
      note: "Shown with sample data; screens may look different in later versions. The extension is not affiliated with Instagram, TikTok or YouTube; it is free and open source, and your data stays in your browser.",
      realNote: "This is a real screenshot; Instagram and the extension may look different after updates. The extension is not affiliated with Instagram, TikTok or YouTube.",
      curtain: ["A curtain instead of the feed", "Instagram, TikTok and YouTube keep working; only the endless feed is covered. Messages always work."],
      home: ["See how many feeds were blocked today", "Today's busiest hour, your recent blocks and your day streak at a glance."],
      platforms: ["Strict or Balanced, for each platform", "Strict Mode leaves only messages open; Balanced Mode lets you open one thing at a time."],
      analytics: ["See your week and your busiest hour", "Today, this week, this month and all time, platform by platform."],
      guide: ["Know what stays open", "What each mode closes and leaves open on every platform, on one page."],
      setup: ["Setup takes a minute", "Choose the platforms and their modes the first time it opens."],
      promo: ["Block endless feeds", "Messages stay open."]
    }
  }[lang];

  const pages = {
    curtain: { kind: "image" },
    // Chrome Web Store's marquee tile (1400 × 560): the curtain, wide.
    marquee: { kind: "image" },
    home: { src: "popup/popup.html", kind: "popup" },
    platforms: { src: "popup/popup.html", kind: "popup", query: "page=applications&tab=https://www.instagram.com/" },
    analytics: { src: "popup/popup.html", kind: "popup", query: "page=analytics" },
    guide: { src: "guide/guide.html", kind: "page" },
    setup: { src: "onboarding/onboarding.html", kind: "page" }
  };

  const [headline, subline] = copy[shot === "marquee" ? "curtain" : shot];
  document.getElementById("headline").textContent = headline;
  document.getElementById("subline").textContent = subline;
  document.getElementById("note").textContent = shot === "promo"
    ? ""
    : shot === "curtain" || shot === "marquee" ? copy.realNote : copy.note;

  const frame = document.getElementById("frame");
  frame.dataset.shot = shot;
  if (shot === "promo") {
    document.getElementById("device").remove();
    return;
  }
  const page = pages[shot];
  frame.dataset.kind = page.kind;
  // A real screenshot of a covered feed, taken in the browser.
  if (page.kind === "image") {
    const image = document.createElement("img");
    image.src = `/store/shots/curtain-${lang}.png`;
    image.alt = "";
    document.getElementById("screen").replaceWith(image);
    return;
  }
  const query = [`lang=${lang}`, page.query].filter(Boolean).join("&");
  document.getElementById("screen").src = `/src/common/${page.src}?${query}`;
})();
