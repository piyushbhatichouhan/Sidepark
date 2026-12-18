import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { buildFastifyApp } from '../server/index';
import { LocalDemoStore } from '../server/db/local-store';
import type { AuthTokenVerifier } from '../server/middleware/auth';
import {
  LANE_A_DEMONSTRATION_BASELINE_ID,
  NAGPUR_CLUSTERS,
  NAGPUR_GEOGRAPHIC_LANES,
} from '../src/lib/nagpur-geo';
import { evaluateZonePolicy } from '../server/services/policy-engine';
import type { DemoUserProfile } from '../src/types/sidepark';

function createTempStore() {
  const tmpFile = path.join(
    os.tmpdir(),
    `sidepark-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
  );
  const store = new LocalDemoStore(tmpFile);
  return {
    store,
    cleanup: () => {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    },
  };
}

function createTestVerifier(store: LocalDemoStore, extraUsers: Record<string, DemoUserProfile> = {}): AuthTokenVerifier {
  return async (token: string) => {
    if (extraUsers[token]) return extraUsers[token];
    const profiles = await store.getProfiles();
    return profiles.find((p) => p.email === token || p.id === token) ?? null;
  };
}

test('Exact Nagpur seed coordinates, capacities, and distinct Lane A baseline', async () => {
  const { store, cleanup } = createTempStore();
  try {
    assert.equal(NAGPUR_CLUSTERS.sitabuldi.latitude, 21.1432);
    assert.equal(NAGPUR_CLUSTERS.sitabuldi.longitude, 79.0835);
    assert.equal(NAGPUR_CLUSTERS.dharampeth.latitude, 21.1415);
    assert.equal(NAGPUR_CLUSTERS.dharampeth.longitude, 79.0628);
    assert.equal(NAGPUR_CLUSTERS.sadar.latitude, 21.1588);
    assert.equal(NAGPUR_CLUSTERS.sadar.longitude, 79.0772);
    assert.equal(NAGPUR_GEOGRAPHIC_LANES.length, 8);

    const zones = await store.listZones({ includeBaseline: true });
    const modi1 = zones.find((z) => z.name === 'Modi Lane No. 1')!;
    assert.equal(modi1.latitude, 21.1438);
    assert.equal(modi1.longitude, 79.0841);
    assert.equal(modi1.walking_distance_m, 45);
    assert.equal(modi1.capacity_2w, 22);
    assert.equal(modi1.capacity_4w, 4);
    assert.equal(modi1.total_capacity, 26);

    const canalA = zones.find((z) => z.name === 'Canal Road Connector Lane A')!;
    assert.equal(canalA.capacity_2w, 20);
    assert.equal(canalA.capacity_4w, 7);
    assert.equal(canalA.total_capacity, 27);

    const baseline = zones.find((z) => z.id === LANE_A_DEMONSTRATION_BASELINE_ID)!;
    assert.equal(baseline.zone_kind, 'DEMONSTRATION_BASELINE');
    assert.equal(baseline.total_capacity, 20);
    assert.equal(baseline.snapshot.estimated_available_2w, 8);
  } finally {
    cleanup();
  }
});

test('Stale report decay & conflict detection in Availability Engine', async () => {
  const { store, cleanup } = createTempStore();
  try {
    const zones = await store.listZones({ includeBaseline: false });
    const mount = zones.find((z) => z.name === 'Mount Road Back-Lane Pocket')!;
    assert.equal(mount.snapshot.freshness_category, 'STALE');
    assert.equal(mount.snapshot.availability_state, 'UNKNOWN');

    const modi2 = zones.find((z) => z.name === 'Modi Lane No. 2')!;
    assert.equal(modi2.snapshot.conflict_flag, true);
  } finally {
    cleanup();
  }
});

test('Concurrent last-slot claim prevents overselling and returns 409', async () => {
  const { store, cleanup } = createTempStore();
  const { app } = buildFastifyApp(store, createTestVerifier(store));
  try {
    const modi3Id = '11111111-1111-4111-8111-111111111103';
    const [res1, res2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/passes/claim',
        payload: {
          zone_id: modi3Id,
          vehicle_type: '4W',
          vehicle_number: 'MH-31-ZZ-0001',
          duration_hours: 1,
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/passes/claim',
        payload: {
          zone_id: modi3Id,
          vehicle_type: '4W',
          vehicle_number: 'MH-31-ZZ-0002',
          duration_hours: 1,
        },
      }),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort();
    assert.deepEqual(statuses, [201, 409]);

    const modi3 = await store.getZone(modi3Id);
    assert.equal(modi3!.snapshot.claimable_4w, 0);
    assert.equal(modi3!.snapshot.active_passes_4w, 1);
  } finally {
    await app.close();
    cleanup();
  }
});

test('Expired pass cleanup releases capacity once and never double-releases', async () => {
  const { store, cleanup } = createTempStore();
  try {
    const modi3Id = '11111111-1111-4111-8111-111111111103';
    const before = (await store.getZone(modi3Id))!.snapshot.claimable_4w;
    assert.equal(before, 1);

    const claim = await store.claimParkingSlot({
      zone_id: modi3Id,
      vehicle_type: '4W',
      vehicle_number: 'MH-31-EX-9999',
      duration_hours: 1,
    });
    assert.equal(claim.remaining_4w, 0);

    const future = new Date(Date.now() + 70 * 60 * 1000);
    const first = await store.cleanupExpiredPasses(future);
    assert.equal(first.released_count, 1);

    const afterFirst = (await store.getZone(modi3Id))!.snapshot.claimable_4w;
    assert.equal(afterFirst, 1);

    const second = await store.cleanupExpiredPasses(future);
    assert.equal(second.released_count, 0);
    const afterSecond = (await store.getZone(modi3Id))!.snapshot.claimable_4w;
    assert.equal(afterSecond, 1);
  } finally {
    cleanup();
  }
});

test('Auth & Privilege Escalation Prevention: DRIVER cannot self-promote or access admin/steward routes', async () => {
  const { store, cleanup } = createTempStore();
  const driverUser: DemoUserProfile = {
    id: '99999999-0000-4000-8000-000000000001',
    name: 'Test Driver',
    email: 'driver@test.nagpur',
    role: 'DRIVER',
    account_status: 'ACTIVE',
    assigned_zone_ids: [],
    badge_label: 'Driver',
  };
  const suspendedUser: DemoUserProfile = {
    ...driverUser,
    id: '99999999-0000-4000-8000-000000000002',
    email: 'suspended@test.nagpur',
    account_status: 'SUSPENDED',
  };

  // Seed driver profile in store for profile update test
  (await store.getProfiles()).push(driverUser);

  const verifier = createTestVerifier(store, {
    'driver-token': driverUser,
    'suspended-token': suspendedUser,
  });
  const { app } = buildFastifyApp(store, verifier);

  try {
    // 1. Unauthenticated protected requests -> 401
    const unauthProfile = await app.inject({ method: 'GET', url: '/api/profile' });
    assert.equal(unauthProfile.statusCode, 401);

    const unauthUsers = await app.inject({ method: 'GET', url: '/api/admin/users' });
    assert.equal(unauthUsers.statusCode, 401);

    // 2. Suspended user rejected -> 403 ACCOUNT_SUSPENDED
    const suspRes = await app.inject({
      method: 'GET',
      url: '/api/profile',
      headers: { authorization: 'Bearer suspended-token' },
    });
    assert.equal(suspRes.statusCode, 403);
    assert.equal(suspRes.json().error, 'ACCOUNT_SUSPENDED');

    // 3. Driver cannot inject role into PATCH /api/profile -> 400 strict validation error
    const escalateProfile = await app.inject({
      method: 'PATCH',
      url: '/api/profile',
      headers: { authorization: 'Bearer driver-token' },
      payload: { full_name: 'Legit Name', role: 'ADMIN' },
    });
    assert.equal(escalateProfile.statusCode, 400);

    // 4. Driver can update safe fields (full_name, phone)
    const okProfile = await app.inject({
      method: 'PATCH',
      url: '/api/profile',
      headers: { authorization: 'Bearer driver-token' },
      payload: { full_name: 'Aarav Nagpur', phone: '+91-98230-11111' },
    });
    assert.equal(okProfile.statusCode, 200);
    assert.equal(okProfile.json().profile.role, 'DRIVER');

    // 5. Driver cannot call admin user role endpoint -> 403
    const driverAdminAttempt = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${driverUser.id}/role`,
      headers: { authorization: 'Bearer driver-token' },
      payload: { role: 'ADMIN', account_status: 'ACTIVE' },
    });
    assert.equal(driverAdminAttempt.statusCode, 403);

    // 6. Driver claims a pass while logged in -> visible in GET /api/driver/passes
    const claimRes = await app.inject({
      method: 'POST',
      url: '/api/passes/claim',
      headers: { authorization: 'Bearer driver-token' },
      payload: {
        zone_id: '11111111-1111-4111-8111-111111111101',
        vehicle_type: '2W',
        vehicle_number: 'MH-31-DR-5555',
        duration_hours: 1,
      },
    });
    assert.equal(claimRes.statusCode, 201);

    const myPasses = await app.inject({
      method: 'GET',
      url: '/api/driver/passes',
      headers: { authorization: 'Bearer driver-token' },
    });
    assert.equal(myPasses.statusCode, 200);
    assert.equal(myPasses.json().passes.length, 1);
    assert.equal(myPasses.json().passes[0].vehicle_number, 'MH-31-DR-5555');

    // 7. Admin promotes driver to SHOPKEEPER & assigns Modi Lane No. 1
    const promoteRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/users/${driverUser.id}/role`,
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
      payload: { role: 'SHOPKEEPER', account_status: 'ACTIVE', badge_label: 'Sitabuldi Steward' },
    });
    assert.equal(promoteRes.statusCode, 200);
    assert.equal(promoteRes.json().user.role, 'SHOPKEEPER');

    const assignRes = await app.inject({
      method: 'PUT',
      url: `/api/admin/users/${driverUser.id}/assignments`,
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
      payload: { zone_ids: ['11111111-1111-4111-8111-111111111101'] },
    });
    assert.equal(assignRes.statusCode, 200);
    assert.deepEqual(assignRes.json().user.assigned_zone_ids, [
      '11111111-1111-4111-8111-111111111101',
    ]);
  } finally {
    await app.close();
    cleanup();
  }
});

test('RBAC: Unassigned shopkeeper blocked, pending lane cannot issue passes, admin resolves conflict', async () => {
  const { store, cleanup } = createTempStore();
  const { app } = buildFastifyApp(store, createTestVerifier(store));
  try {
    const unauth = await app.inject({
      method: 'POST',
      url: '/api/reports',
      payload: {
        zone_id: '11111111-1111-4111-8111-111111111101',
        reported_available_2w: 10,
        reported_available_4w: 2,
      },
    });
    assert.equal(unauth.statusCode, 401);

    const wrongLane = await app.inject({
      method: 'POST',
      url: '/api/reports',
      headers: { authorization: 'Bearer ramesh.tea@sidepark.demo' },
      payload: {
        zone_id: '11111111-1111-4111-8111-111111111105',
        reported_available_2w: 5,
        reported_available_4w: 1,
      },
    });
    assert.equal(wrongLane.statusCode, 403);

    const unauthApprove = await app.inject({
      method: 'PATCH',
      url: '/api/zones/11111111-1111-4111-8111-111111111104/authorization',
      headers: { authorization: 'Bearer ramesh.tea@sidepark.demo' },
      payload: {
        authorization_status: 'APPROVED',
        authorizing_authority: 'Shopkeeper Self-Approval',
        authorization_notes: 'Should fail',
      },
    });
    assert.equal(unauthApprove.statusCode, 403);

    const pendingClaim = await app.inject({
      method: 'POST',
      url: '/api/passes/claim',
      payload: {
        zone_id: '11111111-1111-4111-8111-111111111104',
        vehicle_type: '2W',
        vehicle_number: 'MH-31-PE-1111',
        duration_hours: 1,
      },
    });
    assert.equal(pendingClaim.statusCode, 403);

    const resolveRes = await app.inject({
      method: 'POST',
      url: '/api/admin/conflicts/11111111-1111-4111-8111-111111111102/resolve',
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
      payload: {
        resolution: 'ACCEPT_VOLUNTEER',
        note: 'Verified by traffic inspector',
      },
    });
    assert.equal(resolveRes.statusCode, 200);
    assert.equal(resolveRes.json().zone.snapshot.conflict_flag, false);
  } finally {
    await app.close();
    cleanup();
  }
});

test('Residential window and P1/P2 timezone evaluation in Asia/Kolkata', async () => {
  const { store, cleanup } = createTempStore();
  try {
    const policy = await store.getPolicyRule();
    const whc = (await store.getZone('11111111-1111-4111-8111-111111111106'))!;
    const eveningIst = new Date('2026-12-17T14:30:00.000Z');
    const evalEvening = evaluateZonePolicy(whc, policy, eveningIst);
    assert.equal(evalEvening.effective_status, 'RESIDENTS_ONLY');
    assert.equal(evalEvening.is_permitted_now, false);

    const afternoonIst = new Date('2026-12-17T08:30:00.000Z');
    const evalAfternoon = evaluateZonePolicy(whc, policy, afternoonIst);
    assert.equal(evalAfternoon.effective_status, 'OPEN');
    assert.equal(evalAfternoon.is_permitted_now, true);
  } finally {
    cleanup();
  }
});

test('WhatsApp simulator, Admin authorization, Beat Constable lookup, Policy & QR creation', async () => {
  const { store, cleanup } = createTempStore();
  const { app } = buildFastifyApp(store, createTestVerifier(store));
  try {
    const modi1Id = '11111111-1111-4111-8111-111111111101';

    const wa1 = await app.inject({
      method: 'POST',
      url: '/api/steward/whatsapp',
      headers: { authorization: 'Bearer ramesh.tea@sidepark.demo' },
      payload: { zone_id: modi1Id, command: 'रिकामी 10' },
    });
    assert.equal(wa1.statusCode, 200);
    assert.equal(wa1.json().report.reported_available_2w, 10);

    const fb1 = await app.inject({
      method: 'POST',
      url: '/api/feedback',
      payload: {
        zone_id: modi1Id,
        feedback_type: 'ACCURATE',
        vehicle_type: '2W',
        client_fingerprint: 'test-fp-1',
      },
    });
    assert.equal(fb1.statusCode, 201);

    const fbDup = await app.inject({
      method: 'POST',
      url: '/api/feedback',
      payload: {
        zone_id: modi1Id,
        feedback_type: 'FULL',
        vehicle_type: '2W',
        client_fingerprint: 'test-fp-1',
      },
    });
    assert.equal(fbDup.statusCode, 429);

    const passLookup = await app.inject({
      method: 'GET',
      url: '/api/passes/verify/MH-31-AB-1234',
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
    });
    assert.equal(passLookup.statusCode, 200);
    assert.equal(passLookup.json().matches[0].pass_code, 'SP-STB-1042');

    const approveTemple = await app.inject({
      method: 'PATCH',
      url: '/api/zones/11111111-1111-4111-8111-111111111104/authorization',
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
      payload: {
        authorization_status: 'APPROVED',
        authorizing_authority: 'Simulated NMC Demo Approval',
        reference_number: 'SIM-NMC-TEST-04',
        authorization_notes: 'Approved in E2E test',
      },
    });
    assert.equal(approveTemple.statusCode, 200);
    assert.equal(approveTemple.json().zone.authorization_status, 'APPROVED');

    const qrRes = await app.inject({
      method: 'POST',
      url: '/api/qr-codes',
      headers: { authorization: 'Bearer admin.nmc@sidepark.demo' },
      payload: {
        cluster_id: 'sitabuldi',
        zone_id: modi1Id,
        junction_label: 'Variety Square Test Pole',
      },
    });
    assert.equal(qrRes.statusCode, 201);
    assert.match(qrRes.json().qr.deep_link_path, /^\/find\?junction=/);

    // Steward reports obstruction on Modi Lane No. 1, then clears it via PATCH /api/incidents/:id
    const obsRes = await app.inject({
      method: 'POST',
      url: '/api/reports',
      headers: { authorization: 'Bearer ramesh.tea@sidepark.demo' },
      payload: {
        zone_id: modi1Id,
        reported_available_2w: 0,
        reported_available_4w: 0,
        is_obstruction: true,
        note: 'Delivery truck blocking gate',
      },
    });
    assert.equal(obsRes.statusCode, 201);
    assert.equal(obsRes.json().zone.snapshot.obstruction_reported, true);

    const incList = await app.inject({
      method: 'GET',
      url: '/api/incidents?status=OPEN',
    });
    const modi1Inc = incList.json().incidents.find((i: { zone_id: string }) => i.zone_id === modi1Id);
    assert.ok(modi1Inc);

    // Unassigned Dharampeth steward cannot resolve Sitabuldi incident -> 403
    const unauthInc = await app.inject({
      method: 'PATCH',
      url: `/api/incidents/${modi1Inc.id}`,
      headers: { authorization: 'Bearer sunita.books@sidepark.demo' },
      payload: { status: 'RESOLVED', note: 'Should fail' },
    });
    assert.equal(unauthInc.statusCode, 403);

    // Assigned Sitabuldi steward clears obstruction -> 200 & obstruction_reported becomes false
    const clearInc = await app.inject({
      method: 'PATCH',
      url: `/api/incidents/${modi1Inc.id}`,
      headers: { authorization: 'Bearer ramesh.tea@sidepark.demo' },
      payload: { status: 'RESOLVED', note: 'Truck departed' },
    });
    assert.equal(clearInc.statusCode, 200);
    assert.equal(clearInc.json().incident.status, 'RESOLVED');

    const zoneAfterClear = await store.getZone(modi1Id);
    assert.equal(zoneAfterClear!.snapshot.obstruction_reported, false);
  } finally {
    await app.close();
    cleanup();
  }
});
