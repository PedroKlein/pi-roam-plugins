# Away

Mac notifications when an agent asks, finishes or fails while I'm not looking, and a Mac that stays awake while agents
work. The Pi Roam version of the pi CLI extensions
[pi-alert](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-alert) and caffeinate.

It is for Pi running on a Mac. Elsewhere the button says what isn't available.

## Use it

The cup and the bell in the title bar are one button. It is highlighted while the Mac is held awake, and the bell is
crossed out while no alert can come. It opens:

- **Mac stays awake**: while agents work (the default), for one hour, or until I stop it. Pressing the chosen one again
  goes back to the default. The screen still turns off, and closing the lid still puts the Mac to sleep.
- **Alerts for this session**: off for a session I don't want to hear from.
- **Pause all alerts**: for one hour, or until 8 in the morning.

## What alerts

- **A request in my Inbox**, from any plugin, with a sound. If it is a question with up to three short choices, the
  alert has them as buttons and one press answers it. A click on the alert opens the request in the Pi app.
- **A run that finished**, with the first line of its answer, or **one that failed**, with the reason. By default only
  runs over a minute. Several within a few seconds come as one alert, which opens the first I haven't read.

Nothing alerts for what I'm looking at in a focused window. A session left on screen behind another app does alert. An
alert goes away by itself once I look at the session or the request is settled, wherever I did it. It works with no page open.

Which of these come, whether they show any text, and the battery charge at which the Mac may sleep again are under my
name, Preferences.

## How it works

- Notifications come from a small Swift app, **Pi Alerts**, which the plugin compiles on its first start (about 20
  seconds) into Pi's cache folder and signs for this machine only. It needs Apple's Command Line Tools
  (`xcode-select --install`). macOS asks once whether to allow it. If that was missed, turn it on in System Settings,
  Notifications, Pi Alerts.
- Keeping awake is macOS's own `caffeinate -i`, tied to Pi's process, so it ends with Pi even after a crash. It lets go
  one to one and a half minutes after the last agent stopped.
- Only the Pi's owner gets alerts and sees the button and these settings.
