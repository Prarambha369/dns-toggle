# DNS Toggle guide

<img src="../assets/logo-128.png" alt="" width="64" align="right">

DNS turns names like `example.com` into addresses. Normally your router or
internet provider picks the DNS server for you. DNS Toggle lets you switch to
a public DNS (faster, more private, or with ad blocking) and back, in one click.

## 1. Install

1. Install the extension from extensions.gnome.org, or from a zip:
   `gnome-extensions install --force dns-toggle@misterbashyal.shell-extension.zip`
2. Log out and log back in.
3. Turn it on in the **Extensions** app, or run `gnome-extensions enable dns-toggle@misterbashyal`.

You need NetworkManager (every standard GNOME system has it).

## 2. First use

Open Quick Settings (the top-right corner of the screen). You will see a new **DNS** button.

![The DNS button in Quick Settings](../assets/screenshots/quick-settings.png)

- **Click the button** to switch between *Automatic* and your chosen DNS (Cloudflare at first).
- **Click the arrow** next to it to pick a different DNS. The one you pick becomes the new default for the button.
- While a custom DNS is on, a small **globe** shows in the top bar.

![The preset menu, with Cloudflare picked](../assets/screenshots/preset-menu.png)

The menu header shows the connection being changed (for example *Home Wi-Fi*).
DNS Toggle only changes that connection: other Wi-Fi networks keep their own settings.

## 3. The presets

| Preset | Servers | Good for |
|---|---|---|
| **Automatic** | whatever your router or ISP gives you | captive portals, work or school networks, a Pi-hole on your router |
| **Cloudflare** | 1.1.1.1, 1.0.0.1 (+ IPv6) | speed and privacy |
| **Google** | 8.8.8.8, 8.8.4.4 (+ IPv6) | a reliable fallback |
| **AdGuard** | 94.140.14.14, 94.140.15.15 (+ IPv6) | blocking ads and trackers for every app |
| **NextDNS** | your own NextDNS profile | your own block lists and logs |
| **Custom** | any servers you type in | Quad9, a home Pi-hole, anything else |

### NextDNS and Custom

These two need setting up first. Choose **DNS Settings** at the bottom of the menu
(or open DNS Toggle in the Extensions app):

![The DNS Toggle settings window](../assets/screenshots/preferences.png)

- **NextDNS**: copy the 6-character ID from the *Setup* page at my.nextdns.io, paste it, and press the check mark.
  On networks without IPv6, also turn on *Link IP* on that NextDNS page, or NextDNS cannot tell the queries are yours.
- **Custom DNS**: type one or more IPv4 or IPv6 addresses, separated by spaces, for example
  `9.9.9.9 149.112.112.112 2620:fe::fe`, and press the check mark.
- **Toggle turns on**: which DNS the one-click button uses.

If you choose NextDNS or Custom before setting them up, DNS Toggle tells you and opens this window.

## 4. From the terminal

Install the command once: `install -Dm755 bin/dns-toggle ~/.local/bin/dns-toggle` (from the source folder).

```sh
dns-toggle status           # which connection, which DNS
dns-toggle on               # your chosen DNS
dns-toggle --set adguard    # a specific preset
dns-toggle off              # back to automatic
```

## 5. Troubleshooting

**"NetworkManager did not allow this change."**
Your account is not allowed to edit network connections. On most systems the
logged-in desktop user is; on some, GNOME asks for your password instead. An
administrator can allow it, or use an admin account.

**The toggle says "No connection".**
DNS Toggle manages Wi-Fi, Ethernet, mobile broadband and similar connections.
It ignores VPNs, Docker bridges and Tailscale. Connect to a network first.

**The toggle says "Unavailable".**
NetworkManager is not running, or `nmcli` is missing. Install NetworkManager.

**I switched, but websites still use the old DNS.**
Browsers can use their own "secure DNS" (DNS over HTTPS) and ignore the system.
Turn that off in the browser's privacy settings if you want the system DNS to apply.
Also, a VPN (like Tailscale with MagicDNS) can set its own DNS for its traffic.

**A hotel or airport Wi-Fi login page does not open.**
Switch to **Automatic**, log in, then switch back.

**How do I check what is really in use?**
Run `resolvectl status` (with systemd-resolved) or `dns-toggle status`.

## 6. Uninstall

1. Switch the toggle **off** first, so the connection goes back to automatic DNS.
2. Remove the extension in the Extensions app, or run
   `gnome-extensions uninstall dns-toggle@misterbashyal`.
3. If you installed the command: `rm ~/.local/bin/dns-toggle`.

If you removed it while a custom DNS was on, run `dns-toggle off` or set
*DNS* back to *Automatic* in GNOME Settings > Wi-Fi (or Network) > your connection > IPv4 and IPv6.

## Help

Report problems at https://github.com/Prarambha369/dns-toggle/issues.
