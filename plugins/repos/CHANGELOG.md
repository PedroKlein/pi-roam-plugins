# Changelog

## [Unreleased]

- Getting, searching and listing repos on This device needs Use on it, for people and agents. On a shared Pi, a session
  anyone started could clone there and read and write its folders.
- A session on another machine, such as a sandbox, clones the repos it reads there. The kind goes to version 3.
- With each prompt, the versions your repo uses are read once, not once for each repo it reads.
- Agents are told that taking a repo off a list kept in the repo takes its notes out of the file too. They were told the
  notes stay.

## [0.2.0]

- A repo can keep its list in `.roam/repos.json`, notes included. Agents and the page then change that file, and it can
  move back to Roam.
- A private repo that a public one reads stays out of the file.
- A repo cloned with such a file tells its sessions what it reads right away.

## [0.1.0]

- A repo can read others: an agent or I add one with a reason and a version, and it is cloned at that version.
- Every session in a checkout of the repo is told what it reads, where that is and how many notes there are.
- Agents search the code of those repos and leave notes on them.
- A page shows what each repo reads, warns when the repo has moved to another version, and gets that one instead.
- `repos.json` shares it all between machines and people.
