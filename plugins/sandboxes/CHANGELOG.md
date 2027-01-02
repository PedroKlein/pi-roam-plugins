# Changelog

## [Unreleased]

- A sandbox can run on another computer. A small program there, the runner, connects to Pi, and a running command survives
  a broken connection of up to five minutes. The new **Runners** page adds and removes computers.
- Other plugins can put variables and files in every sandbox and keep them up to date. The Sandbox tab lists them and shows
  which of them fail.
- A sandbox whose first start was cut off, because Pi ended, starts afresh. It used to go on without its start script.
- A sandbox copies a folder of This device only for people who may use This device. The setting that lets everyone bring
  work back now covers copying too.
- The code is in a folder named after its repository, also when you pick a worktree that is named after its branch.
- A **Sandbox** can be picked as the machine of a session. The session then works in a container of its own, on a copy of
  the folder with the changes that aren't committed. It needs only Docker.
- The Sandbox tab beside the chat shows what only the sandbox has. **Bring back** puts it on a branch in your folder. A
  sandbox can also do so by itself each time it stops.
- Containers stop when nobody uses them and start again with their files.
- Settings: the image, a setup script, files to copy besides, limits, and when it stops. **Try it** prepares the image
  before you save, and its "It works" goes away once you change something.
