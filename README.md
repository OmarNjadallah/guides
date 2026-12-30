# Guides

Things that worked, written down so that others can use them.

## Skills for Claude: an app that gets better in small rounds

Three skills for [Claude Code](https://claude.com/claude-code), taken from building a real web app with it.

| Skill | What it does | When |
| --- | --- | --- |
| [improve-setup](skills/improve-setup/SKILL.md) | Adds a layout check, a tool that lets small models use the app like people, a file for your taste, and a log | Once per project |
| [improve-ui](skills/improve-ui/SKILL.md) | One round on the interface: finds the few worst things, fixes them, proves it, and learns from what you like or send back | When you ask |
| [improve-code](skills/improve-code/SKILL.md) | Finds a real fault, repairs it with a test, has risky repairs checked separately, and suggests what is next from evidence | When you ask |

They are careful with tokens: free checks come first, a round ends at once when nothing changed, and testers are used last. Releases, money, messages to real people and changes to how the app works wait for your yes.

### Install

```
git clone https://github.com/OmarNjadallah/guides
mkdir -p ~/.claude/skills && cp -r guides/skills/* ~/.claude/skills/
```

Open your project in Claude Code and say "set up improve-ui", then "improve the UI" or "improve the code". The two scripts need Node 18 or newer and [Playwright](https://playwright.dev).

### What is not proven

The method was used daily on one app. These general versions are new: the scripts were tried on two live sites and two small samples, but a whole round on another project has not been run yet. If something is unclear or breaks, open an issue.

## Licence

[MIT](LICENSE)
