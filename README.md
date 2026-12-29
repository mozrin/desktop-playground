# Desktop Playground

An interactive desktop showcase for [windows.mozrin.com](https://windows.mozrin.com). The workbench, calculator, solitaire, Notepad and File Explorer run in the browser. Notes and preferences stay in local browser storage.

The [Desktop Playground wiki](https://github.com/mozrin/desktop-playground/wiki) includes a quick tour, app guides and setup instructions.

## Run the site

Copy `.env.example` to `.env` and supply the dedicated Cloudflare Tunnel token. Configure the approved hostname to route to `http://desktop-playground_website:3000`. Run `docker compose up -d --build` and check `docker compose ps`. The Node website serves `/healthz` on the internal network.

The [container guide](.docker/README.md) covers the services. Each app has its own folder in `src/desktop`. Shared window controls and the sandbox drive live in `src/desktop/shared`. The build compiles the desktop and the Node server, then copies the static files from `public` into `dist/desktop`.

by-dolly
