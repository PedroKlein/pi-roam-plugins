# Changelog

## [Unreleased]

- Reviews put what they found on a list: who hits it, what breaks and how many lines the fix adds. You choose what to fix.
- A card in the chat with what is worth fixing, a list beside the chat with everything, and a line under the message box.
- What you leave is remembered for the repo, with your reason, until its file changes.
- Each fix shows the lines it really took. The second look says when it is time to stop.
- A page for each repo: who uses it, what was left on purpose, and three rules for reviews there.
- Ready-made requests behind `/`: `review`, `review-pr`, `review-big`, `second-look` and `simplify`.
- A file counts as changed only in the repo that was reviewed, also when the session works in another folder.
- Pressing Fix or Leave again in the list keeps the larger fix or the reason you chose for a finding.
- The line under the message box counts findings as the card does: one that waits for your choice is in both.
- A review that waits for a choice is in the Inbox, with the same buttons.
- On someone else's pull request a finding becomes a comment. You read and change each one before all go out as one
  review, with your approval if you want.
- `pr-comments` goes through the comments on your own pull request: fix, reply or leave. Replies go out after the push.
