# Desktop Playground containers

Use Docker Compose from the repository root. The `website` and `tunnel` services share the private `appnet` network. Copy `.env.example` to `.env` and set the project tunnel token before running `docker compose up -d --build`. Check both services with `docker compose ps`.

The browser service runs Desktop view on its own network. The website communicates with it over a local socket. Only the website receives requests from the tunnel.

by-dolly
