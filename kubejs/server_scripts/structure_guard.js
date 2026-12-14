const $Registries = Java.loadClass("net.minecraft.core.registries.Registries");
const $StructureId = Java.loadClass("net.minecraft.resources.ResourceLocation");

const GUARDED_STRUCTURES = [
  {
    structure: "dungeonnowloading:labyrinth",
    curio: "prodigium_reforged:labyrinth_key_necklace",
    message:
      "The Labyrinth curses you. You need the Labyrinth Key's Necklace to enter.",
  },
];

PlayerEvents.tick((event) => {
  if (event.server.tickCount % 50 !== 0) return;

  const player = event.player;
  if (player.isCreative() || player.isSpectator()) return;

  const level = player.level;
  const registry = level
    .registryAccess()
    .registryOrThrow($Registries.STRUCTURE);
  const pos = player.blockPosition();

  for (const guard of GUARDED_STRUCTURES) {
    if (
      player.isCuriosEquipped(guard.curio) | player.tags.contains("labyrinth")
    )
      continue;

    const structure = registry.get(new $StructureId(guard.structure));
    if (!structure) continue;
    if (
      !level
        .structureManager()
        .getStructureWithPieceAt(pos, structure)
        .isValid()
    )
      continue;

    player.potionEffects.add("minecraft:wither", 60, 1);
    player.potionEffects.add("minecraft:darkness", 50, 0);
    player.potionEffects.add("confluence:confused", 60, 0);
    player.potionEffects.add("aether:inebriation", 60, 0);
    player.potionEffects.add("minecraft:mining_fatigue", 60, 2);
    player.setStatusMessage(Text.red(guard.message));
  }
});
