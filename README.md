# Guides

Things that worked, written down so that others can use them.

## An app that gets better in small rounds, with any AI

Open any codebase in your AI coding tool and say "improve the UI" or "improve the code". It finds the few worst things, fixes them, proves it and tells you in a few lines.

| Skill | What it does | When |
| --- | --- | --- |
| [improve-ui](skills/improve-ui/SKILL.md) | One round on the interface. Learns your taste from what you like or send back | When you ask |
| [improve-code](skills/improve-code/SKILL.md) | Finds a real fault, repairs it with a test, has risky repairs checked separately, and suggests what is next from evidence | When you ask |
| [improve-setup](skills/improve-setup/SKILL.md) | Adds the layout check, the simulated users, a file for your taste and a log | By itself, the first time |

Everything it adds is in the folder `.improve/`, plus a few lines in your AGENTS.md or CLAUDE.md, so it is easy to take out. Releases, money, messages to real people and changes to how the app works wait for your yes.

### Simulated users

Small, cheap models use your app like real people. They get a person and a job ("Sara, first day at the counter: a customer calls, write the booking down"), see only pictures of the screen, and press a place in the picture. No code, no names of buttons. They get lost where a hurried person gets lost.

A stronger model is the judge. It makes every reported fault happen again before anything is changed, because small models are often wrong.

From the sports booking site this comes from:

- One round of 13 small models (Claude Haiku) found five real faults. The worst: on phones, a button lay on top of the field for your name. Tests and scripts that press buttons by name had missed it.
- About half of what they reported was their own mistake. That is why the judge is there.
- One tester cost about 60,000 tokens. So a normal round sends two, only through the job that changed, and only after the free checks pass.

One of them is a wanderer: no goal, presses whatever looks interesting, leaves when bored. The personas and the brief are in [improve-setup](skills/improve-setup/SKILL.md), under "Testers".

### Install, once for all your projects

**Codex, Gemini CLI, GitHub Copilot, OpenCode, Cursor.** They all read the folder `~/.agents/skills`:

```
git clone https://github.com/OmarNjadallah/guides
mkdir -p ~/.agents/skills && cp -r guides/skills/* ~/.agents/skills/
```

**Claude Code:**

```
claude plugin install improve --marketplace OmarNjadallah/guides
```

**Another tool that reads skills:** copy the three folders from `skills/` to where it looks for them.

**Any other AI that can read files and run commands:** paste this.

```
Read https://raw.githubusercontent.com/OmarNjadallah/guides/main/skills/improve-ui/SKILL.md and do what it says in this project.
```

An AI that only chats can't run the checks. The scripts need Node 18 or newer. The first setup installs [Playwright](https://playwright.dev) in your home folder, once, so none of your projects gets a new package.

### What was tried, and what wasn't

| Tool | Reads `~/.agents/skills`, by its docs | Tried here (30 December 2026) |
| --- | --- | --- |
| Claude Code | no, use the line above | Installs from GitHub and lists all three. The method behind them was used daily with Claude |
| Codex CLI 0.180.0 | [yes](https://developers.openai.com/codex/skills) | Finds all three. No round done |
| Gemini CLI 0.74.1 | [yes](https://geminicli.com/docs/cli/using-agent-skills/) | Finds all three. No round done |
| Copilot CLI 1.0.129 | [yes](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) | Finds all three. No round done |
| OpenCode 1.19.6 | [yes](https://opencode.ai/docs/skills) | Finds all three. No round done |
| Cursor | [yes](https://cursor.com/docs/skills) | Not tried |

The setup and one short round were walked through on a small Python app that has nothing in common with the booking site, and the layout check also ran on two live sites. Simulated users were only ever run with Claude Haiku. If you do a round with another AI, open an issue and say how it went.

## Licence

[MIT](LICENSE)
