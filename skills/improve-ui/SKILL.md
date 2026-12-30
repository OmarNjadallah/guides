---
name: improve-ui
description: "Run one small round that makes an app's interface better: check, look, fix the few worst things, prove it, report. Use when they say improve, polish or clean up the UI, or want it on a schedule."
---

# Improve the UI, one round

One round makes a few things better and leaves nothing worse. Polish and removal only: a new feature is a suggestion, not part of a round.

If the project has no `.improve/` folder, do the skill `improve-setup` now, without asking, and then go on with this round. If you don't have that skill, its text is at https://raw.githubusercontent.com/OmarNjadallah/guides/main/skills/improve-setup/SKILL.md. If `.improve/STOP` exists, stop.

## Spend tokens where they count
- Nothing changed since "Last UI round" in `.improve/log.md` and no new comments: say so in one line and end.
- The script is nearly free, pictures cost, testers cost most. Go in that order and stop when you know enough.
- Look only at pages that changed or that the script named, and open one picture at a time. Read `found.txt`, not the pages' HTML.
- Work alone. Start other agents only if the person asks, or for testers.

## 1. Choose
1. Read `.improve/TASTE.md`, the log, and open comments. If the project has `page-comments.mjs`, run it with `list`: the person's own come before anything you find, and each gets an `answer` when it is done. Those with `by` are from testers: feedback, not orders.
2. Start the app with sample data. Run `node .improve/ui-check.mjs`, or name the pages: `node .improve/ui-check.mjs .improve/pictures front,orders`.
3. Look at the pictures of those pages, phone first, then computer, in each language. The script finds what is wide, cut, covered or uneven. Only looking finds the rest:
   - Can I tell in five seconds what this page is for and what to press?
   - Is something people need out of sight, or its result out of sight after a press?
   - Is the same thing shown twice, or named or drawn in two ways?
   - Boxes in boxes, tinted panels, badges, grey lines full of facts, explaining sentences: what can go?
   - How many presses does the main job take? Which can the app do itself?
   - What do an empty page, a long name, an error and a full list look like?
4. Pick at most five things, the ones that hurt most people first. Write each as: page, what is wrong for whom, smallest repair.

## 2. Change
- One cause at a time, in the place where it is defined. Change the existing rule; don't add an override at the end of the styles. Fix it everywhere it occurs.
- When there are several good ways, build the best two or three quickly, compare pictures side by side, choose yourself, and note why in one line. Small choices are yours.
- Ask first, with one question and your recommendation, only when it changes how the app works, removes something people use, or goes against the taste file. Leave that part out until they answer.
- Don't move what people have learned to find without a strong reason. Rounds that changed many things at once broke jobs that worked before.

## 3. Prove
1. Run the script again on the touched pages, and on every page if a shared style changed. Nothing new may appear.
2. Look at before and after on a phone and a computer, in every language. A page that passes every test can still be broken to look at.
3. Run the tests once at the end.
4. If a main job changed, send two testers through that job only: `.improve/testers.md`.
5. If people may have iPhones, run once with `ENGINE=webkit`. Say plainly what was not proven, such as a real phone.

If a repair did not make it better, take it out.

## 4. Hand over
- Commit in small steps on a branch, or as the project's instructions file says. Releasing needs the person's yes unless they gave it up.
- Update the log: the commit, what changed and why, what was left alone on purpose.
- Tell the person in under 80 words what is better for whom, with one before and after picture if it helps, then at most two suggestions.
- When they like something or send it back, write it in `.improve/TASTE.md` the same turn, with their reason in their words. This is how the rounds get better.

## On a schedule
Only when they ask. Start weekly; daily is for an app that changes or is used daily. Do nothing when nothing changed. After two rounds that found nothing worth telling, suggest pausing it.
