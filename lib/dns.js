// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pure helpers with no GNOME imports, so they can be unit tested with node.
// bin/dns-toggle implements the same presets and rules in bash; keep them in sync.

export const PRESETS = [
    {
        id: 'cloudflare', name: 'Cloudflare',
        ipv4: ['1.1.1.1', '1.0.0.1'], ipv6: ['2606:4700:4700::1111', '2606:4700:4700::1001'],
    },
    {
        id: 'google', name: 'Google',
        ipv4: ['8.8.8.8', '8.8.4.4'], ipv6: ['2001:4860:4860::8888', '2001:4860:4860::8844'],
    },
    {
        id: 'adguard', name: 'AdGuard',
        ipv4: ['94.140.14.14', '94.140.15.15'], ipv6: ['2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
    },
    {id: 'nextdns', name: 'NextDNS'},
    {id: 'custom', name: 'Custom'},
];

// Connection types whose DNS we manage; skips loopback, bridges, VPNs and tunnels.
export const UPLINK_TYPES = new Set([
    '802-3-ethernet', '802-11-wireless', 'gsm', 'cdma', 'bond', 'vlan', 'team', 'pppoe', 'bluetooth',
]);

// Methods for which NetworkManager accepts DNS servers, and those that get DNS automatically.
const DNS_METHODS = new Set(['auto', 'dhcp', 'manual']);
const AUTO_METHODS = new Set(['auto', 'dhcp']);

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function isIPv4(s) {
    return IPV4.test(s);
}

export function isIPv6(s) {
    if (!/^[0-9a-f:]+$/i.test(s) || !s.includes(':'))
        return false;
    const halves = s.split('::');
    if (halves.length > 2)
        return false;
    const groups = halves.flatMap(h => h ? h.split(':') : []);
    if (groups.some(g => g.length < 1 || g.length > 4))
        return false;
    return halves.length === 2 ? groups.length < 8 : groups.length === 8;
}

/**
 * Split user text ("1.1.1.1, 2606:4700::1111 ...") into IPv4 and IPv6 lists.
 * Throws an Error with a plain-words message on the first bad entry.
 *
 * @param {string} text
 * @returns {{ipv4: string[], ipv6: string[]}}
 */
export function parseServers(text) {
    const ipv4 = [], ipv6 = [];
    for (const s of String(text ?? '').split(/[\s,;]+/).filter(Boolean)) {
        if (isIPv4(s))
            ipv4.push(s);
        else if (isIPv6(s))
            ipv6.push(s.toLowerCase());
        else
            throw new Error(`"${s}" is not an IP address`);
    }
    return {ipv4, ipv6};
}

export function isNextDnsId(id) {
    return /^[0-9a-f]{6}$/i.test(String(id ?? '').trim());
}

/**
 * NextDNS servers for a configuration ID. The IPv6 addresses carry the ID;
 * plain IPv4 only reaches your profile after you link your IP in the
 * NextDNS dashboard.
 *
 * @param {string} id
 */
export function nextDnsServers(id) {
    id = String(id ?? '').trim().toLowerCase();
    if (!isNextDnsId(id))
        throw new Error('Enter your 6-character NextDNS ID in DNS Toggle settings');
    const suffix = `${id.slice(0, 2)}:${id.slice(2)}`;
    return {
        ipv4: ['45.90.28.0', '45.90.30.0'],
        ipv6: [`2a07:a8c0::${suffix}`, `2a07:a8c1::${suffix}`],
    };
}

/**
 * The servers a preset applies, or null for "automatic".
 *
 * @param {string} id preset id or "auto"
 * @param {{customServers?: string, nextDnsId?: string}} config
 * @returns {{ipv4: string[], ipv6: string[]}|null}
 */
export function serversFor(id, config = {}) {
    if (id === 'auto')
        return null;
    if (id === 'nextdns')
        return nextDnsServers(config.nextDnsId);
    if (id === 'custom') {
        const servers = parseServers(config.customServers);
        if (servers.ipv4.length + servers.ipv6.length === 0)
            throw new Error('Add your custom DNS servers in DNS Toggle settings');
        return servers;
    }
    const preset = PRESETS.find(p => p.id === id);
    if (!preset)
        throw new Error(`Unknown preset "${id}"`);
    return {ipv4: [...preset.ipv4], ipv6: [...preset.ipv6]};
}

/**
 * Parse `nmcli -t` output: "key:value" lines, or rows of ":"-separated fields.
 *
 * @param {string} line
 */
export function splitTerse(line) {
    const fields = [''];
    for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\' && i + 1 < line.length)
            fields[fields.length - 1] += line[++i];
        else if (line[i] === ':')
            fields.push('');
        else
            fields[fields.length - 1] += line[i];
    }
    return fields;
}

