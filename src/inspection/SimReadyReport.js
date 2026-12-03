// Foundation 2026.10 serializes requirement lists as Python lists of rule IDs
// and the accompanying diagnostic map as a JSON string.
function ids(value) {
    return Array.isArray(value) ? value : (String(value || '').match(/[\w.-]+/g) || []);
}

export function readSimReadyReport(raw) {
    if (!raw || Array.isArray(raw) || typeof raw !== 'object' || !Object.keys(raw).length) throw new Error('invalidReport');
    return Object.entries(raw).map(([asset, result]) => {
        if (typeof result?.profile_id !== 'string' || typeof result.profile_version !== 'string'
            || !result.features_summary || typeof result.features_summary !== 'object'
            || Array.isArray(result.features_summary)) throw new Error('invalidReport');
        const features = Object.entries(result.features_summary);
        const findings = new Map();
        let failed = false;
        for (const [name, data] of features) {
            if (typeof data?.passed !== 'boolean' || (data.blocking_failure != null && typeof data.blocking_failure !== 'boolean')) throw new Error('invalidReport');
            // Match simready.validate.is_blocking_failure, including reports predating the flag.
            const blocking = !data.passed && (data.blocking_failure ?? ('failing requirements' in data || !('optional requirements' in data)));
            failed ||= blocking;
            let messages = data.requirement_messages || {};
            if (typeof messages === 'string') messages = JSON.parse(messages);
            const record = (id, blocking) => {
                if (!findings.has(id)) findings.set(id, { id, blocking, features: new Set(), messages: new Set() });
                const item = findings.get(id);
                item.blocking ||= blocking;
                item.features.add(name);
                const detail = messages[id];
                for (const message of Array.isArray(detail) ? detail : detail ? [detail] : []) item.messages.add(String(message));
            };
            const required = ids(data['failing requirements']);
            const optional = ids(data['optional requirements']);
            required.forEach(id => record(id, blocking));
            optional.forEach(id => record(id, false));
            if (!data.passed && !required.length && !optional.length) record(name, blocking);
        }
        return { asset, profile: result.profile_id, version: result.profile_version, validator: result.simready_validate_version,
            verdict: features.length ? (failed ? 'fail' : 'pass') : 'noCoverage',
            findings: [...findings.values()].sort((a, b) => Number(b.blocking) - Number(a.blocking) || a.id.localeCompare(b.id)) };
    });
}
