// The CLI runs against a fake nmcli that only records its arguments.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const CLI = fileURLToPath(new URL('../bin/dns-toggle', import.meta.url));

function withFakeNmcli(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'dns-toggle-test-'));
    const log = join(dir, 'calls');
    writeFileSync(join(dir, 'nmcli'), `#!/bin/sh
printf '%s\\n' "$*" >> "${log}"
case "$*" in
  *"connection show --active"*) printf 'lo:L:loopback:lo\\nHome\\\\: 5G:U-1:802-11-wireless:wlp2s0\\n' ;;
  *"connection show uuid"*) printf 'ipv4.method:auto\\nipv4.ignore-auto-dns:yes\\nipv4.dns:8.8.8.8,8.8.4.4\\nipv6.method:disabled\\nipv6.ignore-auto-dns:no\\nipv6.dns:\\n' ;;
esac
`);
    chmodSync(join(dir, 'nmcli'), 0o755);
    const run = (...args) => execFileSync(CLI, args, {
        encoding: 'utf8',
        env: {PATH: `${dir}:/usr/bin:/bin`, HOME: dir, DNS_TOGGLE_SERVERS: '9.9.9.9 2620:fe::fe', ...run.env},
    });
    try {
        fn(run, () => readFileSync(log, 'utf8').trim().split('\n'));
    } finally {
        rmSync(dir, {recursive: true});
    }
}

test('status reads the active uplink and matches the preset', () => {
    withFakeNmcli(run => {
        const out = run('status');
        assert.match(out, /Connection: Home: 5G \(wlp2s0\)/);
        assert.match(out, /DNS: Google \(8.8.8.8 8.8.4.4\)/);
    });
});

test('--set custom modifies only the IPv4 side when IPv6 is disabled, then reapplies', () => {
    withFakeNmcli((run, calls) => {
        run('--set', 'custom');
        const c = calls();
        assert.ok(c.includes('connection modify uuid U-1 ipv4.dns 9.9.9.9 ipv4.ignore-auto-dns yes'), c.join('\n'));
        assert.equal(c.at(-1), 'device reapply wlp2s0');
    });
});

test('off clears the servers; on defaults to cloudflare', () => {
    withFakeNmcli((run, calls) => {
        run('off');
        assert.ok(calls().includes('connection modify uuid U-1 ipv4.dns  ipv4.ignore-auto-dns no'));
        run('on');
        assert.ok(calls().includes('connection modify uuid U-1 ipv4.dns 1.1.1.1,1.0.0.1 ipv4.ignore-auto-dns yes'));
    });
});

test('bad preset fails before touching nmcli', () => {
    withFakeNmcli(run => {
        assert.throws(() => run('--set', 'nope'), /unknown preset/);
    });
});

test('custom servers that only fit a disabled family are refused', () => {
    withFakeNmcli((run, calls) => {
        run.env = {DNS_TOGGLE_SERVERS: '2620:fe::fe'};
        assert.throws(() => run('--set', 'custom'), /turned off/);
        assert.ok(!calls().some(c => c.includes('modify')));
    });
});
