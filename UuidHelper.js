const express = require('express');
const multer = require('multer');

const app = express();
// Discard the thumbnail Plex attaches to some events
const upload = multer({
  fileFilter: (req, file, cb) => cb(null, false)
});

console.log('Listening...');

app.post('/', upload.single('thumb'), function(req, res) {
  let payload;
  try {
    payload = JSON.parse(req.body.payload);
  } catch (err) {
    payload = null;
  }
  if (!payload) {
    console.log('Ignoring a request without a valid Plex event');
    return res.sendStatus(400);
  }
  console.log('Got webhook for', payload.event);

  // Log Player UUID. Server events have no player.
  if (payload.Player) {
    console.log('Player UUID: ' + payload.Player.uuid);
  }
  res.sendStatus(200);
});

app.listen(3101);
