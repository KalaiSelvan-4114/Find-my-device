const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.SECRET_KEY || 'Kalai@5456';

const locationState = {
  sharing: false,
  lat: null,
  lng: null,
  accuracy: null,
  speed: null,
  heading: null,
  updatedAt: null,
};

function isValidKey(key) {
  return key === SECRET_KEY;
}

function getLocationPayload() {
  if (locationState.lat == null || locationState.lng == null) return null;
  return {
    lat: locationState.lat,
    lng: locationState.lng,
    accuracy: locationState.accuracy,
    speed: locationState.speed,
    heading: locationState.heading,
    updatedAt: locationState.updatedAt,
  };
}

app.use(express.static(path.join(__dirname, 'public')));

app.get('/share', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'share.html'));
});

app.get('/view', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view.html'));
});

app.get('/api/location', (req, res) => {
  const key = (req.query.key || '').trim();
  if (!isValidKey(key)) {
    return res.status(403).json({ ok: false, error: 'Invalid secret key' });
  }
  res.json({
    ok: true,
    sharing: locationState.sharing,
    location: getLocationPayload(),
  });
});

io.on('connection', (socket) => {
  let role = null;
  let joined = false;

  socket.on('join', ({ key, as }, cb) => {
    if (!isValidKey((key || '').trim())) {
      return cb({ ok: false, error: 'Wrong secret key' });
    }

    socket.join('room');
    joined = true;
    role = as === 'sharer' ? 'sharer' : 'viewer';

    cb({
      ok: true,
      sharing: locationState.sharing,
      location: getLocationPayload(),
    });
  });

  socket.on('start-sharing', (cb) => {
    if (!joined || role !== 'sharer') return cb?.({ ok: false });
    locationState.sharing = true;
    io.to('room').emit('sharing-status', { sharing: true });
    cb?.({ ok: true });
  });

  socket.on('stop-sharing', () => {
    if (!joined || role !== 'sharer') return;
    locationState.sharing = false;
    io.to('room').emit('sharing-status', { sharing: false });
  });

  socket.on('location-update', (data) => {
    if (!joined || role !== 'sharer') return;

    locationState.lat = data.lat;
    locationState.lng = data.lng;
    locationState.accuracy = data.accuracy;
    locationState.speed = data.speed;
    locationState.heading = data.heading;
    locationState.updatedAt = Date.now();
    locationState.sharing = true;

    socket.to('room').emit('location-update', {
      lat: data.lat,
      lng: data.lng,
      accuracy: data.accuracy,
      speed: data.speed,
      heading: data.heading,
      updatedAt: locationState.updatedAt,
    });
  });

  socket.on('disconnect', () => {
    if (joined && role === 'sharer') {
      locationState.sharing = false;
      io.to('room').emit('sharing-status', { sharing: false });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Live Location Share running at http://localhost:${PORT}`);
  console.log(`Share (mobile): http://localhost:${PORT}/share`);
  console.log(`View (map):     http://localhost:${PORT}/view`);
});
