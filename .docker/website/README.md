# Website

The build stage installs locked development dependencies, checks TypeScript and copies the desktop assets. The runtime runs as the Node user and serves the compiled desktop on port 3000 inside the Compose network. The health check requests `/healthz`.

The website stores user profiles and active multiplayer matches in the named Compose volume mounted at `/app/profiles`. Keep the volume when replacing the container. The server keeps chat deliveries and presence in memory.

by-dolly
