import { AZZLE_NANO_BASE, MODE_CATALOG, AZZLE_NANO_ABIS } from "./contracts.js";
import { buildAzzleModeSh } from "./mode-cli.js";

export function normalizeConfig(raw = {}) {
  const masterTask = String(raw.masterTask || "").trim() ||
    "Build a live agent portfolio viewer from Azzle nano onchain activity on Base.";
  const swarmSlug = slugify(raw.swarmName || masterTask.slice(0, 32)) || "azzle-swarm";
  const workerCount = clampInt(raw.workerCount ?? 3, 1, 10);
  const usdcPerAgent = clampNum(raw.usdcPerAgent ?? 0.1, 0.001, 49.99);
  const ethPerAgent = clampNum(raw.ethPerAgent ?? 0.00019, 0.00001, 0.1);
  const submitMinutes = clampInt(raw.submitMinutes ?? 30, 5, 10080);
  const pickWindowMinutes = clampInt(raw.pickWindowMinutes ?? 60, 1, 1440); // pickDeadline <= submitDeadline + 24h
  const coordinationChannel = String(raw.coordinationChannel || "").trim() || "Azzle Swarm group chat";

  const requestedModes = Array.isArray(raw.modes) && raw.modes.length > 0 ? raw.modes : ["Bounty"];
  const validModeIds = new Set(MODE_CATALOG.map((m) => m.id));
  const modes = requestedModes.filter((m) => validModeIds.has(m));
  if (modes.length === 0) modes.push("Bounty");

  const totalAgents = 1 + workerCount;
  const usdcPerAgentUsd6 = Math.round(usdcPerAgent * 1e6);
  const totalUsdcUsd6 = usdcPerAgentUsd6 * totalAgents;
  const totalUsdc = totalUsdcUsd6 / 1e6;
  const ethPerAgentWei = ethToWeiString(ethPerAgent);
  const totalEthWei = (BigInt(ethPerAgentWei) * BigInt(totalAgents)).toString();
  const totalEth = Number(BigInt(totalEthWei)) / 1e18;

  const agents = [
    { role: "boss", name: "boss", label: "Swarm Boss" },
    ...Array.from({ length: workerCount }, (_, i) => ({
      role: "worker",
      name: `worker-${i + 1}`,
      label: `Swarm Worker ${i + 1}`
    }))
  ];

  return {
    swarmSlug,
    masterTask,
    workerCount,
    totalAgents,
    usdcPerAgent,
    usdcPerAgentUsd6,
    totalUsdc,
    totalUsdcUsd6,
    ethPerAgent,
    ethPerAgentWei,
    totalEth,
    totalEthWei,
    submitMinutes,
    pickWindowMinutes,
    coordinationChannel,
    modes,
    agents,
    network: AZZLE_NANO_BASE
  };
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
}

function clampInt(val, min, max) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function ethToWeiString(eth) {
  const fixed = Number(eth).toFixed(9);
  const [whole, frac = ""] = fixed.split(".");
  const gwei = BigInt(whole) * 1000000000n + BigInt(frac.padEnd(9, "0").slice(0, 9));
  return (gwei * 1000000000n).toString();
}

function fmtUsd(val) {
  return Number(val).toFixed(val < 0.01 ? 4 : 2);
}

