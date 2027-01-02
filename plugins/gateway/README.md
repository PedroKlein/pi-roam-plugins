# Model gateway

Stable model names, such as `heavy-1` or `light-2`, that run on whichever of your model providers can answer. When one
hits its limit, the same message goes on to the next.

![The alias heavy-1: the first provider rests until its limit resets, the second answers](images/aliases.webp)

## When it helps

- **A budget that runs out mid-afternoon.** The work subscription hits its limit and the session goes on with the next
  provider, inside the same message.
- **An outage.** A provider that fails rests for a minute and the others answer.
- **New models.** Sessions, subagents and defaults say `heavy-1`. When a better model comes out you change it in one
  place.
- **Choosing who pays.** Pin the work account during the day, and keep your own key in reserve.

A gateway is a model provider like any other (`pedroklein.gateway.gateway`), so its aliases show up wherever Roam lets
you choose a model: a session, a subagent, Session defaults.

![A session that runs on heavy-1](images/session.webp)

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/gateway`. It needs Pi Roam 1.12 or later.

## Set one up

1. Sign in to your model providers in Roam as usual.
2. Add a **Model gateway** next to them, in Global or in one project. Everything below that place can use it. It takes
   Editor there, and a person: agents can't add one.
3. Open the gateway. Under **Providers**, press **Add a provider** for each, in the order you want them tried.
4. Under **Aliases**, press **Add an alias** and pick the model each provider runs it on. A name takes lowercase letters,
   digits, dots and dashes. A provider with no model for an alias is skipped for that alias.

The [Guide](../guide/README.md#set-up-gateway-with-an-agent) plugin has a setup where an agent does this with you.

## What a message does

A message on an alias goes to its first provider. When that provider fails before it has answered anything, the same
message goes on to the next one, and the failed provider rests:

| The provider answers | It rests | The message |
| --- | --- | --- |
| 402, or a 403 or 429 about a quota, credit, budget or usage limit | until its limit resets | goes to the next provider |
| 408, another 429, 5xx, or a dropped connection | as long as `retry-after` asks (an hour at most), else a minute | goes to the next provider |
| anything else, such as 400, or 401 for a wrong key | no | ends with that error |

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

![The providers in the order they are tried, one resting because its budget is used up](images/providers.webp)

**Providers** has them in the order they are tried, with why one rests and until when.

- Drag a provider by its handle to change the order, or focus the handle and use the arrow keys. On a phone, press the
  provider's name and choose **Try it earlier** or **Try it later**.
- Rest or pin a provider on its line. Press its name for its other settings.

![The settings of one provider](images/provider.webp)

<img src="./images/phone.webp" alt="The aliases on a phone" width="300">

## Keep it in a file

Press **Settings file** at the top of the gateway's page and give a path on Pi's machine, such as
`~/my-setup/gateway.json`. The gateway then lives in that file, ready to commit. If the file exists, its settings
replace the gateway's; if not, it is made from them.

![The gateway's page with its settings file at the top](images/file.webp)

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

To share it, commit the file in your dotfiles. On another machine, add a **Model gateway**, press **Settings file** and
give the path there: it takes the settings from the file. The file can be a link, as Stow makes them: Roam reads and
writes the file it points to.

- `order` and `aliases` are required. `resets` takes `utc-hour`, `utc-day` or `utc-month`; a provider without one is
  tried again after an hour.
- A change on the page is written to the file. A change to the file, such as a `git pull`, shows on the page. The
  gateway never commits.
- Providers go by the name they have in Roam. One that isn't on this Pi is skipped and stays in the file, so the same file
  works on Pis with different sign-ins. To share a file, give your providers the same names on each Pi. Two providers
  with the same name can't be told apart: rename one.
- While the file is broken or gone, the last good settings stay in use, the page says why, and changes are refused. You
  can still rest a provider or end its rest.
- Sign-ins, keys, the pin and rests are never in the file. Provider and model names are: mind them in a public repo.
- Only a person with Admin on the gateway chooses the file. They need Use on This device, as Pi reads and writes the file
  there. So does everyone, agents too, whose change to the gateway is written to it.
- **Stop using this file** keeps the settings and the file.

## Settings

| Setting | Does |
| --- | --- |
| Order | Which provider is tried first |
| Pin | Tries one provider before all others, for every session, until you unpin it |
| Reserve | Keeps a provider out of the order: it is used only while pinned |
| Limit resets | When a provider that hit a limit is tried again: an hour later, or at the next UTC hour, day or month. A limit that names its period (`Daily spending limit reached`, `monthly limit`) rests until the next UTC day or month instead |
| Rest it, Use it again | Rests a provider by hand until its limit would reset, or ends its rest |

Only an Admin of the gateway can change it. An agent with Admin on it has the same actions as tools
(`pedroklein__gateway__gateway__*`), all but choosing the settings file.

## On a server with a policy

A server's policy file (`/etc/pi/pi.json`) can forbid adding model providers and still allow gateways:

```json
{
  "kinds": {
    "pi.providers.model-provider": { "make": "none" },
    "pedroklein.gateway.gateway": { "make": "kind" }
  }
}
```

The providers behind the gateway need a line of their own: one the policy forbids stops working, also when it was added
before.

## Limits

- **Compatible endpoints** and other gateways can't be behind a gateway: adding one is refused. A provider with
  **custom settings** (a base URL, a header, a custom model) can be added, but is skipped. Roam binds the sign-in of both
  to its own requests.
- The session's agents need Use on each provider behind the gateway. A provider they may not use is skipped.
- An alias has the context window, thinking levels and price of its first provider's model (the pinned one while
  something is pinned), and keeps them while that provider rests. Put models of a similar size on one alias.
- The gateway's own prompt cache settings apply, not those of the provider behind it.
- Moving to another provider starts with a cold prompt cache there.
