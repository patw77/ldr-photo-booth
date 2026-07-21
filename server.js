const { PeerServer } = require('peer');

const peerServer = PeerServer({
  port: process.env.PORT || 9000,
  path: '/together',
  corsOptions: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  allow_discovery: false,
  proxied: true,
});

peerServer.on('connection', client => {
  console.log(`Peer connected: ${client.getId()}`);
});

peerServer.on('disconnect', client => {
  console.log(`Peer disconnected: ${client.getId()}`);
});
