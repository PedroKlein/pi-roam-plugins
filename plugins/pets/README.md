# Pets

A small pet lives at the foot of your sidebar. While agents work it wanders, reads, naps and types on its own laptop.
When one of them asks you something, it walks over to the message box and holds up the question, so nothing waits in an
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
again. Several questions become one list.

- **An answer**: questions with up to three short choices have them as buttons.
- **Later**: the pet goes home and brings it back in 15 minutes. The question stays in your Inbox.
- **Open**: shows the whole question in its session.

Press a pet that has nothing for you to see which agents are working, to let it sleep for an hour, or to open **Pets**.

### Tell it what to do

The note of a pet that has nothing for you has its orders:

- **Come here** brings it to the message box, where it lives until you say **Go home**. It still brings questions, from
  there.
- **Stay** keeps it from walking about, **Walk about** lets it go again.
- **Jump**, **Dance** and **Read** are for fun.

Or pick it up: drag a pet and drop it on the message box or the sidebar, and it lives there from then on. **Call pets
over** and **Send pets home**, in Pi's commands, tell all of them at once.

![The cat on the message box, with the orders in its note](images/orders.webp)

![Three pets: a teapot holds up a question from Shop, a robot has one from My setup, an axolotl stays in the sidebar](images/several.webp)

On a phone the pet comes out only when it has something for you, wherever you told it to live:

<img src="./images/phone.webp" alt="The cat on the message box of a phone, with the question above it" width="300">

## Make your own

In **Pets**, describe any creature or thing: a nervous toaster, a moth in a raincoat. A new session starts in which an
agent draws it, looks at its own drawing, and shows it to you moving. **Keep** makes it yours. Say in that session what
should be different, or press **Change it** on a pet you have. It uses your default model, and a good one draws clearly
better pets.

![A red toaster on a card, in six moods](images/hatch.webp)

Six are ready to keep: a cat, an axolotl, a robot, a ghost, a teapot and a cactus.

## Have several

One pet looks after everything. Each further one can look after a place, with every place and session below it, and the
closest pet brings the question. You can have eight. The four with the most to do show at once.

![The Pets page, with three pets and the place each looks after](images/pets.webp)

## Share one

A pet is one small text. Copy it or download it as a file, and send it to somebody, who pastes or opens it in **Pets**.
[What is in a pet file](docs/pet-file.md) describes the format, to write or change one by hand.

Pets made for Codex work too: choose the pet's `pet.json` and its picture together. Those belong to whoever drew them, so
check their licence before you pass one on.

## Settings

At the end of **Pets**, and under your name in **Preferences**: whether questions, finished runs and failed runs come
over to you, are told from the sidebar, or stay silent; what pets do when nothing waits; their size; and whether they meet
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
- A drawn pet is a description of its parts, and the page animates it. No image model is involved, and a pet file runs no
  code.
