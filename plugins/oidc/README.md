# OIDC sign-in

People sign in to a shared Pi with the account they already have, at one or more OIDC providers. Their groups there decide
who gets in and what they may do.

![The sign-in page: one button for each provider](images/sign-in.webp)

## When it helps

- **A Pi for a team.** Nobody sends invite links around, and someone who leaves the groups is out within a day.
- **Accounts in several places.** Staff sign in at one provider, partners at another.
- **Roles you already keep.** The provider's groups become groups in Roam. Some get a role from the settings, the others
  get theirs in Share.

For a Pi of your own, or a few friends, Roam's invite links are simpler.

## Install

1. Get the library it signs in with. Roam doesn't install packages by itself:

   ```sh
   cd pi-roam-plugins/plugins/oidc
   npm ci --omit=dev --ignore-scripts
   ```

2. [Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/oidc`. Nothing changes yet.
3. At each provider, register Pi as an app with the callback address
   `https://<your Pi>/_pi-roam/sign-in/oidc-<key>/callback`, where `<key>` is the provider's key in the file below, such as
   `staff`. Have it send the person's groups.
4. Write the settings file.

## The settings file

It is `pedroklein.oidc.json` in Roam's device policy folder: `/etc/pi` on Linux, `/Library/Application Support/Pi` on a
Mac. Only an administrator of the computer can change that folder, so no owner or agent of the Pi can change who gets
in, as long as Pi itself doesn't run as an administrator. An owner can still turn the plugin off, unless you
[make sure it is always there](#make-sure-it-is-always-there).

```json
{
  "signInHours": 24,
  "onlyOwnersUseThisDevice": true,
  "providers": {
    "staff": {
      "title": "Example staff",
      "issuer": "https://login.example.com",
      "clientId": "roam",
      "clientSecret": "$STAFF_SECRET",
      "scopes": ["groups"],
      "groups": {
        "platform-team": { "name": "Platform", "role": "admin" },
        "support-l2": { "name": "Support" }
      }
    }
  }
}
```

| Setting | What it does |
| --- | --- |
| `signInHours` | How long a sign-in lasts, up to and by default 24. |
| `onlyOwnersUseThisDevice` | Keeps members and their agents off the server itself. Off by default. [More below](#keep-members-off-the-server). |
| `providers` | Up to 16, each under a key of up to 31 lowercase letters, digits and dashes. |
| `title` | What people see on the button. |
| `issuer` | The provider's address. It must publish `/.well-known/openid-configuration` below it. |
| `clientId` | What the provider calls this app. |
| `clientSecret` | The variable of the server that holds the secret, with a `$`, never the secret itself. Leave it out for a public client. |
| `scopes` | What to ask for besides `openid` and `profile`. Many providers send groups only for a scope of their own. |
| `groupsClaim` | The claim with the groups, at the top level of the ID token or of the provider's userinfo. `groups` if you leave it out. |
| `groups` | Who may sign in: the groups as the provider calls them, each with a name for Share. |
| `role` | `viewer`, `participant`, `editor` or `admin` at Global, for everyone in the group. |

Group names must differ, also between providers, so that Share can tell them apart.

Pi follows the file while it runs. If a mistake makes the file unreadable, what it said before stays in force. After a
restart with such a file nobody can sign in, except with the owner's link made on the server.

## Signing in

Someone opens the Pi, picks a provider, and comes back to the page they had opened. When their sign-in ends, the page offers
the provider they used last. A message they were writing is still there.

<img src="./images/sign-in-again.webp" alt="After the sign-in ended: Continue with Example staff" width="420">

Someone who is in none of the groups is told which ones to ask for. So anyone with an account at that provider can see
these names:

<img src="./images/refused.webp" alt="You can't use this server yet, with the groups that may" width="420">

While the file is there, the providers are the only way in. Invite links and links for another device stop working, and
sign-ins made with them end. Share says so where it offered a link.

<img src="./images/no-invites.webp" alt="In place of an invite link: people join by signing in" width="620">

One other way stays, for when a provider is down: the owner's link that `pi-roam` makes on the server. It opens only on
that computer itself. Anyone who can run commands there as Pi does may be able to make one, so
[keep members off the server](#keep-members-off-the-server) too.

## Groups and roles

A group shows up in Share once someone in it has signed in. Give it a role in a project there, as with any group.

A group with a `role` in the file has that role at Global, which every place below inherits. Something made private
stops inherited roles, except for Admins. Someone in several groups gets the highest. If somebody changes that role in
Share, it comes back the next time anyone signs in. A change of the file counts at once.

**Groups are read only when someone signs in.** Whoever leaves a group, or is blocked at the provider, keeps their
access until their sign-in ends, or until an owner ends it under All people. To cut off everyone of a provider at once,
take it out of the file.

No group makes an owner.

## Settings

Admins at Global find **OIDC sign-in** in Pi's settings: who can sign in, whether each provider answers, and what is wrong with
one that doesn't work. A problem with one provider leaves the others alone.

![The settings: three providers, one of which nobody can sign in at](images/settings.webp)

<img src="./images/provider.webp" alt="One provider: its groups, how many people are in each, and the role each gives" width="620">

<img src="./images/problems.webp" alt="A provider whose client secret is missing: which variable the server lacks, and what still works" width="620">

The person who set the Pi up can press **Add an account** there, to sign in at a provider as the owner they are. That
account has to be in one of the groups too.

## Keep members off the server

By default, an Editor of a project can run commands on the computer that Pi runs on, and so can the agents of their
sessions. `onlyOwnersUseThisDevice` stops that:

- Only owners and Admins at Global can use **This device**.
- Agents can use it only in sessions where nobody else can write, because an agent does what whoever writes asks. It is
  checked before the agents start and again when the session is shared.

Agents don't get This device back afterwards, so Share warns before you give someone a role:

<img src="./images/device-at-risk.webp" alt="Share of a session: agents lose This device once someone other than owners and Admins at Global can write there" width="620">

A session whose agents lost it says so under the message box:

<img src="./images/device-lost.webp" alt="Under the message box: agents here can't use This device, and why" width="620">

Members then need another machine to work on. With [Sandboxes](../sandboxes/README.md), an owner can add a sandbox for them.

Switching the option off gives This device back to people. Agents that were kept off stay so in their session.

## Make sure it is always there

If the plugin doesn't load, or someone turns it off, invite links work again. Prevent that in the policy file next to
it, `pi.json`:

```json
{ "plugins": { "sources": ["/opt/pi-roam-plugins/plugins/oidc"], "required": ["pedroklein.oidc"] } }
```

Pi then doesn't start without it. Roam takes a required plugin only from a folder that the policy names and that nobody but
the administrator can write to.

## Stop using it

Delete the settings file while Pi runs, before you remove the plugin. The plugin then ends the sign-ins made at
providers, takes back the roles the file gave, and gives This device back to people. Get in again with the owner's link
made on the server.

## Good to know

- A provider sees one app for the whole Pi. It doesn't learn what people do there.
- Signing out of Pi doesn't sign anyone out at the provider, nor the other way around.
- **Use another account** asks the provider to have people sign in again. Some then want the same person: at Keycloak, press
  the arrow beside the name first.
- Behind a proxy, add your host name under **Public address** in Pi's settings.
- The `issuer` needs `https`, except on `localhost`. Most providers want it for the callback address too.

It was tested with Keycloak 26 and a small provider of its own, on one computer. Hosted providers haven't been tried yet.
