# Nido Apps for Desktop and Browser

The dashboard for Windows and Mac, plus the web apps for your browser.

![Dashboard](docs/images/dashboard.jpg)

| Folder | What it is |
| --- | --- |
| `apps/Nido/` | Dashboard and wall mode, as an app for Windows and Mac |
| `apps/Control/` | Remote for your phone, in the browser |
| `apps/Photos/` | Photos in the browser |
| `apps/Files/` | Files in the browser |
| `apps/Media/` | Movies, shows and music in the browser |
| `packages/` | Copy from nido-server. Make changes there, then run `npm run sync:shared` |
| `scripts/` | Helpers: collect the web apps, sync `packages/` |

[nido-app-android](https://github.com/nidohome/nido-app-android) shows the interfaces from `apps/Nido/` and `apps/Control/` in its Android apps and needs this folder next to it.

## Run

You need [Node.js 24](https://nodejs.org) and a running [Nido Server](https://github.com/nidohome/nido-server).

```
npm ci
npm run dev                      dashboard as a desktop app
npm run dev -w @nido/photos      one web app with live preview
npm run build                    build everything
npm run typecheck                check types
npm run build:exe -w @nido/dashboard     Windows app
npm run build:mac -w @nido/dashboard     Mac app
```

**In the browser through the Nido Server:** `npm run web` collects the web apps in `web/`. Then start the server with `NIDO_WEB="$PWD/../nido-app-desktop/web" npm start`.

## Contributing

Bug reports, plugins, themes, code and test reports are welcome. The [contributing guide](https://github.com/nidohome/.github/blob/main/CONTRIBUTING.md) shows how to start, and you can reach us on [Discord](https://discord.gg/mFAbaxENmp).

## License

[AGPL-3.0](LICENSE), © 2026 Mio and Sandro. Anyone may use, change and share Nido. If you share a modified version or run it for others, you have to publish your code too. Third-party components keep their own licenses. The name and logo are not included.
