# Guide

Shows what these plugins are for, takes you through them in a practice session, adds the ones you don't have, and helps
you set up the ones that need it.

![Guide’s page: the tour first, then what to set up and what isn’t added yet](images/first.webp)

## When it helps

- **You just cloned this repository.** Twenty-eight folders say little. Guide says what each plugin is for and adds it
  with one button.
- **You want to see it before you read about it.** The tour is a real session where seven of them do their work,
  and it marks what you would miss.
- **A plugin needs setting up.** Guide says which ones and what is missing, and an agent can set up
  [Gateway](../gateway/README.md) and [Places](../places/README.md) with you.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/guide`. It finds the other plugins in the
folders beside its own, so leave it in the clone.

## Use it

Press ⌘K (Ctrl+K outside a Mac) and pick **Open Guide**. Or click the Pi logo at the bottom of the sidebar, then the
**Guide** tile.

The list on the left says for each plugin whether it is on, off, not added or still needs something from you. Each has a
page: the problem it solves, a picture, what it is good for and what it won't do.

![Guard’s page](images/guard.webp)

**Add** installs a plugin from its folder, and Artifacts with it when it is Mockups, Presentations or Explainers. You add
one that needs a program from its own page, which says whether the machine Pi runs on has it, such as Docker for
Sandboxes. Pi lets only owners add plugins; everybody else reads “Ask an owner to add it”.

On the pages of Ask, Plan, Guard, Annotate, ADHD and Tree, **Try it** starts the tour. Guard's page also has **Change
its rules**, for owners.

### Take the tour

**Start the tour** opens a practice session with a scripted agent that adds a sign-in page to a shop. A card above the
message box says what to try, and a ring marks where. It goes to what is easy to miss:

| Plugin   | What it shows                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| Ask      | Have an option explained, see it drawn beside the chat, add a note to your choice, or let the agent decide. |
| Plan     | Open a step and leave a note there. The agent reads it before its next step.                                |
| Mockups  | Open the drawn page, pick one of two, and press any part to say what to change.                             |
| Guard    | Allow something for a while, or say no and what to do instead.                                              |
| Annotate | Select words of an answer to correct them, or pinpoint a whole block.                                       |
| ADHD     | Ask on the side, keep a message for later, find it all on the Desk, and focus on one goal, also in rounds.  |
| Tree     | Go back to a message and send it differently. Both ways stay.                                               |

![The tour: a ring around the button that explains one option](images/explain.webp)

![The tour at the drawings of both options, beside the question](images/compare.webp)

Do what the card says, or press **Next** to only look. The names on the card jump to a plugin. **End the tour** and
**Finish** delete the session and its folder.

![Guard holds a delete, and the tour marks Deny](images/demo.webp)

The agent's lines are fixed, so it uses no model and costs nothing. The question, the plan and the held command are the
real plugins'. The session works in a new folder under the machine's temporary files. The tour shows those of the seven
plugins that are on.

### Set up the plugins that need it

**Set up**, on Guide's first page, lists your plugins that need something before they do all they can, and stays there
once they have it. Only owners see this. Guide looks for these on the machine Pi runs on:

| Plugin                                      | What Guide looks for                  |
| ------------------------------------------- | ------------------------------------- |
| Sandboxes                                   | Docker, running                       |
| Browser, Mockups, Presentations, Explainers | `agent-browser`                       |
| Away                                        | a Mac with Apple's Command Line Tools |
| Places                                      | the `repos` command                   |
| Repos                                       | git and the `repos` command           |
| Themes                                      | the `themes` command                  |
| OIDC sign-in                                | its sign-in library                   |

Mockups, Presentations and Explainers also work without `agent-browser`, but their agents then can't see the pages they
make. Web needs a key from a search service, which you type in its settings, never in a chat. Gateway needs a provider
you are signed in to, and names for your models.

Each has a page with its steps in order. **Check again** looks once more after you installed something.

![The steps for Sandboxes, waiting for Docker](images/sandboxes.webp)

### Set up Gateway with an agent

**Set it up with an agent**, on Gateway's page, starts a session with an agent on a model of yours. It explains what a
gateway does, asks which provider should answer first, and gives your models names such as `heavy-1`. Guide's tab beside
the chat says how far it is and when it's your turn.

![An agent sets up a gateway and asks who answers first](images/setup.webp)

- You need to be an owner of this Pi and signed in to a provider.
- It is a real agent, so it costs a few requests. The page says which provider they go to.
- Pressing the button makes it an Admin of that one gateway. It can't change another one. **Open the gateway**, at the
  end, takes that right back.
- It is told never to ask for a key.

Or press **Set it up myself** for the gateway's own page. Once it is set up, the page shows your names and who answers
them, and both buttons change them.

### Make places with an agent

**Make them with an agent**, on Places' page, makes a new profile called Projects and starts a session with an agent on
a model of yours. It asks what you work on, looks at the repos on the machine Pi runs on, and makes a workstream for
each group you pick.

![An agent proposes places from the repos it found](images/places.webp)

- You need to be an owner of this Pi and signed in to a provider. It costs a few requests, as with Gateway.
- It may add to that profile and change nothing else. **Open your places**, at the end, takes that right back.
- It finds your repos with the `repos` command. Without it, the agent asks you for them by name.
- It guesses from the repos' names which belong together, so check its groups.

## How it works

Your practice sessions and setups are in a private place of your own called Guide, in the sidebar. It is made with your
first one. The place and its sessions open in Guide, with your sessions above the list of plugins.

## Limits

- It knows the plugins of this repository, at the version you cloned. After a pull, press Apply on the Plugins page.
- Taking the tour takes Editor in Pi, because it makes that place.
- Only Gateway and Places have a setup with an agent. For the others Guide says what is missing.
- **Stop the setup** deletes the session, and the agent's right with it. If you only leave the session, the agent keeps
  its right until you delete it. What it made stays either way: the gateway, or the profile Projects and its places.
- The tour's agent can't answer questions of yours. It says so, also in Ask's explanations and in side chats.
- The rings follow the other plugins' controls. A step whose control isn't on the screen shows its words alone. The Desk
  and a focus are in the sidebar of your own sessions, so the tour only says where.
