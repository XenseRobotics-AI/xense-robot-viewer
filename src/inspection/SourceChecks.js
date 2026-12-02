// Exact publisher/repository pairs. A manifest and a matching local digest
// alone do not authenticate the publisher or a derived assembly.
const publishers = {
    flexiv: ['flexivrobotics/flexiv_description'],
    franka: ['frankarobotics/franka_description', 'frankaemika/franka_description'],
    elite: ['eliterobots/elite_robots_cs_ros2_description'],
    wuji: ['wuji-technology/wuji-description'],
    brainco: ['braincotech/brainco-description'],
    sharpa: ['sharpa-robotics/sharpa-urdf-usd-xml'],
    robotiq: ['robotiq/robotiq-ros', 'robotiq/ros'],
    dh_robotics: ['dh-robotics/dh_gripper_ros'],
    taccap: ['xenserobotics-ai/xtac-umi-description'],
    intel: ['realsenseai/realsense-ros', 'intelrealsense/realsense-ros'],
    universalrobots: ['universalrobots/universal_robots_ros2_description'],
};
const modelFamilies = [
    [/^(?:franka|panda|fr3)(?:$|[_. -])/i, 'franka'],
    [/^(?:flexiv|(?:comp_)?rizon4[rs]?)(?:$|[_. -])/i, 'flexiv'],
    [/^(?:elite|cs66)(?:$|[_. -])/i, 'elite'],
    [/^(?:intel[_. -])?realsense(?:$|[_. -])/i, 'intel'],
    [/^ur(?:3|5|7|8|10|12|15|16|18|20|30)e?(?:$|[_. -])/i, 'universalrobots'],
];
function githubRepository(value) {
    try {
        const url = new URL(String(value).replace(/^git@github\.com:/i, 'https://github.com/'));
        if (url.hostname !== 'github.com' || url.port || url.username || url.password) return null;
        return url.pathname.replace(/^\/|\/$/g, '').replace(/\.git$/i, '').toLowerCase();
    } catch { return null; }
}

export function checkSources(provenance, model, add) {
    const checks = [];
    if (!provenance) return checks;
    if (!provenance.records.length) add('info', 'sourceUnknown', provenance.path, '', null);
    for (const item of [...provenance.records, ...provenance.components]) {
        const subject = item.instance || item.path;
        const id = String(item.assetId || item.data?.id || '');
        const category = item.category || item.data?.category;
        const brand = /^xense\.taccap(?:_|$)/i.test(id) ? 'taccap' : id.split('.')[0].toLowerCase();
        const fallbackBrand = !item.assetId && !item.data?.instances && modelFamilies.find(([pattern]) => pattern.test(model.name))?.[1];
        const publisher = Object.hasOwn(publishers, brand) ? publishers[brand] : publishers[fallbackBrand];
        const product = ['robots','hands','grippers','sensors'].includes(category);
        // A mount made for a Franka arm is a different product. Camera assets
        // in the local catalogue may be filed under mounts.
        if (product || (!category && !item.data?.instances) || /^intel\.realsense/i.test(id)) {
            const repo = item.source?.repository || item.source?.url;
            const status = !repo || !publisher ? 'unknown' : publisher.includes(githubRepository(repo)) ? 'matched' : 'review';
            checks.push({ subject, assetId: id, repository: repo || null, expectedRepositories: publisher || [], status });
            if (status === 'unknown') add('info', 'sourceUnknown', subject, [id,repo].filter(Boolean).join(' · '), null);
            else if (status === 'review') {
                add('warning', 'sourceReview', subject, `${repo} · ${publisher.map(r => 'github.com/' + r).join(' / ')}`, null);
            } else if (!(item.source.revision || item.source.version || item.source.commit || item.source.tag)) {
                add('info', 'sourceUnpinned', subject, repo, null);
            }
        }
        const record = item.massRecord;
        if (record && (!record.hasCOM || !record.hasInertia)) {
            const owner = model.links.has(record.link) ? record.link : null;
            const urdfMass = owner && model.links.get(owner).inertial;
            const comparison = urdfMass?.sourceValidity?.mass !== false && Number.isFinite(urdfMass?.mass)
                ? ` · URDF ${Number((urdfMass.mass * 1000).toPrecision(7))} g` : '';
            add('info', 'massEvidence', owner || subject, `${Number((record.massKg * 1000).toPrecision(7))} g${comparison} · ${record.path}`, owner);
        }
    }
    for (const record of [...provenance.records, ...provenance.checksums, ...provenance.components]) {
        if (record.status === 'modified') add('error', 'sourceModified', record.instance || record.path, record.expected, null);
    }
    return checks;
}
