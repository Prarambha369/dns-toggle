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

// area: [x, y, width, height] in stage pixels, or 'window' for the focused window.
function shot(name, area) {
    return new Promise(resolve => {
        const stream = Gio.File.new_for_path(`/shots/${name}.png`)
            .replace(null, false, Gio.FileCreateFlags.NONE, null);
        const shooter = new Shell.Screenshot();
        const done = (_o, res) => {
            try {
                if (area === 'window')
                    shooter.screenshot_window_finish(res);
                else
                    shooter.screenshot_area_finish(res);
            } catch (e) {
                console.log(`dns-toggle-shots: ${name} failed: ${e}`);
            }
            stream.close(null);
            resolve();
        };
        if (area === 'window')
            shooter.screenshot_window(true, false, stream, done);
        else
            shooter.screenshot_area(...area.map(Math.round), stream, done);
    });
}

// The top bar's right end plus the Quick Settings menu, with some margin.
function menuArea(menu) {
    const [x, y] = menu.box.get_transformed_position();
    const [, h] = menu.box.get_transformed_size();
    const width = global.stage.width;
    const left = Math.max(0, x - 48);
    return [left, 0, width - left, Math.min(global.stage.height, y + h + 48)];
}

export default class Shots extends Extension {
    enable() {
        this._run().catch(e => console.log(`dns-toggle-shots: ${e}`));
    }

    disable() {}

    async _run() {
        await wait(5000);
        Main.overview.hide();
        Main.messageTray.getSources().forEach(source => source.destroy());
        await wait(1500);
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
        await shot('quick-settings', menuArea(qs.menu));
        ind._toggle.menu.open();
        await wait(1500);
        await shot('preset-menu', menuArea(qs.menu));
        ind._toggle.menu.close();
        qs.menu.close();
        await wait(500);
        Main.extensionManager.openExtensionPrefs('dns-toggle@misterbashyal', '', {});
        await wait(8000);
        await shot('preferences', 'window');
        GLib.file_set_contents('/shots/done', '');
    }
}
