# Changelog

## 2.0

A rewrite for extensions.gnome.org.

- Quick Settings toggle with a preset menu instead of a separate top-bar button; the top-bar icon shows only while a custom DNS is on.
- Changes DNS with `nmcli` as the logged-in user. No `pkexec`, no hard-coded script path.
- All commands run asynchronously, so the shell never freezes. Updates when NetworkManager reports a change instead of polling every 20 seconds.
- IPv6 servers for every preset; new NextDNS and Custom presets; Preferences window for them.
- Errors are shown in plain words.
- Supports GNOME 45 to 50 (also loads on 51; listed once the extensions.gnome.org checker accepts it).
- Ships the `dns-toggle` command (`on`, `off`, `status`, `--set`) in `bin/`.
- New icon and artwork.

## 1

First version (GNOME 46, top-bar button calling a local `dns-toggle` script).
