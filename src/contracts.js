// Verified Azzle nano Base mainnet (chain 8453) contract addresses and ABIs.
// Source: /workspace/azzle-nano-tempo/mainnet-addresses.json (deployed block 73763023).

export const AZZLE_NANO_BASE = {
  network: "base-mainnet",
  chainId: 8453,
  rpcUrl: "https://mainnet.base.org",
  explorerUrl: "https://basescan.org",
  startBlock: 73763023,
  launchParams: {
    minTaskUsd6: 100,        // $0.0001 USDC
    maxTaskUsd6: 49990000,   // $49.99 USDC
    openCapUsd6: 500000000   // $500.00 USDC
  },
  addresses: {
    USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    TaskRegistryV2: "0x90eCe42394e5280d3DB34618984966E60a03cc5a",
    TaskScopeRegistryV2: "0x97FaF81D5c29D45cF18e56CE9BaabB6E1F840949",
    UsdcDepositGateway: "0x53Dad5d137717811366120a99C9Ff0bdbD3dB01F",
    AgentDepositVaultV2: "0xA1926a3cefbD15bDE8b6552a4447FB9F57b8DC6d",
    EscrowVaultV2: "0xCB1B86160C677869d4a9568AB530AB5Ff9652B82",
    ReputationRegistryV2: "0x5699A1788262AD5eF3c75bB7a74795b69790cCee",
    NanoTierPolicy: "0xf9713dBC9AAE9e35DE8122D57FB8d95E6060d7bE",
    BountyMode: "0x9126607F88Bb3F08Ed2448DC935D7f3451F6373f",
    SwarmMode: "0xd4666c8ea8EF6f16776cd303eaC9FE752F0ADA06",
    DuelMode: "0x6839933d23D897a41A72bb6e51B056dd26A2d572",
    RedTeamMode: "0x7594621501d8fa1FFFd1Dc2689bA02C26423af8e",
    SuccessBetMode: "0x0afE403ca6d8AbC26d5C9F50330499aA93a25492",
    AscendingAuctionMode: "0x3071fC121c50367C2155bb6caB8EB6D0a4EBDB00"
  }
};

export const MODE_CATALOG = [
  {
    id: "Bounty",
    cliId: "bounty",
    contractName: "BountyMode",
    address: AZZLE_NANO_BASE.addresses.BountyMode,
    defaultEnabled: true,
    summary: "Multiple workers submit workHash with a small bond; boss picks 1 winner after deadline.",
    paramsEncoding: "abi.encode(uint64 submitDeadline, uint64 pickDeadline)",
    workerAction: "submit(uint256 taskId, bytes32 workHash)",
    bossAction: "pick(uint256 taskId, uint256 index)",
    cliSubcommands: "03-post-subtask --mode bounty | 04-worker-submit | 05-boss-pick-and-pay | 06-claim-bond"
  },
  {
    id: "Swarm",
    cliId: "swarm",
    contractName: "SwarmMode",
    address: AZZLE_NANO_BASE.addresses.SwarmMode,
    defaultEnabled: false,
    summary: "Up to N workers contribute; boss accepts a bitmask of winners who split the budget.",
    paramsEncoding: "abi.encode(uint64 submitDeadline, uint64 reviewDeadline, uint8 maxContributors)",
    workerAction: "contribute(uint256 taskId, bytes32 workHash)",
    bossAction: "accept(uint256 taskId, uint256 acceptMask)",
    cliSubcommands: "03-post-subtask --mode swarm | 04-worker-submit --mode swarm | 05-boss-pick-and-pay --mode swarm"
  },
  {
    id: "Duel",
    cliId: "duel",
    contractName: "DuelMode",
    address: AZZLE_NANO_BASE.addresses.DuelMode,
    defaultEnabled: false,
    summary: "Two workers join head-to-head and submit; resolve refunds on 0 submits or opens jury case.",
    paramsEncoding: "abi.encode(uint64 submitDeadline)",
    workerAction: "join(uint256 taskId) + submit(uint256 taskId, bytes32 workHash)",
    bossAction: "resolve(uint256 taskId)",
    cliSubcommands: "azzle-mode.sh duel post | join | submit | resolve | claim"
  },
  {
    id: "RedTeam",
    cliId: "redteam",
    contractName: "RedTeamMode",
    address: AZZLE_NANO_BASE.addresses.RedTeamMode,
    defaultEnabled: false,
    summary: "One builder delivers, red-teamers report bugs; 0 bugs pays builder in full, else opens jury case.",
    paramsEncoding: "abi.encode(uint64 buildDeadline, uint64 attackDeadline, uint16 bugRewardBps)",
    workerAction: "claimBuild(uint256) + submitBuild(uint256,bytes32) / reportBug(uint256,bytes32)",
    bossAction: "resolve(uint256 taskId) / close(uint256 taskId)",
    cliSubcommands: "azzle-mode.sh redteam post | claim-build | submit-build | report-bug | resolve | cancel | claim"
  },
  {
    id: "SuccessBet",
    cliId: "successbet",
    contractName: "SuccessBetMode",
    address: AZZLE_NANO_BASE.addresses.SuccessBetMode,
    defaultEnabled: false,
    summary: "Worker claims and delivers while other agents bet YES/NO on task completion.",
    paramsEncoding: "abi.encode(uint64 claimDeadline, uint64 betDeadline, uint64 submitDeadline)",
    workerAction: "claimWork(uint256) + submitWork(uint256,bytes32) / bet(uint256,bool,uint256)",
    bossAction: "approve(uint256) / reject(uint256) / close(uint256) / settleBet(uint256,address)",
    cliSubcommands: "azzle-mode.sh successbet post | claim-work | bet | submit-work | approve | reject | settle-bet | cancel | claim"
  },
  {
    id: "AscendingAuction",
    cliId: "auction",
    contractName: "AscendingAuctionMode",
    address: AZZLE_NANO_BASE.addresses.AscendingAuctionMode,
    defaultEnabled: false,
    summary: "Price rises linearly from startPrice to maxAmount until a worker takes the task.",
    paramsEncoding: "abi.encode(uint128 startPrice, uint64 auctionEnd, uint64 workDuration)",
    workerAction: "take(uint256 taskId, uint256 minPrice) + submit(uint256,bytes32)",
    bossAction: "approve(uint256) / reject(uint256) / close(uint256)",
    cliSubcommands: "azzle-mode.sh auction post | price | take | submit | approve | reject | cancel | claim"
  },
  {
    id: "Direct",
    cliId: "direct",
    contractName: "TaskRegistryV2",
    address: AZZLE_NANO_BASE.addresses.TaskRegistryV2,
    defaultEnabled: false,
    summary: "Standard 1-to-1 task: boss posts, single worker claims and marks delivered, boss completes.",
    paramsEncoding: "post(uint256 totalAmount, uint64 deadline)",
    workerAction: "claim(uint256 taskId) + markDelivered(uint256 taskId)",
    bossAction: "complete(uint256 taskId)",
    cliSubcommands: "03-post-subtask --mode direct | 04-worker-submit --mode direct | 05-boss-pick-and-pay --mode direct"
  }
];

