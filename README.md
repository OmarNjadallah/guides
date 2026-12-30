# Guides

Things that worked, written down so that others can use them.

## Skills for Claude: an app that gets better in small rounds

Three skills for [Claude Code](https://claude.com/claude-code), taken from building a real web app with it.

| Skill | What it does | When |
| --- | --- | --- |
| [improve-setup](skills/improve-setup/SKILL.md) | Adds a layout check, a tool that lets small models use the app like people, a file for your taste, and a log | By itself, the first time |
| [improve-ui](skills/improve-ui/SKILL.md) | One round on the interface: finds the few worst things, fixes them, proves it, and learns from what you like or send back | When you ask |
| [improve-code](skills/improve-code/SKILL.md) | Finds a real fault, repairs it with a test, has risky repairs checked separately, and suggests what is next from evidence | When you ask |

They are careful with tokens: free checks come first, a round ends at once when nothing changed, and testers are used last. Releases, money, messages to real people and changes to how the app works wait for your yes.

### Install, once for all your projects

```
claude plugin install improve --marketplace OmarNjadallah/guides
```

Then open any codebase in Claude Code and say "improve the UI" or "improve the code". The first time, it sets itself up in that project and goes straight on. Everything it adds is in the folder `.improve/`, plus a few lines in CLAUDE.md, so it is easy to take out.

It needs Node 18 or newer. The first setup installs [Playwright](https://playwright.dev) in your home folder, once, so none of your projects gets a new package.

Without the plugin, copy the folders:

```
git clone https://github.com/OmarNjadallah/guides
mkdir -p ~/.claude/skills && cp -r guides/skills/* ~/.claude/skills/
```

### What is not proven

The method was used daily on one app. These general versions are new. The setup and one short round were walked through on a small Python app that has nothing in common with it, and the layout check also ran on two live sites. Nobody has yet used them for weeks on a second project. If something is unclear or breaks, open an issue.

## Licence

[MIT](LICENSE)
