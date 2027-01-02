# What starts a routine

The starts of a [routine](../README.md), one by one. A routine can have up to ten, and each of them starts a run.

## At a time

| Starts | |
| --- | --- |
| **On days of the week** | at one time, on the days you pick |
| **On a day of the month** | on the last day when a month is shorter |
| **Every so often** | every 5 minutes to every 24 hours |
| **Once** | at one time, on a date |

The form shows the time zone and the next times. Times keep their hour when the clocks change. **Every so often** counts in
fixed steps in UTC, not from when you turn the routine on: every 60 minutes means at each full hour.

Times that pass while Pi is closed or the computer sleeps start one run, not one each.

## When something happens in Pi

| Starts | What the run is told |
| --- | --- |
| **When an agent has answered** | its session and what it said |
| **When a session fails** | its session |
| **When an agent waits for a person** | its session |
| **When another routine ends** | how it ended, its result and its session; pick any end, a good one or a failure |

The first three count for every session in the routine's place and below it. Private sessions don't, since a run is open to
everyone in the place, and neither do the runs of routines, so a routine never sets itself off. A run that starts other
sessions still can, so don't give those tools to a routine that waits for answers.

Routines that follow each other make a chain: one collects, the next one writes, a third one tells you when either
failed. A circle of them is refused.

Routines look around every five seconds, so a start takes a moment.

## Something new on GitHub

It starts a run for each new pull request, new commits in one, a review that is asked of you, a new issue, or a failed
check. Limit it to a label or a branch, so that putting the label `agent` on an issue hands it to your routine. Without a
repository it looks at the one that the routine's folder is a clone of.

Pi asks every minute with the `gh` of the person the routine runs as, so nothing has to reach your machine from outside.
Install `gh` there and sign in once with `gh auth login`.

Issues and pull requests are written by others, and the agent reads them. Somebody could write one that tries to have the
agent do something else, so give such a routine as little as it needs, and limit it to a label that only you can set.

## A command prints something new

This is for everything else: GitLab, a feed, a folder of scans. It runs a command every few minutes, and each line that
wasn't there before starts a run, which is told that line. A line that was gone for a while and comes back counts as new.

The warning above holds here too, when others write the lines.

Banned commands and [Guard](../../guard/README.md) don't look at this command, so read it on the card before you turn a
routine on.

## What counts as new

What is there when you turn the routine on starts nothing, and neither does what came while it was off. What came while Pi
was closed does. When it can't look, the routine's page says why.

For many starts at once, see [several runs at once](where-runs-work.md#several-runs-at-once). At most 20 runs wait in line,
and what starts more than that is dropped.
