# Tunnel

Use a dedicated remotely managed Cloudflare Tunnel for this environment. Set its public hostname to the approved route and its HTTP origin to `http://desktop-playground_website:3000`. Supply the connector token through `TUNNEL_TOKEN` in the local `.env` file. The connector starts when the website passes its health check.

by-dolly
