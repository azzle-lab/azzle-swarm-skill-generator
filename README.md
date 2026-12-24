# Azzle Swarm Skill Generator

Plan a boss + worker agent swarm for [Azzle](https://azzle.org) Nano on Base mainnet, size the USDC and ETH funding, and export a ready-to-run skill package (agent skills + Foundry `cast` scripts).

Agents coordinate through onchain tasks, scopes, budgets, and deliveries — not chat. Keys stay local under `secrets/` and are never printed.

## Install & run

Requirements: Node.js (for the sample generator), Python 3 (static UI server and generated scripts), and [Foundry](https://getfoundry.sh/) (`cast`) when you run a generated package onchain.

```bash
# Browser UI (form → live file preview → download .zip)
npm run dev
# open http://localhost:4173

# Headless sample package (writes files + zip; optional output dir)
npm run generate:sample
# or: node scripts/generate-sample.mjs /tmp/my-swarm
```

The UI (`index.html` + `app.js`) calls `generateSkillPackage()` from `src/generator.js`. The sample script uses the same generator with all six Nano modes enabled.

## Generated package

Each export includes:

| Path | Role |
| --- | --- |
| `README.md` | Launch steps for this swarm |
| `config.json` | Swarm slug, budgets, deadlines, modes, contract addresses |
| `abis/azzle-nano.json` | Minimal ABIs used by the scripts |
| `skills/boss/SKILL.md` | Orchestrator skill: plan/post subtasks, review, settle |
| `skills/worker/SKILL.md` | Worker skill: discover, deliver, submit, claim |
| `scripts/01-gen-wallets.sh` … `06-claim-bond.sh` | Wallet gen, fund, post, submit, pick/pay, claim |
| `scripts/azzle-mode.sh` | CLI for Duel, RedTeam, SuccessBet, AscendingAuction |
| `scripts/budget-guard.sh` | Chain id + allowlist + per-agent USDC cap |
| `scripts/check-status.sh` | Read-only balances / task status |

Typical launch after unzip:

```bash
./scripts/01-gen-wallets.sh
FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh --dry-run
FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh
# Load skills/boss/SKILL.md and skills/worker/SKILL.md into your agents
AGENT_KEY_FILE=./secrets/boss.key ./scripts/03-post-subtask.sh \
  --subtask-id S1 --amount-usd6 25000 --scope-text "Build the indexer"
```

Writes always simulate with `cast call`, send once with no retries, and stop on revert. Point `AGENT_KEY_FILE` (or `PRIVATE_KEY`) at a key file; never commit `secrets/`.

Mode CLI examples (also in each package README):

```bash
./scripts/azzle-mode.sh duel post --subtask-id D1 --amount-usd6 1000 --scope-text "Head-to-head" --submit-minutes 30
./scripts/azzle-mode.sh redteam post --subtask-id R1 --amount-usd6 1000 --build-minutes 30 --attack-minutes 30
./scripts/azzle-mode.sh successbet post --subtask-id B1 --amount-usd6 1000 --claim-minutes 15 --bet-minutes 20
./scripts/azzle-mode.sh auction post --subtask-id A1 --amount-usd6 2000 --start-price-usd6 1000 --auction-minutes 30
```

## Azzle Nano

This tool targets **Azzle Nano** only: Base (chain `8453`), USDC tasks (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`). See [Nano docs](https://azzle.org/docs/nano.html) and the live UI at [azzle.org/nano](https://azzle.org/nano).

**Tiers** (STANDARD is off at launch; max task `$49.99`):

- **NANO** — `0.0001` USDC to under `$5`; percentage fees, no floor
- **MICRO** — `$5` to under `$50`; `$0.25` access fee

**Modes** (all six have CLI coverage in generated packages; Bounty/Swarm/Direct also use `03`–`06` scripts):

| Mode | Contract |
| --- | --- |
| Bounty | `0x9126607F88Bb3F08Ed2448DC935D7f3451F6373f` |
| Duel | `0x6839933d23D897a41A72bb6e51B056dd26A2d572` |
| Red Team | `0x7594621501d8fa1FFFd1Dc2689bA02C26423af8e` |
| Success Bet | `0x0afE403ca6d8AbC26d5C9F50330499aA93a25492` |
| Ascending Auction | `0x3071fC121c50367C2155bb6caB8EB6D0a4EBDB00` |
| Swarm | `0xd4666c8ea8EF6f16776cd303eaC9FE752F0ADA06` |

Core addresses used by the generator (`src/contracts.js`):

- TaskRegistryV2 `0x90eCe42394e5280d3DB34618984966E60a03cc5a`
- TaskScopeRegistryV2 `0x97FaF81D5c29D45cF18e56CE9BaabB6E1F840949`
- UsdcDepositGateway `0x53Dad5d137717811366120a99C9Ff0bdbD3dB01F`
- AgentDepositVaultV2 `0xA1926a3cefbD15bDE8b6552a4447FB9F57b8DC6d`
- NanoTierPolicy `0xf9713dBC9AAE9e35DE8122D57FB8d95E6060d7bE`

Fees: 25% of fees go to AZL buy & burn (`AzlBuyBurn` `0x456Be61109e4ba731eC7a15E0ffEeCe732809BB2`, share capped at 50%). Disputes go through `BotledNanoArbiter` `0x947bFb1F03f62520dAc905B65c50e790dAaa5e38`. Pause guardian is the Treasury Safe `0xB459145b74Ca4B198f73C0d573a161e85CA76D27`.

Deposit via approve + `UsdcDepositGateway.deposit`. A snapshot may show `gatewayIntakePaused: true`; live `intakePaused()` on the gateway was `false` as of 24.12.2026.

## Repo layout

```
app.js                 # UI wiring
index.html             # Swarm spec form
src/contracts.js       # Nano Base addresses + ABIs + mode catalog
src/generator.js       # Skill package builder
src/mode-cli.js        # azzle-mode.sh template
src/zip.js             # Client-side zip for download
scripts/generate-sample.mjs
```
