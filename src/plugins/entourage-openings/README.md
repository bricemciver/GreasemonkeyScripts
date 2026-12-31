# Entourage Openings by Day

A userscript that shows which services have openings on a given day at the [Entourage Institute of Beauty](https://entouragebeauty.secbooking.guestvision.net/Booking) booking site

## What it does

The booking site makes you pick a service before it shows any times, so finding out what's open on a particular day means going back and forth for every service. This script does those lookups for you and lists the results by time, with the services available at each one.

## Features

- **Openings by time**: Pick a date and see every ticked service that has an opening, grouped by time and service type
- **Service filter**: Search the service list and tick only what you're interested in. Your ticks are remembered
- **Live results**: Openings appear as they're found, and you can stop and carry on later
- **One-click selection**: Click a service to open it on the booking page with the date and time already selected

## Installation

1. Install a userscript manager like [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/)
2. Download the userscript from <https://github.com/bricemciver/GreasemonkeyScripts/releases/latest/download/entourage-openings.user.js>

## How to Use

1. Open the [booking site](https://entouragebeauty.secbooking.guestvision.net/Booking) and look yourself up as usual
2. On the "Service Type" screen, click **See openings by day** at the bottom right
3. Tick the services you want, pick a date and press **Find openings**
4. Click a service to open it on the booking page, then press **Request Appointment** yourself. The script never does that for you

## Notes

- Each lookup takes about 5 seconds because the site is slow and only handles one at a time. The panel shows an estimate before you start.
- Don't use the booking site in another tab during a search. The site tracks one booking at a time, so the results could get mixed up.
- Results are kept until you reload the page. If a time has been taken since, you'll get a message when you click it.
