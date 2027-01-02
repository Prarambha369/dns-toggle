// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {PRESETS, parseServers, isNextDnsId} from './lib/dns.js';

const REPO = 'https://github.com/Prarambha369/dns-toggle';

export default class DnsTogglePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'DNS', icon_name: 'network-workgroup-symbolic'});
        window.add(page);

        // Quick toggle
        const toggleGroup = new Adw.PreferencesGroup({
            title: 'Quick Toggle',
            description: 'Switching the toggle off always returns to your network\'s own DNS.',
        });
        page.add(toggleGroup);
        const combo = new Adw.ComboRow({
            title: 'Toggle turns on',
            subtitle: 'Also changes when you pick a DNS from the menu',
            model: Gtk.StringList.new(PRESETS.map(p => p.name)),
        });
        const syncCombo = () => {
            combo.selected = Math.max(0, PRESETS.findIndex(p => p.id === settings.get_string('preset')));
        };
        syncCombo();
        combo.connect('notify::selected', () => settings.set_string('preset', PRESETS[combo.selected].id));
        const presetChangedId = settings.connect('changed::preset', syncCombo);
        window.connect('close-request', () => settings.disconnect(presetChangedId));
        toggleGroup.add(combo);

        // Custom servers
        const customGroup = new Adw.PreferencesGroup({
            title: 'Custom DNS',
            description: 'IPv4 and IPv6 addresses, separated by spaces or commas. Example: 9.9.9.9 149.112.112.112 2620:fe::fe',
        });
        page.add(customGroup);
        customGroup.add(this._entry(window, settings, 'custom-servers', 'Servers', text => {
            const s = parseServers(text);
            if (text.trim() && s.ipv4.length + s.ipv6.length === 0)
                throw new Error('Add at least one server');
            return [...s.ipv4, ...s.ipv6].join(' ');
        }));

        // NextDNS
        const nextGroup = new Adw.PreferencesGroup({
            title: 'NextDNS',
            description: 'Your configuration ID is on the Setup page at my.nextdns.io. On IPv4-only networks, also turn on "Link IP" there so NextDNS knows it is you.',
        });
        page.add(nextGroup);
        nextGroup.add(this._entry(window, settings, 'nextdns-id', 'Configuration ID', text => {
            text = text.trim().toLowerCase();
            if (text && !isNextDnsId(text))
                throw new Error('A NextDNS ID has 6 letters and numbers, like abc123');
            return text;
        }));

        // About
        const aboutGroup = new Adw.PreferencesGroup({title: 'About'});
        page.add(aboutGroup);
        aboutGroup.add(new Adw.ActionRow({
            title: 'DNS Toggle',
            subtitle: `Version ${this.metadata['version-name'] ?? this.metadata.version}`,
        }));
        aboutGroup.add(this._link(window, 'Guide and source code', `${REPO}#readme`));
        aboutGroup.add(this._link(window, 'Report a problem', `${REPO}/issues`));
    }

    _entry(window, settings, key, title, validate) {
        const row = new Adw.EntryRow({title, show_apply_button: true, text: settings.get_string(key)});
        row.connect('changed', () => row.remove_css_class('error'));
        row.connect('apply', () => {
            try {
                const value = validate(row.text);
                settings.set_string(key, value);
                row.text = value;
                window.add_toast(new Adw.Toast({title: value ? 'Saved' : 'Cleared'}));
            } catch (e) {
                row.add_css_class('error');
                window.add_toast(new Adw.Toast({title: e.message}));
            }
        });
        return row;
    }

    _link(window, title, uri) {
        const row = new Adw.ActionRow({title, subtitle: uri.replace(/^https:\/\//, ''), activatable: true});
        row.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
        row.connect('activated', () => new Gtk.UriLauncher({uri}).launch(window, null, null));
        return row;
    }
}
