# Guide

Shows what these plugins are for, plays a demo you take part in, adds the ones you don't have, and sets up the ones that
need it.

![Guide’s page: the demo first, then what to set up and what isn’t added yet](images/first.webp)

## When it helps

- **You just cloned this repository.** Nineteen folders say little. Guide says what each plugin is for and adds it with
  one button.
- **You want to see it before you read about it.** The demo is a real session where Ask, Plan and Guard do their work,
  and you answer.
- **A plugin needs setting up.** Guide says which ones, and an agent can set up [Gateway](../gateway/README.md) with you.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/guide`. It finds the other plugins in the
folders beside its own, so leave it in the clone.

## Use it

Press ⌘K (Ctrl+K outside a Mac) and pick **Open Guide**. Or click the Pi logo at the bottom of the sidebar, then the
**Guide** tile.

The list on the left says for each plugin whether it is on, off, not added or still needs something from you. Each has a
page: the problem it solves, a picture, what it is good for and what it won't do.

![Guard’s page](images/guard.webp)

A plugin you don't have also shows what it needs, looked up on the machine Pi runs on, such as Docker for Sandboxes.
**Add** installs it from its folder. Pi lets only owners add plugins; everybody else reads “Ask an owner to add it”.

### Play the demo

**Play the demo** starts a session with a scripted agent that adds a sign-in page to a shop. It asks where login sessions
should live, keeps a plan, and then wants to delete a folder, which Guard holds until you allow or deny it. The pane
beside the chat says what is going on and when it is your turn.

![The demo: Guard holds a delete, and Guide says what to do](images/demo.webp)

The agent's lines are fixed, so it uses no model and costs nothing. The question, the plan and the held command are the
real plugins'. The demo works in a new folder under the machine's temporary files, and **Delete the demo** removes the
session and that folder. It shows those of Ask, Plan and Guard that are on.

### Set up Gateway with an agent

**Set it up with an agent**, on Gateway's page, starts a session with an agent on a model of yours. It explains what a
gateway does, asks which provider should answer first, and gives your models names such as `heavy-1`.

![An agent sets up a gateway and asks who answers first](images/setup.webp)

- You need to be an owner of this Pi and signed in to a provider.
- It is a real agent, so it costs a few requests. The page says which provider they go to.
- Pressing the button makes it an Admin of that one gateway. It can't change another one. **Open the gateway**, at the
  end, takes that right back.
- It is told never to ask for a key.

Or press **Set it up myself** for the gateway's own page.

## How it works

Your demos and setups are in a private place of your own called Guide, in the sidebar. It is made with your first one.

## Limits

- It knows the plugins of this repository, at the version you cloned. After a pull, press Apply on the Plugins page.
- Playing the demo takes Editor in Pi, because it makes that place.
- Only Gateway has a setup with an agent. For the others Guide says what is missing.
- An agent you stop halfway stays Admin of the gateway until you delete its session.
- The demo's agent can't answer questions of yours. It says so and waits.
