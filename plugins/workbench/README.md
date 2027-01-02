# Workbench

For the plugins you and Pi build. Pi tries each one in a test Pi of its own, with made-up people and data, and shows you
what came out. The Pi you work in isn't touched.

![A plugin tried in a test Pi, with a button that a Viewer may not use](images/try.webp)

## When it helps

- **Pi says the plugin is done.** You see it in light, dark, on a phone and as a Viewer before you apply it.
- **The plugin is in use already.** An update that can't open what people saved can't be undone. Here it breaks in a test.
- **Pi Roam has a new version.** You see which of your plugins need work before your own Pi gets it.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/workbench`. It needs Pi Roam 1.12 and Chrome or
Chromium on the computer that Pi runs on. Your plugin's repo needs its packages installed (`npm install`).

It doesn't build plugins for Pi, which Pi Roam's own tools do. It tells Pi whether they work.

## Use it

Ask Pi to build or change a plugin, in a session that works in the plugin's folder or its repo. Pi tries it by itself
after a change, and each run leaves a card in the chat:

<img src="./images/card.webp" alt="The card of a run: four views, one problem" width="480">

**See the views** opens the Workbench beside the chat, with a section for each thing to look at. What is broken or missing
mostly has a button that asks Pi to fix it. You can also start each run there yourself.

<img src="./images/phone.webp" alt="The Workbench on a phone, in dark" width="300">

## Try it

Starts the test Pi, takes the pictures and collects the errors of the page and the server. Then it presses the plugin's
buttons as a Viewer, up to 12 on each page, and says which ones answer with an error or do nothing.

The test Pi stays open for 15 minutes after its last use. **Open** signs you in to it, with a pretend model that always
gives the same answer. Its address works only on the computer that Pi runs on. From anywhere else, use [Page](#page).

When Pi built the plugin from a mockup, it can add how the two compare.

## Update

Has the version before save data, opens it with the new one, and counts what is still there.

![The new version can't open what the one before saved](images/update.webp)

The version before is the one your Pi runs, when that is another folder. Else it comes from git: the main
branch as it was when yours left it or, when nothing changed since, the version before the plugin's last change. Pi can
also take a commit, branch or tag that you name.

The most common mistake is a stored shape that changed while its version stayed the same. Workbench names it and shows the
lines. It also counts the things that open with other values than before, but can't tell whether the new ones are right.
Of a table it counts only the rows. Write a test for what your migration should write.

## Agents

Your plugin may work, and agents may still not find it. Give requests as a person would say them, and the tools that
should be used: up to 12 requests, for up to 4 models.

![Two models and three requests, with the one they missed](images/agents.webp)

The models are the ones your session can use, by name, else the session's own. They answer for real and cost money: each
request takes two or more calls. What each round cost is below the results, and counts in the session.

Pi Roam shows agents at most 6,000 characters about a plugin's tools, and leaves out the rest without a word. This section
says what is missing, and **Read it as the agent does** shows the text.

For a model that the session doesn't use yet, Workbench adds a subagent to the session and archives it once the model is
ready. It does nothing else.

## Page

Use the test Pi's page here, or point at a part to see which plugin and file draw it, and ask Pi to change it. The list
shows where else a plugin can go, with the code for it. **Open it large** puts the two side by side.

![The line below the message box, with the file that draws it](images/page.webp)

## Ship

What is left before the plugin goes out: the update, its tests, types and versions, Pi Roam's own check, pictures older than
the code they show, and the phone.

![What is done and what is missing, with a picture before and after](images/ship.webp)

**Open pull request** and **Apply to my Pi** ask Pi to do it. Nothing happens before you press.

Some repos list every plugin in other files too, such as a readme. Name them in `.roam/workbench.json` in the repo's root, and
Ship says where a plugin is missing:

```json
{ "mentions": ["README.md", "site/index.md"] }
```

## All plugins

At the end of Ship, **Try all plugins with a new Pi Roam** opens a page of its own. **Try it** there downloads the newest
version into Pi's cache, and tries your plugin and every one beside it with that version, on data saved with the one you
run. 28 plugins took about three minutes.

![Two plugins need work, one couldn't be tried, eight work](images/roam.webp)

It finds plugins that don't start, can't open their data, report errors, or whose types no longer fit. It takes no
pictures, so look yourself at the plugins you care about.

## Your own data in the test Pi

Without more, the test Pi gets one of each thing your plugin can make. For more, add `test/scene.ts` to the plugin:

```ts
export default async ({ server, session, owner, path }) => {
	// Make your things with `server.host.root(…)`, as your tests do.
	return { views: [{ title: "Board", path: path(board) }] };
};
```

`views` are the pages to take pictures of, up to four. Each may have `press`, the names of buttons to press
first. **Update** fills the version before with the scene that version has, so a scene you add now counts from your next
version on. Workbench's tests have [a small one](https://github.com/PedroKlein/pi-roam-plugins/blob/main/plugins/workbench/test/deploys/test/scene.ts).

## With several people

Everyone in the session sees the results. Starting a run takes Participant and Work on This device, as it runs the
plugin's code there.

## How it works

- Each test Pi is a process of its own with an empty data folder, deleted when it stops.
- It isn't a sandbox. The plugin's code runs as you, as it would in your Pi, so don't try a plugin you don't trust.
- The pretend model never leaves your computer. Only **Agents** asks real models, and only **All plugins** downloads.
- The results stay with the session, the last one of each kind.
