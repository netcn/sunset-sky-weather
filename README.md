# Sunset Sky Weather

Source for [sky.netcn.org](https://sky.netcn.org/), a sunset, sunrise, star and
moon observing guide covering 518 Chinese cities and scenic areas. Static
HTML/CSS/JS; weather data is fetched directly from public APIs in the browser.

## Structure

- `index.html` — home and city search.
- `city/` — published city pages.
- `assets/js/` — scoring, astronomy, data sources and city page logic.
- `events/` — astronomy event pages.
- `shell/` — shared navigation and theme assets.

## Build

The published site is static. City pages are pre-generated; serve the directory
with any static server. Live weather requests are made by the browser.

## License

- Content (city guides, event pages, text): CC BY 4.0.
- Code (HTML/CSS/JS): MIT.

Commercial use, modification and redistribution are allowed with credit to
**netcn.org**, a link to <https://netcn.org/> and the CC BY 4.0 license. See
`LICENSING.md`.

Open-source entry point:
<https://github.com/netcn/open-web-tools-templates>
