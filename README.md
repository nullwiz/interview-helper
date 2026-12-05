# Interview prep, out loud

**Stop paying for interview hand-holding. Learn from your own agent.**

An open-source repo for interview prep.

**[Try it in the browser](https://nullwiz.github.io/interview-helper/app/)** · [Website](https://nullwiz.github.io/interview-helper/)

Every subscription prep site sells the same thing: a list of problems, a few videos and a
chatbot that hands you the answer. You already have a better tutor. Point your own coding
agent at this repository and it will teach you: it asks before it tells, runs your code
instead of trusting your description of it, and keeps pushing until you can say the answer
out loud, under a clock.

This repository is free and MIT-licensed. It has two parts:

- **A Socratic tutor skill** for your agent: it finds your level, asks one question at a
  time, and never gives the answer before you have earned it.
- **A static app** with narrated, runnable lessons and a practice catalog: 124 problems with
  tests that run in the page, 17 system designs and flashcard decks. Voice is optional.

No account, no server, no subscription.

## The tutor: a skill for your agent

[`skills/socratic-tutor/SKILL.md`](skills/socratic-tutor/SKILL.md) turns your agent into a
tutor. It is a plain markdown skill, so any agent that reads `SKILL.md` files can use it.

Bring whatever agent and model you already use. **In this repository** the skill is linked
from `.claude/skills/` (Claude Code) and `.agents/skills/` (agents that read the shared
`.agents` folder, such as Codex), so it is picked up when you open the folder. Then ask:

    > tutor me on sliding window problems
    > drill me on SQL joins until I stop getting LEFT vs INNER wrong
    > mock interview me: design a rate limiter, 45 minutes

Inside this repository the tutor uses the app's material: real problems with tests, the
designs and the flashcards. It holds back the reference solutions until you have your own
passing attempt.

**Everywhere else**, copy `skills/socratic-tutor/` into your agent's skills folder, for
example for Claude Code:

    mkdir -p ~/.claude/skills
    cp -r skills/socratic-tutor ~/.claude/skills/

An agent without skill support can still use it: paste `SKILL.md` into its instructions.

What a session looks like:

1. **Diagnostic.** A few questions, easy to hard, to place you on each subskill.
2. **Skill map.** Each subskill gets a level from 0 (unaware) to 5 (can teach it). The map
   is shown after every change.
3. **The loop.** One question at a time. When you are wrong, it asks a narrower question
   instead of correcting you. When you are right, it sometimes pushes back anyway.
4. **Interview practice.** It wants the approach and complexity before the code. Then it runs
   your code against edge cases, has you say the answer the way you would to an interviewer,
   and can run a timed mock.
5. **Mastery.** A level goes up only after two independent checks, one of them from memory.
   It ends with a mixed final assessment.

Say `just tell me` to get one answer directly, `show progress`, `harder`/`easier`, `mock`, or
`save state` to continue in a new session.

The skill is adapted from Jane Street's
[`socratic-tutor`](https://github.com/janestreet/agent_skills/tree/master/socratic-tutor)
(MIT). The interview-practice section is new.

## The app

    ./run

Serves the folder on http://localhost:8777/ and opens it. It needs only Python 3 and installs
nothing. `uv run interview-helper` does the same, and `./run --help` lists the options (port,
host, no browser). If the app is already running, `./run` opens it instead of starting another
copy on a different port.

| In the app | What it is | Where it lives |
|---|---|---|
| Lessons | A recorded voice walks through runnable code, and the lines it is talking about light up. Stop at any point to ask a question, by voice or typed. | `guided-data.js`, `guided.js`, `audio/guided/` |
| Problems | 124 coding problems with tests that run in the page, target complexities and a clock. | `grind-data.js` |
| System design | 17 designs, each a diagram you reveal step by step, plus a guide to running the 45 minutes. | `design-data.js` |
| Flashcards | Decks on system design, patterns, Python, DDIA concepts, SQL and React. Answer out loud, then flip. | `design-data.js` |
| The speech | A template for the 15-minute prescreen. Fill it in with your own story. | `index.html` (`SPEECH`) |
| PDFs | Pattern templates and Python internals to read. | `pdfs/` |

### Python in the page

The code runs in your browser, not on a server, which is why it also works on GitHub Pages. The
interpreter is [Pyodide](https://pyodide.org): CPython 3.12 compiled to WebAssembly, vendored in
`vendor/pyodide/`. It runs in a background worker, so an infinite loop is stopped after 10 seconds
instead of freezing the tab. Your code never leaves the browser.

It loads only on pages with code: about 14 MB the first time. A small service worker (`sw.js`)
keeps it in the browser after that, so later visits start straight away. The chip next to every
**Run** button says whether Python is loading, ready, or failed to load. **Format** runs Black,
from the wheels in `vendor/wheels/`.

### Your progress

Solved problems, your code, lesson progress, notes, flashcards and settings are saved in your
browser's local storage. Nothing is sent anywhere. Two things to know:

- Each address keeps its own copy: `localhost:8777` and the website do not share progress.
- Clearing the browser's site data deletes it.

To keep it safe or move it, use **Back it up to a file** at the bottom of the home page (also at
the bottom of the menu), then **restore** it on the other copy. The file never contains your API
key.

### Voice, on or off

Lessons are narrated by a pre-recorded voice (Kokoro), so listening needs no model, no
server and no key. When a chapter has no recording yet, the browser's own voice reads it.

The **Voice** switch in the lesson player turns sound off everywhere: narration, answers read
aloud, and the microphone. With it off, a lesson is read along: Space and the arrow keys
step through the sentences and the code still lights up. The setting is remembered.

### Optional: your own model in the page

Asking questions in a lesson and getting a code review on a problem call a model straight
from the browser. Pick it with the **Model** button in the top bar (on a phone, at the bottom of
the menu):

- **Anthropic**: paste your API key. The model defaults to `claude-opus-5-5`; type any other
  Claude model id to change it.
- **OpenAI-compatible**: any endpoint that speaks `/chat/completions`, hosted or local. Set
  the base URL, the model id and, if the server needs one, a key. For example:

  | Provider | Base URL |
  |---|---|
  | OpenAI | `https://api.openai.com/v1` |
  | OpenRouter (hundreds of models) | `https://openrouter.ai/api/v1` |
  | Ollama, on your machine | `http://localhost:11434/v1` |
  | LM Studio, on your machine | `http://localhost:1234/v1` (turn on CORS in its server settings) |

The settings stay in your browser's local storage and are sent only to the endpoint you
chose. Everything else in the app works without a model, and the tutor skill does not need
one here either: it runs in your agent. The code is in `llm.js`.

### The website

`site/index.html` is the splash page. On every push to `main`, `.github/workflows/pages.yml`
publishes it to GitHub Pages, with the whole app under `/app/`.

## Contributing

Pull requests are welcome, especially new problems, designs, lessons and flashcards.

- **Problems, designs and flashcards** are data in `grind-data.js` and `design-data.js`.
  Copy an existing entry.
- **Lessons** are data in `guided-data.js`; the format is described at the top of that file.
  After editing any narration, re-record it:

      uv run tools/narrate.py

  This renders only the chapters whose text changed (Kokoro, on the CPU; the model is
  downloaded once, about 350 MB). Until you do, the page reads that chapter with the browser's
  own voice rather than playing audio that no longer matches the text.
- **Changing anything under `vendor/`**: bump `VERSION` in `sw.js`, or returning visitors keep
  the old copy.
- **Before opening a PR**, run:

      node verify.mjs

  It runs every problem's reference solution against its tests, checks every design
  diagram, runs every lesson example and checks that every highlight points at a line that
  exists.

## License

MIT, see [LICENSE](LICENSE). Vendored code keeps its own license: Pyodide, CodeMirror and the fonts in
`vendor/`, the `anatomy` skill in `.agents/skills/anatomy/`, and the tutor skill's upstream
notice in `skills/socratic-tutor/LICENSE.janestreet.md`.
