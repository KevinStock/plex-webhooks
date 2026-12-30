// Dependencies
const express = require('express');
const axios = require('axios');
const multer = require('multer');
const { getColor } = require('colorthief');
const app = express();
// Plex attaches a thumbnail to some events. It isn't used, so discard it instead of saving it.
const upload = multer({
  fileFilter: (req, file, cb) => cb(null, false)
});
// Set PLEX_WEBHOOKS_CONFIG to keep the config, which holds your tokens, outside the app's folder
const config = require(process.env.PLEX_WEBHOOKS_CONFIG || './config.json');
const logger = require('./utils/logger');
const { rgbToHex } = require('./utils/color');
const { isKnownDevice, getKeyByValue } = require('./utils/device');

// Initialize logger
logger();

// Add the artwork's main color to a light state.
// If the artwork can't be loaded, return the state without a color so the lights still change.
function addArtworkColor(image, state) {
  return Promise.resolve()
    .then(() => {
      if (!image) throw new Error('no artwork address');
      return axios.get(image, { responseType: 'arraybuffer', timeout: 10000 });
    })
    .then(response => getColor(Buffer.from(response.data)))
    .then(color => {
      const { r, g, b } = color.rgb();
      return { ...state, "color": rgbToHex(r, g, b) };
    })
    .catch(err => {
      console.log('Could not get artwork color, changing brightness only:', err && err.message || err);
      return state;
    });
}

// Get the title to show in the log
function getMediaTitle(metadata) {
  return metadata.grandparentTitle || metadata.title || 'unknown title';
}

// Get the address of the artwork, or undefined if the event has none
function getMediaImage(metadata) {
  if (metadata.live == '1') {
    return metadata.grandparentThumb;
  }
  const thumb = metadata.librarySectionType == 'movie' ? metadata.thumb : metadata.grandparentThumb;
  return thumb && config.PLEXADDRESS + thumb + '?X-Plex-Token=' + config.PLEXTOKEN;
}

// Send a state to a group of LIFX lights and log the result for each light
function setLights(lightGroup, state) {
  return axios({
    method: 'PUT',
    url: 'https://api.lifx.com/v1/lights/group:' + encodeURIComponent(lightGroup) + '/state',
    headers: {
      'Authorization': `Bearer ${config.LIFXAUTH}`
    },
    data: state
  })
    .then(response => {
      const results = response.data && response.data.results;
      if (!Array.isArray(results)) {
        console.log('Status Code: ', response.status);
        return;
      }
      results.forEach(item => {
        if (item.status == 'ok') {
          console.log('Request for item ' + item.label + ' was successful!');
        } else {
          console.log('Request for item ' + item.label + ' failed with status: ' + item.status);
        }
      });
    })
    // Log only the message: the full error includes the LIFX token
    .catch(err => console.log('Could not change the lights:', err && err.message || err));
}

// Read the event from the request, or return null if it isn't valid
function parsePayload(req) {
  try {
    const payload = JSON.parse(req.body.payload);
    return payload && typeof payload.event == 'string' ? payload : null;
  } catch (err) {
    return null;
  }
}

console.log('Listening...');

app.post('/', upload.single('thumb'), function(req, res) {
  const payload = parsePayload(req);
  if (!payload) {
    console.log('Ignoring a request without a valid Plex event');
    return res.sendStatus(400);
  }
  console.log('Got webhook for', payload.event);

  // Plex doesn't need to wait for the lights
  res.sendStatus(200);

  // Server events, such as library.new or device.new, have no player or no media
  const { Player: player, Metadata: metadata } = payload;
  if (!player || !metadata) {
    return;
  }

  // Log Player ID
  console.log(`Player Name: ${player.title} (${player.uuid})`);

  // Only act on known devices, and not on music
  if (!isKnownDevice(player.uuid, config) || metadata.type == 'track') {
    return;
  }
  const device = config.DEVICE_PAIRS[getKeyByValue(config.DEVICE_PAIRS, player.uuid)];

  // Media is Started
  if (payload.event == 'media.play' || payload.event == 'media.resume') {
    console.log('Playing ', getMediaTitle(metadata));
    console.log('Turning lights down.');
    addArtworkColor(getMediaImage(metadata), { "power": "on", "brightness": 0.10 })
      .then(state => setLights(device.LifXGroup, state));
  }

  // Media Paused
  else if (payload.event == 'media.pause') {
    console.log('Pausing ', getMediaTitle(metadata));
    console.log('Turning lights up.');
    addArtworkColor(getMediaImage(metadata), { "power": "on", "brightness": 0.5 })
      .then(state => setLights(device.LifXGroup, state));
  }

  // Media Stopped
  else if (payload.event == 'media.stop') {
    console.log('Stopping ', getMediaTitle(metadata));
    setLights(device.LifXGroup, {
      "power": device.lightActionOnStop == 'on' ? "on" : "off",
      "color": "white",
      "brightness": 1.0
    });
  }
});

app.listen(3101);
