// SPDX-License-Identifier: GPL-2.0-or-later
// DNS Toggle: switch between your network's DNS and a public DNS from Quick Settings.

import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {
    PRESETS, serversFor, pickConnection, parseConnectionDns, matchPreset,
    buildModifyArgv, presetName, friendlyError,
} from './lib/dns.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

const TITLE = 'DNS Toggle';
const DNS_FIELDS = 'ipv4.method,ipv4.ignore-auto-dns,ipv4.dns,ipv6.method,ipv6.ignore-auto-dns,ipv6.dns';
const NM = 'org.freedesktop.NetworkManager';

async function run(argv) {
    try {
        const proc = Gio.Subprocess.new(argv,
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        const [stdout, stderr] = await proc.communicate_utf8_async(null, null);
        return {
            ok: proc.get_successful(), status: proc.get_exit_status(),
            stdout: stdout ?? '', stderr: stderr ?? '',
        };
    } catch (e) {
        return {ok: false, status: -1, stdout: '', stderr: e.message};
    }
}

const DnsIndicator = GObject.registerClass(
class DnsIndicator extends SystemIndicator {
    _init(extension) {
        super._init();

        this._extension = extension;
        this._settings = extension.getSettings();
        this._state = null;
        this._busy = false;
        this._generation = 0;

        const gicon = Gio.FileIcon.new(extension.dir.resolve_relative_path('icons/dns-toggle-symbolic.svg'));

        // Panel icon: only shown while a custom DNS is in use, like the VPN icon.
        this._panelIcon = this._addIndicator();
        this._panelIcon.gicon = gicon;
        this._panelIcon.visible = false;

        this._toggle = new QuickMenuToggle({title: 'DNS', gicon, toggleMode: false});
        this._toggle.menu.setHeader(gicon, 'DNS', '');
        this._clickedId = this._toggle.connect('clicked', () => this._apply(
            this._toggle.checked ? 'auto' : this._settings.get_string('preset')));
        this._menuOpenId = this._toggle.menu.connect('open-state-changed', (_menu, open) => {
            if (open)
                this._refresh();
        });

        this._items = new Map();
        for (const id of ['auto', ...PRESETS.map(p => p.id)]) {
            const item = new PopupMenu.PopupMenuItem(id === 'auto' ? 'Automatic (network default)' : presetName(id));
            item.connect('activate', () => this._apply(id));
            this._toggle.menu.addMenuItem(item);
            this._items.set(id, item);
        }
        this._toggle.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._toggle.menu.addAction('DNS Settings', () => this._openPreferences());
        this.quickSettingsItems.push(this._toggle);

        this._settingsChangedId = this._settings.connect('changed', () => this._refresh());

        // Refresh when NetworkManager reports a change instead of polling.
        const bus = Gio.DBus.system;
        const queue = () => this._queueRefresh();
        this._dbusIds = [
            bus.signal_subscribe(NM, 'org.freedesktop.DBus.Properties', 'PropertiesChanged',
                '/org/freedesktop/NetworkManager', null, Gio.DBusSignalFlags.NONE, queue),
            bus.signal_subscribe(NM, `${NM}.Settings.Connection`, 'Updated',
                null, null, Gio.DBusSignalFlags.NONE, queue),
        ];

        this._render();
        this._refresh();
    }

    _config() {
        return {
            customServers: this._settings.get_string('custom-servers'),
            nextDnsId: this._settings.get_string('nextdns-id'),
        };
    }

    _queueRefresh() {
        if (this._refreshSourceId)
            return;
        this._refreshSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
            this._refreshSourceId = 0;
            this._refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _refresh() {
        // Refreshes can overlap (signals, menu open, after a switch); only the newest may render.
        const generation = ++this._generation;
        let state;
        const active = await run(['nmcli', '-t', '-f', 'NAME,UUID,TYPE,DEVICE', 'connection', 'show', '--active']);
        if (!active.ok) {
            state = {error: friendlyError(active.stderr, active.status)};
        } else {
            const conn = pickConnection(active.stdout);
            if (!conn) {
                state = {conn: null};
            } else {
                const r = await run(['nmcli', '-t', '-f', DNS_FIELDS, 'connection', 'show', 'uuid', conn.uuid]);
                if (this._destroyed)
                    return;
                if (r.ok) {
                    const dns = parseConnectionDns(r.stdout);
                    state = {conn, dns, preset: matchPreset(dns, this._config())};
                } else {
                    state = {error: friendlyError(r.stderr, r.status)};
                }
            }
        }
        if (this._destroyed || generation !== this._generation)
            return;
        this._state = state;
        this._render();
    }

    _render() {
        const s = this._state ?? {};
        const preset = s.conn ? s.preset : null;
        const on = Boolean(preset && preset !== 'auto');
        const config = this._config();

        let subtitle;
        if (this._busy)
            subtitle = 'Switching…';
        else if (s.error)
            subtitle = 'Unavailable';
        else if (this._state && !s.conn)
            subtitle = 'No connection';
        else
            subtitle = preset ? presetName(preset) : '';

        this._toggle.checked = on;
        this._toggle.subtitle = subtitle;
        this._toggle.menu.setHeader(this._panelIcon.gicon, 'DNS',
            s.error ?? (s.conn ? s.conn.name : 'Not connected'));
        this._panelIcon.visible = on;

        for (const [id, item] of this._items) {
            item.setOrnament(id === preset ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
            item.setSensitive(!this._busy);
            if (id === 'nextdns' || id === 'custom') {
                let ready = true;
                try {
                    serversFor(id, config);
                } catch {
                    ready = false;
                }
                item.label.text = ready ? presetName(id) : `${presetName(id)} (set up…)`;
            }
        }
    }

    async _apply(id) {
        if (this._busy)
            return;
        const conn = this._state?.conn;
        if (!conn) {
            Main.notify(TITLE, this._state?.error ?? 'Connect to a network first, then choose a DNS.');
            return;
        }

        let argv;
        try {
            argv = buildModifyArgv(conn.uuid, serversFor(id, this._config()), this._state.dns);
        } catch (e) {
            Main.notify(TITLE, e.message);
            if (id === 'nextdns' || id === 'custom')
                this._openPreferences();
            return;
        }
        if (id !== 'auto')
            this._settings.set_string('preset', id);

        this._busy = true;
        this._render();
        let result = await run(argv);
        if (result.ok && !this._destroyed) {
            // Reapply keeps the connection up; fall back to reconnecting if the device refuses.
            result = await run(['nmcli', 'device', 'reapply', conn.device]);
            if (!result.ok && !this._destroyed)
                result = await run(['nmcli', 'connection', 'up', 'uuid', conn.uuid]);
        }
        this._busy = false;
        if (this._destroyed)
            return;
        if (!result.ok)
            Main.notify(TITLE, `Could not switch DNS. ${friendlyError(result.stderr, result.status)}`);
        await this._refresh();
    }

    _openPreferences() {
        Main.panel.statusArea.quickSettings.menu.close();
        this._extension.openPreferences();
    }

    destroy() {
        this._destroyed = true;
        if (this._refreshSourceId) {
            GLib.source_remove(this._refreshSourceId);
            this._refreshSourceId = 0;
        }
        for (const id of this._dbusIds)
            Gio.DBus.system.signal_unsubscribe(id);
        this._dbusIds = [];
        this._toggle.disconnect(this._clickedId);
        this._toggle.menu.disconnect(this._menuOpenId);
        this._settings.disconnect(this._settingsChangedId);
        this._settings = null;
        this.quickSettingsItems.forEach(item => item.destroy());
        this.quickSettingsItems = [];
        super.destroy();
    }
});

export default class DnsToggleExtension extends Extension {
    enable() {
        this._indicator = new DnsIndicator(this);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
