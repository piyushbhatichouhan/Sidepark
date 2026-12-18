import { LocalDemoStore } from '../db/local-store';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to run demo reset in production mode.');
    process.exit(1);
  }
  const store = new LocalDemoStore();
  await store.resetDemoState();
  const zones = await store.listZones({ includeBaseline: true });
  console.log(`[db:reset] Reset complete. ${zones.length} deterministic zones initialized.`);
}

main();

