// Apps that are often rebuilt ("modded": Piko, ReVanced, Morphe, InstaPro...), the servers they can't do without, and how to tell a copy.
// A copy can have any name and any id, but it still has to reach the same servers, and the parts inside it keep the names of the app it was made from.
//   ids     the real app
//   idLike  how the id of a copy looks
//   label   how its name begins (only for an app that Google Play doesn't know)
//   origin  what most of its own screens are called inside (the phone reports that: AppTells.madeFrom)
//   hosts   closed together with the app. Only addresses that belong to this app alone: Instagram's pictures also come from fbcdn.net, but so do Facebook's.
//   with    other apps that use these addresses: as long as one of those is open and filtered, they are closed per app and not for the whole phone
export const FAMILIES = [
  { id: "instagram", name: "Instagram", ids: ["com.instagram.android", "com.instagram.lite"], idLike: /\binsta(?:gram|pro|flow|ander|mod|plus|ultra)|\.piko\b/i, label: /^(?:insta(?:gram|pro|flow|nder|ander|mod|plus|ultra)?\b|piko\b|honista\b|myinsta\b|aeroinsta\b)/i, origin: /^com\.instagram\.(?!barcelona)/, hosts: ["instagram.com", "cdninstagram.com", "ig.me", "instagr.am"], with: ["com.instagram.barcelona"] },
  { id: "facebook", name: "Facebook", ids: ["com.facebook.katana", "com.facebook.lite"], idLike: /facebook\.(?:katana|lite)\b/i, label: /^facebook\b/i, origin: /^com\.facebook\.(?:katana|timeline|feed|composer|groups|photos|lite|marketplace)\b/, hosts: ["facebook.com", "fb.com", "fb.watch"], with: ["com.facebook.orca", "com.facebook.mlite", "com.instagram.android"] },
  { id: "tiktok", name: "TikTok", ids: ["com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go"], idLike: /tiktok|musically|ugc\.trill/i, label: /^tik ?tok\b/i, origin: /^com\.(?:ss\.android|zhiliaoapp)\b/, hosts: ["tiktok.com", "tiktokv.com", "tiktokv.us", "tiktokcdn.com", "tiktokcdn-us.com", "musical.ly"], with: [] },
  { id: "snapchat", name: "Snapchat", ids: ["com.snapchat.android"], idLike: /snapchat/i, label: /^snap(?:chat)?\b/i, origin: /^com\.(?:snapchat|snap\.(?!corekit|creativekit|loginkit|camerakit))/, hosts: ["snapchat.com", "sc-cdn.net", "snap-dev.net", "sc-gw.com"], with: [] },
  { id: "twitter", name: "X (Twitter)", ids: ["com.twitter.android", "com.twitter.android.lite"], idLike: /\.twitter\b/i, label: /^(?:x|twitter)$/i, origin: /^com\.twitter\.(?!sdk)/, hosts: ["twitter.com", "x.com", "twimg.com"], with: [] },
  { id: "reddit", name: "Reddit", ids: ["com.reddit.frontpage"], idLike: /reddit/i, label: /^reddit\b/i, origin: /^com\.reddit\b/, hosts: ["reddit.com", "redd.it", "redditmedia.com", "redditstatic.com"], with: [] },
  { id: "pinterest", name: "Pinterest", ids: ["com.pinterest"], idLike: /pinterest/i, label: /^pinterest\b/i, origin: /^com\.pinterest\b/, hosts: ["pinterest.com", "pinimg.com"], with: [] },
  { id: "tumblr", name: "Tumblr", ids: ["com.tumblr"], idLike: /tumblr/i, label: /^tumblr\b/i, origin: /^com\.tumblr\b/, hosts: ["tumblr.com"], with: [] },
  { id: "twitch", name: "Twitch", ids: ["tv.twitch.android.app"], idLike: /twitch/i, label: /^twitch\b/i, origin: /^tv\.twitch\b/, hosts: ["twitch.tv", "ttvnw.net", "jtvnw.net"], with: [] },
  { id: "whatsapp", name: "WhatsApp", ids: ["com.whatsapp", "com.whatsapp.w4b"], idLike: /whatsapp/i, label: /^(?:gb|fm|yo|og|aero|plus)? ?whats ?app\b/i, origin: /^com\.whatsapp\b/, hosts: ["whatsapp.com", "whatsapp.net", "wa.me"], with: [] },
  { id: "discord", name: "Discord", ids: ["com.discord"], idLike: /discord/i, label: /^discord\b/i, origin: /^com\.discord\b/, hosts: ["discord.com", "discord.gg", "discordapp.com", "discordapp.net", "discord.media"], with: [] },
];

/** Which of these apps this one was made from (one of FAMILIES), or null: the real app itself, one that came with the phone or is in Google Play, or any other app. */
export function copyOf(a) {
  const p = String((a && a.p) || "");
  if (!p || a.s || a.k || FAMILIES.some((f) => f.ids.includes(p)) || p.startsWith("com.familymdm.")) return null;
  const o = String(a.o || "");
  return (o && FAMILIES.find((f) => f.origin.test(o))) || FAMILIES.find((f) => f.idLike.test(p) || f.label.test(String(a.l || "").trim())) || null;
}
/** {package: "instagram"} for the copies among these apps. */
export const copiesIn = (packages) => Object.fromEntries((packages || []).map((a) => [a && a.p, copyOf(a)]).filter((x) => x[1]).map(([p, f]) => [p, f.id]));
