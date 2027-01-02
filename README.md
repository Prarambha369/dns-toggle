<p align="center"><img src="assets/banner.png" alt="DNS Toggle" width="640"></p>

**DNS Toggle** is a GNOME Shell extension that adds a **DNS** toggle to Quick Settings.
Switch it on to use a public DNS, switch it off to go back to the DNS your router or ISP gives you.

<p align="center">
  <img src="assets/screenshots/preset-menu.png" alt="The DNS toggle in Quick Settings with its preset menu open" width="380">
  <img src="assets/screenshots/preferences.png" alt="The DNS Toggle preferences window" width="420">
</p>

- **One click**: the toggle uses your favourite DNS; off means automatic again.
- **Presets**: Automatic, Cloudflare, Google, AdGuard, NextDNS (with your ID) and your own servers, for IPv4 and IPv6.
- **Clear status**: the toggle shows which DNS is in use, and a small globe appears in the top bar while a custom DNS is on.
- **No root**: it changes the active Wi-Fi or Ethernet connection through NetworkManager, as your own user. No helper script, no `sudo`.
- **Command line too**: `dns-toggle on | off | status | --set <preset>` does the same from a terminal.

Works on GNOME 45 to 51 with NetworkManager (with or without systemd-resolved).

## Install

**From extensions.gnome.org** (once it is published): search for *DNS Toggle* in the Extension Manager app, or open its page on extensions.gnome.org and switch it on.

**From a zip** (a [release](https://github.com/Prarambha369/dns-toggle/releases) or the CI artifact):

```sh
gnome-extensions install --force dns-toggle@misterbashyal.shell-extension.zip
```

Then log out and back in (on Wayland GNOME Shell cannot restart in place), and run:

```sh
gnome-extensions enable dns-toggle@misterbashyal
```

**From source**:

```sh
git clone https://github.com/Prarambha369/dns-toggle
cd dns-toggle
./scripts/pack.sh     # builds dist/dns-toggle@misterbashyal.shell-extension.zip
gnome-extensions install --force dist/dns-toggle@misterbashyal.shell-extension.zip
```

## The `dns-toggle` command

The same switch for the terminal. It is not part of the extension zip; install it yourself:

```sh
install -Dm755 bin/dns-toggle ~/.local/bin/dns-toggle
```

```text
dns-toggle status          show the connection and the DNS it uses
dns-toggle on [preset]     use a custom DNS (default: the extension's choice, or cloudflare)
dns-toggle off             go back to automatic DNS
dns-toggle --set <preset>  auto | cloudflare | google | adguard | nextdns | custom
```

`nextdns` reads `NEXTDNS_ID`, `custom` reads `DNS_TOGGLE_SERVERS` (for example `"9.9.9.9 2620:fe::fe"`).
If those are not set, it uses the values saved in the extension's settings.

## Guide

Step-by-step help with pictures, each preset explained, troubleshooting and uninstalling: **[docs/GUIDE.md](docs/GUIDE.md)**.

## Development

```sh
npm ci
npm test                       # unit tests (lib/ and the CLI against a fake nmcli)
npm run lint                   # ESLint with GNOME Shell's own config
./scripts/smoke-test.sh 39 45  # load it in a headless GNOME Shell 45 and 51 (needs Docker)
SHOTS=assets/screenshots ./scripts/smoke-test.sh 45   # redo the store screenshots
```

## Support

Bugs and ideas: [issues](https://github.com/Prarambha369/dns-toggle/issues).
If DNS Toggle is useful to you, you can [sponsor the work on GitHub](https://github.com/sponsors/Prarambha369).

From the maker of [Battery Safety](https://github.com/Prarambha369/battery-safety).

License: GPL-2.0-or-later.
