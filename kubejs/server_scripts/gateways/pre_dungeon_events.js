/// Dynamic sub-gate triggers for the pre_dungeon labyrinth gate
/// See docs/labyrinth-gate-design.md

const MAIN_GATE_ID = "gateways:pre_dungeon";
const SUB_GATES = {
  slowness: {
    id: "gateways:support_gate_slowness",
    effect: "minecraft:slowness",
    amplifier: 0,
    offset: [0, 0, 12],
  },
  noregen: {
    id: "gateways:support_gate_noregen",
    effect: "kubejs:open_wound",
    amplifier: 0,
    offset: [0, 0, -12],
  },
};
const REAPPLY_INTERVAL = 20;
const EFFECT_DURATION = 40;

global.preDungeonState = global.preDungeonState || new Map();
global.preDungeonState.clear();
global.preDungeonPendingSpawn = null;

global.preDungeonSpawnSub = (entry, subType) => {
  const cfg = SUB_GATES[subType];
  const [dx, dy, dz] = cfg.offset;
  const level = entry.level;
  const x = entry.mainPos.x + dx;
  const y = entry.mainPos.y + dy;
  const z = entry.mainPos.z + dz;

  let summoner = level.server.getPlayer(entry.summonerUUID);
  if (!summoner) return;

  global.preDungeonPendingSpawn = { entry: entry, type: subType };
  try {
    Gateway.createGateway(level, cfg.id, x, y, z, summoner);
  } catch (e) {
    console.error(`[pre_dungeon] spawn ${subType} failed: ${e}`);
  }
  global.preDungeonPendingSpawn = null;
};

GatewaysEvents.opened((event) => {
  const gid = event.getGatewayId();

  if (gid === MAIN_GATE_ID) {
    let gate = event.getEntity();
    if (!gate || !gate.uuid) return;
    let summoner = gate.getSummoner();
    if (!summoner) return;

    global.preDungeonState.set(String(gate.uuid), {
      summonerUUID: String(summoner.uuid),
      mainPos: { x: gate.x, y: gate.y, z: gate.z },
      level: gate.level,
      activeSubGates: new Map(),
    });
    return;
  }

  let pending = global.preDungeonPendingSpawn;
  if (pending && SUB_GATES[pending.type].id === gid) {
    let subEntity = event.getEntity();
    if (!subEntity || !subEntity.uuid) return;
    pending.entry.activeSubGates.set(String(subEntity.uuid), {
      type: pending.type,
    });
  }
});

GatewaysEvents.waveStarted((event) => {
  if (event.getGatewayId() !== MAIN_GATE_ID) return;

  const gate = event.getEntity();
  if (!gate || !gate.uuid) return;
  const entry = global.preDungeonState.get(String(gate.uuid));
  if (!entry) return;

  // wave index is 0-based: 1 = main's 2nd wave, 2 = main's 3rd wave
  const wave = event.getWave();
  if (wave === 1) {
    global.preDungeonSpawnSub(entry, "slowness");
  } else if (wave === 2) {
    let slownessActive = Array.from(entry.activeSubGates.values()).some(
      (v) => v.type === "slowness"
    );
    if (!slownessActive) global.preDungeonSpawnSub(entry, "slowness");
    global.preDungeonSpawnSub(entry, "noregen");
  }
});

global.preDungeonOnGateEnded = (event) => {
  const gate = event.getEntity();
  if (!gate || !gate.uuid) return;
  const entityId = String(gate.uuid);

  if (event.getGatewayId() === MAIN_GATE_ID) {
    global.preDungeonState.delete(entityId);
    return;
  }

  global.preDungeonState.forEach((entry) => {
    if (entry.activeSubGates.has(entityId)) entry.activeSubGates.delete(entityId);
  });
};

GatewaysEvents.completed((event) => global.preDungeonOnGateEnded(event));
GatewaysEvents.failed((event) => global.preDungeonOnGateEnded(event));

ServerEvents.tick((event) => {
  if (event.server.tickCount % REAPPLY_INTERVAL !== 0) return;
  if (global.preDungeonState.size === 0) return;

  global.preDungeonState.forEach((entry) => {
    if (entry.activeSubGates.size === 0) return;

    let players = entry.level.players;
    if (!players || players.length === 0) return;

    entry.activeSubGates.forEach((subInfo) => {
      let cfg = SUB_GATES[subInfo.type];
      for (let p of players) {
        p.potionEffects.add(
          cfg.effect,
          EFFECT_DURATION,
          cfg.amplifier,
          true,
          true
        );
      }
    });
  });
});
