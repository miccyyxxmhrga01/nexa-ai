# Axis: an AI assistant you can talk to, online or offline

A friendly male AI assistant with a glowing 3D talking orb. His brain, hearing
and voice all run on your own computer, so he works with no internet. When you
*are* online he can search the web, and think with Groq, Gemini or Claude if you add
a key. Say **"Axis"** or **"Hey Axis"** once to wake him, then talk naturally.

Axis speaks casually, with short replies, natural contractions, and light humour
inspired by Jarvis. He gives the useful answer first and stays serious when a topic
needs care. His default voice is Ryan, an American male Piper voice, at a quicker
pace. Saved female or older Alan voice choices switch to Ryan when he is installed.
On the maker's current PC, conversation uses the already-installed `gemma3:4b`
model for more coherent replies; it can respond more slowly than the smaller 1B model.

Made by **Mic Dahryl Caybin**.

Existing settings and saved data are kept: Axis still uses `nexa_config.py`,
the `NEXA_*` environment variables, and `%LOCALAPPDATA%\Nexa`.

| Part | What it uses | Runs on |
| --- | --- | --- |
| Brain (offline) | [Gemma 3](https://ai.google.dev/gemma) served by [Ollama](https://ollama.com) | this PC |
| Brain (online, optional) | Groq, Gemini or Claude, with your own API key | the internet |
| Hearing | [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (`base.en`, plus `small.en` or multilingual `small`) | this PC (NVIDIA card if there is one) |
| Voice | [Piper](https://github.com/OHF-voice/piper1-gpl) neural voices, male by default, and [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) casual voices | this PC |
| PC commands | Start menu apps, websites, music and volume keys | this PC |
| Web search | DuckDuckGo, wttr.in and Wikipedia. No key needed | the internet |
| App | Python (FastAPI) at `http://127.0.0.1:8000`, in its own Chrome/Edge window | this PC |

## Install on a Windows PC

You need Windows 10 or 11 (64-bit), a microphone, about 5 GB of free disk space,
8 GB of RAM or more, and internet for the first setup only.

1. Double-click **AxisSetup.exe**. The installer isn't code-signed yet, so Windows may stop it:
   - *"Windows protected your PC"* (SmartScreen): click **More info** → **Run anyway**.
   - *"Smart App Control blocked…"*: there's no exception for a single app. The only way
     through is to turn Smart App Control off in **Windows Security → App & browser control →
     Smart App Control settings**. On Windows 11 with the April 2026 update or later it can be
     turned back on afterwards (older versions need a Windows reset for that), but it may then
     block parts of Axis again.
2. Press **Install**. No admin rights are needed; Axis goes into your own Programs folder.

Setup downloads everything he needs. It takes 10 to 30 minutes depending on your
connection, and you can keep using your PC (press **Show details** to watch):
- Python, if it isn't installed
- Ollama and the Gemma model (about 0.8 GB)
- Axis's hearing (about 0.6 GB) and five voices (about 370 MB)
- on PCs with an NVIDIA card: its speed-up for hearing, and six casual-sounding voices that run
  on it (about 2.5 GB in all)

When it's done, Axis's window opens with just his animated orb. Tap it to start
voice setup and click **Allow** if your browser asks for the microphone. An **Axis** shortcut is added to the Start menu (and the desktop, if you left
that ticked); use it from now on. No internet is needed after this.

If setup stops halfway (for example the Wi-Fi drops), run AxisSetup.exe again and press
**Try again**; it picks up where it stopped.

**Without the installer:** right-click **Axis.zip** → **Properties** → tick **Unblock** →
**OK**, extract it somewhere you'll keep it, open the **Axis** folder and double-click
**`start.bat`**. The first start runs the same setup.

## Share Axis with another PC

On a PC where Axis is installed, run:

```powershell
powershell -ExecutionPolicy Bypass -File make-package.ps1
```

It builds two files in `dist\`, with only the app's own files in them:
- **`AxisSetup.exe`** (about 2.5 MB): the installer. Share this one.
- **`Axis.zip`** (about 2 MB): the same app as a plain folder.

Your API keys, chats, logs and downloaded models are **not** included. Each PC downloads
its own models during setup and adds its own keys. The installer is built with the C#
compiler that comes with Windows (`installer\AxisSetup.cs`), so nothing extra is needed.

Axis knows he was made by Mic Dahryl Caybin on every PC. On the maker's own PC he also
knows who he's talking with: that's set by a file named `maker` in `%LOCALAPPDATA%\Nexa`,
which never goes into the installer.

## Talk to Axis

After your voice is set up, Axis waits for **"Axis"** or **"Hey Axis"** when his window
opens. Calling his name wakes a continuous conversation. Then just ask questions,
pause, and he answers out loud. You don't need his name or an orb tap for each
question or command. He keeps listening for follow-ups.

Say **"goodbye"** or press **Esc** to end the conversation. While resting, he waits
for his name. Say it at the start or the end of a request to resume a conversation:

- *"Hey Axis, what's the weather today?"*
- *"Axis, open Word for me"* or *"Axis what is a black hole?"*
- *"Turn up the volume Axis"*, *"Open Spotify, Axis"* or *"What time is it, Axis?"*
- Just *"Axis"*: he answers *"Yes, Sir?"* and takes your next sentence as the request.

Talking *about* him, as in *"I read about Axis today"*, doesn't wake him.
Axis normally shows only his animated orb. The orb reacts while he listens, thinks,
and speaks. Normal conversation stays voice-only, with no chat box, menus, or settings.

- **"Hey Axis"** or **tap the orb** to resume a conversation after goodbye or Escape.
- **Tap while he speaks** to interrupt him.
- Say **"goodbye"** or press **Esc** to end the conversation.
- On a new PC, tap the orb once and repeat one short sentence to set up your voice.
  Pause when you're done. Press **Esc** to cancel setup.

Follow-up context stays in memory while Axis is open. Previously saved voice selections
and enrolled voice profiles continue to work. His delivery is now Natural, with short,
casual replies and contractions instead of formal assistant language.
When room noise keeps the microphone level high, a local speech detector checks
for a pause so short commands can finish. A recording that actually reaches the
35-second limit is still rejected as incomplete; pause between longer requests.

His window keeps listening while it's minimized or behind other windows.

## Ask Axis to show something

- **"Hey Axis, show me the weather"** opens a hologram-style display with the requested answer.
- **"Can you show me a comparison table?"** shows a table; code requests can show a code block.
- **"Show your last answer"** puts the previous answer on screen without asking an AI again.
- **"Show me the current time"** opens a live local clock, even offline.
- **"Hide the display"**, **"clear the screen"**, or **"hide that"** closes the display.
  You can also use its close icon or press **Esc** (which also ends the voice conversation).

While content is displayed, the talking orb moves to the bottom and keeps reacting to
speech. Closing the display returns it to the center. The HUD remains available to read
while you continue talking, until you dismiss or replace it. Long content scrolls inside
the panel; tables and code can scroll horizontally. Available web sources appear as links.

The AI gives a short spoken takeaway separately from the full screen content, so it does
not read code or tables aloud. The display renders Markdown as safe text; generated code
is shown rather than executed. API keys and model selection remain in code.

## Commands: apps, websites, music

Tell Axis to do something on the PC and he does it at once, even offline. He says what he
did (*"Opening Spotify, Sir."*). Say it to him like any request (*"Hey Axis, open Spotify"*).

| Say | What happens |
| --- | --- |
| *open Spotify*, *open Discord*, *launch Calculator*, *open Word* | Opens any app in your Start menu. Small mishearings are fine (*"open spotfy"*) |
| *open YouTube*, *open Gmail*, *go to github.com* | Opens the website in your browser |
| *open Downloads*, *open the Recycle Bin*, *open Bluetooth settings* | Opens the folder or Settings page |
| *close Spotify*, *close Chrome* | Closes the app's windows like their X button; it can still ask to save |
| *play lofi beats on Spotify*, *search Spotify for Taylor Swift* | Opens Spotify's search for it (Spotify can't be told to start a song without its paid developer account, so click the one you want) |
| *play despacito on YouTube* | Opens the first matching video on YouTube; browser autoplay rules may require pressing Play |
| *show me a video about space on YouTube in Chrome*, *watch a video about space* | Opens a matching YouTube video in the requested browser, or your default browser |
| *open YouTube in Chrome*, *play lofi on YouTube using Edge* | Uses that installed browser; without a browser name, uses your default |
| *play shape of you* | Spotify search if Spotify is installed, otherwise YouTube |
| *play*, *pause*, *next song*, *skip*, *previous song* | Controls whatever is playing: Spotify, YouTube, any player |
| *volume up* / *turn it down* / *louder* / *mute*, *set the volume to 30* | Changes the PC's volume |
| *what's this song?* | Reads the song from Spotify's window |
| *take a screenshot*, *show the desktop*, *lock the PC* | What it says |
| *read my notifications*, *do I have any notifications?* | Reads up to five recent notifications currently in Windows Notification Center |
| *enable notification access* | Checks Windows notification access and requests it if Windows reports that permission is undecided |

Several at once work too: *"open Spotify and play lofi"*, *"open Notepad and Calculator"*.

He only does these things. He never runs a command an AI wrote, never deletes anything, and
won't shut down or restart the PC. Questions (*"how do I open Spotify?"*) still get a normal
answer. Play and pause are the keyboard's play/pause key, so *play* while music is already
playing pauses it.

Notification reading uses the native Windows notification listener, only when you ask.
It can read what apps have posted to Windows Notification Center, including messages that
appear there. It cannot see inbox messages that an app never posted, and it does not
dismiss notifications. Notification replies are spoken locally, excluded from AI chat
history, and omitted from Axis's speech/command logs. Windows permission or API failures
produce an explanation instead of invented notifications.

YouTube lookup falls back to opening search results if it cannot find a playable video.
The browser handles playback, sign-in, ads, and any autoplay restrictions.

## Configure AI in code

Edit **`nexa_config.py`** in the Axis folder. If it isn't there, copy
`nexa_config.example.py` to `nexa_config.py` first:

```python
LOCAL_MODEL = "gemma3:1b"
OLLAMA_URL = "http://127.0.0.1:11434"
GROQ_API_KEY = ""
GEMINI_API_KEY = ""
CLAUDE_API_KEY = ""
ONLINE_BRAIN_ORDER = ("groq", "gemini", "claude")
```

Add your keys inside the quotes and set `LOCAL_MODEL` to an installed Ollama model.
Restart Axis after editing. Configuration never appears in the app.

Every spoken request uses automatic AI selection. While online, Axis tries available
models from configured providers in `ONLINE_BRAIN_ORDER`. A failed key, exhausted quota,
provider error, or empty answer moves to the next option. Without internet, or if every
online option fails, he uses `LOCAL_MODEL` on this PC. Offline requests skip online
model discovery. No model picker or settings screen is needed.

The private `nexa_config.py` file is excluded from Git and shared packages; only the
empty example is packaged. Environment variables (`ASSISTANT_MODEL`, `OLLAMA_URL`,
`GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`) override the corresponding code
settings. Existing keys saved in Axis's data folder are still supported.

## Obsidian memory (optional)

Obsidian stores notes as local Markdown files. Axis connects directly to a dedicated
vault folder, so no plugin, account, API key, or running Obsidian window is required.

1. Create a folder outside OneDrive, for example `C:\Users\you\Axis Memory`.
2. In Obsidian, open the vault switcher, choose **Manage vaults**, then
   **Open folder as vault**, and select that folder.
3. Add `OBSIDIAN_VAULT = r"C:\Users\you\Axis Memory"` to your private
   `nexa_config.py` (use your actual folder path), then restart Axis's Python server.
   An `OBSIDIAN_VAULT` environment variable overrides this setting.
4. Say **"Remember that I prefer short answers."** Axis confirms only after saving
   a new note in the vault's `Memories` folder.
5. Ask **"What answers do I prefer?"** or **"What do you remember about me?"**
   Relevant saved notes are supplied to the local model, including after a restart.

Edit a note in Obsidian to correct it, or delete it there to remove it from future
lookups. You can also write your own Markdown notes inside `Memories`. Axis reads
that folder plus an optional `About me.md` at the vault root. The About me note is
included in every reply; a line such as `Preferred address: Sir` also sets his title
for you. Other notes are limited to five matches per question. Axis does not save
ordinary conversations automatically. Lookup currently uses matching words, so a
very different phrasing may miss a memory. Notes over 16 KB are skipped; each saved
memory must be under 2,000 characters. Current conversation history can still contain
an older fact after its note is edited or deleted; reload Axis to clear that history.

**Privacy:** while `OBSIDIAN_VAULT` is configured, every AI reply uses local Ollama,
including follow-ups, to keep memories out of online AI providers. Unrelated web
searches can still run when enabled. Personal questions with matching notes skip
web search. Notes are plain text on disk; keep passwords and API keys elsewhere.
Personal vault contents and the private configuration are excluded from packages.

## Web search

When web search is enabled in the saved preferences and the PC is online, Axis searches
for questions that need fresh information: weather, news, prices, scores, "latest…",
"who is the current…", or anything starting with *"search for…"* or *"look up…"*.
Answers are read aloud in plain language. Other questions are answered without
searching. Search is enabled by default; it has no visible controls.

## His look and sounds

- **His orb, a cloud of teal light.** A small, soft point of light sits at the center of thousands
  of glowing particles, joined by fine nearby connections. Segmented holographic arcs rotate
  in opposite directions, with fine radial ticks and a soft scanning sweep, on a black background.
  The cloud turns slowly and responds to your voice while listening and
  his while speaking; the light and cloud sway gently and pulse with his speech, then settle
  back at rest. Speech strengthens the waves through the particles. Thinking
  speeds up the rotation and brightens the connections. The orb settles beneath the display
  when you ask Axis to show something. It's drawn on the graphics card (WebGL), with a matching
  particle effect on PCs without WebGL, and respects reduced-motion preferences.
- **His logo:** a deep-green badge with the same hologram inside: the glowing core, its rings,
  and a tilted orbit carrying three stars. It's the app icon, the browser tab
  icon and the desktop shortcut.
- **Sound effects:** a crystal chime before he speaks, a chime when he hears his name, a
  soft swell when a voice conversation opens and closes, soft data ticks while he
  analyzes, and a ping when he searches. Existing sound-effect preferences are retained.
- When Axis speaks, the central orb pulses with his voice. It stays on screen without subtitles.
- He talks like a witty, playful companion: short, useful answers with quick wit, playful
  comparisons and occasional dry one-liners. Serious or sensitive conversations stay caring
  and straightforward, without jokes.

## His hearing

**Natural conversation mode:** set `OWNER_VOICE_REQUIRED = False` in your private
`nexa_config.py`, then restart the Python server. Short commands such as "Open Chrome"
go straight to speech recognition, without a speaker-duration check or mandatory voice
setup. Axis still waits for his name before starting a conversation and still rejects
unclear or unfinished audio. Anyone nearby can wake him and give commands while this
mode is enabled. Unaddressed background speech is omitted from wake-listening logs.
The existing voice profile is kept; set the value back to `True` to use owner-only checks.

The following enrollment and speaker-verification behavior applies with owner-only
checks enabled (the default for a new installation).

On a new PC, tap the orb to enroll your voice with one short spoken prompt. First setup
installs [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) and downloads its 28 MB
English CAMPPlus speaker model. Listen to each sentence, repeat it aloud using your
usual microphone in a quiet room, then pause. Repeat just this sentence:
"Hey Axis, this is my voice, and I'm ready to talk with you."
Axis records it once and checks that it contains at least two seconds of speech
before saving the profile. Longer recordings are also checked for speaker changes.

To redo voice setup with your current microphone, hold **Shift** and click the orb
(or focus it and press **Shift+Enter**). Repeat the prompted sentence in a quiet room.
Your existing profile stays saved until a replacement recording succeeds. Escape
cancels without replacing it. This calibrates the speaker check; it does not train
Whisper on your accent.

Spoken requests are checked locally before transcription, web search, AI providers,
or PC commands. Without an enrolled voice, or if verification fails, requests stay
blocked. A short name-only call can wake him even when there is too little audio to
identify the speaker; it cannot carry a command. Axis says “Yeah?” (with your saved
title, if set) and waits for a full, verified request. Other mismatched voices are
ignored. He uses the full recording for
short requests; longer recordings also check four-second spans for speaker changes.
Voice-woken conversations and tapping the orb both keep checking
your voice without requiring his name for follow-ups. If a recording is too short to
check your voice, he explains that the voice check needs a longer phrase and keeps
listening. This is a speaker-verification limit, not a grammar requirement.

The profile is stored in `%LOCALAPPDATA%\Nexa\owner_voice.json`, outside shared packages.
The animation-only app has no profile-management controls. An existing enrolled profile
is kept. During first-run enrollment, recordings stay in memory and are discarded after
the recording is accepted or setup is cancelled.
Speaker matching is a convenience filter, not authentication: recordings, cloned voices,
overlapping speakers, noise, and changes to your microphone can cause mistakes. It hasn't
been calibrated to your voice until you enroll and try it. Don't use it as a security lock.

After updating an older Axis folder, `start.bat` runs setup once to add speaker recognition.
If downloads fail, connect to the internet and run `setup.ps1` again.

After the speaker check, **Hearing: Accurate** uses the bigger speech model (`small.en`)
for both wake phrases and requests. **Fast** uses the smaller `base.en` model. Accurate
stays enabled by default even on CPU, where it takes longer. If the transcript is too
uncertain, Axis asks you to repeat instead of acting on a partial command. While he
speaks, listening pauses briefly to avoid recognizing his own voice as your request.

For English and Filipino/Taglish, put `WHISPER_ACCURATE_MODEL = "small"` in
`nexa_config.py`, then restart Axis. The multilingual model downloads once and detects
the spoken language; the Fast model remains English. Cebuano has no dedicated language
code in this Whisper model, so recognition may be unreliable. English commands such as
"open Chrome" and "read my notifications" remain the supported command phrases. The
current speech voices are English voices and may mispronounce Filipino or Cebuano.
Short name-only wake calls use a separate English decoder, since language detection
on a single name can drop the word. Full requests keep using your selected model.

He waits for about **1.8 seconds of silence** before finishing a turn, so a short
pause can stay inside the same request. Quiet words after a loud first word are kept,
and delayed browser callbacks don't count as silence. A spoken turn finishes automatically after a pause. Spoken turns can last about **35 seconds**;
if the recording reaches that limit, he asks for a shorter request and doesn't act on
the unfinished sentence.

Transcripts are checked word by word as well as phrase by phrase. In Accurate mode,
an uncertain result gets one extra decoding attempt for softer speech. If it is still
unclear, the whole turn is rejected and he asks you to repeat. Spoken replies also
use the conversation history for follow-ups and are instructed to ask when a detail
is ambiguous. These checks reduce guessing; they don't guarantee an exact transcript.

Why he still mishears sometimes:
- The models are small enough to run on a laptop, so they make more mistakes than cloud
  assistants.
- A laptop's built-in microphone picks up room echo and fan noise. A headset or USB
  microphone helps the most.
- Strong accents, fast speech, music or a TV in the background all lower accuracy.

Speak clearly, about an arm's length from the microphone, and pause briefly after his name.

To run the speech checks without using your microphone or enrolling a voice:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"
node --test tests/voice-ui.test.cjs tests/hud.test.cjs
.\.venv\Scripts\python.exe tests/smoke_speech.py
```

The last check uses the locally installed speech and voice models. It compares the
recognized words against generated English speech, including a quiet recording,
a British voice, a negation, and a pause between sentences; it also checks silence
and noise. It doesn't measure accuracy for your own voice, accent, or room.

## Advanced settings

Set these environment variables before running `start.bat`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `ASSISTANT_MODEL` | `gemma3:1b` | offline model (`gemma3:4b` is smarter but needs a faster PC; download it with `ollama pull gemma3:4b`) |
| `CODE_MODEL` | `qwen2.5-coder:7b` | offline model for pygame/VPython questions, used only if it's installed (`gemma3:4b` is smaller and faster but writes worse code) |
| `CODE_KEEP_ALIVE` | `5m` | how long the code model stays loaded after an answer (it needs about 5 GB) |
| `NEXA_VOICE` | `en_US-ryan-medium` | default Piper voice in the `voices` folder |
| `NEXA_PACE` | `0.88` | speaking pace (lower is faster) |
| `WHISPER_MODEL` | `base.en` | fast hearing model |
| `WHISPER_ACCURATE_MODEL` | `small.en` | accurate hearing model |
| `NEXA_STT_DEVICE` | `auto` | `auto` uses an NVIDIA card when it works; `cpu` forces the processor |
| `GEMINI_API_KEY` | (none) | Gemini key; overrides code configuration and previously saved keys |
| `GROQ_API_KEY` | (none) | Groq key; overrides code configuration and previously saved keys |
| `ANTHROPIC_API_KEY` | (none) | Claude key; overrides code configuration and previously saved keys |
| `NEXA_BROWSER` | (his own window) | `default` opens him in your normal browser instead |
| `PORT` | `8000` | web page port |

More voices: any [Piper voice](https://huggingface.co/rhasspy/piper-voices) works.
For example, Amy (female, US):

```powershell
.\.venv\Scripts\python.exe -m piper.download_voices en_US-amy-medium --data-dir voices
```

Set `NEXA_VOICE` to the downloaded voice ID before starting Axis to use it.

## Troubleshooting

Axis runs without a console window. Everything he hears, and his microphone's status, is
saved to `logs\nexa.log`:

```
18:19:30 heard[wake] 'Hey Axis, what is 2 plus 2?'  (2.5s of audio, waited 0.0s, took 1.4s)
18:24:40 page mic-open {"device": "Microphone (Realtek High Definition Audio)", ...}
```

To watch it live, quit Axis and start him from his folder with
`.venv\Scripts\python.exe server.py --open`, which shows it in a console window.

- **He never reacts:** check that a `mic-open` line appears and that `heard[wake]` lines
  show your words. Check that Windows allows apps to use
  the microphone (Settings → Privacy → Microphone).
- **"Ollama not running":** start Ollama from the Start menu, or run `start.bat` again.
- **To stop Axis completely,** end its Python process in Windows Task Manager. Closing
  only his window keeps him running in the background; the shortcut brings it back.
- **Moved the Axis folder?** Delete the `.venv` folder inside it and run `start.bat`
  again, then use the new shortcut.

## Uninstall

1. Installed with AxisSetup.exe: open **Settings → Apps**, find **Axis** and choose
   **Uninstall**. It asks whether to delete your saved keys and chats too.
   From the zip: delete the Axis folder and the Axis shortcuts (desktop and Start menu),
   and `%LOCALAPPDATA%\Nexa` (saved keys, chats and his window's settings).
2. Ollama stays installed either way.
3. Optional: uninstall **Ollama** in Windows Settings → Apps (its models are in
   `%USERPROFILE%\.ollama`), and delete the hearing models in
   `%USERPROFILE%\.cache\huggingface`.

## Limits

- Small offline models make more mistakes than cloud AI, and may summarize search
  results imperfectly; check the sources for anything important.
- From the end of your sentence to his first word takes about 2 to 3 seconds, or longer
  when he searches the web or runs on a PC without an NVIDIA card.
