// Run with: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';

import {
    isIPv6, parseServers, nextDnsServers, serversFor, splitTerse, pickConnection,
    parseConnectionDns, matchPreset, buildModifyArgv, friendlyError,
} from '../lib/dns.js';

const ACTIVE = [
    'lo:11111111-1111-1111-1111-111111111111:loopback:lo',
    'docker0:22222222-2222-2222-2222-222222222222:bridge:docker0',
    'tailscale0:33333333-3333-3333-3333-333333333333:tun:tailscale0',
    'Cafe\\: Guest:44444444-4444-4444-4444-444444444444:802-11-wireless:wlp2s0',
].join('\n');

const CF_DNS = [
    'ipv4.method:auto',
    'ipv4.ignore-auto-dns:yes',
    'ipv4.dns:1.1.1.1,1.0.0.1',
    'ipv6.method:auto',
    'ipv6.ignore-auto-dns:yes',
    'ipv6.dns:2606\\:4700\\:4700\\:\\:1111,2606\\:4700\\:4700\\:\\:1001',
].join('\n');

test('isIPv6 accepts real addresses and rejects junk', () => {
    for (const ok of ['::1', '2606:4700:4700::1111', '2a10:50c0::ad1:ff', '1:2:3:4:5:6:7:8'])
        assert.ok(isIPv6(ok), ok);
    for (const bad of ['1.1.1.1', ':::', '1::2::3', '12345::', 'g::1', '1:2:3:4:5:6:7'])
        assert.ok(!isIPv6(bad), bad);
});

test('parseServers splits families and names the bad entry', () => {
    assert.deepEqual(parseServers(' 9.9.9.9, 2620:FE::FE;149.112.112.112 '),
        {ipv4: ['9.9.9.9', '149.112.112.112'], ipv6: ['2620:fe::fe']});
    assert.throws(() => parseServers('1.1.1.1 dns.google'), /"dns.google" is not an IP address/);
    assert.throws(() => parseServers('256.1.1.1'), /not an IP/);
});

test('NextDNS ID is encoded in the IPv6 addresses', () => {
    assert.deepEqual(nextDnsServers('ABC123').ipv6, ['2a07:a8c0::ab:c123', '2a07:a8c1::ab:c123']);
    assert.throws(() => nextDnsServers(''), /NextDNS ID/);
    assert.throws(() => serversFor('custom', {customServers: ' '}), /custom DNS servers/);
    assert.equal(serversFor('auto'), null);
});

test('splitTerse handles escaped colons', () => {
    assert.deepEqual(splitTerse('a\\:b:c:d\\\\e'), ['a:b', 'c', 'd\\e']);
});

test('pickConnection skips loopback, bridges and tunnels', () => {
    assert.deepEqual(pickConnection(ACTIVE), {
        name: 'Cafe: Guest', uuid: '44444444-4444-4444-4444-444444444444',
        type: '802-11-wireless', device: 'wlp2s0',
    });
    assert.equal(pickConnection(ACTIVE.split('\n').slice(0, 3).join('\n')), null);
    assert.equal(pickConnection(''), null);
});

test('parseConnectionDns + matchPreset', () => {
    const cf = parseConnectionDns(CF_DNS);
    assert.deepEqual(cf.ipv6, ['2606:4700:4700::1111', '2606:4700:4700::1001']);
    assert.equal(matchPreset(cf), 'cloudflare');

    const auto = parseConnectionDns('ipv4.method:auto\nipv4.ignore-auto-dns:no\nipv4.dns:\nipv6.method:auto\nipv6.ignore-auto-dns:no\nipv6.dns:');
    assert.equal(matchPreset(auto), 'auto');

    // Extra servers added on top of the router's still count as automatic.
    assert.equal(matchPreset({...cf, ignoreAuto: false}), 'auto');
    // IPv6 disabled: only the IPv4 servers are stored.
    assert.equal(matchPreset({...cf, ipv6: []}), 'cloudflare');
    assert.equal(matchPreset({...cf, ipv4: ['9.9.9.9'], ipv6: []}), 'custom');
    assert.equal(matchPreset({...cf, ipv4: ['45.90.28.0', '45.90.30.0'], ipv6: []}, {nextDnsId: 'abc123'}), 'nextdns');
});

test('buildModifyArgv sets and clears both families', () => {
    const dns = {ipv4Method: 'auto', ipv6Method: 'auto'};
    assert.deepEqual(buildModifyArgv('U', serversFor('google'), dns), [
        'nmcli', 'connection', 'modify', 'uuid', 'U',
        'ipv4.dns', '8.8.8.8,8.8.4.4', 'ipv4.ignore-auto-dns', 'yes',
        'ipv6.dns', '2001:4860:4860::8888,2001:4860:4860::8844', 'ipv6.ignore-auto-dns', 'yes',
    ]);
    assert.deepEqual(buildModifyArgv('U', null, {ipv4Method: 'auto', ipv6Method: 'ignore'}), [
        'nmcli', 'connection', 'modify', 'uuid', 'U', 'ipv4.dns', '', 'ipv4.ignore-auto-dns', 'no',
    ]);
});

test('friendlyError uses plain words', () => {
    assert.match(friendlyError('Error: Failed to modify connection: Insufficient privileges', 1), /did not allow/);
    assert.match(friendlyError('Error: NetworkManager is not running.', 8), /not running/);
    assert.equal(friendlyError('Error: unknown device wlx0.', 10), 'unknown device wlx0.');
});

test('never leaves a connection without DNS; matches on IPv6-only', () => {
    assert.throws(() => buildModifyArgv('U', {ipv4: [], ipv6: ['2620:fe::fe']},
        {ipv4Method: 'auto', ipv6Method: 'disabled'}), /turned off/);
    assert.throws(() => buildModifyArgv('U', null, {ipv4Method: 'manual', ipv6Method: 'disabled'}), /fixed IP/);
    assert.equal(buildModifyArgv('U', serversFor('google'), {ipv4Method: 'auto', ipv6Method: 'link-local'}).length, 9);
    assert.equal(matchPreset({
        ipv4Method: 'disabled', ipv6Method: 'auto', ipv4: [],
        ipv6: ['2001:4860:4860::8888', '2001:4860:4860::8844'], ignoreAuto: true,
    }), 'google');
});
