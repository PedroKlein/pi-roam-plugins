# Changelog

## [Unreleased]

- Only Editors are asked about risky commands. A new setting lets Participants allow them too, as before.
- The card names the person whose message led to the command.
- Whoever allowed something in a session can take it back; an Editor of the session can take back anyone's.
- Deleting a branch on the remote (`git push --delete`, `git push origin :branch`) asks, as a force push does.
- Secret files are found in capitals too (`.ENV`, `server.PEM`), and when `find` hands them to a command.

## [0.1.0]

- Risky commands wait for an answer in the session or the Inbox: allow once, allow in this session for a while, or deny
  with a note to the agent.
- What a session is allowed shows under the message box, with Take back.
- Rules per place, each Ask, Block or Off, rules of your own, and a field to try a command.
