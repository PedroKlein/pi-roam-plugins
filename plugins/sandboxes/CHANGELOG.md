# Changelog

## [Unreleased]

- A sandbox copies a folder of This device only for people who may use This device. The setting that lets everyone bring
  work back now covers copying too.
- The code is in a folder named after its repository, also when you pick a worktree that is named after its branch.
- A **Sandbox** can be picked as the machine of a session. The session then works in a container of its own, on a copy of
  the folder with the changes that aren't committed. It needs only Docker.
- The Sandbox tab beside the chat shows what only the sandbox has. **Bring back** puts it on a branch in your folder. A
  sandbox can also do so by itself each time it stops.
- Containers stop when nobody uses them and start again with their files.
- Settings: the image, a setup script, files to copy besides, limits, and when it stops.
