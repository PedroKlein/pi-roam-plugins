# Pets

A small pet lives at the foot of your sidebar. While agents work it wanders, reads, naps, climbs about on the page and
types on its own laptop. When one of them asks you something, it walks over to the message box and holds up the
question, so you don't have to remember the Inbox.

It can be any creature or thing. Describe one, and an agent draws it.

![A cat on the message box holding up a letter, next to a question with two answers](images/ask.webp)

## When it helps

- **You forget the Inbox.** A question from another session comes to where you are typing, on any page.
- **A short question.** "Postgres or Redis?" has both as buttons. One press answers it, without leaving your session.
- **Work in several places.** Each can have its own pet, so you know what a question is about by who brings it.
- **A long run.** The pet jumps when a run finished and says so. It looks sorry when one failed, and says why.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/pets`. It needs Pi Roam 1.12. Everybody
starts with Pip, a cat.

## Use it

A question opens as a note next to the pet, and folds to a number on the pet after ten seconds. Press the pet to open it
again, and once more to chat with it instead. Several questions become one list.

- **An answer**: up to three short choices are buttons. That works for Pi's own questions and for a form of
  [Ask](../ask/README.md) with one question. Anything else, such as an approval, you open.
- **Later**: the pet naps for 15 minutes, then holds up its letter again. New questions wait until then too. All of them
  stay in your Inbox.
- **Open**: shows the whole question in its session.

When a run of over a minute finishes in a session you aren't looking at, or any run there fails, the pet says so from
the sidebar. Press the note to go there.

On a phone the pet comes out for questions, wherever you told it to live. Runs are told there only if you let them
[come over](#settings).

<img src="./images/phone.webp" alt="The cat on the message box of a phone, with the question above it" width="300">

### Play with it

- **Click it** and it reacts. Keep clicking and it has opinions about that.
- **Stroke it**: move the pointer back and forth over it.
- **Pick it up**: drag it and drop it. On the message box or the sidebar it lives from then on. On a message or a
  session it stays about three minutes, then does as it likes. If what it sits on goes away, it falls.

### Talk to it

A click also opens a small chat above it. Tell it what you want:

- "come here", "go home", "climb the sessions list", "go sit in the corner", "stay", "do what you like"
- "go and annoy Pip", "talk to Pip about the build": it goes to another of your pets, and they have a word
- "run", "jump", "dance", "moonwalk", "flip", "spin", "sit", "read", "nap"
- "take off your hat", "put it back on": it stays off until you say so
- "forget the juggle trick": it never does that again
- "run for 10 minutes", "stay for an hour", "take off your hat for 5 minutes, then dance": it goes on until the time is up,
  also when the page reloads; "stop" ends it
- "good night": all your pets sleep for an hour and bring nothing; "wake up" ends that

![The cat on the first session of the sidebar, with its small chat open](images/chat.webp)

It understands these by itself, at once. Anything else goes to a model: the one you chose for the pet, or that of the
session on your screen, or of the one used last: "how is it going?", "juggle three oranges", "play the drums in a top
hat". When you ask for a movement it doesn't know, it makes one up, with what it needs to hold or wear for it, and keeps
it as a trick.

Each such message is one request. When the model takes longer than seven seconds, the pet asks a second time and takes
the first answer. When it can't use an answer, it asks again, at most twice.

**Pets** in this chat opens the page with all your pets. So does **Open pets** in Pi's commands. **Call pets over** and
**Send pets home**, also there, tell all of them at once.

### Let it take you places, and hand work on

- "open the Postgres session", "take me to the shop": it opens the session or place, with a link back.
- "what waits for me?": the questions agents asked, and answers you haven't seen yet. Press one to go there.
- "get someone to fix the flaky cart test", "tell the checkout session to add German": it writes the message and shows
  it on a card, with the place or session it goes to. Change both as you like. Nothing is sent before you press
  **Start** or **Send**. The pet tells you when there is an answer, as long as you don't reload the page.

![A card next to the cat, with the place of a new session, the message for its agent and a Start button](images/start.webp)

The first two work without a model when you use words from the name. A new session gets the settings of its place, such
as its model. A pet never answers or approves something by itself, and never stops or deletes anything: it offers to
take you there.

### It remembers you

A pet keeps up to 24 short notes about you, itself and the other pets: what to call you, what you like, a joke you
share. The model writes them when you tell the pet something worth keeping. "Remember that I like green tea" is kept as
you said it, without a model. What looks like a password or a key isn't kept.

"Forget everything" clears them, and in a pet's settings you see all its notes and can delete each. Only you see them,
and they aren't part of the pet you share. They go to its model along with what you tell your pet.

### It has a mind of its own

What a pet does next comes from how tired, curious and lonely it is, from its nature, and from what goes on: whether
agents work, whether you type (never what), whether it is night. It climbs the messages, code blocks and sessions on the
page, but by itself never sits on words or buttons.

Now and then it says something about the work on your screen. The session's own model, or the one you chose for the pet,
writes three such lines at a time from the end of the chat: at most every six minutes (two for a pet you made chatty),
only after the agent answered and only while you are at the page. That is a short request, around two thousand tokens,
and counts towards the session's usage. Turn off **Talk about the
work** and it only says the lines in its own file.

### They know each other

Now and then one pet walks over to another and they talk, in about four short lines, about what they see on your screen.
The model of the one that came writes a whole talk in one request, at most every ten minutes unless you send a pet
yourself. In between, or with **Talk about the work** turned off, they say lines from their own files. A pet remembers
its last talk, so you can ask what the other said.

## Make your own

In **Pets**, describe any creature or thing, such as a nervous toaster or a moth in a raincoat, and press **Hatch**. A
new session starts in which an agent draws it, looks at its own drawing, and shows it to you moving. **Keep** makes it
yours. Say in that session what should be different. Each change turns the card to the new look, and its arrows bring
back the earlier ones, to keep one of those instead.

![A red toaster on a card, in six moods](images/hatch.webp)

The session uses the usual model of the place you are in, and a good one draws clearly better pets.

To change a pet you have, press **Change its look** in its settings. On the card, **Keep instead of** and its name puts
the new look on that pet, with its memory and settings. **Keep** alone adds another pet.

Six are ready to keep: a cat, an axolotl, a robot, a ghost, a teapot and a cactus. The first pet you keep takes the
place of Pip. To have both, keep the cat too.

## Have several

One pet looks after everything. Each further one can look after a place, with every place and session below it, and the
closest pet brings the question. Choose the place under **Looks after** in its settings: until then it only keeps you
company. You can have eight around. The four with the most to do show at once.

![Three pets: a teapot holds up a question from Shop, a robot has one from My setup, an axolotl stays in the sidebar](images/several.webp)

**Put away** in **Pets** gives a pet a rest: it is off the page, uses no model, and another pet takes over its work. It
keeps its look, memory, tricks and settings. **Bring back** returns it. Up to twelve can be away.

![The Pets page, with two pets here and one put away](images/pets.webp)

## Set up each one

**Settings** next to a pet:

- **Personality**: its name, what it is, how it talks and behaves in your own words, and four sliders for how lively,
  curious, friendly and sleepy it is. This is part of the pet you share.
- **Models**: one to talk and play with, for example a small and cheap one, and one for the agent that changes its look.
  The first gets what you tell your pet, its notes, the end of the chat on your screen and the names of sessions where
  agents work, so choose one you would show that to. In a session that isn't offered it, the pet uses the session's own.
- **Language**: Portuguese, English, Spanish, German or French, or up to the pet, which mostly speaks yours or the one
  its own lines are in. Those lines, and short replies such as "On it.", stay as they are.
- **What it does**: the place it looks after, whether it brings questions, finished and failed runs, what it does when
  nothing waits, how much it talks, its size and where it lives. Each follows the settings for all pets until you choose
  something else.
- **Quiet hours**: it sleeps then and brings nothing, all weekend too if you like. Questions wait in the Inbox. "Wake
  up" in its chat wakes it until they end. The times go by the clock of the computer you look at.
- **Tricks**: look at what it learned, give it another name, or make the pet forget it. They are part of the pet you
  share.
- **Let go for good** deletes the pet, with all of this and its memory.

![The settings of a teapot named Brew](images/settings.webp)

## Share one

A pet is one small text. At the end of its settings, copy it or download it as a file, and send it to somebody, who
pastes or opens it in **Pets**. [What is in a pet file](docs/pet-file.md) describes the format, to write or change one
by hand.

Pets made for Codex work too: choose the pet's `pet.json` and its picture together. An agent can't change their look.
They belong to whoever drew them, so check their licence before you pass one on.

A pet file runs no code. Its lines and its personality do go to the model that plays the pet, so read a file from
someone you don't know.

## Settings

For all pets, at the end of **Pets** and under your name in **Preferences**:

| Setting | What you can choose | Default |
| --- | --- | --- |
| **Questions** | Comes over, Tells from the sidebar, Off | Comes over |
| **Finished runs**, **Failed runs** | The same | Tells from the sidebar |
| **When nothing waits** | Explore (anywhere on the page), Wander (on their own spot), Sit still, Hide | Explore |
| **Talk about the work** | On or off | On |
| **Size** | Small, Normal, Large | Normal |
| **Meet other pets** | On or off | On |

With reduced motion turned on in your system, pets don't move: they appear where they are needed.

During a [focus in ADHD](../adhd/README.md#focus-on-one-thing) all pets are off the page.

## With several people

Pets are yours alone, and so are the questions they bring. In a session that others have open too, the pet that looks
after it comes out on the message box for a moment and greets theirs. The others see the pet's look, its name and yours,
never what it brought you. Turn off **Meet other pets** to keep yours at home.

![A ghost named Boo, Ben's pet, next to the cat on the message box](images/meet.webp)

## How it works

- Pets shows the open requests of Pi's Inbox, from any plugin, and answering one settles it there.
- Questions reach you only while a page of Pi is open. For when you are away from it, see
  [Away](../away/README.md).
- Pets look at the page itself to find what they can climb. A later Pi with a different page may leave them less.
- A drawn pet is a description of its parts, and the page animates it. No image model is involved.
- Agents get two tools, one that explains how to draw a pet and one that shows it to you. They are told to use them only
  when you ask for a pet.
