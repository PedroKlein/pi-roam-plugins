# Pets

A small pet lives at the foot of your sidebar. While agents work it wanders, reads, naps, climbs about on
the page and types on its own laptop. When one of them asks you something, it walks over to the message box and holds up the question, so nothing waits in an
Inbox you forgot to open.

It can be any creature or thing. Describe one, and an agent draws it.

![A cat on the message box holding up a letter, next to a question with two answers](images/ask.webp)

## When it helps

- **You forget the Inbox.** A question from another session comes to where you are typing, on any page.
- **A short question.** "Postgres or Redis?" has both as buttons. One press answers it, without leaving your session.
- **Work in several places.** Each place can have its own pet, so you know what the question is about by who brings it.
- **A long run.** The pet jumps when a run finished and says so. It looks sorry when one failed, and says why.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/pets`. It needs Pi Roam 1.12. Everybody
starts with Pip, a cat.

## Use it

A question opens as a note next to the pet, and folds to a number on the pet after ten seconds. Press the pet to open it
again, and once more to chat with it instead. Several questions become one list.

- **An answer**: questions with up to three short choices have them as buttons.
- **Later**: the pet goes home and brings it back in 15 minutes. The question stays in your Inbox.
- **Open**: shows the whole question in its session.

### Play with it

- **Click it** and it reacts. Keep clicking and it has opinions about that.
- **Stroke it**: move the pointer back and forth over it.
- **Pick it up**: drag it and drop it on the message box, the sidebar, a message or a session, and it stays there. If
  what it sits on goes away, it falls.

### Talk to it

A click also opens a small chat above it. Tell it what you want:

- "come here", "go home", "climb the sessions list", "go sit in the corner", "stay", "do what you like"
- "go and annoy Pip", "talk to Pip about the build": it goes to another of your pets, and they have a word
- "run", "jump", "dance", "moonwalk", "flip", "spin", "sit", "read", "nap"
- "take off your hat", "put it back on": it stays off until you say so
- "forget the juggle trick": it never does that again
- "run for 10 minutes", "stay for an hour", "take off your hat for 5 minutes, then dance": it goes on until the time is up,
  also when the page reloads; "stop" ends it
- "good night" lets it sleep for an hour, "wake up" ends that

![The cat on the first session of the sidebar, with its small chat open](images/chat.webp)

It understands these by itself, at once. Anything else goes to the model of the session on your screen, or of the one you
used last: "how is it going?", "juggle three oranges", "play the drums in a top hat". When you ask for a movement
it doesn't know, it makes one up, with what it needs to hold or wear for it. The new trick is kept with the pet, so it
knows it from then on, and takes it along when you share the pet. When the model takes longer than seven seconds, the pet
asks a second time and takes the first answer, so a slow model may count two requests.

### Let it take you places, and hand work on

- "open the Postgres session", "take me to the shop": it opens the session or place, with a link back.
- "what waits for me?": the questions agents asked, and answers you haven't seen yet. Press one to go there.
- "get someone to fix the flaky cart test", "tell the checkout session to add German": it writes the message and shows it
  on a card, with the place or session it goes to. Change both as you like. Nothing is sent before you press **Start** or
  **Send**. When it isn't clear which session you mean, you choose it there. You stay where you are, and the pet tells you when there is an answer, as long as you don't reload the page.

![A card next to the cat, with the place of a new session, the message for its agent and a Start button](images/start.webp)

The first two work without a model when you use words from the name. A new session gets the settings of its place, such
as its model. A pet never answers or approves something for you, and never stops or deletes anything: it offers to take
you there.

**Call pets over** and **Send pets home**, in Pi's commands, tell all of them at once.

### It remembers you

A pet keeps up to 24 short notes about you, itself and the other pets: what to call you, what you like, a joke you share.
The model writes them when you tell the pet something worth keeping, or say "remember that I like green tea". What looks like
a password or a key isn't kept. "Forget everything" clears them. In a pet's settings you see all its notes and can delete
each. Only you see them, they aren't part of the pet you share, and they go to its model along with what you tell your
pet. Letting a pet go deletes them.

### It has a mind of its own

What a pet does next comes from how tired, curious and lonely it is, from its nature, and from what goes on: whether
agents work, whether you type, whether it is night. It sees where the messages, code blocks and sessions on the page are
and climbs them, but by itself never sits on words or buttons. When the agent on your screen answers it cheers, and when
a run fails it sighs.

Now and then it says something about the work on your screen. The session's own model, or the one you chose for the pet,
writes three such lines at a time from the end of the chat: at most every six minutes (two for a pet you made chatty),
only after the agent answered and only while you are at the page. That is a short request, around two thousand tokens,
and counts towards the session's usage. Turn off **Talk about the
work** and it only says the lines in its own file.

### They know each other

With two or more pets on the same ground, one walks over to another now and then and they talk: four short lines in turn,
each in its own voice, about what they see on your screen. The model of the one that came writes a whole talk in one
request, at most every ten minutes unless you send a pet yourself. In between, or with **Talk about the work** turned off, they
say lines from their own files. A pet remembers its last talk, so you can ask what the other said.

![Three pets: a teapot holds up a question from Shop, a robot has one from My setup, an axolotl stays in the sidebar](images/several.webp)

On a phone the pet comes out only when it has something for you, wherever you told it to live:

<img src="./images/phone.webp" alt="The cat on the message box of a phone, with the question above it" width="300">

## Make your own

In **Pets**, describe any creature or thing: a nervous toaster, a moth in a raincoat. A new session starts in which an
agent draws it, looks at its own drawing, and shows it to you moving. **Keep** makes it yours. Say in that session what
should be different, or press **Change it** on a pet you have. Each change turns the card to the new look, and its arrows
bring back the earlier ones, to keep one of those instead. It uses your default model, and a good one draws clearly better
pets.

![A red toaster on a card, in six moods](images/hatch.webp)

Six are ready to keep: a cat, an axolotl, a robot, a ghost, a teapot and a cactus.

## Have several

One pet looks after everything. Each further one can look after a place, with every place and session below it, and the
closest pet brings the question. You can have eight around. The four with the most to do show at once.

**Put away** in **Pets** gives a pet a rest: it is off the page and uses no model, and another pet takes over what it
looked after. It keeps its look, memory, tricks and settings until you press **Bring back**. Up to twelve can be away.

![The Pets page, with two pets here and one put away](images/pets.webp)

## Set up each one

**Settings** next to a pet:

- **Personality**: its name, what it is, and in your own words how it talks and behaves, such as "Grumpy before noon. Few
  words, dry jokes." Four sliders say how lively, curious, friendly and sleepy it is. This is part of the pet you share.
- **Models**: one to talk and play with, for example a small and cheap one, and one for the agent that changes its look.
  The first gets what you tell your pet and the end of the chat on your screen, so choose one you would show that to. In
  a session that isn't offered it, the pet uses the session's own.
- **Language**: always the same one, or up to the pet, which mostly speaks yours or the one its own lines are in. Those
  lines, and short replies such as "On it.", stay as they are.
- **What it does**: the place it looks after, whether it brings questions, finished and failed runs, what it does when
  nothing waits, how much it talks, its size and where it lives. Each follows the settings for all pets until you choose
  something else.
- **Quiet hours**: it sleeps then and brings nothing, and questions wait in the Inbox. "Wake up" in its chat wakes it until
  they end. The times go by the clock of the computer you look at.
- **A focus in [ADHD](../adhd/README.md#focus-on-one-thing)**: all pets are off the page until it is over.
- **Tricks**: look at what it learned, give it another name, or make the pet forget it.
- **Let go for good** deletes the pet, with all of this.

![The settings of a teapot named Brew](images/settings.webp)

## Share one

A pet is one small text. Copy it or download it as a file, and send it to somebody, who pastes or opens it in **Pets**.
[What is in a pet file](docs/pet-file.md) describes the format, to write or change one by hand.

Pets made for Codex work too: choose the pet's `pet.json` and its picture together. Those belong to whoever drew them, so
check their licence before you pass one on.

## Settings

For all pets, at the end of **Pets** and under your name in **Preferences**: whether questions, finished runs and failed runs come
over to you, are told from the sidebar, or stay silent; what pets do when nothing waits (explore the page, wander on
their own spot, sit still or hide); whether they talk about the work; their size; and whether they meet
others. Only runs over a minute that finish in a session you aren't looking at are told.

With reduced motion turned on in your system, pets don't walk or wander.

## With several people

Pets are yours alone, and so are the questions they bring. In a session that others have open too, your pets come out
on the message box and greet each other. The others see the pet's look, its name and yours, never what it brought you.
Turn off **Meet other pets** to keep yours at home.

![A ghost named Boo, Ben's pet, next to the cat on the message box](images/meet.webp)

## How it works

- Pets has no list of its own: it shows the open requests of Pi's Inbox, from any plugin, and answering one settles it
  there.
- Questions reach you only while a page of Pi is open. For when you are away from it, see
  [Away](../away/README.md).
- Sessions on the page and messages are found by looking at the page itself. A Pi that is built differently one day may
  leave pets with less to climb.
- A drawn pet is a description of its parts, and the page animates it. No image model is involved, and a pet file runs no
  code.
