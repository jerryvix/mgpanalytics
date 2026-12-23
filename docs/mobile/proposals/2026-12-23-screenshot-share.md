# Screenshot share prompt (plan, not built)

**Owner ask (Dec 23):** when someone takes a screenshot in the app, offer a light, easy-to-dismiss prompt to share it to Instagram, X, Reddit and so on, as a clean version with the MGP watermark and their invite link where the platform allows it.

## Why it isn't built tonight
It needs two native modules that build 10 doesn't have, so it can't ship over the air:
- `expo-screen-capture` (`addScreenshotListener`): iOS tells the app a screenshot happened, but doesn't hand over the image.
- `react-native-view-shot` (or `expo-image-manipulator` + a captured view): to draw a clean card of what's on screen.

That means a new app build and a TestFlight upload, which wait for the owner's go-ahead.

## How it would work
1. **Detect:** `addScreenshotListener` on Today, the game page and the Analyst (the screens worth sharing). Ignore a second screenshot within 30 seconds.
2. **Prompt:** a small bar slides up from the bottom for 6 seconds: "Share this?" with a Share button and an X. Swipe or X dismisses; three dismissals in a row turn it off (Profile can turn it back on). Never blocks the screen.
3. **Clean image:** capture the visible card (game card, Betting Splits block, or one Analyst answer) with view-shot, not the raw screenshot, so the status bar, tab bar and keyboard are gone. Add a footer strip: the MGP mark, "mgp-analytics.com" and the person's first name and last initial ("Mike R's pass"), in Night List colors.
4. **Invite link:** the share sheet gets the image plus the person's share pass link (`/g/...?p=<code>` for a game, `/i/<code>` otherwise; D-136 share passes, 5 people, 48 hours). Instagram Stories takes the image only (the link goes in the sticker by hand, Instagram doesn't accept links from apps); X, Reddit, Messages and WhatsApp take image plus link.
5. **Measure:** log prompt shown, shared, dismissed to `app_activity`, so the owner can see if it's worth keeping.

## Size
About a day: the listener and prompt (half a day), the clean card renderer for three screen types (half a day), plus the build. Copy and the footer design go to the owner first.

## Next step for the owner
Say go, and it goes into build 11 together with the contacts list and Messages compose sheet (expo-contacts, expo-sms), which also need a build.
