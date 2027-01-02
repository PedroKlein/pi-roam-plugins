# Several steps

For a [routine](../README.md) whose work one agent shouldn't do alone. Choose **Several steps** when you make or edit it. A
run does up to twelve steps, one after the other:

| Step | What it does |
| --- | --- |
| **An agent** | Works in a session of its own, with its own access to the machine, and its own model if you pick one. |
| **A command** | Runs without a model. An error code means that it isn't good enough. |
| **Approval** | Shows you in the Inbox what the step before said, and waits. |

![Three steps: an agent plans, a person approves, a command tests](../images/steps.webp)

Each agent is told what the steps before it said, not all they did, so ask a step to report what the next one needs. A
command finds the last of it in `$step_text`, and what started the run in `$ROUTINE_TEXT`.

## Send the work back

A command or an agent can send the work back to an earlier step when it isn't good enough, three times unless you change
it. After that the run has failed. The step it goes back to is told what was wrong and does its work again, in a new
session.

## Say yes

At an approval you go on, send it back with a comment as often as you like, or stop the run. Nobody's time limit runs while
it waits. After seven days without an answer the run has failed. Any Editor of the place can answer.

## While it runs

The routine's page shows how far a run is, and each step opens its session. A run keeps the steps it started with, also when
you change the routine meanwhile.

Limits on time and cost are for the whole run, so give one with many steps more of both. All steps of a run work in the same
folder, or in the run's own copy of the code.

The template **Build an issue** has all of this: put the label `build` on an issue, say yes to the plan, and find the tested
and reviewed work on a branch. It never pushes. **Run now** takes the newest open issue with that label.
