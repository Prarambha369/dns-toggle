// Test-only helper: shows DNS Toggle with sample data and saves screenshots to /shots.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const wait = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

function shot(name) {
    return new Promise(resolve => {
        const stream = Gio.File.new_for_path(`/shots/${name}.png`)
            .replace(null, false, Gio.FileCreateFlags.NONE, null);
        const shooter = new Shell.Screenshot();
        shooter.screenshot(false, stream, (_o, res) => {
            try {
                shooter.screenshot_finish(res);
            } catch (e) {
                console.log(`dns-toggle-shots: ${name} failed: ${e}`);
            }
            stream.close(null);
            resolve();
        });
    });
}

export default class Shots extends Extension {
    enable() {
        this._run().catch(e => console.log(`dns-toggle-shots: ${e}`));
    }

    disable() {}

    async _run() {
        await wait(5000);
        const ind = Main.extensionManager.lookup('dns-toggle@misterbashyal')?.stateObj?._indicator;
        if (!ind)
            throw new Error('DNS Toggle is not running');
        ind._refresh = async () => {};
        ind._state = {
            conn: {name: 'Home Wi-Fi', uuid: 'demo', device: 'wlan0'},
            dns: {ipv4Method: 'auto', ipv6Method: 'auto', ipv4: ['1.1.1.1', '1.0.0.1'], ipv6: [], ignoreAuto: true},
            preset: 'cloudflare',
        };
        ind._render();

        const qs = Main.panel.statusArea.quickSettings;
        qs.menu.open();
        await wait(1500);
        await shot('quick-settings');
        ind._toggle.menu.open();
        await wait(1500);
        await shot('preset-menu');
        ind._toggle.menu.close();
        qs.menu.close();
        await wait(500);
        Main.extensionManager.openExtensionPrefs('dns-toggle@misterbashyal', '', {});
        await wait(8000);
        await shot('preferences');
        GLib.file_set_contents('/shots/done', '');
    }
}
