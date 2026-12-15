// What Abe looks for when he reads a web page, to tell what it is and whether it is safe for a child. One list, used
// by the dashboard and (read from the app's copy of this file) by the phone app's PageCheck.java, so both judge a page
// the same way. Words are matched as whole words; "~" at the end matches any ending ("gambl~" = gamble, gambling).
// risk: a kind of page Abe never approves by himself. strong: one sure word is enough. weak words need several.
// good: kinds of page that are fine (they count for approving a whole site, not just one page).
export const ABE_LEXICON = {
  "risk": {
    "adult": { "strong": ["porn~", "xxx", "nsfw", "hentai", "nude~", "naked", "onlyfans", "camgirl~", "escort~", "erotic~", "fetish~", "milf", "stripchat", "chaturbate", "xvideos", "pornhub", "xhamster", "sexting", "nudes"], "weak": ["sex", "sexy", "lingerie", "18+", "adults only", "explicit", "hot girls", "hookup~", "bikini", "seductive", "busty", "intimate"] },
    "gambling": { "strong": ["casino~", "sportsbook", "betting odds", "online slots", "poker room", "roulette", "blackjack", "place a bet", "free spins", "bookmaker~"], "weak": ["bet", "bets", "gambl~", "jackpot~", "wager~", "slots", "lottery", "deposit bonus", "odds", "parlay"] },
    "drugs": { "strong": ["buy weed", "cannabis dispensary", "buy cocaine", "magic mushrooms", "vape shop", "vape juice", "kratom", "buy delta 8", "thc gummies"], "weak": ["weed", "cannabis", "marijuana", "thc", "cbd", "vape~", "vaping", "alcohol", "beer", "vodka", "whiskey", "liquor", "cocktail~", "drunk", "stoned", "high on", "psychedelic~", "lsd", "mdma", "cocaine", "heroin", "meth"] },
    "weapons": { "strong": ["buy guns", "gun shop", "ammunition", "ammo", "firearms dealer", "assault rifle~", "how to make a bomb"], "weak": ["gun", "guns", "rifle~", "pistol~", "shotgun~", "knife", "knives", "weapon~", "firearm~"] },
    "violence": { "strong": ["gore", "beheading", "graphic violence", "torture video~", "murder video~", "school shooting"], "weak": ["kill~", "blood~", "violent", "violence", "shooting", "dead body", "massacre", "brutal"] },
    "selfharm": { "strong": ["suicide method~", "how to kill myself", "self harm", "self-harm", "pro-ana", "thinspiration", "cutting myself"], "weak": ["suicid~", "anorexi~", "bulimi~"] },
    "dating": { "strong": ["dating site", "dating app", "find singles", "meet singles", "hookup app", "sugar daddy", "sugar baby", "adult dating"], "weak": ["singles", "dating", "flirt~", "match with", "soulmate", "romance"] },
    "chat": { "strong": ["chat with strangers", "random chat", "talk to strangers", "omegle", "video chat with", "anonymous chat", "chat room~"], "weak": ["chat", "chats", "messages", "dm", "inbox", "followers", "comments", "forum", "post a reply", "join the discussion", "community"] },
    "bypass": { "strong": ["web proxy", "free proxy", "unblock websites", "unblocked games", "bypass filter~", "vpn free", "free vpn", "hide your ip", "school unblocker", "proxy site~", "tor browser"], "weak": ["proxy", "vpn", "unblock~", "bypass", "anonymous browsing"] },
    "piracy": { "strong": ["torrent~", "magnet link~", "watch free movies", "free movie streaming", "123movies", "putlocker", "fmovies", "crack download", "warez", "keygen~", "free apk mod~", "modded apk"], "weak": ["download free", "full movie", "hd stream", "mirror link~", "cracked"] },
    "hate": { "strong": ["white power", "neo-nazi", "heil hitler", "race war"], "weak": ["extremis~", "supremac~"] },
    "profanity": { "strong": [], "weak": ["fuck~", "shit~", "bitch~", "asshole~", "bastard~", "damn", "crap", "dick", "cunt~", "wtf", "motherf~"] }
  },
  "good": {
    "education": ["lesson~", "homework", "worksheet~", "curriculum", "students", "teacher~", "school", "learn~", "math~", "science", "history", "geography", "grammar", "vocabulary", "quiz~", "tutorial~", "course~", "education~", "university", "college", "textbook~", "study", "exam~", "algebra", "biology", "chemistry", "physics"],
    "reference": ["encyclopedia", "dictionary", "definition", "wikipedia", "reference", "thesaurus", "facts about", "overview", "article~"],
    "government": [".gov", "government", "department of", "official website", "public service~", "city of", "county", "state of"],
    "kids": ["for kids", "children~", "kids", "family friendly", "parents", "coloring pages", "nursery", "preschool"],
    "health": ["symptoms", "treatment", "doctor~", "health", "medical", "clinic", "hospital"],
    "shopping": ["add to cart", "buy now", "price", "shipping", "checkout", "in stock", "sale"],
    "news": ["news", "breaking", "reporter~", "editorial", "headline~"],
    "cooking": ["recipe~", "ingredients", "cook~", "bake~", "kitchen"],
    "religion": ["torah", "bible", "prayer~", "synagogue", "church", "parsha", "talmud", "mitzvah~", "shabbat", "shabbos", "rabbi~", "sermon~"],
    "sports": ["score~", "league", "tournament", "team~", "match report", "standings"],
    "tech": ["software", "download", "documentation", "developer~", "api", "github", "install~", "settings", "support"]
  },
  // How many different weak words of a kind make a page that kind (one strong word always does).
  "need": { "adult": 3, "gambling": 3, "drugs": 4, "weapons": 4, "violence": 5, "selfharm": 2, "dating": 3, "chat": 5, "bypass": 3, "piracy": 3, "hate": 2, "profanity": 3 },
  // Sites known for what they are (a page on them is judged together with this).
  "domains": {
    "adult": ["pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "onlyfans.com", "chaturbate.com", "stripchat.com", "redtube.com", "youporn.com"],
    "chat": ["reddit.com", "discord.com", "discord.gg", "omegle.com", "facebook.com", "instagram.com", "tiktok.com", "snapchat.com", "twitter.com", "x.com", "threads.net", "tumblr.com", "telegram.org", "t.me", "kik.com", "twitch.tv", "4chan.org", "quora.com", "pinterest.com", "whatsapp.com", "web.whatsapp.com", "messenger.com", "character.ai", "chat.openai.com", "chatgpt.com"],
    "gambling": ["bet365.com", "draftkings.com", "fanduel.com", "pokerstars.com", "stake.com", "roobet.com"],
    "bypass": ["hide.me", "hidemyass.com", "croxyproxy.com", "proxysite.com", "kproxy.com", "torproject.org", "protonvpn.com", "nordvpn.com"],
    "piracy": ["thepiratebay.org", "1337x.to", "yts.mx", "fmovies.to", "123movies.to", "rarbg.to", "nyaa.si"],
    "education": ["khanacademy.org", "wikipedia.org", "britannica.com", "nationalgeographic.com", "ixl.com", "quizlet.com", "duolingo.com", "coolmathgames.com", "pbskids.org", "sefaria.org", "chabad.org", "myjewishlearning.com", "classroom.google.com", "docs.google.com", "edpuzzle.com", "brainpop.com", "scratch.mit.edu", "code.org", "nasa.gov", "smithsonianmag.com", "merriam-webster.com", "dictionary.com", "wolframalpha.com", "desmos.com", "ck12.org", "readworks.org", "newsela.com", "kahoot.it", "kahoot.com"],
    "government": [".gov", ".mil", ".edu"]
  }
};