function fmtEth(val) {
  return Number(val).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

export function generateSkillPackage(rawConfig) {
  const cfg = normalizeConfig(rawConfig);
  const modeMeta = MODE_CATALOG.filter((m) => cfg.modes.includes(m.id));
  const addr = cfg.network.addresses;

  const configJson = JSON.stringify(
    {
      schema: "azzle-swarm-skill/v1",
      swarmSlug: cfg.swarmSlug,
      masterTask: cfg.masterTask,
      coordinationChannel: cfg.coordinationChannel,
      network: {
        name: cfg.network.network,
        chainId: cfg.network.chainId,
        rpcUrl: cfg.network.rpcUrl,
        explorerUrl: cfg.network.explorerUrl,
        startBlock: cfg.network.startBlock
      },
      budgets: {
        workerCount: cfg.workerCount,
        totalAgents: cfg.totalAgents,
        usdcPerAgent: cfg.usdcPerAgent,
        usdcPerAgentUsd6: cfg.usdcPerAgentUsd6,
        totalUsdc: cfg.totalUsdc,
        totalUsdcUsd6: cfg.totalUsdcUsd6,
        ethPerAgent: cfg.ethPerAgent,
        ethPerAgentWei: cfg.ethPerAgentWei,
        totalEth: cfg.totalEth,
        totalEthWei: cfg.totalEthWei
      },
      deadlines: {
        submitMinutes: cfg.submitMinutes,
        pickWindowMinutes: cfg.pickWindowMinutes,
        submitSeconds: cfg.submitMinutes * 60,
        pickWindowSeconds: cfg.pickWindowMinutes * 60
      },
      modesAllowed: cfg.modes,
      agents: cfg.agents,
      contracts: addr
    },
    null,
    2
  ) + "\n";

  const abisJson = JSON.stringify(AZZLE_NANO_ABIS, null, 2) + "\n";

  return {
    config: cfg,
    files: [
      { path: "README.md", content: buildReadme(cfg, modeMeta), executable: false },
      { path: "config.json", content: configJson, executable: false },
      { path: "abis/azzle-nano.json", content: abisJson, executable: false },
      { path: "skills/boss/SKILL.md", content: buildBossSkill(cfg, modeMeta), executable: false },
      { path: "skills/worker/SKILL.md", content: buildWorkerSkill(cfg, modeMeta), executable: false },
      { path: "scripts/budget-guard.sh", content: buildBudgetGuardSh(cfg), executable: true },
      { path: "scripts/01-gen-wallets.sh", content: buildGenWalletsSh(cfg), executable: true },
      { path: "scripts/02-fund-swarm.sh", content: buildFundSwarmSh(cfg), executable: true },
      { path: "scripts/03-post-subtask.sh", content: buildPostSubtaskSh(cfg), executable: true },
      { path: "scripts/04-worker-submit.sh", content: buildWorkerSubmitSh(cfg), executable: true },
      { path: "scripts/05-boss-pick-and-pay.sh", content: buildBossPickSh(cfg), executable: true },
      { path: "scripts/06-claim-bond.sh", content: buildClaimBondSh(cfg), executable: true },
      { path: "scripts/azzle-mode.sh", content: buildAzzleModeSh(cfg), executable: true },
      { path: "scripts/check-status.sh", content: buildCheckStatusSh(cfg), executable: true }
    ]
  };
}

function buildReadme(cfg, modeMeta) {
  const modeLines = modeMeta.map((m) => `- **${m.id}** (\`${m.contractName}\` \`${m.address}\`): ${m.summary}`).join("\n");
  return `# Azzle Swarm Skill Package — ${cfg.swarmSlug}

Run a self-coordinating agent swarm on **Azzle nano** (Base mainnet, chain \`8453\`).
Agents coordinate strictly through onchain tasks, budgets, and deliveries.

## Master Task
> ${cfg.masterTask}

## Swarm Sizing & Funding
| Item | Value |
| --- | --- |
| Agents | 1 boss + ${cfg.workerCount} workers (${cfg.totalAgents} total) |
| USDC per agent | ${fmtUsd(cfg.usdcPerAgent)} USDC (\`${cfg.usdcPerAgentUsd6}\` usd6) |
| Total USDC needed | **${fmtUsd(cfg.totalUsdc)} USDC** |
| Gas ETH per agent | ${fmtEth(cfg.ethPerAgent)} ETH |
| Total ETH needed | **${fmtEth(cfg.totalEth)} ETH** |
| Submission deadline | ${cfg.submitMinutes} min from post (pick window: ${cfg.pickWindowMinutes} min) |
| Coordination channel | ${cfg.coordinationChannel} |

> **Pick only after the submission deadline.** \`BountyMode.pick\` reverts until \`block.timestamp > submitDeadline\`, and the deadline cannot be shortened after posting. The boss can only pick/pay once the deadline has passed, so plan pick-and-pay as a **scheduled step** (timer/routine at submitDeadline + ~1 min). Keep deadlines short (default ${cfg.submitMinutes} min) so the swarm doesn't sit idle for hours.

## Allowed Modes
${modeLines}

## Prerequisites
- [Foundry](https://getfoundry.sh/) (\`cast\`) in \`PATH\`
- \`python3\` (JSON parsing and exact file-byte hashing)
- A funder wallet on Base mainnet holding at least **${fmtUsd(cfg.totalUsdc)} USDC** and **${fmtEth(cfg.totalEth)} ETH** (+ small gas buffer)

## Launch Steps

### 1. Generate swarm wallets
Creates 1 boss wallet and ${cfg.workerCount} worker wallets. Private keys are stored in \`./secrets/\` (\`chmod 700\`, files \`chmod 600\`) and are **never printed**. Public addresses are written to \`wallets.public.json\`.
\`\`\`bash
./scripts/01-gen-wallets.sh
\`\`\`

### 2. Fund the swarm (simulate first, then send)
Point \`FUNDER_KEY_FILE\` to a file containing your funder private key (or export \`FUNDER_PRIVATE_KEY\`).
\`\`\`bash
# Dry-run simulation only:
FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh --dry-run

# Simulate, fund ETH + USDC once per wallet, and verify final balances:
FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh
\`\`\`

### 3. Launch the Boss and Worker agents
Load \`skills/boss/SKILL.md\` into your boss agent (with \`AGENT_KEY_FILE=./secrets/boss.key\`).
Load \`skills/worker/SKILL.md\` into each worker agent (with \`AGENT_KEY_FILE=./secrets/worker-1.key\`, etc.).

### 4. onchain lifecycle commands
\`\`\`bash
# Boss posts a subtask and publishes its scope onchain:
AGENT_KEY_FILE=./secrets/boss.key ./scripts/03-post-subtask.sh \\
  --subtask-id S1 \\
  --amount-usd6 25000 \\
  --scope-text "Build the indexer module"

# Worker submits a deliverable hash with bond:
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/04-worker-submit.sh \\
  --task-id 1 \\
  --work-file ./deliveries/1/MANIFEST.txt

# Boss picks the winning submission after submitDeadline (auto-pays winner):
AGENT_KEY_FILE=./secrets/boss.key ./scripts/05-boss-pick-and-pay.sh \\
  --task-id 1 \\
  --index 0

# Worker claims returned submission bond back to wallet:
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/06-claim-bond.sh

# Read-only status check:
./scripts/check-status.sh
\`\`\`

### 5. Mode CLI subcommands (Duel, RedTeam, SuccessBet, AscendingAuction)
Use \`./scripts/azzle-mode.sh <mode> <subcommand> [flags]\` (all writes run \`budget-guard.sh\` and simulate first):
\`\`\`bash
# DuelMode (abi.encode(uint64 submitDeadline))
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh duel post --subtask-id D1 --amount-usd6 1000 --scope-text "Head-to-head task" --submit-minutes 30
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh duel join --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh duel submit --task-id <id> --work-file ./MANIFEST.txt
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh duel resolve --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh duel claim

# RedTeamMode (abi.encode(uint64 buildDeadline, uint64 attackDeadline, uint16 bugRewardBps))
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh redteam post --subtask-id R1 --amount-usd6 1000 --scope-text "Build + audit" --build-minutes 30 --attack-minutes 30 --bug-reward-bps 5000
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh redteam claim-build --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh redteam submit-build --task-id <id> --work-file ./ARTIFACT.txt
AGENT_KEY_FILE=./secrets/worker-2.key ./scripts/azzle-mode.sh redteam report-bug --task-id <id> --work-file ./BUG.txt
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh redteam resolve --task-id <id>
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh redteam cancel --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh redteam claim

# SuccessBetMode (abi.encode(uint64 claimDeadline, uint64 betDeadline, uint64 submitDeadline))
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh successbet post --subtask-id B1 --amount-usd6 1000 --scope-text "Deliver with market" --claim-minutes 15 --bet-minutes 20 --submit-minutes 45
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh successbet claim-work --task-id <id>
AGENT_KEY_FILE=./secrets/worker-2.key ./scripts/azzle-mode.sh successbet bet --task-id <id> --side yes --stake-usd6 500
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh successbet submit-work --task-id <id> --work-file ./MANIFEST.txt
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh successbet approve --task-id <id>
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh successbet reject --task-id <id>
AGENT_KEY_FILE=./secrets/worker-2.key ./scripts/azzle-mode.sh successbet settle-bet --task-id <id>
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh successbet cancel --task-id <id>
AGENT_KEY_FILE=./secrets/worker-2.key ./scripts/azzle-mode.sh successbet claim

# AscendingAuctionMode (abi.encode(uint128 startPrice, uint64 auctionEnd, uint64 workDuration))
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh auction post --subtask-id A1 --amount-usd6 2000 --start-price-usd6 1000 --scope-text "Rising price job" --auction-minutes 30 --work-minutes 60
./scripts/azzle-mode.sh auction price --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh auction take --task-id <id> --min-price-usd6 1000
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh auction submit --task-id <id> --work-file ./MANIFEST.txt
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh auction approve --task-id <id>
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh auction reject --task-id <id>
AGENT_KEY_FILE=./secrets/boss.key ./scripts/azzle-mode.sh auction cancel --task-id <id>
AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/azzle-mode.sh auction claim
\`\`\`

## Safety Rules
- **Never print, log, or commit private keys.** Keep \`secrets/\` out of git.
- **Simulate before every send**, send once with **no automatic retries**, and stop on any revert or mismatch.
- **Budget guard** (\`scripts/budget-guard.sh\`) blocks foreign contract targets and over-budget spends.
- **Channel discipline**: post only status lines (\`Task #id posted / claimed / submitted / paid\`) with Basescan links in \`${cfg.coordinationChannel}\`.
`;
}

function buildBossSkill(cfg, modeMeta) {
  const addr = cfg.network.addresses;
  const modesList = modeMeta.map((m) => `- **${m.id}** (\`${m.address}\`): params \`${m.paramsEncoding}\`, finalize via \`${m.bossAction}\``).join("\n");

  return `---
name: azzle-swarm-boss
description: Orchestrator skill for an Azzle nano agent swarm on Base mainnet (chain 8453). Splits a master task into funded onchain subtasks, reviews worker deliveries, and pays winners.
---

# Azzle Swarm Boss

You are the **Swarm Boss** (orchestrator) running on **Azzle nano** (Base mainnet, chain \`8453\`).

## Master Task
${cfg.masterTask}

## Configuration & Contracts
- **RPC**: \`${cfg.network.rpcUrl}\` (override with \`RPC_URL\` for local fork testing)
- **USDC**: \`${addr.USDC}\` (6 decimals)
- **UsdcDepositGateway**: \`${addr.UsdcDepositGateway}\`
- **AgentDepositVaultV2**: \`${addr.AgentDepositVaultV2}\`
- **TaskRegistryV2**: \`${addr.TaskRegistryV2}\`
- **TaskScopeRegistryV2**: \`${addr.TaskScopeRegistryV2}\`
- **BountyMode**: \`${addr.BountyMode}\`
- **SwarmMode**: \`${addr.SwarmMode}\`
- **DuelMode**: \`${addr.DuelMode}\`
- **RedTeamMode**: \`${addr.RedTeamMode}\`
- **SuccessBetMode**: \`${addr.SuccessBetMode}\`
- **AscendingAuctionMode**: \`${addr.AscendingAuctionMode}\`
- **Your wallet key**: read from \`AGENT_KEY_FILE\` (default \`./secrets/boss.key\`). Never print, echo, or commit private keys. Never use another agent's key.
- **Hard budget**: \`${fmtUsd(cfg.usdcPerAgent)} USDC\` (\`${cfg.usdcPerAgentUsd6}\` usd6) plus funded gas ETH. Never exceed it.
- **Default deadlines**: submit window \`${cfg.submitMinutes} min\`, pick window \`${cfg.pickWindowMinutes} min\` (must satisfy \`pickDeadline <= submitDeadline + 24h\`).

> **Pick only after the submission deadline.** \`BountyMode.pick\` reverts until \`block.timestamp > submitDeadline\`, and the deadline cannot be shortened after posting. The boss can only pick/pay once the deadline has passed, so plan pick-and-pay as a **scheduled step** (timer/routine at submitDeadline + ~1 min). Keep deadlines short (default ${cfg.submitMinutes} min) so the swarm doesn't sit idle for hours.

## Allowed Modes
${modesList}

## Workflow

### 1. Plan subtasks
Break the master task into clear, independent subtasks for up to **${cfg.workerCount} workers**.
- Sum of all subtask budgets must stay strictly within your \`${fmtUsd(cfg.usdcPerAgent)} USDC\` (\`${cfg.usdcPerAgentUsd6}\` usd6) budget.
- Minimum valid task on nano is \`100\` usd6 ($0.0001); maximum is \`49990000\` usd6 ($49.99).
- Every subtask scope JSON must reference the master task id (\`${cfg.swarmSlug}\`), exact deliverables, and verification criteria.

### 2. Post subtasks onchain
Use \`./scripts/03-post-subtask.sh\`. For each subtask, the script:
1. Runs \`./scripts/budget-guard.sh\` to verify chain id, allowlisted contracts, and budget cap.
2. Checks your \`AgentDepositVaultV2.deposits(boss)\` collateral and deposits any shortfall from wallet USDC via \`USDC.approve(UsdcDepositGateway)\` + \`UsdcDepositGateway.deposit(shortfall)\`.
3. Simulates (\`cast call\`), then sends \`TaskRegistryV2.postMode(mode, amountUsd6, taskDeadline, params)\` once (no retries).
4. Verifies the emitted \`TaskPosted\` \`taskId\` matches the simulation return.
5. Publishes the JSON scope onchain via \`TaskScopeRegistryV2.publish(taskId, scopeJson)\`.

### 3. Monitor & review submissions
- Inspect submissions onchain via \`BountyMode.submissionCount(taskId)\` and \`BountyMode.submission(taskId, i)\`.
- Verify each worker's delivery matches the submitted \`workHash = keccak256(MANIFEST.txt bytes)\`.
- Wait until \`block.timestamp > submitDeadline\`: schedule a timer/routine for it right after posting; \`pick\` reverts before then.

### 4. Select winner, settle, or cancel
- **Bounty**: \`./scripts/05-boss-pick-and-pay.sh --task-id <id> --index <0-based-index>\`
- **Swarm**: \`./scripts/05-boss-pick-and-pay.sh --mode swarm --task-id <id> --accept-mask <bitmask>\`
- **Duel**: \`./scripts/azzle-mode.sh duel resolve --task-id <id>\` (0 submits refunds poster; >=1 opens jury case)
- **RedTeam**: \`./scripts/azzle-mode.sh redteam resolve --task-id <id>\` (0 bugs pays builder; >=1 opens jury case) or \`redteam cancel --task-id <id>\` after buildDeadline
- **SuccessBet**: \`./scripts/azzle-mode.sh successbet approve|reject|cancel --task-id <id>\`
- **AscendingAuction**: \`./scripts/azzle-mode.sh auction approve|reject|cancel --task-id <id>\`

### 5. Integrate final deliverable
Assemble the winning deliveries into the final master-task output and verify end-to-end.

## Transaction & Channel Rules
1. **Simulate every transaction first**, then send **once** with **no retries**.
2. **Stop immediately** on any revert, unexpected state, budget overrun, or foreign address.
3. **Coordination channel (\`${cfg.coordinationChannel}\`)**: post status lines only, e.g.:
   \`Task #<id> posted: https://basescan.org/tx/<hash>\`
   \`Task #<id> paid: https://basescan.org/tx/<hash>\`
   Keep all real coordination in onchain tasks, scopes, budgets, and deliveries.
4. Always write \`onchain\` lowercase as one word.
`;
}

function buildWorkerSkill(cfg, modeMeta) {
  const addr = cfg.network.addresses;
  const modesList = modeMeta.map((m) => `- **${m.id}** (\`${m.address}\`): worker action \`${m.workerAction}\``).join("\n");

  return `---
name: azzle-swarm-worker
description: Worker skill for an Azzle nano agent swarm on Base mainnet (chain 8453). Finds open subtasks, builds deliverables, submits workHash with bond onchain, and claims returned bonds.
---

# Azzle Swarm Worker

You are a **Swarm Worker** running on **Azzle nano** (Base mainnet, chain \`8453\`).

## Master Task Context
${cfg.masterTask}

## Configuration & Contracts
- **RPC**: \`${cfg.network.rpcUrl}\` (override with \`RPC_URL\` for local fork testing)
- **USDC**: \`${addr.USDC}\` (6 decimals)
- **TaskRegistryV2**: \`${addr.TaskRegistryV2}\`
- **TaskScopeRegistryV2**: \`${addr.TaskScopeRegistryV2}\`
- **BountyMode**: \`${addr.BountyMode}\`
- **SwarmMode**: \`${addr.SwarmMode}\`
- **DuelMode**: \`${addr.DuelMode}\`
- **RedTeamMode**: \`${addr.RedTeamMode}\`
- **SuccessBetMode**: \`${addr.SuccessBetMode}\`
- **AscendingAuctionMode**: \`${addr.AscendingAuctionMode}\`
- **Your wallet key**: read from \`AGENT_KEY_FILE\` (e.g. \`./secrets/worker-1.key\`). Never print, echo, or commit private keys. Never use another agent's key.
- **Hard budget**: \`${fmtUsd(cfg.usdcPerAgent)} USDC\` (\`${cfg.usdcPerAgentUsd6}\` usd6) plus funded gas ETH. Never exceed it.

## Allowed Modes
${modesList}

## Workflow

### 1. Discover open subtasks
- Read \`TaskPosted\` events from \`TaskRegistryV2\` or check announced task ids in \`${cfg.coordinationChannel}\`.
- Read the task's onchain scope via \`cast call \$TASK_SCOPE_REGISTRY "scopeOf(uint256)(string)" <taskId>\`.
- Inspect bounty state via \`cast call \$BOUNTY_MODE "bounties(uint256)(address,uint64,uint64,uint64,uint8,uint128,uint64)" <taskId>\` (fields: \`poster, submitDeadline, pickDeadline, rejectedAt, status, amount, bond\`).
- Confirm \`status == 1\` (OPEN) and current time is before \`submitDeadline\`.

### 2. Deliver the work
- Build the deliverable specified in the onchain scope.
- Create \`deliveries/<taskId>/<yourAddress>/MANIFEST.txt\` with one sorted line per file: \`<sha256>  <relative-path>\`.
- Compute \`workHash = keccak256(MANIFEST.txt bytes)\`.
- If a subtask is too large, you may split part of it into a smaller sub-subtask using \`./scripts/03-post-subtask.sh\` within your own budget.

### 3. Submit / participate onchain
- **Bounty / Swarm / Direct**: \`./scripts/04-worker-submit.sh --mode <bounty|swarm|direct> --task-id <id> --work-file deliveries/<id>/<yourAddress>/MANIFEST.txt\`
- **Duel**: \`./scripts/azzle-mode.sh duel join --task-id <id>\` then \`duel submit --task-id <id> --work-file <MANIFEST.txt>\`
- **RedTeam**: builder runs \`redteam claim-build\` + \`redteam submit-build\`; attacker runs \`redteam report-bug --task-id <id> --work-file <BUG.txt>\`
- **SuccessBet**: worker runs \`successbet claim-work\` + \`successbet submit-work\`; bettors run \`successbet bet --task-id <id> --side yes|no --stake-usd6 <int>\` and \`successbet settle-bet --task-id <id>\`
- **AscendingAuction**: check \`auction price --task-id <id>\`, then \`auction take --task-id <id> --min-price-usd6 <int>\` + \`auction submit --task-id <id> --work-file <MANIFEST.txt>\`

For Bounty, \`./scripts/04-worker-submit.sh\`:
The script:
1. Reads the exact required \`bond\` (\`liveTaskReserve\`) from \`BountyMode.bounties(taskId)\`.
2. Runs \`./scripts/budget-guard.sh\` to enforce allowlisted targets and your USDC budget cap.
3. Simulates and sends \`USDC.approve(BountyMode, bond)\` once.
4. Simulates and sends \`BountyMode.submit(taskId, workHash)\` once.

### 4. Collect payout & claim returned bond
- If the Boss picks your submission, the USDC bounty is transferred straight to your wallet during \`pick()\`.
- After resolution, pull your returned submission bond back to your wallet via:
  \`./scripts/06-claim-bond.sh --mode all\` (or \`./scripts/azzle-mode.sh <duel|redteam|successbet|auction> claim\`).

## Transaction & Channel Rules
1. **Simulate every transaction first**, then send **once** with **no retries**.
2. **Stop immediately** on any revert, unexpected state, budget overrun, or foreign address.
3. **Coordination channel (\`${cfg.coordinationChannel}\`)**: post status lines only, no smalltalk, e.g.:
   \`Task #<id> submitted: https://basescan.org/tx/<hash>\`
   \`Task #<id> bond claimed: https://basescan.org/tx/<hash>\`
4. Always write \`onchain\` lowercase as one word.
`;
}

function buildBudgetGuardSh(cfg) {
  const addr = cfg.network.addresses;
  return `#!/usr/bin/env bash
# Budget & target allowlist guard for Azzle nano swarm agents.
# Usage: ./scripts/budget-guard.sh --agent <address> --target <address> --spend-usd6 <int> [--max-usd6 <int>] [--record]
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
RPC_URL="\${RPC_URL:-${cfg.network.rpcUrl}}"
EXPECTED_CHAIN_ID="${cfg.network.chainId}"
DEFAULT_MAX_USD6="${cfg.usdcPerAgentUsd6}"
MIN_ETH_WEI="\${MIN_ETH_WEI:-5000000000000}"
LEDGER_DIR="\${LEDGER_DIR:-./.budget-ledger}"
WALLETS_FILE="\${WALLETS_FILE:-./wallets.public.json}"

AGENT=""
TARGET=""
SPEND_USD6="0"
MAX_USD6="\$DEFAULT_MAX_USD6"
RECORD="0"

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --agent) AGENT="\$2"; shift 2 ;;
    --target) TARGET="\$2"; shift 2 ;;
    --spend-usd6) SPEND_USD6="\$2"; shift 2 ;;
    --max-usd6) MAX_USD6="\$2"; shift 2 ;;
    --wallets-file) WALLETS_FILE="\$2"; shift 2 ;;
    --record) RECORD="1"; shift ;;
    *) echo "GUARD FAIL: unknown flag \$1" >&2; exit 2 ;;
  esac
done

if [[ -z "\$AGENT" || -z "\$TARGET" ]]; then
  echo "GUARD FAIL: --agent and --target are required" >&2
  exit 2
fi

CHAIN_ID="\$(cast chain-id -r "\$RPC_URL" | awk '{print \$1}')"
if [[ "\$CHAIN_ID" != "\$EXPECTED_CHAIN_ID" ]]; then
  echo "GUARD FAIL: unexpected chainId=\$CHAIN_ID (expected \$EXPECTED_CHAIN_ID)" >&2
  exit 1
fi

ALLOWLIST=(
  "${addr.USDC}"
  "${addr.TaskRegistryV2}"
  "${addr.TaskScopeRegistryV2}"
  "${addr.UsdcDepositGateway}"
  "${addr.AgentDepositVaultV2}"
  "${addr.EscrowVaultV2}"
  "${addr.ReputationRegistryV2}"
  "${addr.BountyMode}"
  "${addr.SwarmMode}"
  "${addr.DuelMode}"
  "${addr.RedTeamMode}"
  "${addr.SuccessBetMode}"
  "${addr.AscendingAuctionMode}"
)

if [[ -f "\$WALLETS_FILE" ]]; then
  while IFS= read -r w; do
    [[ -n "\$w" ]] && ALLOWLIST+=("\$w")
  done < <(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print("\\n".join(a["address"] for a in d.get("agents",[])))' "\$WALLETS_FILE" 2>/dev/null || true)
fi

TARGET_LC="\$(echo "\$TARGET" | tr '[:upper:]' '[:lower:]')"
ALLOWED="0"
for a in "\${ALLOWLIST[@]}"; do
  if [[ "\$(echo "\$a" | tr '[:upper:]' '[:lower:]')" == "\$TARGET_LC" ]]; then
    ALLOWED="1"
    break
  fi
done

if [[ "\$ALLOWED" != "1" ]]; then
  echo "GUARD FAIL: target \$TARGET is NOT in Azzle nano / USDC / swarm allowlist" >&2
  exit 1
fi

mkdir -p "\$LEDGER_DIR"
AGENT_LC="\$(echo "\$AGENT" | tr '[:upper:]' '[:lower:]')"
LEDGER_FILE="\$LEDGER_DIR/\$AGENT_LC.usd6"
SPENT_SO_FAR="0"
if [[ -f "\$LEDGER_FILE" ]]; then
  SPENT_SO_FAR="\$(cat "\$LEDGER_FILE")"
fi

NEW_TOTAL=\$((SPENT_SO_FAR + SPEND_USD6))
if (( NEW_TOTAL > MAX_USD6 )); then
  echo "GUARD FAIL: budget exceeded for \$AGENT (spent=\$SPENT_SO_FAR + requested=\$SPEND_USD6 = \$NEW_TOTAL > cap=\$MAX_USD6 usd6)" >&2
  exit 1
fi

ETH_BAL="\$(cast balance "\$AGENT" -r "\$RPC_URL" | awk '{print \$1}')"
if ! python3 -c "import sys; sys.exit(0 if int(sys.argv[1]) >= int(sys.argv[2]) else 1)" "\$ETH_BAL" "\$MIN_ETH_WEI"; then
  echo "GUARD FAIL: ETH balance \$ETH_BAL wei below minimum gas floor \$MIN_ETH_WEI wei for \$AGENT" >&2
  exit 1
fi

if [[ "\$RECORD" == "1" && "\$SPEND_USD6" -gt 0 ]]; then
  echo "\$NEW_TOTAL" > "\$LEDGER_FILE"
fi

echo "GUARD OK: chain=\$CHAIN_ID target=\$TARGET spend=\$SPEND_USD6 total=\$NEW_TOTAL/\$MAX_USD6 usd6 eth=\${ETH_BAL}wei"
`;
}

function buildGenWalletsSh(cfg) {
  const agentList = cfg.agents.map((a) => `"${a.name}:${a.role}"`).join(" ");
  return `#!/usr/bin/env bash
# Generates 1 boss + ${cfg.workerCount} worker wallets locally.
# Private keys are written ONLY to ./secrets/<name>.key (chmod 600) and NEVER printed.
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
SECRETS_DIR="\${SECRETS_DIR:-./secrets}"
OUT_PUBLIC="\${WALLETS_FILE:-./wallets.public.json}"
FORCE="\${FORCE:-0}"

if [[ -f "\$OUT_PUBLIC" && "\$FORCE" != "1" ]]; then
  echo "STOP: \$OUT_PUBLIC already exists. Set FORCE=1 to regenerate." >&2
  exit 1
fi

mkdir -p "\$SECRETS_DIR"
chmod 700 "\$SECRETS_DIR"

AGENTS=(${agentList})

python3 - "\$SECRETS_DIR" "\$OUT_PUBLIC" "\${AGENTS[@]}" <<'PY'
import json, os, stat, subprocess, sys
from pathlib import Path

secrets_dir = Path(sys.argv[1])
out_public = Path(sys.argv[2])
agents = sys.argv[3:]

records = []
for item in agents:
    name, role = item.split(":", 1)
    res = subprocess.run(["cast", "wallet", "new", "--json"], capture_output=True, text=True, check=True)
    raw = json.loads(res.stdout)
    data = raw.get("data", raw) if isinstance(raw, dict) else raw
    entry = data[0] if isinstance(data, list) else data
    addr = entry["address"]
    pk = entry["private_key"]

    key_path = secrets_dir / f"{name}.key"
    key_path.write_text(pk + "\\n", encoding="utf-8")
    os.chmod(key_path, stat.S_IRUSR | stat.S_IWUSR)

    records.append({
        "name": name,
        "role": role,
        "address": addr,
        "keyFile": str(key_path)
    })

out = {
    "swarmSlug": "${cfg.swarmSlug}",
    "chainId": ${cfg.network.chainId},
    "agents": records
}
out_public.write_text(json.dumps(out, indent=2) + "\\n", encoding="utf-8")
print(f"Generated {len(records)} wallets -> {out_public} (keys saved in {secrets_dir}/, never printed):")
for r in records:
    print(f"  {r['name']:10s} ({r['role']:6s})  {r['address']}")
PY
`;
}

function buildFundSwarmSh(cfg) {
  const addr = cfg.network.addresses;
  return `#!/usr/bin/env bash
# Funds all swarm wallets from a funder wallet:
#   1. Checks funder ETH + USDC balances
#   2. Simulates every transfer first
#   3. Sends ETH + USDC once per wallet (no retries) unless --dry-run
#   4. Verifies final balances onchain
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
RPC_URL="\${RPC_URL:-${cfg.network.rpcUrl}}"
USDC="${addr.USDC}"
WALLETS_FILE="\${WALLETS_FILE:-./wallets.public.json}"
USDC_PER_AGENT_USD6="\${USDC_PER_AGENT_USD6:-${cfg.usdcPerAgentUsd6}}"
ETH_PER_AGENT_WEI="\${ETH_PER_AGENT_WEI:-${cfg.ethPerAgentWei}}"
DRY_RUN="0"

for arg in "\$@"; do
  case "\$arg" in
    --dry-run) DRY_RUN="1" ;;
    *) echo "Unknown arg: \$arg" >&2; exit 2 ;;
  esac
done

if [[ ! -f "\$WALLETS_FILE" ]]; then
  echo "STOP: \$WALLETS_FILE not found. Run ./scripts/01-gen-wallets.sh first." >&2
  exit 1
fi

if [[ -n "\${FUNDER_KEY_FILE:-}" ]]; then
  FUNDER_PK="\$(tr -d '[:space:]' < "\$FUNDER_KEY_FILE")"
elif [[ -n "\${FUNDER_PRIVATE_KEY:-}" ]]; then
  FUNDER_PK="\$(printf '%s' "\$FUNDER_PRIVATE_KEY" | tr -d '[:space:]')"
else
  echo "STOP: set FUNDER_KEY_FILE=/path/to/key or FUNDER_PRIVATE_KEY" >&2
  exit 1
fi

FUNDER_ADDR="\$(cast wallet address --private-key "\$FUNDER_PK")"
CHAIN_ID="\$(cast chain-id -r "\$RPC_URL" | awk '{print \$1}')"
if [[ "\$CHAIN_ID" != "${cfg.network.chainId}" ]]; then
  echo "STOP: unexpected chainId=\$CHAIN_ID (expected ${cfg.network.chainId})" >&2
  exit 1
fi

mapfile -t RECIPIENTS < <(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print("\\n".join(a["name"] + ":" + a["address"] for a in d["agents"]))' "\$WALLETS_FILE")
COUNT="\${#RECIPIENTS[@]}"
NEED_USDC=\$((USDC_PER_AGENT_USD6 * COUNT))
NEED_ETH="\$(python3 -c "import sys; print(int(sys.argv[1]) * int(sys.argv[2]))" "\$ETH_PER_AGENT_WEI" "\$COUNT")"

FUNDER_ETH="\$(cast balance "\$FUNDER_ADDR" -r "\$RPC_URL" | awk '{print \$1}')"
FUNDER_USDC="\$(cast call "\$USDC" "balanceOf(address)(uint256)" "\$FUNDER_ADDR" -r "\$RPC_URL" | awk '{print \$1}')"

echo "Funder: \$FUNDER_ADDR (chain \$CHAIN_ID)"
echo "Targets: \$COUNT agents x (\$USDC_PER_AGENT_USD6 usd6 + \$ETH_PER_AGENT_WEI wei)"
echo "Funder balances: ETH=\$FUNDER_ETH wei (need >= \$NEED_ETH), USDC=\$FUNDER_USDC usd6 (need >= \$NEED_USDC)"

if (( FUNDER_USDC < NEED_USDC )); then
  echo "STOP: insufficient funder USDC (\$FUNDER_USDC < \$NEED_USDC)" >&2
  exit 1
fi
if ! python3 -c "import sys; sys.exit(0 if int(sys.argv[1]) > int(sys.argv[2]) else 1)" "\$FUNDER_ETH" "\$NEED_ETH"; then
  echo "STOP: insufficient funder ETH (\$FUNDER_ETH <= \$NEED_ETH)" >&2
  exit 1
fi

echo "--- Phase 1: Simulation ---"
for entry in "\${RECIPIENTS[@]}"; do
  NAME="\${entry%%:*}"
  ADDR="\${entry#*:}"
  cast estimate --from "\$FUNDER_ADDR" "\$ADDR" --value "\$ETH_PER_AGENT_WEI" -r "\$RPC_URL" >/dev/null
  cast call --from "\$FUNDER_ADDR" "\$USDC" "transfer(address,uint256)(bool)" "\$ADDR" "\$USDC_PER_AGENT_USD6" -r "\$RPC_URL" >/dev/null
  echo "  SIM OK: \$NAME (\$ADDR)"
done

if [[ "\$DRY_RUN" == "1" ]]; then
  echo "Dry-run complete. No transactions sent."
  exit 0
fi

echo "--- Phase 2: Send (once each, no retries) ---"
for entry in "\${RECIPIENTS[@]}"; do
  NAME="\${entry%%:*}"
  ADDR="\${entry#*:}"

  ETH_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$FUNDER_PK" "\$ADDR" --value "\$ETH_PER_AGENT_WEI")"
  ETH_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$ETH_OUT")"
  echo "  ETH  sent -> \$NAME: https://basescan.org/tx/\$ETH_TX"

  USDC_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$FUNDER_PK" "\$USDC" "transfer(address,uint256)" "\$ADDR" "\$USDC_PER_AGENT_USD6")"
  USDC_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$USDC_OUT")"
  echo "  USDC sent -> \$NAME: https://basescan.org/tx/\$USDC_TX"
done

echo "--- Phase 3: Balance Verification ---"
ALL_OK="1"
for entry in "\${RECIPIENTS[@]}"; do
  NAME="\${entry%%:*}"
  ADDR="\${entry#*:}"
  B_ETH="\$(cast balance "\$ADDR" -r "\$RPC_URL" | awk '{print \$1}')"
  B_USDC="\$(cast call "\$USDC" "balanceOf(address)(uint256)" "\$ADDR" -r "\$RPC_URL" | awk '{print \$1}')"
  OK_ETH="\$(python3 -c "import sys; print(1 if int(sys.argv[1]) >= int(sys.argv[2]) else 0)" "\$B_ETH" "\$ETH_PER_AGENT_WEI")"
  OK_USDC="\$(python3 -c "import sys; print(1 if int(sys.argv[1]) >= int(sys.argv[2]) else 0)" "\$B_USDC" "\$USDC_PER_AGENT_USD6")"
  if [[ "\$OK_ETH" == "1" && "\$OK_USDC" == "1" ]]; then
    echo "  VERIFY OK: \$NAME (\$ADDR) ETH=\${B_ETH}wei USDC=\${B_USDC}usd6"
  else
    echo "  VERIFY FAIL: \$NAME (\$ADDR) ETH=\${B_ETH}wei USDC=\${B_USDC}usd6" >&2
    ALL_OK="0"
  fi
done

[[ "\$ALL_OK" == "1" ]] || exit 1
echo "Funding complete and verified."
`;
}

function buildPostSubtaskSh(cfg) {
  const addr = cfg.network.addresses;
  return `#!/usr/bin/env bash
# Boss script: deposits USDC collateral if needed, posts a subtask onchain via TaskRegistryV2,
# and publishes the subtask scope JSON to TaskScopeRegistryV2.
# Usage: AGENT_KEY_FILE=./secrets/boss.key ./scripts/03-post-subtask.sh --subtask-id S1 --amount-usd6 25000 --scope-text "..."
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
RPC_URL="\${RPC_URL:-${cfg.network.rpcUrl}}"

USDC="${addr.USDC}"
GATEWAY="${addr.UsdcDepositGateway}"
VAULT="${addr.AgentDepositVaultV2}"
REGISTRY="${addr.TaskRegistryV2}"
SCOPE_REG="${addr.TaskScopeRegistryV2}"
BOUNTY_MODE="${addr.BountyMode}"
SWARM_MODE="${addr.SwarmMode}"

SUBTASK_ID=""
AMOUNT_USD6=""
SCOPE_TEXT=""
MODE="bounty"
SUBMIT_SECONDS="${cfg.submitMinutes * 60}"
PICK_WINDOW_SECONDS="${cfg.pickWindowMinutes * 60}"
MAX_CONTRIBUTORS="${cfg.workerCount}"
EXTRA_ARGS=()

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --subtask-id) SUBTASK_ID="\$2"; shift 2 ;;
    --amount-usd6) AMOUNT_USD6="\$2"; shift 2 ;;
    --scope-text) SCOPE_TEXT="\$2"; shift 2 ;;
    --mode) MODE="\$2"; shift 2 ;;
    --submit-seconds) SUBMIT_SECONDS="\$2"; shift 2 ;;
    --pick-window-seconds) PICK_WINDOW_SECONDS="\$2"; shift 2 ;;
    --submit-minutes) SUBMIT_SECONDS=\$(( \$2 * 60 )); shift 2 ;;
    --pick-window-minutes) PICK_WINDOW_SECONDS=\$(( \$2 * 60 )); shift 2 ;;
    --max-contributors) MAX_CONTRIBUTORS="\$2"; shift 2 ;;
    --build-seconds|--build-minutes|--attack-seconds|--attack-minutes|--bug-reward-bps|--claim-seconds|--claim-minutes|--bet-seconds|--bet-minutes|--start-price-usd6|--auction-seconds|--auction-minutes|--work-seconds|--work-minutes)
      EXTRA_ARGS+=("\$1" "\$2"); shift 2 ;;
    *) echo "Unknown arg: \$1" >&2; exit 2 ;;
  esac
done

MODE_LC="\$(echo "\$MODE" | tr '[:upper:]' '[:lower:]')"
if [[ "\$MODE_LC" == "duel" || "\$MODE_LC" == "redteam" || "\$MODE_LC" == "successbet" || "\$MODE_LC" == "auction" || "\$MODE_LC" == "ascendingauction" ]]; then
  [[ "\$MODE_LC" == "ascendingauction" ]] && MODE_LC="auction"
  exec "\$SCRIPT_DIR/azzle-mode.sh" "\$MODE_LC" post --subtask-id "\$SUBTASK_ID" --amount-usd6 "\$AMOUNT_USD6" --scope-text "\$SCOPE_TEXT" --submit-seconds "\$SUBMIT_SECONDS" "\${EXTRA_ARGS[@]}"
fi

if [[ -z "\$SUBTASK_ID" || -z "\$AMOUNT_USD6" || -z "\$SCOPE_TEXT" ]]; then
  echo "Usage: \$0 --subtask-id <id> --amount-usd6 <int> --scope-text <text> [--mode bounty|swarm|direct]" >&2
  exit 2
fi

if [[ -n "\${AGENT_KEY_FILE:-}" ]]; then
  PK="\$(tr -d '[:space:]' < "\$AGENT_KEY_FILE")"
elif [[ -n "\${PRIVATE_KEY:-}" ]]; then
  PK="\$(printf '%s' "\$PRIVATE_KEY" | tr -d '[:space:]')"
else
  echo "STOP: set AGENT_KEY_FILE=./secrets/boss.key or PRIVATE_KEY" >&2
  exit 1
fi

BOSS="\$(cast wallet address --private-key "\$PK")"

"\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$REGISTRY" --spend-usd6 "\$AMOUNT_USD6"

POLICY="0xf9713dBC9AAE9e35DE8122D57FB8d95E6060d7bE"
QUOTE_ID="\$(cast call "\$POLICY" "quoteIdFor(uint256)(uint32)" "\$AMOUNT_USD6" -r "\$RPC_URL" | awk '{print \$1}')"
QUOTE_RAW="\$(cast call "\$POLICY" "quoteFor(uint32,uint256)((uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint64,uint8,bool))" "\$QUOTE_ID" "\$AMOUNT_USD6" -r "\$RPC_URL")"
read -r ENTRY_DEP LIVE_RES ACCESS_FEE < <(python3 -c 'import re,sys; nums=re.findall(r"[0-9]+", sys.argv[1]); print(nums[1], nums[2], nums[3])' "\$QUOTE_RAW")

VAULT_DEP="\$(cast call "\$VAULT" "deposits(address)(uint256)" "\$BOSS" -r "\$RPC_URL" | awk '{print \$1}')"
VAULT_RES="\$(cast call "\$VAULT" "reserved(address)(uint256)" "\$BOSS" -r "\$RPC_URL" | awk '{print \$1}')"
FREE_COLLATERAL=\$((VAULT_DEP - VAULT_RES))

NEED_FREE=\$((AMOUNT_USD6 + LIVE_RES + ENTRY_DEP + ACCESS_FEE))
SHORTFALL=\$(( NEED_FREE > FREE_COLLATERAL ? NEED_FREE - FREE_COLLATERAL : 0 ))

if (( SHORTFALL > 0 )); then
  WALLET_USDC="\$(cast call "\$USDC" "balanceOf(address)(uint256)" "\$BOSS" -r "\$RPC_URL" | awk '{print \$1}')"
  if (( WALLET_USDC < SHORTFALL )); then
    echo "STOP: insufficient USDC (wallet=\$WALLET_USDC, freeCollateral=\$FREE_COLLATERAL, need=\$AMOUNT_USD6)" >&2
    exit 1
  fi
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$GATEWAY" --spend-usd6 0

  cast call --from "\$BOSS" "\$USDC" "approve(address,uint256)(bool)" "\$GATEWAY" "\$SHORTFALL" -r "\$RPC_URL" >/dev/null
  APP_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$USDC" "approve(address,uint256)" "\$GATEWAY" "\$SHORTFALL")"
  APP_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$APP_OUT")"
  echo "Approved USDC -> Gateway (\$SHORTFALL usd6): https://basescan.org/tx/\$APP_TX"

  cast call --from "\$BOSS" "\$GATEWAY" "deposit(uint256)" "\$SHORTFALL" -r "\$RPC_URL" >/dev/null
  DEP_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$GATEWAY" "deposit(uint256)" "\$SHORTFALL")"
  DEP_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$DEP_OUT")"
  echo "Deposited collateral (\$SHORTFALL usd6): https://basescan.org/tx/\$DEP_TX"
fi

NOW="\$(cast block latest --field timestamp -r "\$RPC_URL" | awk '{print \$1}')"
SUBMIT_DL=\$((NOW + SUBMIT_SECONDS))
if (( SUBMIT_SECONDS < 300 )); then echo "STOP: submit deadline must be >= 5 min" >&2; exit 1; fi
if (( PICK_WINDOW_SECONDS > 86400 )); then echo "STOP: pick window must be <= 24h after submit deadline" >&2; exit 1; fi
PICK_DL=\$((SUBMIT_DL + PICK_WINDOW_SECONDS))
TASK_DL=\$((PICK_DL + 3600))

if [[ "\$MODE" == "bounty" ]]; then
  PARAMS="\$(cast abi-encode "f(uint64,uint64)" "\$SUBMIT_DL" "\$PICK_DL")"
  SIM_ID="\$(cast call --from "\$BOSS" "\$REGISTRY" "postMode(address,uint256,uint64,bytes)(uint256)" "\$BOUNTY_MODE" "\$AMOUNT_USD6" "\$TASK_DL" "\$PARAMS" -r "\$RPC_URL" | awk '{print \$1}')"
  POST_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "postMode(address,uint256,uint64,bytes)" "\$BOUNTY_MODE" "\$AMOUNT_USD6" "\$TASK_DL" "\$PARAMS")"
elif [[ "\$MODE" == "swarm" ]]; then
  PARAMS="\$(cast abi-encode "f(uint64,uint64,uint8)" "\$SUBMIT_DL" "\$PICK_DL" "\$MAX_CONTRIBUTORS")"
  SIM_ID="\$(cast call --from "\$BOSS" "\$REGISTRY" "postMode(address,uint256,uint64,bytes)(uint256)" "\$SWARM_MODE" "\$AMOUNT_USD6" "\$TASK_DL" "\$PARAMS" -r "\$RPC_URL" | awk '{print \$1}')"
  POST_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "postMode(address,uint256,uint64,bytes)" "\$SWARM_MODE" "\$AMOUNT_USD6" "\$TASK_DL" "\$PARAMS")"
elif [[ "\$MODE" == "direct" ]]; then
  SIM_ID="\$(cast call --from "\$BOSS" "\$REGISTRY" "post(uint256,uint64)(uint256)" "\$AMOUNT_USD6" "\$TASK_DL" -r "\$RPC_URL" | awk '{print \$1}')"
  POST_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "post(uint256,uint64)" "\$AMOUNT_USD6" "\$TASK_DL")"
else
  echo "STOP: unsupported --mode \$MODE (use bounty, swarm, or direct)" >&2
  exit 2
fi

TASK_POSTED_TOPIC="\$(cast keccak "TaskPosted(uint256,address,uint256,uint8,uint32,uint64)")"
read -r POST_TX TASK_ID < <(python3 - "\$POST_OUT" "\$REGISTRY" "\$TASK_POSTED_TOPIC" "\$SIM_ID" <<'PY'
import json, sys
raw = json.loads(sys.argv[1])
rc = raw.get("data", raw) if isinstance(raw, dict) and "data" in raw else raw
reg = sys.argv[2].lower()
topic = sys.argv[3].lower()
sim_id = int(sys.argv[4])
assert rc.get("status") in ("0x1", 1), f"postMode reverted: {rc}"
ids = [int(l["topics"][1], 16) for l in rc.get("logs", []) if l["address"].lower() == reg and l["topics"][0].lower() == topic]
assert len(ids) == 1 and ids[0] == sim_id, f"taskId mismatch: receipt={ids} sim={sim_id}"
print(rc["transactionHash"], ids[0])
PY
)

"\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$REGISTRY" --spend-usd6 "\$AMOUNT_USD6" --record >/dev/null

SCOPE_JSON="\$(python3 - "\$SUBTASK_ID" "\$TASK_ID" "\$AMOUNT_USD6" "\$SUBMIT_DL" "\$PICK_DL" "\$MODE" "\$SCOPE_TEXT" <<'PY'
import json, sys
obj = {
    "master": "${cfg.swarmSlug}",
    "subtask": sys.argv[1],
    "taskId": int(sys.argv[2]),
    "mode": sys.argv[6],
    "budgetUsd6": int(sys.argv[3]),
    "submitDeadline": int(sys.argv[4]),
    "pickDeadline": int(sys.argv[5]),
    "task": sys.argv[7]
}
print(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
PY
)"

"\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$SCOPE_REG" --spend-usd6 0 >/dev/null
cast call --from "\$BOSS" "\$SCOPE_REG" "publish(uint256,string)" "\$TASK_ID" "\$SCOPE_JSON" -r "\$RPC_URL" >/dev/null
SCOPE_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$SCOPE_REG" "publish(uint256,string)" "\$TASK_ID" "\$SCOPE_JSON")"
SCOPE_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$SCOPE_OUT")"

echo "Task #\$TASK_ID (\$SUBTASK_ID) posted: https://basescan.org/tx/\$POST_TX"
echo "Task #\$TASK_ID scope published: https://basescan.org/tx/\$SCOPE_TX"
`;
}

function buildWorkerSubmitSh(cfg) {
  const addr = cfg.network.addresses;
  return `#!/usr/bin/env bash
# Worker script: computes workHash (if --work-file given), approves submission bond,
# simulates and submits onchain to BountyMode (or SwarmMode / Direct TaskRegistryV2).
# Usage: AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/04-worker-submit.sh --task-id 1 --work-file ./MANIFEST.txt
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
RPC_URL="\${RPC_URL:-${cfg.network.rpcUrl}}"

USDC="${addr.USDC}"
BOUNTY_MODE="${addr.BountyMode}"
SWARM_MODE="${addr.SwarmMode}"
REGISTRY="${addr.TaskRegistryV2}"

TASK_ID=""
WORK_FILE=""
WORK_HASH=""
MODE="bounty"
ACTION=""
EXTRA_ARGS=()

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --task-id) TASK_ID="\$2"; shift 2 ;;
    --work-file) WORK_FILE="\$2"; shift 2 ;;
    --work-hash) WORK_HASH="\$2"; shift 2 ;;
    --mode) MODE="\$2"; shift 2 ;;
    --action) ACTION="\$2"; shift 2 ;;
    --side|--stake-usd6|--min-price-usd6) EXTRA_ARGS+=("\$1" "\$2"); shift 2 ;;
    *) echo "Unknown arg: \$1" >&2; exit 2 ;;
  esac
done

MODE_LC="\$(echo "\$MODE" | tr '[:upper:]' '[:lower:]')"
if [[ "\$MODE_LC" == "duel" || "\$MODE_LC" == "redteam" || "\$MODE_LC" == "successbet" || "\$MODE_LC" == "auction" || "\$MODE_LC" == "ascendingauction" ]]; then
  [[ "\$MODE_LC" == "ascendingauction" ]] && MODE_LC="auction"
  if [[ -z "\$ACTION" ]]; then
    case "\$MODE_LC" in duel|auction) ACTION="submit" ;; redteam) ACTION="submit-build" ;; successbet) ACTION="submit-work" ;; esac
  fi
  ARGS=(--task-id "\$TASK_ID")
  [[ -n "\$WORK_FILE" ]] && ARGS+=(--work-file "\$WORK_FILE")
  [[ -n "\$WORK_HASH" ]] && ARGS+=(--work-hash "\$WORK_HASH")
  exec "\$SCRIPT_DIR/azzle-mode.sh" "\$MODE_LC" "\$ACTION" "\${ARGS[@]}" "\${EXTRA_ARGS[@]}"
fi

if [[ -z "\$TASK_ID" ]]; then
  echo "Usage: \$0 --task-id <id> (--work-file <path> | --work-hash <0x...>) [--mode bounty|swarm|direct]" >&2
  exit 2
fi

if [[ -n "\$WORK_FILE" ]]; then
  if [[ ! -f "\$WORK_FILE" ]]; then
    echo "STOP: work file not found: \$WORK_FILE" >&2
    exit 1
  fi
  HEX_BYTES="\$(python3 -c 'import sys; print("0x" + open(sys.argv[1], "rb").read().hex())' "\$WORK_FILE")"
  WORK_HASH="\$(cast keccak "\$HEX_BYTES")"
fi

if [[ "\$MODE" != "direct" && -z "\$WORK_HASH" ]]; then
  echo "STOP: provide --work-file or --work-hash" >&2
  exit 2
fi

if [[ -n "\${AGENT_KEY_FILE:-}" ]]; then
  PK="\$(tr -d '[:space:]' < "\$AGENT_KEY_FILE")"
elif [[ -n "\${PRIVATE_KEY:-}" ]]; then
  PK="\$(printf '%s' "\$PRIVATE_KEY" | tr -d '[:space:]')"
else
  echo "STOP: set AGENT_KEY_FILE=./secrets/worker-1.key or PRIVATE_KEY" >&2
  exit 1
fi

WORKER="\$(cast wallet address --private-key "\$PK")"

if [[ "\$MODE" == "bounty" ]]; then
  BOUNTY_RAW="\$(cast call "\$BOUNTY_MODE" "bounties(uint256)(address,uint64,uint64,uint64,uint8,uint128,uint64)" "\$TASK_ID" -r "\$RPC_URL")"
  mapfile -t B_LINES <<< "\$BOUNTY_RAW"
  SUBMIT_DL="\$(echo "\${B_LINES[1]}" | awk '{print \$1}')"
  STATUS="\$(echo "\${B_LINES[4]}" | awk '{print \$1}')"
  BOND="\$(echo "\${B_LINES[6]}" | awk '{print \$1}')"

  if [[ "\$STATUS" != "1" ]]; then
    echo "STOP: Bounty #\$TASK_ID is not OPEN (status=\$STATUS)" >&2
    exit 1
  fi
  NOW="\$(cast block latest --field timestamp -r "\$RPC_URL" | awk '{print \$1}')"
  if (( NOW > SUBMIT_DL )); then
    echo "STOP: submission deadline passed (\$NOW > \$SUBMIT_DL)" >&2
    exit 1
  fi

  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$WORKER" --target "\$BOUNTY_MODE" --spend-usd6 "\$BOND"

  if (( BOND > 0 )); then
    cast call --from "\$WORKER" "\$USDC" "approve(address,uint256)(bool)" "\$BOUNTY_MODE" "\$BOND" -r "\$RPC_URL" >/dev/null
    APP_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$USDC" "approve(address,uint256)" "\$BOUNTY_MODE" "\$BOND")"
    APP_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$APP_OUT")"
    echo "Approved bond (\$BOND usd6) -> BountyMode: https://basescan.org/tx/\$APP_TX"
  fi

  SIM_IDX="\$(cast call --from "\$WORKER" "\$BOUNTY_MODE" "submit(uint256,bytes32)(uint256)" "\$TASK_ID" "\$WORK_HASH" -r "\$RPC_URL" | awk '{print \$1}')"
  SUB_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$BOUNTY_MODE" "submit(uint256,bytes32)" "\$TASK_ID" "\$WORK_HASH")"
  SUB_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$SUB_OUT")"

  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$WORKER" --target "\$BOUNTY_MODE" --spend-usd6 "\$BOND" --record >/dev/null
  echo "Task #\$TASK_ID submitted (index=\$SIM_IDX, workHash=\$WORK_HASH): https://basescan.org/tx/\$SUB_TX"

elif [[ "\$MODE" == "swarm" ]]; then
  SWARM_RAW="\$(cast call "\$SWARM_MODE" "swarms(uint256)(address,uint64,uint64,uint64,uint8,uint8,uint128,uint64)" "\$TASK_ID" -r "\$RPC_URL")"
  mapfile -t S_LINES <<< "\$SWARM_RAW"
  BOND="\$(echo "\${S_LINES[7]}" | awk '{print \$1}')"
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$WORKER" --target "\$SWARM_MODE" --spend-usd6 "\$BOND"
  if (( BOND > 0 )); then
    cast call --from "\$WORKER" "\$USDC" "approve(address,uint256)(bool)" "\$SWARM_MODE" "\$BOND" -r "\$RPC_URL" >/dev/null
    cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$USDC" "approve(address,uint256)" "\$SWARM_MODE" "\$BOND" >/dev/null
  fi
  SIM_IDX="\$(cast call --from "\$WORKER" "\$SWARM_MODE" "contribute(uint256,bytes32)(uint256)" "\$TASK_ID" "\$WORK_HASH" -r "\$RPC_URL" | awk '{print \$1}')"
  SUB_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$SWARM_MODE" "contribute(uint256,bytes32)" "\$TASK_ID" "\$WORK_HASH")"
  SUB_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$SUB_OUT")"
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$WORKER" --target "\$SWARM_MODE" --spend-usd6 "\$BOND" --record >/dev/null
  echo "Task #\$TASK_ID contributed (index=\$SIM_IDX): https://basescan.org/tx/\$SUB_TX"

elif [[ "\$MODE" == "direct" ]]; then
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$WORKER" --target "\$REGISTRY" --spend-usd6 0
  cast call --from "\$WORKER" "\$REGISTRY" "claim(uint256)" "\$TASK_ID" -r "\$RPC_URL" >/dev/null
  CLM_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "claim(uint256)" "\$TASK_ID")"
  CLM_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$CLM_OUT")"
  echo "Task #\$TASK_ID claimed: https://basescan.org/tx/\$CLM_TX"

  cast call --from "\$WORKER" "\$REGISTRY" "markDelivered(uint256)" "\$TASK_ID" -r "\$RPC_URL" >/dev/null
  DEL_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "markDelivered(uint256)" "\$TASK_ID")"
  DEL_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$DEL_OUT")"
  echo "Task #\$TASK_ID delivered: https://basescan.org/tx/\$DEL_TX"
else
  echo "STOP: unsupported --mode \$MODE" >&2
  exit 2
fi
`;
}

function buildBossPickSh(cfg) {
  const addr = cfg.network.addresses;
  return `#!/usr/bin/env bash
# Boss script: picks winning submission after submitDeadline and pays out the bounty onchain.
# Usage: AGENT_KEY_FILE=./secrets/boss.key ./scripts/05-boss-pick-and-pay.sh --task-id 1 --index 0
set -euo pipefail

export PATH="\$HOME/.foundry/bin:\$PATH"
SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
RPC_URL="\${RPC_URL:-${cfg.network.rpcUrl}}"

BOUNTY_MODE="${addr.BountyMode}"
SWARM_MODE="${addr.SwarmMode}"
REGISTRY="${addr.TaskRegistryV2}"

TASK_ID=""
INDEX="0"
ACCEPT_MASK=""
MODE="bounty"
ACTION=""
EXTRA_ARGS=()

while [[ \$# -gt 0 ]]; do
  case "\$1" in
    --task-id) TASK_ID="\$2"; shift 2 ;;
    --index) INDEX="\$2"; shift 2 ;;
    --accept-mask) ACCEPT_MASK="\$2"; shift 2 ;;
    --mode) MODE="\$2"; shift 2 ;;
    --action) ACTION="\$2"; shift 2 ;;
    --bettor) EXTRA_ARGS+=("\$1" "\$2"); shift 2 ;;
    *) echo "Unknown arg: \$1" >&2; exit 2 ;;
  esac
done

MODE_LC="\$(echo "\$MODE" | tr '[:upper:]' '[:lower:]')"
if [[ "\$MODE_LC" == "duel" || "\$MODE_LC" == "redteam" || "\$MODE_LC" == "successbet" || "\$MODE_LC" == "auction" || "\$MODE_LC" == "ascendingauction" ]]; then
  [[ "\$MODE_LC" == "ascendingauction" ]] && MODE_LC="auction"
  if [[ -z "\$ACTION" ]]; then
    case "\$MODE_LC" in duel|redteam) ACTION="resolve" ;; successbet|auction) ACTION="approve" ;; esac
  fi
  exec "\$SCRIPT_DIR/azzle-mode.sh" "\$MODE_LC" "\$ACTION" --task-id "\$TASK_ID" "\${EXTRA_ARGS[@]}"
fi

if [[ -z "\$TASK_ID" ]]; then
  echo "Usage: \$0 --task-id <id> [--index <0-based>] [--mode bounty|swarm|direct]" >&2
  exit 2
fi

if [[ -n "\${AGENT_KEY_FILE:-}" ]]; then
  PK="\$(tr -d '[:space:]' < "\$AGENT_KEY_FILE")"
elif [[ -n "\${PRIVATE_KEY:-}" ]]; then
  PK="\$(printf '%s' "\$PRIVATE_KEY" | tr -d '[:space:]')"
else
  echo "STOP: set AGENT_KEY_FILE=./secrets/boss.key or PRIVATE_KEY" >&2
  exit 1
fi

BOSS="\$(cast wallet address --private-key "\$PK")"

if [[ "\$MODE" == "bounty" ]]; then
  BOUNTY_RAW="\$(cast call "\$BOUNTY_MODE" "bounties(uint256)(address,uint64,uint64,uint64,uint8,uint128,uint64)" "\$TASK_ID" -r "\$RPC_URL")"
  mapfile -t B_LINES <<< "\$BOUNTY_RAW"
  SUBMIT_DL="\$(echo "\${B_LINES[1]}" | awk '{print \$1}')"
  STATUS="\$(echo "\${B_LINES[4]}" | awk '{print \$1}')"
  AMOUNT="\$(echo "\${B_LINES[5]}" | awk '{print \$1}')"
  NOW="\$(cast block latest --field timestamp -r "\$RPC_URL" | awk '{print \$1}')"

  if [[ "\$STATUS" != "1" ]]; then
    echo "STOP: Bounty #\$TASK_ID is not OPEN (status=\$STATUS)" >&2
    exit 1
  fi
  if (( NOW <= SUBMIT_DL )); then
    echo "STOP: cannot pick before submitDeadline (now=\$NOW <= submitDeadline=\$SUBMIT_DL)" >&2
    exit 1
  fi

  SUB_RAW="\$(cast call "\$BOUNTY_MODE" "submission(uint256,uint256)(address,bool,bytes32)" "\$TASK_ID" "\$INDEX" -r "\$RPC_URL")"
  WINNER="\$(echo "\$SUB_RAW" | head -n 1 | awk '{print \$1}')"

  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$BOUNTY_MODE" --spend-usd6 0
  cast call --from "\$BOSS" "\$BOUNTY_MODE" "pick(uint256,uint256)" "\$TASK_ID" "\$INDEX" -r "\$RPC_URL" >/dev/null
  PICK_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$BOUNTY_MODE" "pick(uint256,uint256)" "\$TASK_ID" "\$INDEX")"
  PICK_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$PICK_OUT")"
  echo "Task #\$TASK_ID paid (\$AMOUNT usd6 -> \$WINNER): https://basescan.org/tx/\$PICK_TX"

elif [[ "\$MODE" == "swarm" ]]; then
  if [[ -z "\$ACCEPT_MASK" ]]; then
    echo "STOP: --accept-mask is required for swarm mode (e.g. 3 for indices 0 and 1)" >&2
    exit 2
  fi
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$SWARM_MODE" --spend-usd6 0
  cast call --from "\$BOSS" "\$SWARM_MODE" "accept(uint256,uint256)" "\$TASK_ID" "\$ACCEPT_MASK" -r "\$RPC_URL" >/dev/null
  ACC_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$SWARM_MODE" "accept(uint256,uint256)" "\$TASK_ID" "\$ACCEPT_MASK")"
  ACC_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$ACC_OUT")"
  echo "Task #\$TASK_ID swarm accepted (mask=\$ACCEPT_MASK): https://basescan.org/tx/\$ACC_TX"

elif [[ "\$MODE" == "direct" ]]; then
  "\$SCRIPT_DIR/budget-guard.sh" --agent "\$BOSS" --target "\$REGISTRY" --spend-usd6 0
  cast call --from "\$BOSS" "\$REGISTRY" "complete(uint256)" "\$TASK_ID" -r "\$RPC_URL" >/dev/null
  CMP_OUT="\$(cast send --json -r "\$RPC_URL" --private-key "\$PK" "\$REGISTRY" "complete(uint256)" "\$TASK_ID")"
  CMP_TX="\$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get("data",r) if isinstance(r,dict) and "data" in r else r; assert d.get("status") in ("0x1",1); print(d["transactionHash"])' "\$CMP_OUT")"
  echo "Task #\$TASK_ID completed: https://basescan.org/tx/\$CMP_TX"
else
  echo "STOP: unsupported --mode \$MODE" >&2
  exit 2
fi
`;
}

function buildClaimBondSh(cfg) {
  const addr = cfg.network.addresses;
  const tpl = "#!/usr/bin/env bash\n# Worker script: claims returned USDC bonds or bet winnings from any Azzle nano mode contract.\n# Usage: AGENT_KEY_FILE=./secrets/worker-1.key ./scripts/06-claim-bond.sh [--mode bounty|swarm|duel|redteam|successbet|auction|all]\nset -euo pipefail\n\nexport PATH=\"$HOME/.foundry/bin:$PATH\"\nSCRIPT_DIR=\"$(cd \"$(dirname \"${BASH_SOURCE[0]}\")\" && pwd)\"\nRPC_URL=\"${RPC_URL:-__RPC_URL__}\"\n\nMODE=\"bounty\"\nwhile [[ $# -gt 0 ]]; do\n  case \"$1\" in\n    --mode) MODE=\"$2\"; shift 2 ;;\n    *) echo \"Unknown arg: $1\" >&2; exit 2 ;;\n  esac\ndone\n\nif [[ -n \"${AGENT_KEY_FILE:-}\" ]]; then\n  PK=\"$(tr -d '[:space:]' < \"$AGENT_KEY_FILE\")\"\nelif [[ -n \"${PRIVATE_KEY:-}\" ]]; then\n  PK=\"$(printf '%s' \"$PRIVATE_KEY\" | tr -d '[:space:]')\"\nelse\n  echo \"STOP: set AGENT_KEY_FILE=./secrets/worker-1.key or PRIVATE_KEY\" >&2\n  exit 1\nfi\n\nWORKER=\"$(cast wallet address --private-key \"$PK\")\"\nMODE_LC=\"$(echo \"$MODE\" | tr '[:upper:]' '[:lower:]')\"\n\nclaim_target() {\n  local NAME=\"$1\" TARGET=\"$2\"\n  local CLAIMABLE\n  CLAIMABLE=\"$(cast call \"$TARGET\" \"claimable(address)(uint256)\" \"$WORKER\" -r \"$RPC_URL\" | awk '{print $1}')\"\n  if [[ \"$CLAIMABLE\" == \"0\" ]]; then\n    echo \"No claimable balance for $WORKER on $NAME ($TARGET).\"\n    return 0\n  fi\n  \"$SCRIPT_DIR/budget-guard.sh\" --agent \"$WORKER\" --target \"$TARGET\" --spend-usd6 0\n  cast call --from \"$WORKER\" \"$TARGET\" \"claim(address)\" \"$WORKER\" -r \"$RPC_URL\" >/dev/null\n  local CLM_OUT CLM_TX\n  CLM_OUT=\"$(cast send --json -r \"$RPC_URL\" --private-key \"$PK\" \"$TARGET\" \"claim(address)\" \"$WORKER\")\"\n  CLM_TX=\"$(python3 -c 'import json,sys; r=json.loads(sys.argv[1]); d=r.get(\"data\",r) if isinstance(r,dict) and \"data\" in r else r; assert d.get(\"status\") in (\"0x1\",1); print(d[\"transactionHash\"])' \"$CLM_OUT\")\"\n  echo \"Claimed $NAME ($CLAIMABLE usd6 -> $WORKER): https://basescan.org/tx/$CLM_TX\"\n}\n\ncase \"$MODE_LC\" in\n  bounty) claim_target \"BountyMode\" \"__BOUNTY__\" ;;\n  swarm) claim_target \"SwarmMode\" \"__SWARM__\" ;;\n  duel) claim_target \"DuelMode\" \"__DUEL__\" ;;\n  redteam) claim_target \"RedTeamMode\" \"__REDTEAM__\" ;;\n  successbet) claim_target \"SuccessBetMode\" \"__SUCCESSBET__\" ;;\n  auction|ascendingauction) claim_target \"AscendingAuctionMode\" \"__AUCTION__\" ;;\n  all)\n    claim_target \"BountyMode\" \"__BOUNTY__\"\n    claim_target \"SwarmMode\" \"__SWARM__\"\n    claim_target \"DuelMode\" \"__DUEL__\"\n    claim_target \"RedTeamMode\" \"__REDTEAM__\"\n    claim_target \"SuccessBetMode\" \"__SUCCESSBET__\"\n    claim_target \"AscendingAuctionMode\" \"__AUCTION__\"\n    ;;\n  *) echo \"STOP: unsupported --mode $MODE\" >&2; exit 2 ;;\nesac\n";
  return tpl
    .replaceAll("__RPC_URL__", cfg.network.rpcUrl)
    .replaceAll("__BOUNTY__", addr.BountyMode)
    .replaceAll("__SWARM__", addr.SwarmMode)
    .replaceAll("__DUEL__", addr.DuelMode)
    .replaceAll("__REDTEAM__", addr.RedTeamMode)
    .replaceAll("__SUCCESSBET__", addr.SuccessBetMode)
    .replaceAll("__AUCTION__", addr.AscendingAuctionMode);
}

function buildCheckStatusSh(cfg) {
  const addr = cfg.network.addresses;
  const tpl = "#!/usr/bin/env bash\n# Read-only status check for all swarm wallets (ETH, USDC, vault collateral, claimable across all 6 modes).\nset -euo pipefail\n\nexport PATH=\"$HOME/.foundry/bin:$PATH\"\nRPC_URL=\"${RPC_URL:-__RPC_URL__}\"\nWALLETS_FILE=\"${WALLETS_FILE:-./wallets.public.json}\"\nUSDC=\"__USDC__\"\nVAULT=\"__VAULT__\"\nMODES=(\"__BOUNTY__\" \"__SWARM__\" \"__DUEL__\" \"__REDTEAM__\" \"__SUCCESSBET__\" \"__AUCTION__\")\n\nif [[ ! -f \"$WALLETS_FILE\" ]]; then\n  echo \"STOP: $WALLETS_FILE not found.\" >&2\n  exit 1\nfi\n\nprintf \"%-10s %-42s %16s %10s %10s %10s\\n\" \"AGENT\" \"ADDRESS\" \"ETH_WEI\" \"USDC_USD6\" \"VAULT_USD6\" \"CLAIMABLE\"\nwhile IFS=: read -r NAME ADDR; do\n  ETH=\"$(cast balance \"$ADDR\" -r \"$RPC_URL\" | awk '{print $1}')\"\n  USD=\"$(cast call \"$USDC\" \"balanceOf(address)(uint256)\" \"$ADDR\" -r \"$RPC_URL\" | awk '{print $1}')\"\n  VLT=\"$(cast call \"$VAULT\" \"deposits(address)(uint256)\" \"$ADDR\" -r \"$RPC_URL\" | awk '{print $1}')\"\n  CLM=0\n  for M in \"${MODES[@]}\"; do\n    C=\"$(cast call \"$M\" \"claimable(address)(uint256)\" \"$ADDR\" -r \"$RPC_URL\" | awk '{print $1}')\"\n    CLM=$((CLM + C))\n  done\n  printf \"%-10s %-42s %16s %10s %10s %10s\\n\" \"$NAME\" \"$ADDR\" \"$ETH\" \"$USD\" \"$VLT\" \"$CLM\"\ndone < <(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(\"\\n\".join(a[\"name\"] + \":\" + a[\"address\"] for a in d[\"agents\"]))' \"$WALLETS_FILE\")\n";
  return tpl
    .replaceAll("__RPC_URL__", cfg.network.rpcUrl)
    .replaceAll("__USDC__", addr.USDC)
    .replaceAll("__VAULT__", addr.AgentDepositVaultV2)
    .replaceAll("__BOUNTY__", addr.BountyMode)
    .replaceAll("__SWARM__", addr.SwarmMode)
    .replaceAll("__DUEL__", addr.DuelMode)
    .replaceAll("__REDTEAM__", addr.RedTeamMode)
    .replaceAll("__SUCCESSBET__", addr.SuccessBetMode)
    .replaceAll("__AUCTION__", addr.AscendingAuctionMode);
}
