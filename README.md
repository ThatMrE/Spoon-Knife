# 🪩 Sociovia

[![CI](https://github.com/ThatMrE/Spoon-Knife/actions/workflows/ci.yml/badge.svg)](https://github.com/ThatMrE/Spoon-Knife/actions/workflows/ci.yml)

**Bar games for people who haven't met yet.**

Connecting to a bar's WiFi is the entire install. You get a list of the tables
in the room, you tap one, and you are playing something daft with the four
people two tables over inside a minute. The games are deliberately stupid and
short, because they are not the point — they are the excuse to talk to somebody
you would otherwise spend the whole evening not talking to.

The hard part of that is never the matching. It is the twenty seconds
afterwards, where four people stand up and scan a dark room for each other. So
everybody picks a colour and a symbol, says what they are wearing and roughly
where they are sitting, and can hold their phone up as a flag.

No app store, no accounts, no internet. One laptop — or one Android phone —
runs it for the room, and everybody else opens a URL.

The solo copy that is actually on the internet is
[sociovia.netlify.app](https://sociovia.netlify.app).

## Running it locally

Node 20 or newer. There are no dependencies, so there is nothing to install.

```sh
git clone https://github.com/ThatMrE/Spoon-Knife.git
cd Spoon-Knife
npm start
```

`npm start` is the multiplayer server. It prints a URL; every phone on the same
WiFi opens it. `npm run dev` restarts that server when a file changes, and
`npm test` runs the suite.

[sociovia.netlify.app](https://sociovia.netlify.app) is not that server. It is
the static build, which can only offer solo practice. Preview that build
locally with:

```sh
node tools/build-site.mjs
python3 -m http.server 8080 --directory site
```

Then open <http://127.0.0.1:8080>. Why the hosted copy is solo-only is
[below](#why-the-hosted-copy-is-solo-only).

It started as a recreation of [Spaceteam](https://spaceteam.ca/), which is
still the loudest game in it: everyone holds a console full of gizmos nobody
else can see, and everyone is given instructions for gizmos that are usually on
*somebody else's* console. The only way to fly the ship is to yell.

```
┌─────────────────────────┐        ┌─────────────────────────┐
│  ADA's phone            │        │  BO's phone             │
│                         │        │                         │
│  "Open POLY CONDUIT!"   │───────▶│  POLY CONDUIT  [CLOSED] │
│                         │ (shout)│                  ▲      │
│  CRYO WINCH   [MANUAL]  │◀───────│  "Set CRYO WINCH to     │
│         ▲               │ (shout)│   AUTO!"                │
└─────────────────────────┘        └─────────────────────────┘
```

## Four ways to play

**Solo practice, in any browser.** A static copy is at
[sociovia.netlify.app](https://sociovia.netlify.app). There is no server behind
it, so it runs the game *inside the page* — one console, no shouting, good for
learning the panel.

**With people who are not in the room**, on a public server. `Dockerfile` and
`fly.toml` deploy the real multiplayer server to Fly; see
[Deploying the multiplayer server](#deploying-the-multiplayer-server).

## Two ways to run the real thing

**On a phone, with no laptop at all.** Install the Android app, tap *Host a game
on this phone*, and everyone else taps *Find ships on this WiFi*. See
[The Android app](#the-android-app).

**From a laptop**, if you would rather play in the browser. From a checkout
([above](#running-it-locally)):

```sh
node server/index.js
```

It prints the addresses it's reachable on:

```
  🪩 SOCIOVIA

  Open this on every phone (same WiFi):

    http://192.168.1.24:3000
```

Everyone opens that URL in their phone's browser — or installs the Android app
(below) and skips the typing. One person taps **NEW SHIP** and reads the
four-letter code out loud; everybody else types it in. The host taps **LAUNCH**
once the crew is ready.

Set `PORT` to use a different port: `PORT=8080 node server/index.js`.

### Why the hosted copy is solo only

Static hosting cannot keep a WebSocket server alive, and multiplayer needs one
authority over the hull and the instructions. Rather than ship a page whose
buttons fail, the client asks `/discover` on load: if nothing answers, it hides
the multiplayer controls, says why, and offers practice instead.

Practice works because `core/` has no Node APIs, so the page can be both server
and client — the same trick the Android host uses, with an in-page transport
(`public/js/loopback.js`) in place of a socket.

### It has to be the same WiFi

Phones reach the server over the local network, so every phone and the host
machine must be on the same WiFi, and it must not be a "client isolation" /
guest network that blocks device-to-device traffic. If a phone can't load the
page, that's almost always why.

## The Android app

The app under `android/` can both **host** a game and join one, so a phone is
all you need:

* **Host from a phone.** One phone runs the whole game: a native listening
  socket, the game rules in an off-screen WebView, and that player's own client
  connecting back to `127.0.0.1` like anybody else.
* **Hosting survives a pocket.** The server runs in a foreground service with a
  wake lock, so the host can put their phone down, take a call, or let the
  screen sleep without throwing everyone else out of the game.
* **It finds the host for you.** Tap *Find ships on this WiFi* and it sweeps
  your subnet, so nobody reads an IP address out loud.
* **The screen never sleeps.** A phone that dims mid-wave was the worst part of
  playing this in a browser.
* **Real fullscreen, real app icon.** No URL bar eating the top of the console.

### Hosting in the background

The server and the game engine live in a foreground service, not in the
Activity, so the ship outlives the screen:

* A **wake lock** keeps the CPU up once the screen sleeps.
* The game is **ticked from a real scheduler** as well as from the engine's own
  JS interval. An off-screen WebView in a backgrounded process can have its
  timers throttled, which would quietly stall a game everyone else is still
  playing. The game is driven by deadlines rather than tick counts, so being
  ticked twice is harmless.
* The notification carries a **Stop hosting** action, because leaving a ship
  running by accident is the failure mode worth guarding against.
* Swiping the app away stops the service; pressing home does not.

The service type is `specialUse`: a phone acting as the game server for the room
it is in is honestly not `dataSync`, `mediaPlayback` or `connectedDevice`.
Notification permission is requested but never required — denying it only hides
the notification, it does not stop the service.

### How a phone hosts without a second copy of the rules

The obvious ways to host on Android are both bad: bundling Node adds a large
native dependency, and porting `core/game.js` to Java would leave two
implementations of the game free to drift apart.

So the split follows what actually needs to be native. A WebView cannot listen
on a port, but it runs JavaScript perfectly well — and the game rules were
already free of any Node API:

```
  ┌─ host phone ───────────────────────────────────────────┐
  │  Java    HostServer: TCP, RFC 6455 framing, assets     │
  │            ↕  open/message/close  ←→  send/close       │
  │  WebView core/rooms.js + game.js + panel.js + jargon.js│
  │            (the same files the Node server imports)    │
  └────────────────────────────────────────────────────────┘
        ↑ ws://…:3000/ws           ↑ ws://127.0.0.1:3000/ws
     other phones                  the host's own client
```

Only transport is written twice — `server/ws.js` in JavaScript and
`WebSocketFrames.java` in Java — and transport has no game semantics to drift.
The two are cross-checked against each other: both are pinned to the RFC 6455
handshake vector, and the Java framing is tested against frames produced by the
JS implementation and vice versa.

`core/` exists for exactly this reason. It holds the host-agnostic rules and is
served to browsers, while `server/` is the Node-only transport and is not.

### Installing it on a phone without the APK

The page installs to a home screen on its own — `manifest.webmanifest` and a
small service worker are what make a phone offer that — so a QR code on a table
is enough. It works from the public HTTPS site; a phone or laptop hosting on the
bar's WiFi serves plain HTTP, where browsers allow no service worker and there
is nothing to install from anyway.

What a phone downloads when it scans that code is **about 35 KB**:

| | bytes |
|---|---|
| what it used to be | 190,684 |
| gzip (the whole client is text) | 61,459 |
| and leaving the rules engine behind | **34,644** |

The last of those is the useful one. `core/` is the game rules, about 80 KB, and
somebody joining a table never runs them — only solo practice and a hosting
phone do. It loads on the tap that needs it rather than on every scan.

The service worker is **network first on purpose**. A game talks to a server
over a socket, so a client cached last week could speak a protocol this week's
server does not; the cache is only a fallback for when there is no network,
which is exactly when somebody opens the app to practise alone.

### Getting the APK

**[Download the latest release](https://github.com/ThatMrE/Spoon-Knife/releases/latest/download/sociovia.apk)**
— that link is what the home page offers, and it needs no GitHub account. Open
the file on the phone and allow the install when it asks. It is signed with the
standard Android debug key, which is what makes sideloading possible without a
store listing.

The APK is about **117 KB**, and that is close to its floor: it has no
dependencies at all, and the 58 KB of dex in it is the hand-written Java with
nothing else mixed in.

Releases are cut by `.github/workflows/release.yml`, from a tag or a manual run.
It builds the APK, refuses to publish one whose bundled client is incomplete —
an APK like that installs and then 404s on its own game — and attaches it as
`sociovia.apk`.

Every push also builds a debug APK as a CI artifact (`sociovia-debug-apk`, under
the Actions tab). That one is for checking a build: it expires, arrives as a zip
and needs a login, which is why it is not what the download link points at.

To build it yourself you need the Android SDK (Android Studio, or the
command-line tools):

```sh
cd android
./gradlew assembleDebug
# app/build/outputs/apk/debug/app-debug.apk
```

### The client is always loaded over HTTP, never from `file://`

The APK bundles the client, but a phone never opens it as a local file. When
hosting it is served from the phone's own HTTP server; when joining it is
fetched from whoever is hosting. Either way the page and its WebSocket share one
cleartext HTTP origin.

That is deliberate. A page on `file://` or `appassets.androidplatform.net`
talking to `ws://192.168.x.x` is mixed content, and browsers block it. Serving
over loopback sidesteps the whole problem, and a joining phone also can't go
stale against a newer host.

It is also why this is an APK and not a PWA: an installable PWA needs a secure
context, and there is no certificate to be had for `http://192.168.1.24`.

## How to play

* **Your console is yours alone.** Nobody else can see your gizmos.
* **Your instruction is usually not yours.** Read it out loud, fast.
* **Someone is shouting at you.** Find the gizmo they named and set it.
* Miss a deadline and the hull takes damage. Run out of hull and the ship is lost.
* Clear a wave and you get a new console, patched hull, and less time per order.
* From wave 2, whole-crew emergencies interrupt everything: everybody has to
  shake, tilt, or flip their phone at once. There's always a giant button too,
  so it still works if the phone has no motion sensors or you deny the prompt.
* **If your phone drops out, it rejoins by itself.** Sleep it, walk out of
  range, lose WiFi — the app retries in the background and puts you back on
  *your own* console. Your seat is held for 90 seconds, your orders are
  cancelled rather than failed, and nobody is sent after your gizmos while you
  are gone, so a dropout costs the ship nothing.

Works with 1–8 players. Solo is a decent tutorial; it's a party game from three
up.

## Finding each other

The lobby is not the bar. Somebody still has to walk over.

* **Tables here right now.** The home screen lists the tables in this room that
  are waiting for people — who is sitting there, what they look like, and where
  they are. Tap one to sit down; no code, no typing.
* **A colour and a symbol.** Four taps, from a fixed list. It is a closed
  vocabulary on purpose: free text would be a way to send a stranger anything at
  all, and there is no moderator in a pub.
* **Your phone as a flag.** Tap your own card and the screen becomes your colour
  and symbol, full bleed, with your name. It is the only thing that reliably
  works across a loud, dark room.

**Tables are listed on a LAN only.** On the public server they are not, because
a room code is the only thing between a game and the internet, and publishing
every code would take the door off. Out there you type a code somebody read to
you.

## The other games

Spaceteam needs a crew who already know each other well enough to shout. The
other three are built for the opposite situation: a bar, two groups who have
never met, and nobody willing to go first. The host picks one in the lobby.

**Sealed Bids** — a prize is on the table, everyone secretly bids chips for it,
the highest bid takes it, and *everybody pays what they bid*. A tie means nobody
wins and everybody still pays. Chips are a budget for the whole game, so running
dry is a real way to lose. One sentence of rules and a reveal that is an
accusation every time.

**Who In This Bar** — "Who in this bar would survive longest in a zombie
apocalypse?" Vote for somebody other than yourself. The winner scores, and so
does anybody who picked the winner — which turns it from a popularity contest
into a guess about how a room full of strangers sees each other. Every prompt is
one you would be pleased to win; nothing about looks, money or competence.

**Don't Say It** — you get a common word in secret, and you score by getting
*somebody else* to say it in ordinary conversation. Tap the moment they do; they
have to confirm it. Being caught costs nothing, on purpose — a penalty would
teach people to say less, and the whole point is to get them talking. It is the
only game here you cannot win without talking to people you have not met.

It is not on the list of games, because it is not something you play *instead*
of one. The host switches it on and it runs **underneath** whatever else is
happening, for the whole session — through launches, results and lobbies — as a
strip along the bottom of the screen and one overlay for the moment somebody
accuses you. That is the only shape it works in: a game you play instead of
talking is a game that stops you talking.

All three are **sealed**: answers are collected privately and revealed at the
same instant, so nobody can react to somebody else's, and a slow phone on bar
WiFi is never a disadvantage. That is what makes them work where Spaceteam's
millisecond deadlines would not.

## How it's put together

The server is authoritative about everything that matters. Clients render what
they're told and report "I touched this gizmo" — they never decide whether an
instruction was satisfied, and they're never sent anybody else's console.

```
core/            the rules — no Node APIs, so a phone can run them too
  rooms.js       room codes, crew rosters, ready state, the per-room tick loop
  game.js        waves, instructions, hull, whole-crew emergencies
  panel.js       console generation and "is this instruction satisfied?"
  jargon.js      the nonsense that makes gizmos worth shouting about
  sealed.js      deal → collect sealed answers → reveal at once → score
  games/         one file per game, plus the catalogue the lobby offers
    bids.js        Sealed Bids (a sealed-round definition)
    superlatives.js  Who In This Bar (a sealed-round definition)
    taboo.js       Don't Say It (its own engine, running under the others)
server/          Node-only transport
  index.js       static serving + /ws upgrade + /discover, prints LAN addresses
  ws.js          a small RFC 6455 WebSocket server (this is why there are no deps)
shared/
  protocol.js    message types, shared verbatim by every host and client
  looks.js       the closed vocabulary for "this is what I look like"
public/
  index.html, css/, js/   the client
  host/          the engine page a hosting phone loads into a WebView
android/         hosts and joins (Java, no third-party dependencies)
test/            node --test suites
```

`shared/protocol.js` is served to the browser as-is and imported by the server,
so the two halves can't drift apart on message names.

Every engine speaks the same lifecycle — `start`, `tick`, `input`,
`setConnected`, `removePlayer`, `isOver`, `result()` — so a room hosts any of
them without knowing which. Two of the four games are not engines at all, just
definitions handed to `sealed.js`: prompts, an input shape and a scoring
function. The phone learns what kind of answer to collect from the round it is
sent, so a new sealed game needs one file in `core/games/` and nothing in the
client.

### Why one phone hosts, rather than true peer-to-peer

Browsers can't open sockets to each other, and WebRTC needs a signalling server
anyway — so "peer-to-peer" would still mean somebody running a rendezvous
service over the internet, which is a strange requirement for a game played in
one room.

Electing one device to host keeps everything on the local network and gives the
game a single authority over the hull and the instructions, which is exactly
what a shared-state game wants. The Node server and the Android host are two
transports in front of the same `core/`, so which device hosts changes nothing
about the rules.

## Deploying the multiplayer server

The game needs a host that can hold a WebSocket open for the length of a game,
which static hosting cannot. `Dockerfile` and `fly.toml` are set up for Fly:

```sh
fly launch --no-deploy --copy-config --name sociovia   # first time only
fly deploy
```

To deploy from CI instead, store a Fly token as a repository secret. Pushes to
`master` then deploy, and `gh workflow run deploy.yml` deploys on demand.

The app has to exist before anything can deploy to it, and an app-scoped deploy
token cannot create one — so either create it yourself and keep the narrow
token, or give CI a token that can:

```sh
# least privilege: make the app once, then a token that can only deploy it
fly apps create sociovia
fly tokens create deploy | gh secret set FLY_API_TOKEN

# or hand CI an org-scoped token and let the workflow create the app
fly tokens create org | gh secret set FLY_API_TOKEN
```

Set a `FLY_ORG` repository variable to put the app somewhere other than
`personal`. App names are global on Fly, so if `sociovia` is taken, change
`app` in `fly.toml` to something that isn't.

The workflow doesn't stop at "deployed": it polls `/discover` on the live URL
and fails unless the answer is this game server, in public mode.

### What changes when it is public

On a LAN, everyone who can reach the port is already in your living room. On
the internet they are not, so the server behaves differently:

* **Abuse limits** (`server/guard.js`): caps on total sockets, sockets per
  address and rooms, plus a cooldown for an address that keeps guessing room
  codes.
* **`/discover` reports `public: true`**, and the client warns that a
  four-letter code now reaches anyone who types it rather than only the WiFi.
  It also stops advertising the hostname, which is nobody's business.
* **`TRUST_PROXY=1`** so the limits see the real client address from Fly's
  headers rather than the proxy's. Forwarded headers are ignored otherwise,
  because a direct client can spoof them freely.

**Be clear-eyed about the room code.** Four characters is about a million
combinations, and it is the only thing between a stranger and your game. The
rate limit means one address needs centuries to sweep the space and months to
blunder into any live game — but a distributed attacker scales that down
linearly. The stake is a stranger in your party game, not your data, and that
trade is what buys a code short enough to shout across a room. Lengthen
`LIMITS.CODE_LENGTH` if you disagree.

### Exactly one machine, deliberately

Rooms and games are in-memory, so `fly.toml` pins the app to a single machine.
A second one would hold a second, disjoint set of rooms, and a player typing a
valid code would be told it does not exist about half the time. Scaling out
needs shared room state first.

A restart also ends every game in progress, which for a party game is a shrug
rather than a problem.

## Deploying the static copy

`netlify.toml` builds with `node tools/build-site.mjs`, which stages `public/`,
`shared/` and `core/` into `site/` — the client imports modules from outside
`public/`, so the tree has to be assembled rather than published straight from a
source directory. The build fails loudly if any required file is missing, since
a partial copy would deploy a page that 404s on its own modules.

Pushing to `master` deploys; pull requests get their own preview.

## Tests

```sh
npm test
```

No test framework — just `node --test`:

* **Unit** — WebSocket framing (including the RFC 6455 handshake vector),
  path-traversal safety on the static server, console generation and the
  satisfaction rules.
* **Game loop** — driven by a fake clock, so a ten-minute game runs in
  milliseconds: cross-console targeting, scoring, expiry damage, wave
  progression, emergency cadence, and players dropping off the WiFi mid-game.
* **Integration** (`test/server.test.js`) — boots the real server and talks to
  it over a real socket with a hand-rolled WebSocket client, covering the
  handshake, static serving, and the lobby/game protocol end to end. This is
  the layer that catches a server which frames or hashes things wrong; the
  unit tests all passed while no browser could connect.

There is a second suite for the Android app (`android/app/src/test`), run by
Gradle on a plain JVM: WebSocket framing against the RFC 6455 vector, JS-string
escaping, HTTP path safety, and address parsing. Everything fiddly on the Java
side is deliberately free of Android imports so it can be tested without a
device.

CI runs the Node suite on Node 20, 22, 24 and 26, and builds the APK.

## Known limitations

* A phone that stays away longer than 90 seconds loses its seat, and the crew
  carries on without it.
* **The Android app has not been run on a physical device by its author.** It
  builds, its logic is unit-tested, and the Java host has been driven
  end-to-end by real browsers on a desktop — but the Android-specific parts
  (AssetManager, the WebView bridge, the UI) are unverified on a phone. Treat
  it as a first cut.
* **The host player goes idle if they background the app.** The *ship* keeps
  running for everybody else, but a paused WebView stops answering the host's
  own instructions, so their orders will start expiring and costing hull.
  Hosting and playing at the same time means staying on screen.
* **No spectating or mid-game joining** — the ship is sealed at launch.
* **Rooms live in memory**, so restarting the server ends every game.
* Audio needs one tap on the page before it will make noise (browser policy),
  and `navigator.vibrate` is Android-only in practice.

## Roadmap

* More gizmo kinds (keypads, sequences, "hold for 3 seconds")
* More sealed-round games: they are about a hundred lines each now
* Table names, so a list of them reads as more than a row of first names
* A proper score history, and per-crew records
* Optional QR code in the terminal so nobody has to type an IP address

## License

[MIT](LICENSE). Copyright 2026 Elliot Roth.

---

*This repository started life as a fork of GitHub's
[Spoon-Knife](https://github.com/octocat/Spoon-Knife) demo. The original
`index.html` and `styles.css` are still at the repo root; the game is entirely
under `server/`, `shared/`, `public/`, and `test/`.*
