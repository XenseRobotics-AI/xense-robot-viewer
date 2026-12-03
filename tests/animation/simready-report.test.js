import assert from 'node:assert/strict';
import test from 'node:test';
import { readSimReadyReport } from '../../src/inspection/SimReadyReport.js';

const asset = features => ({ profile_id: 'Robot-Gripper', profile_version: '4.0.0', features_summary: features });

test('SimReady keeps the official asset verdict and deduplicates shared rule diagnostics', () => {
    const details = JSON.stringify({ 'com.nvidia.TEST': ['affected mesh /Hand/Link'] });
    const fail = { passed: false, blocking_failure: true, 'failing requirements': "['com.nvidia.TEST']", requirement_messages: details };
    const optional = { passed: false, blocking_failure: false, 'optional requirements': ['com.nvidia.TEST'], requirement_messages: details };
    const [gripper, body, empty] = readSimReadyReport({
        'hand.usd': asset({ base: optional, gripper: fail }), 'body.usd': asset({ optional }), 'empty.usda': asset({})
    });
    assert.deepEqual([gripper.verdict, body.verdict, empty.verdict], ['fail', 'pass', 'noCoverage']);
    assert.equal(gripper.findings.length, 1);
    assert.equal(gripper.findings[0].blocking, true);
    assert.deepEqual([...gripper.findings[0].features], ['base', 'gripper']);
    assert.deepEqual([...gripper.findings[0].messages], ['affected mesh /Hand/Link']);
});

test('SimReady applies the official fallback to old reports and rejects unrelated JSON', () => {
    const [mandatory, optional] = readSimReadyReport({
        'a.usda': asset({ old: { passed: false } }),
        'b.usda': asset({ old: { passed: false, 'optional requirements': "['com.nvidia.OLD']" } })
    });
    assert.equal(mandatory.verdict, 'fail');
    assert.equal(optional.verdict, 'pass');
    for (const value of [{}, [], { issues: [] }, { robot: asset([]) }, { robot: asset({ feature: {} }) }]) {
        assert.throws(() => readSimReadyReport(value), /invalidReport/);
    }
});
