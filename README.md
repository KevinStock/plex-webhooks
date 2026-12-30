# Plex Webhooks

This project allows you to control LIFX lights through Plex webhooks. It listens for events from Plex and adjusts the lighting based on the event type (play, pause, stop) and the device that triggered the event.

You can run it in a container (recommended) or directly with Node.js. Both use the same settings.

## Before you start

You need:

- Your Plex server's address, such as `http://192.168.1.10:32400`. Use its network address, not `localhost`.
- A [Plex token](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/).
- A [LIFX token](https://cloud.lifx.com/settings).
- The name of the LIFX group to control.

Clone this repository to a folder that no web server can read. On a Synology NAS, don't use `/volume1/web`: Synology's web server can read any file in it, whatever its permissions.

## Settings

Copy the example settings, then create one file for each token:

```bash
cp .env.example .env
mkdir -m 700 secrets
(umask 077; read -rsp 'Plex token: ' t && printf '%s' "$t" > secrets/plex_token; echo)
(umask 077; read -rsp 'LIFX token: ' t && printf '%s' "$t" > secrets/lifx_token; echo)
```

The last two commands ask for the token, so it isn't shown or saved in your shell history. Git ignores `.env` and `secrets/`, and neither is copied into the container image.

Then edit `.env`:

| Setting | Description |
|---|---|
| `PLEX_ADDRESS` | Full address of your Plex server |
| `DEVICE_PAIRS` | Devices to control, as JSON on one line (see below) |
| `PLEX_TOKEN_FILE`, `LIFX_TOKEN_FILE` | Files holding the tokens, when running directly |
| `SECRETS_DIR` | Folder holding `plex_token` and `lifx_token`, for the container |
| `PUID`, `PGID` | User and group that own the token files, for the container. Run `id -u` and `id -g` to find yours. |
| `HOST_PORT` | Port to use on this computer, for the container. Defaults to 3101. |
| `TZ` | Time zone for the container's log, such as `America/Chicago` |

When running directly, you can also set `PORT` to change the port, and `PLEX_TOKEN` and `LIFX_TOKEN` instead of the files. The files are safer, because other tools can display environment variables.

### Devices

Each device pairs a Plex player with a LIFX group. `lightActionOnStop` is `on` or `off`.

```bash
DEVICE_PAIRS='[{"PlexDeviceUUID":"your-device-uuid","LifXGroup":"Living Room","lightActionOnStop":"off"}]'
```

To find a player's UUID, start the app with `DEVICE_PAIRS='[]'`, set up the webhook in Plex, and play something. The log shows the player's name and UUID. Add it to `.env`, then start the app again.

## Run in a container

You need Docker with Compose. Build and start it:

```bash
docker compose up -d --build
```

Check that it's running, and follow its log:

```bash
docker compose ps
docker compose logs -f
```

After changing `.env` or a token, apply it:

```bash
docker compose up -d --force-recreate
```

To update the app, Node.js and the system packages:

```bash
git pull && docker compose build --pull --no-cache && docker compose up -d
```

To stop and remove it, run `docker compose down`.

### Security

The container runs as an ordinary user with a read-only file system, no Linux capabilities, no way to gain privileges, and a memory limit. Tokens are mounted as files, so they aren't in the image or in `docker inspect`.

Plex webhooks have no password, so anyone who can reach the port can send events. Keep it on your home network, and don't forward it from your router.

## Run directly

You need Node.js 22.9 or later. Install the packages and start the app:

```bash
npm ci --omit=dev
npm start
```

`npm start` reads `.env` from this folder.

### Using config.json

You can use a `config.json` file instead of `.env`. Run `npm run setup` to create one. It contains your tokens, so keep it private. To store it somewhere else, set `PLEX_WEBHOOKS_CONFIG` to its full path for both `npm run setup` and `npm start`. If you use both, environment variables take priority.

## Set up Plex

In Plex, go to **Settings > Webhooks** and add the address of the computer running this app, such as `http://192.168.1.10:3101`. Webhooks need a Plex Pass. See [Plex's guide](https://support.plex.tv/articles/115002267687-webhooks/).

## Author

Kevin Stock - [kevin@kevinstock.net](mailto:kevin@kevinstock.net) - [http://www.kevinstock.net](http://www.kevinstock.net)

## License

This project is licensed under the MIT License.