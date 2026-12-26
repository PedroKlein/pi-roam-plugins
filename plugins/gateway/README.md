# Model gateway

Stable model names, such as `heavy-1` or `light-2`, that run on whichever of your model providers can answer. A gateway
is a model provider like any other (`pedroklein.gateway.gateway`), so its aliases show up wherever Roam lets you choose
a model: a session, a subagent, Session defaults.

## Set one up

1. Sign in to your model providers in Roam as usual.
2. Add a **Model gateway** next to them, in Global or in one project. Everything below that place can use it.
3. Open the gateway. Under **Providers**, add them in the order you want them tried. Under **Aliases**, add aliases and
   pick the model each provider runs them on. A provider with no model for an alias is skipped for that alias.

## What a message does

A message on an alias goes to its first provider. When that provider fails before it has answered anything, the same
message goes on to the next one, and the failed provider rests:

| The provider answers | It rests | The message |
| --- | --- | --- |
| 402, or an error about a quota, credit, budget or usage limit | until its limit resets | goes to the next provider |
| 408, 429, 5xx, or a dropped connection | as long as `retry-after` asks (an hour at most), else a minute | goes to the next provider |
| anything else, such as 400 | no | ends with that error |

- Rests are shared by every session that uses the gateway. Resting providers go to the back of the queue. They are
  still tried when nobody else can answer.
- An answer that breaks off halfway stays as it is, and the provider rests. Roam's own retry then makes a new request.
- When no provider can answer, the message ends with the last provider's own error. Keys are taken out of it.
- The conversation shows the provider and model that really answered.

## The gateway's page

**Aliases** has a line for each alias: the model answering it now, and a mark for each provider it is tried on. Press a
line to see those providers in order, with the model each runs and how it is. From there:

- Press a provider's line to choose another model, or to leave that provider out.
- **Add another provider** offers the ones the alias doesn't use yet.

**Providers** has them in the order they are tried, with why one rests and until when.

- Drag a provider by its handle to change the order, or focus the handle and use the arrow keys. On a phone, press the
  provider's name and choose **Try it earlier** or **Try it later**.
- Rest or pin a provider on its line. Press its name for its other settings.

## Keep it in a file

Press **Settings file** at the top of the gateway's page and give a path on Pi's machine, such as
`~/my-setup/gateway.json`. The gateway then lives in that file, ready to commit. If the file exists, its settings
replace the gateway's; if not, it is made from them.

```json
{
  "order": ["Work", "Personal", "OpenRouter"],
  "reserve": ["OpenRouter"],
  "resets": { "Work": "utc-day" },
  "aliases": {
    "heavy-1": { "Work": "gpt-5", "Personal": "gpt-5" }
  }
}
```

- `order` and `aliases` are required. `resets` takes `utc-hour`, `utc-day` or `utc-month`; a provider without one is
  tried again after an hour.
- A change on the page is written to the file. A change to the file, such as a `git pull`, shows on the page. The
  gateway never commits.
- Providers go by the name they have in Roam. One that isn't on this Pi is skipped and stays in the file, so the same file
  works on Pis with different sign-ins. Two providers with the same name can't be told apart: rename one.
- While the file is broken or gone, the last good settings stay in use, the page says why, and changes are refused.
- Sign-ins, keys, the pin and rests are never in the file. Provider and model names are: mind them in a public repo.
- Only a person with Admin on the gateway chooses the file. **Stop using this file** keeps the settings and the file.

## Settings

| Setting | Does |
| --- | --- |
| Order | Which provider is tried first |
| Pin | Tries one provider before all others, for every session, until you unpin it |
| Reserve | Keeps a provider out of the order: it is used only while pinned |
| Limit resets | When a provider that hit a limit is tried again: an hour later, or at the next UTC hour, day or month |
| Rest, Use it again now | Rests a provider by hand, or ends its rest |

Only an Admin of the gateway can change it. An agent with Admin on it has the same actions as tools
(`pedroklein__gateway__gateway__*`).

## Limits

- **Providers with custom settings** (a base URL, a header, a custom model) and **compatible endpoints** can't be
  behind a gateway: Roam binds their sign-in to its own requests. Compatible endpoints and other gateways are refused.
  A provider that gets custom settings later is skipped.
- The session's agents need Use on each provider behind the gateway. A provider they may not use is skipped.
- An alias has the context window, thinking levels and price of its first provider's model (the pinned one while
  something is pinned), and keeps them while that provider rests. Put models of a similar size on one alias.
- The gateway's own prompt cache settings apply, not those of the provider behind it.
- Moving to another provider starts with a cold prompt cache there.
