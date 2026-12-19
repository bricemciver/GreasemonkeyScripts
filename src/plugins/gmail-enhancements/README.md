# Gmail Enhancements

A userscript that brings some of the Gmail tweaks from the [Meru](https://github.com/zoidsh/meru) desktop app to Gmail in your browser.

## What it does

Meru is an Electron wrapper around Gmail. Many of its Gmail options are really CSS and DOM changes made inside the Gmail page, so they work just as well as a userscript. This script ports those options. Each one can be turned on or off from your userscript manager's menu.

## Features

| Option                              | Default | What it does                                                                                        |
| ----------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| Hide Gmail logo                     | Off     | Hides the Gmail logo in the top-left corner                                                         |
| Hide inbox footer                   | On      | Hides the storage/policy footer at the bottom of the message list                                   |
| Hide promotional banner             | On      | Hides promo banners above the message list (e.g. Google Workspace offers)                           |
| Hide Upgrade button                 | On      | Hides Gmail's Google One "Upgrade" button                                                           |
| Hide out-of-office banner           | Off     | Hides the banner Gmail shows while a vacation responder is on                                       |
| Reverse conversation (newest first) | Off     | Shows the newest message of a conversation at the top                                               |
| Always show trimmed content         | Off     | Expands quoted/trimmed text and removes the `•••` button                                            |
| Move attachments to top             | Off     | Moves a message's attachments above its body                                                        |
| Show sender icons                   | On      | Shows the sender domain's favicon next to each sender in the message list                           |
| Load clipped messages in full       | On      | When Gmail clips a long message ("[Message clipped] View entire message"), loads the rest in place  |
| Always compose in new window        | Off     | Clicking Compose opens a pop-out window (like Shift+click)                                          |
| Always reply/forward in pop-out     | Off     | The header reply arrow and the Reply/Forward links open the reply in a new window instead of inline |
| Close compose window after sending  | On      | Closes a pop-out compose window once a sent message can no longer be undone (see below)             |
| Warn about suspicious links         | On      | Before opening a link in an email, warns if it looks deceptive (see below)                          |

CSS options take effect as soon as you toggle them. Turning off "Move attachments to top" or "Load clipped messages in full" reloads Gmail, because those changes can't be undone in place.

## Closing the compose window after sending

A pop-out compose window stays open after you send, showing Gmail's "Message sent" notice. With this option on, a bar at the top of the window says it will close, and the window closes as soon as Gmail's Undo link goes away, which happens when your Undo Send period (5–30 seconds, set in Gmail's settings) runs out. Click **Close now** to close it straight away, or **Keep open** to leave it. Clicking Undo cancels the close, so you can edit the message and send it again.

## Clipped messages

Gmail cuts off message bodies over about 102 KB and shows a "View entire message" link that opens the message in a new tab. With this option on, the script loads that full version in the background and puts it in place of the clipped body. Images behave as they do in the rest of the message: if Gmail is holding back external images for that sender, the rest of the message holds them back too. If loading fails, Gmail's own link is left in place.

## Suspicious link warnings

Links in a message open normally unless something about the link itself looks deceptive. Then a dialog shows what's wrong and the real destination, and you can go back or open it anyway. The script warns when:

- the link's text shows one site (e.g. `www.paypal.com`) but the link goes to another;
- the address uses international characters that can imitate ordinary letters (punycode, e.g. a Cyrillic "а");
- the link goes to a bare IP address;
- the address hides its real site behind `name@` (e.g. `https://paypal.com@evil.example`).

This isn't a blocklist and doesn't know which sites are malicious. For that, turn on uBlock Origin's malware lists (**Filter lists → Malware protection, security**). The two work well together.

Tick "Don't warn again for …" in the dialog to stop warnings for a destination, for example a newsletter's click-tracking domain. The menu item **Forget link-check trusted domains** clears that list. Links opened from the right-click menu aren't checked.

## Installation

1. Install a userscript manager like [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/)
2. Download the userscript from <https://github.com/bricemciver/GreasemonkeyScripts/releases/latest/download/gmail-enhancements.user.js>

## How to Use

1. Open [Gmail](https://mail.google.com/)
2. Click your userscript manager's toolbar icon. Under **Gmail Enhancements**, click an option to toggle it (✅ on, ⬜ off)

## Notes

- Gmail uses obfuscated class names that change from time to time. If an option stops working, Gmail has probably changed its markup. Please [open an issue](https://github.com/bricemciver/GreasemonkeyScripts/issues).
- Sender icons are loaded from Google's public favicon service (`www.google.com/s2/favicons`), which receives each sender's domain name.
