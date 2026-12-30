# Away

Leave the desk while agents work. macOS tells you when one asks, finishes or fails, and the Mac stays awake until they
are done.

It is for Pi running on a Mac. Elsewhere the button says what isn't available.

![The button in the title bar and what it opens](images/menu.webp)

## When it helps

- **A long run while you do something else.** A notification says it finished, with the first line of the answer.
- **A short question.** "Postgres or Redis?" has both as buttons on the notification. One press answers it, without
  opening Pi.
- **A run over lunch.** The Mac doesn't fall asleep in the middle, and may sleep again soon after the last agent
  stopped.
- **A meeting.** Pause all alerts for an hour, or show only the session's name while you share the screen.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/away`. It needs Pi on a Mac, with Apple's Command Line Tools (`xcode-select --install`).

## Use it

The cup and the bell in the title bar are one button. The cup is filled while the Mac is held awake, and the bell is
crossed out while no alert can come. It opens:

- **Mac stays awake**: while agents work (the default), for one hour, or until you stop it. Pressing the chosen one
  again goes back to the default. The screen still turns off, and closing the lid still puts the Mac to sleep.
- **Alerts for this session**: off for a session you don't want to hear from.
- **Pause all alerts**: for one hour, or until 8 in the morning.

## What alerts

- **A request in your Inbox**, from any plugin, with a sound. If it is a question with up to three short choices, the
  alert has them as buttons and one press answers it. A click on the alert opens the request in the Pi app.
- **A run that finished**, with the first line of its answer, or **one that failed**, with the reason. By default only
  runs over a minute. Several within a few seconds come as one alert, which opens the first you haven't read.

Nothing alerts for what you are looking at in a focused window. A session left on screen behind another app does alert.
During a focus in [ADHD](../adhd/README.md#focus-on-one-thing) only the sessions in that focus alert,
and during its breaks none do.
An alert goes away by itself once you look at the session or the request is settled, wherever you did it. It works with
no page open.

## Settings

Which of these come, whether they show any text, and the battery charge at which the Mac may sleep again are under your
name, **Preferences**. **Alert settings** in the button's menu leads there.

![Alerts and Keep awake in your preferences](images/settings.webp)

On a phone the same button shows and changes what the Mac does:

<img src="./images/phone.webp" alt="The button's menu on a phone" width="300">

## With several people

Only the Pi's owner gets alerts and sees the button and these settings.

## How it works

- Notifications come from a small Swift app, **Pi Alerts**, which the plugin compiles on its first start (about 20
  seconds) into Pi's cache folder and signs for this machine only. macOS asks once whether to allow it. If that was missed, turn it on in System Settings,
  Notifications, Pi Alerts.
- Keeping awake is macOS's own `caffeinate -i`, tied to Pi's process, so it ends with Pi even after a crash. It lets go
  one to one and a half minutes after the last agent stopped.

It is the Pi Roam version of the pi CLI extension
[pi-alert](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-alert) and of running `caffeinate` by hand.