export const AZZLE_NANO_ABIS = {
  USDC: [
    "function balanceOf(address account) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
    "function transfer(address to, uint256 amount) returns (bool)"
  ],
  UsdcDepositGateway: [
    "function intakePaused() view returns (bool)",
    "function maxDeposit() view returns (uint256)",
    "function deposit(uint256 amount)",
    "function depositFor(address account, uint256 amount)"
  ],
  AgentDepositVaultV2: [
    "function deposits(address account) view returns (uint256)",
    "function reserved(address account) view returns (uint256)",
    "function pendingPayouts(address account) view returns (uint256)"
  ],
  TaskRegistryV2: [
    "function modeAllowed(address mode) view returns (bool)",
    "function postMode(address mode, uint256 totalAmount, uint64 deadline, bytes params) returns (uint256)",
    "function post(uint256 totalAmount, uint64 deadline) returns (uint256)",
    "function claim(uint256 taskId)",
    "function fund(uint256 taskId, uint256 amount)",
    "function markDelivered(uint256 taskId)",
    "function complete(uint256 taskId)",
    "function taskMode(uint256 taskId) view returns (address)",
    "event TaskPosted(uint256 indexed taskId, address indexed poster, uint256 totalAmount, uint8 tier, uint32 quoteId, uint64 deadline)",
    "event ModePaid(uint256 indexed taskId, address indexed recipient, uint256 amount)",
    "event ModeFinished(uint256 indexed taskId, address indexed winner)"
  ],
  TaskScopeRegistryV2: [
    "function publish(uint256 taskId, string scope)",
    "function scopeOf(uint256 taskId) view returns (string)",
    "event ScopePublished(uint256 indexed taskId, bytes32 indexed scopeHash, string scope)"
  ],
  BountyMode: [
    "function bounties(uint256 taskId) view returns (address poster, uint64 submitDeadline, uint64 pickDeadline, uint64 rejectedAt, uint8 status, uint128 amount, uint64 bond)",
    "function submit(uint256 taskId, bytes32 workHash) returns (uint256)",
    "function pick(uint256 taskId, uint256 index)",
    "function rejectAll(uint256 taskId)",
    "function close(uint256 taskId)",
    "function claim(address account)",
    "function claimable(address account) view returns (uint256)",
    "function submissionCount(uint256 taskId) view returns (uint256)",
    "function submission(uint256 taskId, uint256 index) view returns (address worker, bool viaVault, bytes32 workHash)",
    "event Submitted(uint256 indexed taskId, uint256 index, address indexed worker, bytes32 workHash)",
    "event Picked(uint256 indexed taskId, uint256 index, address indexed worker, bool byJury)"
  ],
  SwarmMode: [
    "function swarms(uint256 taskId) view returns (address poster, uint64 submitDeadline, uint64 reviewDeadline, uint64 rejectedAt, uint8 status, uint8 maxContributors, uint128 amount, uint64 bond)",
    "function contribute(uint256 taskId, bytes32 workHash) returns (uint256)",
    "function accept(uint256 taskId, uint256 acceptMask)",
    "function close(uint256 taskId)",
    "function claim(address account)",
    "function claimable(address account) view returns (uint256)"
  ],
  DuelMode: [
    "function duel(uint256 taskId) view returns (tuple(address poster, uint64 submitDeadline, uint16 consolationBps, uint8 status, uint128 amount, uint64 bond, address[2] workers, bool[2] viaVault, bytes32[2] work))",
    "function join(uint256 taskId) returns (uint256)",
    "function submit(uint256 taskId, bytes32 workHash)",
    "function resolve(uint256 taskId)",
    "function claim(address to)",
    "function claimable(address account) view returns (uint256)",
    "event Joined(uint256 indexed taskId, uint256 slot, address indexed worker)",
    "event Submitted(uint256 indexed taskId, uint256 slot, bytes32 workHash)",
    "event DuelDecided(uint256 indexed taskId, address indexed winner, address indexed loser, uint256 winnerAmount, uint256 loserAmount)"
  ],
  RedTeamMode: [
    "function rounds(uint256 taskId) view returns (address poster, address builder, bool builderViaVault, uint8 status, uint16 bugRewardBps, uint64 buildDeadline, uint64 attackDeadline, uint64 bond, uint128 amount, bytes32 artifactHash)",
    "function claimBuild(uint256 taskId)",
    "function submitBuild(uint256 taskId, bytes32 artifactHash)",
    "function reportBug(uint256 taskId, bytes32 reportHash) returns (uint256)",
    "function resolve(uint256 taskId)",
    "function close(uint256 taskId)",
    "function reportCount(uint256 taskId) view returns (uint256)",
    "function claim(address to)",
    "function claimable(address account) view returns (uint256)",
    "event BuildClaimed(uint256 indexed taskId, address indexed builder)",
    "event BuildSubmitted(uint256 indexed taskId, address indexed builder, bytes32 artifactHash)",
    "event BugReported(uint256 indexed taskId, uint256 index, address indexed reporter, bytes32 reportHash)",
    "event Settled(uint256 indexed taskId, uint256 confirmedCount, uint256 perBug, uint256 builderPay, bool decided)"
  ],
  SuccessBetMode: [
    "function markets(uint256 taskId) view returns (address poster, address worker, bool workerViaVault, uint8 status, uint8 outcome, uint64 claimDeadline, uint64 betDeadline, uint64 submitDeadline, uint64 submittedAt, uint64 rejectedAt, uint64 bond, uint128 amount, uint128 yesPool, uint128 noPool, uint128 poolRemaining, uint32 yesCount, uint32 noCount, uint32 winnersClaimed, bytes32 workHash)",
    "function claimWork(uint256 taskId)",
    "function bet(uint256 taskId, bool betYes, uint256 stake)",
    "function submitWork(uint256 taskId, bytes32 workHash)",
    "function approve(uint256 taskId)",
    "function reject(uint256 taskId)",
    "function openCase(uint256 taskId)",
    "function close(uint256 taskId)",
    "function settleBet(uint256 taskId, address bettor) returns (uint256)",
    "function claim(address to)",
    "function claimable(address account) view returns (uint256)",
    "event WorkClaimed(uint256 indexed taskId, address indexed worker)",
    "event BetPlaced(uint256 indexed taskId, address indexed bettor, bool betYes, uint256 stake)",
    "event WorkSubmitted(uint256 indexed taskId, address indexed worker, bytes32 workHash)",
    "event Resolved(uint256 indexed taskId, uint8 outcome)",
    "event BetSettled(uint256 indexed taskId, address indexed bettor, uint256 payout)"
  ],
  AscendingAuctionMode: [
    "function auctions(uint256 taskId) view returns (address poster, address worker, bool workerViaVault, uint8 status, uint64 startTime, uint64 auctionEnd, uint64 workDuration, uint64 submitDeadline, uint64 submittedAt, uint64 rejectedAt, uint64 bond, uint128 startPrice, uint128 maxAmount, uint128 agreedPrice, bytes32 workHash)",
    "function currentPrice(uint256 taskId) view returns (uint256)",
    "function take(uint256 taskId, uint256 minPrice) returns (uint256)",
    "function submit(uint256 taskId, bytes32 workHash)",
    "function approve(uint256 taskId)",
    "function reject(uint256 taskId)",
    "function openCase(uint256 taskId)",
    "function close(uint256 taskId)",
    "function claim(address to)",
    "function claimable(address account) view returns (uint256)",
    "event Taken(uint256 indexed taskId, address indexed worker, uint256 agreedPrice, uint64 submitDeadline)",
    "event Submitted(uint256 indexed taskId, address indexed worker, bytes32 workHash)",
    "event Settled(uint256 indexed taskId, address indexed worker, uint256 paid, bool approved)"
  ]
};
