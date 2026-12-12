# The Advent Calendar Showdown

A family Christmas quiz show for the TV. Players buzz in on their own phones, the host runs the game from their phone, and the TV shows everything.

- **TV** (`/`): a laptop plugged into the TV runs the game and keeps the scores.
- **Players** (`/play`): each team has its own QR code on the TV. Scan your team's code and tap your name (or choose "shared team phone"). The phone then only buzzes for that team.
- **Host** (`/play.html#h=…`): scan the host QR code on the TV. The host sees the answers and the control buttons.

The full rules are in the "How to play" doc.

## How it fits together

```
GitHub repo ──push──▶ Azure Static Web Apps (Free)
                        ├─ app/   static site: TV page, phone page
                        └─ api/   .NET 10 isolated Function: /api/negotiate
                                        │ signs a short-lived URL
                                        ▼
Phones and TV ◀──WebSocket──▶ Azure Web PubSub (Free tier, hub "showdown")
```

Each game has a 6-character code and three groups:

| Group | Who sends | Who receives | Used for |
| --- | --- | --- | --- |
| `g-{code}` | TV | Everyone | Public state: round, buzzer phase, scores, roster |
| `g-{code}-in` | Phones | TV only | Buzzes, clock sync, "I'm here" |
| `g-{code}-h` | TV and host | TV and host | Host remote: answers and commands |

`/api/negotiate` hands each device a token for only the groups its role needs. The TV gets a host key (an HMAC of the game code). Only a phone holding that key, from the host QR code, can join the host group, so players can't see answers or send commands.

Buzz fairness: each phone syncs its clock with the TV when it joins. Buzzes carry the time they were pressed, and the TV waits 300 ms after the first buzz arrives before picking the earliest. Players aged 8 and under get a 1.5-second head start, and players aged 9 to 12 get 0.75 seconds.

Music for Name That Intro comes from two places, and you can mix them:

- **Deezer previews:** search on the music screen and add songs. The API proxies Deezer's public API (`/api/deezer/search`, `/api/deezer/track/{id}`). Previews are 30-second clips chosen by Deezer, often from the middle of the song. Preview links expire, so the TV fetches a fresh one each time it plays a song. Deezer's developer terms don't allow games that are or support a separate business; this is a private, non-commercial family game and shows "Song previews from Deezer".
- **Your own files:** MP3 or M4A files stay on the TV laptop (IndexedDB in the browser) and are never uploaded. These play the real intro.

## Azure setup (one-off, about 15 minutes)

### 1. Web PubSub

1. In the Azure portal, create a **Web PubSub** resource (not "Web PubSub for Socket.IO"). Choose the **Free** tier.
2. Open **Keys** and copy the **Connection string**.

No hub settings are needed: the hub `showdown` is created automatically when the first client connects.

### 2. Static Web App

1. Create a **Static Web App** on the **Free** plan.
2. Deployment source: **GitHub**. Pick this repository and the `main` branch.
3. Build details: preset **Custom**. App location `app`, API location `api`, output location left blank.
4. Create it. Azure commits a GitHub Actions workflow to the repo, and the first deployment starts.

### 3. Settings

In the Static Web App, open **Environment variables** (or **Configuration**) and add:

| Name | Value |
| --- | --- |
| `WebPubSubConnectionString` | The connection string from step 1 |
| `HostKeySecret` | Any long random string, for example from `openssl rand -hex 32` |

Save. The site URL is shown on the Static Web App's overview page.

### Free tier limits

Web PubSub Free allows 20 connections (the TV, the host and up to 18 phones) and 20,000 messages a day. A message sent to a group counts once for every phone that receives it. A 2-hour game with about 12 phones uses roughly 10,000–15,000. For a bigger family, switch the Web PubSub resource to Standard for the day and back afterwards.

## Before the game

1. Open the site on the laptop connected to the TV. Click once anywhere on the page so the browser allows sound.
2. Add teams, players and ages.
3. Under **🎵 Music**, drop in your MP3 or M4A files for Name That Intro. Check the years.
4. Optionally, add Family Secrets questions.
5. Do a test with two phones.

## Running locally without Azure

Serve the `app` folder (for example `python3 -m http.server -d app 8080`) and open `http://localhost:8080/index.html?dev=1`. In dev mode the pages talk over the browser's BroadcastChannel, so open the phone pages in other tabs of the **same browser** with the links the TV shows.

To run the real API locally, copy `api/local.settings.example.json` to `api/local.settings.json`, fill in the values and use the Static Web Apps CLI: `swa start app --api-location api`.

## Files

```
app/index.html          TV page
app/play.html           Phone page (player buzzer or host remote)
app/js/tv.js            Game engine, rounds, scoring
app/js/play.js          Phone buzzer and host remote
app/js/realtime.js      Web PubSub client (and dev-mode BroadcastChannel)
app/js/music.js         Music library and playback
app/js/questions.js     Question banks, Code Breaker phrases, emoji clues, finals
app/staticwebapp.config.json
api/Negotiate.cs        /api/negotiate
api/Deezer.cs           /api/deezer/search and /api/deezer/track/{id}
```
