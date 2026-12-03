import { createStoreAdapter } from './store-adapter.mjs';
import { P3_FLAGS } from './p3-flags.mjs';
import { createLiveOps } from './live-ops.mjs';
import { createCosmeticInventory } from './cosmetic-inventory.mjs';
import { bindCosmetics, drawCosmeticPreview } from './cosmetic-art.mjs';
import { createP3Panel } from './p3-panel.mjs';
import { VEHICLES } from './routes.mjs';
import { SHAPES } from './shapes.mjs';

export function createP3Runtime({
  storage,
  art,
  game,
  previewVehicle,
  onStart,
  onShare,
  onClose,
  openActivities,
  parentLabel,
  flags = P3_FLAGS,
}) {
  const mon = createCosmeticInventory({ ...storage, flags });
  const store = createStoreAdapter({ inventory: mon, flags });
  const live = createLiveOps({ ...storage, flags, grantEntitlement: mon.grantEntitlement });
  bindCosmetics(mon, () => game().vehicle.id);
  let challenge = null;
  const panel = createP3Panel({
    live,
    mon,
    flags,
    getVehicle: previewVehicle,
    onClose, openActivities, parentLabel,
    onShare,
    onStart(kind) {
      const token = live.start(kind);
      if (token) onStart(token);
    },
    drawPreview(ctx, rect, cosmeticId, vehicleId) {
      const vehicle = VEHICLES.find((v) => v.id === vehicleId) ?? game().vehicle;
      drawCosmeticPreview(ctx, rect, {
        vehicle,
        shape: game().offers?.[0] ?? SHAPES[0],
        art,
        inventory: mon,
        cosmeticId,
      });
    },
  });
  return {
    mon,
    live,
    store,
    flags,
    panel,
    get challenge() {
      return challenge;
    },
    begin(token) {
      challenge = token;
    },
    settle(runId, skill, result, orderCompleted = false) {
      if (!flags.liveOpsEnabled) return [];
      const ready = () => live.sections().flatMap(section => section.rows.filter(row => row.status === 'ready'));
      const previous = new Set(ready().map(row => row.id));
      const saved = live.recordRun({
        runId,
        game: game(),
        challenge,
        skillResult: result,
        skillId: skill?.config.id,
        haulMode: skill?.order?.mode,
        orderCompleted,
      });
      return saved ? ready().filter(row => !previous.has(row.id)) : [];
    },
  };
}