/**
 * Pick the connection to manage from
 * `nmcli -t -f NAME,UUID,TYPE,DEVICE connection show --active`.
 * shortcut: takes the first uplink in nmcli's order; with two uplinks (e.g.
 * Wi-Fi and Ethernet) it may pick the one without the default route.
 *
 * @param {string} stdout
 */
export function pickConnection(stdout) {
    for (const line of String(stdout).split('\n')) {
        const [name, uuid, type, device] = splitTerse(line);
        if (uuid && device && UPLINK_TYPES.has(type))
            return {name, uuid, type, device};
    }
    return null;
}

/**
 * Parse `nmcli -t -f ipv4.method,ipv4.ignore-auto-dns,ipv4.dns,ipv6.* connection show UUID`.
 *
 * @param {string} stdout
 */
export function parseConnectionDns(stdout) {
    const kv = {};
    for (const line of String(stdout).split('\n')) {
        const i = line.indexOf(':');
        if (i > 0)
            kv[line.slice(0, i)] = splitTerse(line.slice(i + 1)).join(':');
    }
    const list = v => (v ?? '').split(/[,\s]+/).filter(Boolean).map(s => s.toLowerCase());
    return {
        ipv4Method: kv['ipv4.method'] ?? 'auto',
        ipv6Method: kv['ipv6.method'] ?? 'auto',
        ipv4: list(kv['ipv4.dns']),
        ipv6: list(kv['ipv6.dns']),
        ignoreAuto: kv['ipv4.ignore-auto-dns'] === 'yes' || kv['ipv6.ignore-auto-dns'] === 'yes',
    };
}

/**
 * Which preset the connection is on: "auto", a preset id, or "custom".
 *
 * @param {object} dns
 * @param {object} config
 */
export function matchPreset(dns, config = {}) {
    if (!dns.ignoreAuto || dns.ipv4.length + dns.ipv6.length === 0)
        return 'auto';
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    for (const {id} of PRESETS) {
        if (id === 'custom')
            continue;
        let s;
        try {
            s = serversFor(id, config);
        } catch {
            continue;
        }
        // A family that cannot hold DNS (e.g. IPv6 off) has an empty list; so may IPv6 on IPv4 setups.
        const ok4 = !DNS_METHODS.has(dns.ipv4Method) || same(dns.ipv4, s.ipv4);
        const ok6 = !DNS_METHODS.has(dns.ipv6Method) || dns.ipv6.length === 0 || same(dns.ipv6, s.ipv6);
        if (ok4 && ok6)
            return id;
    }
    return 'custom';
}

/**
 * argv for `nmcli connection modify` that applies `servers` (null = automatic).
 * Each family is only touched when its method allows DNS servers (not "disabled"/"ignore").
 * Throws when the result would leave the connection without any DNS.
 *
 * @param {string} uuid
 * @param {{ipv4: string[], ipv6: string[]}|null} servers
 * @param {object} dns
 */
export function buildModifyArgv(uuid, servers, dns) {
    const families = ['ipv4', 'ipv6'].filter(f => DNS_METHODS.has(dns[`${f}Method`]));
    if (servers && !families.some(f => servers[f].length))
        throw new Error('None of these DNS servers can be used: this connection has that IP version turned off.');
    if (!servers && !families.some(f => AUTO_METHODS.has(dns[`${f}Method`])))
        throw new Error('This connection uses a fixed IP address, so it has no automatic DNS. Pick a DNS instead.');
    const argv = ['nmcli', 'connection', 'modify', 'uuid', uuid];
    for (const f of families) {
        const list = servers?.[f] ?? [];
        argv.push(`${f}.dns`, list.join(','), `${f}.ignore-auto-dns`, list.length ? 'yes' : 'no');
    }
    return argv;
}

export function presetName(id) {
    return id === 'auto' ? 'Automatic' : PRESETS.find(p => p.id === id)?.name ?? id;
}

/**
 * Turn nmcli stderr into a short sentence for a notification.
 *
 * @param {string} stderr
 * @param {number} status
 */
export function friendlyError(stderr, status) {
    const text = String(stderr ?? '').trim();
    if (/not authorized|permission|insufficient privileges/i.test(text))
        return 'NetworkManager did not allow this change. Your account may need permission to edit network connections.';
    if (/NetworkManager is not running|could not create NMClient/i.test(text))
        return 'NetworkManager is not running, so DNS cannot be changed.';
    if (/No such file|not found/i.test(text) && status === -1)
        return 'nmcli was not found. DNS Toggle needs NetworkManager.';
    const last = text.split('\n').pop().replace(/^Error:\s*/, '');
    return last || `nmcli failed (exit status ${status})`;
}
