# Desktop Playground

Open [Desktop Playground](https://desktop-playground.mozrin.com) to try a Windows-style desktop with Workbench, Calculator, Solitaire, Notepad, File Explorer and a tabbed Browser. Notes and preferences stay in local browser storage. The Browser opens public HTTPS sites in a temporary Firefox desktop view. Use **Embedded page** for sites that allow framing.

Draw in **Paint**, play **FreeCell** or **Minesweeper**, run a timer in **Clock**, format a note in **WordPad** or capture a clip in **Sound Recorder**. The [Desktop Playground wiki](https://github.com/mozrin/desktop-playground/wiki) includes a quick tour, app guides and setup instructions.

On the development desktop, select the globe beside the clock or on the welcome screen to choose a language. The desktop remembers your choice in this browser. The 20 catalogs in `public/locales` cover interface text. The build checks each translation against the English keys and placeholders.

Sign in with a username and share it with a friend. In **Chat**, enter their login ID to send a message or start a voice or video call. Messages stay in the open desktop and calls use direct WebRTC connections. Some networks block direct calls.

**Profile** saves your display name, location and bio in the server’s `profiles` volume. The browser remembers your account with a private token. Server profiles expire after 24 hours without desktop input. Leaving a tab open does not renew a profile. Expiry releases the name and ends associated matches but leaves browser-local files alone. Use **Delete user** to release your login ID before clearing browser data. Losing the token means losing access to that account.

Use **Save** in Paint or WordPad to store a drawing or formatted document in **Sandbox (S:)**. Open it again in **File Explorer**. Drag a file or folder onto a folder in the list or sidebar to move it with its contents. The virtual drive uses browser storage and keeps these files alongside folders and text notes.

Open **Games** to play Solitaire, FreeCell or Minesweeper. For **Chess** or **Checkers**, invite a second signed-in player by login ID. The server validates all turns and moves. Chess uses chess.js. Checkers uses mandatory captures, multiple jumps and kings. Accepted matches survive website restarts and expire after 24 hours without a move.

## Releases

Only the owner can initiate a major release. The release name stays with its major version. The build reads the current name from `RELEASE_NAME` and the version from `package.json`.

Select the version on the taskbar to open About and read the release history. For each release, prepend a heading such as `## Transom 1.3.0` and a bulleted list to `RELEASE_NOTES.md`. The build checks the current release and the order of older versions.

| Major | Release name |
| --- | --- |
| 1.x | Transom |
| 2.x | Jalousie |
| 3.x | Picture |
| 4.x | Bay |
| 5.x | Casement |
| 6.x | Palladian |

Integrate changes into `develop` by pull request. The development desktop runs on the workstation with a separate Cloudflare Tunnel. The owner promotes a verified candidate to `main` for production on BMAX4 at [desktop-playground.mozrin.com](https://desktop-playground.mozrin.com).

## Run the site

Copy `.env.example` to `.env` and supply the dedicated Cloudflare Tunnel token. Configure the approved hostname to route to `http://desktop-playground_website:3000`. Run `docker compose up -d --build` and check `docker compose ps`. The Browser worker runs on a separate network and provides the website with page images over a local socket. The Node website serves `/healthz` on the internal network.

The [container guide](.docker/README.md) covers the services. Each app has its own folder in `src/desktop`. Shared window controls and the sandbox drive live in `src/desktop/shared`. The build compiles the desktop and the Node server, then copies the static files from `public` into `dist/desktop`.

by-dolly
