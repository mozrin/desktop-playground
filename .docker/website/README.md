# Website

The build stage installs locked development dependencies, checks TypeScript and copies the desktop assets. The runtime runs as the Node user and serves the compiled desktop on port 3000 inside the Compose network. The health check requests `/healthz`.

by-dolly
