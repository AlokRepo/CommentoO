import { WebSocketServer } from 'ws';
import { v4 as uuidv4 } from 'uuid';

const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

// Store connected peers by room
const rooms = new Map();
// Store peer connections
const peers = new Map();

console.log(`Signaling server running on port ${PORT}`);

wss.on('connection', (ws) => {
  const peerId = uuidv4();
  console.log(`Peer connected: ${peerId}`);
  
  ws.isAlive = true;
  ws.peerId = peerId;
  
  // Handle incoming messages
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      switch (data.type) {
        case 'join-room':
          handleJoinRoom(ws, data.roomId);
          break;
          
        case 'offer':
        case 'answer':
        case 'ice-candidate':
          relayMessage(ws, data);
          break;
          
        case 'sync-comments':
          handleSyncComments(ws, data);
          break;
          
        case 'new-comment':
          broadcastComment(data.roomId, data.comment, ws);
          break;
          
        case 'heartbeat':
          ws.isAlive = true;
          break;
      }
    } catch (error) {
      console.error('Error processing message:', error);
    }
  });
  
  ws.on('close', () => {
    console.log(`Peer disconnected: ${peerId}`);
    removePeer(peerId);
  });
  
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  
  // Send peer ID to client
  ws.send(JSON.stringify({
    type: 'peer-id',
    peerId: peerId
  }));
});

function handleJoinRoom(ws, roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, new Set());
  }
  
  const room = rooms.get(roomId);
  room.add(ws);
  peers.set(ws.peerId, { ws, roomId });
  
  // Get list of other peers in room for P2P connection
  const peerList = Array.from(room)
    .filter(p => p !== ws)
    .map(p => p.peerId);
  
  ws.send(JSON.stringify({
    type: 'room-joined',
    roomId: roomId,
    peers: peerList
  }));
  
  // Notify others about new peer
  room.forEach(peer => {
    if (peer !== ws && peer.readyState === 1) {
      peer.send(JSON.stringify({
        type: 'peer-joined',
        peerId: ws.peerId
      }));
    }
  });
}

function relayMessage(ws, data) {
  const peerInfo = peers.get(ws.peerId);
  if (!peerInfo) return;
  
  const room = rooms.get(peerInfo.roomId);
  if (!room) return;
  
  room.forEach(peer => {
    if (peer !== ws && peer.readyState === 1) {
      peer.send(JSON.stringify({
        type: data.type,
        from: ws.peerId,
        payload: data.payload
      }));
    }
  });
}

function handleSyncComments(ws, data) {
  const peerInfo = peers.get(ws.peerId);
  if (!peerInfo) return;
  
  const room = rooms.get(peerInfo.roomId);
  if (!room) return;
  
  // Request comments from other peers
  room.forEach(peer => {
    if (peer !== ws && peer.readyState === 1) {
      peer.send(JSON.stringify({
        type: 'request-comments',
        pageId: data.pageId
      }));
    }
  });
}

function broadcastComment(roomId, comment, sender) {
  const room = rooms.get(roomId);
  if (!room) return;
  
  room.forEach(peer => {
    if (peer.readyState === 1) {
      peer.send(JSON.stringify({
        type: 'new-comment',
        comment: comment
      }));
    }
  });
}

function removePeer(peerId) {
  const peerInfo = peers.get(peerId);
  if (!peerInfo) return;
  
  const { ws, roomId } = peerInfo;
  const room = rooms.get(roomId);
  
  if (room) {
    room.delete(ws);
    
    // Notify others
    room.forEach(peer => {
      if (peer.readyState === 1) {
        peer.send(JSON.stringify({
          type: 'peer-left',
          peerId: peerId
        }));
      }
    });
    
    // Clean up empty rooms
    if (room.size === 0) {
      rooms.delete(roomId);
    }
  }
  
  peers.delete(peerId);
}

// Heartbeat check
const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      removePeer(ws.peerId);
      return ws.terminate();
    }
    
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => {
  clearInterval(interval);
});
