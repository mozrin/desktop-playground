# Desktop view

The browser service runs Firefox in temporary contexts and returns images to the website over a Unix socket in the browser socket volume. The service has its own outbound network and no published ports. It receives no user profile files or tunnel credentials.

The worker accepts public HTTPS sites on port 443. Sessions close after inactivity or when the visitor closes the view. Each session starts with a clean browser profile.

by-dolly
