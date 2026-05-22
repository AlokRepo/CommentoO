/**
 * P2P Comment Section - Client Library
 * 
 * This library enables decentralized comment sections using WebRTC.
 * Comments are stored across peers, so no central hosting is required.
 * As long as one peer exists, the data remains available.
 */

class P2PComments {
  constructor(options = {}) {
    this.signalingServer = options.signalingServer || 'ws://localhost:8080';
    this.roomId = options.roomId || window.location.hostname + window.location.pathname;
    this.peerId = null;
    this.comments = [];
    this.peers = new Map();
    this.pcConfig = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };
    
    this.ws = null;
    this.onCommentsUpdate = options.onCommentsUpdate || (() => {});
    this.onPeerCountChange = options.onPeerCountChange || (() => {});
    
    this.init();
  }
  
  init() {
    this.connectToSignaling();
    this.loadLocalComments();
  }
  
  connectToSignaling() {
    try {
      this.ws = new WebSocket(this.signalingServer);
      
      this.ws.onopen = () => {
        console.log('Connected to signaling server');
        this.ws.send(JSON.stringify({
          type: 'join-room',
          roomId: this.roomId
        }));
      };
      
      this.ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        this.handleSignalingMessage(data);
      };
      
      this.ws.onclose = () => {
        console.log('Disconnected from signaling server, attempting reconnect...');
        setTimeout(() => this.connectToSignaling(), 3000);
      };
      
      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
      
      // Heartbeat
      setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 25000);
      
    } catch (error) {
      console.error('Failed to connect to signaling server:', error);
    }
  }
  
  handleSignalingMessage(data) {
    switch (data.type) {
      case 'peer-id':
        this.peerId = data.peerId;
        break;
        
      case 'room-joined':
        console.log('Joined room with peers:', data.peers);
        data.peers.forEach(peerId => this.connectToPeer(peerId));
        this.updatePeerCount();
        break;
        
      case 'peer-joined':
        console.log('New peer joined:', data.peerId);
        this.connectToPeer(data.peerId);
        break;
        
      case 'peer-left':
        console.log('Peer left:', data.peerId);
        this.peers.delete(data.peerId);
        this.updatePeerCount();
        break;
        
      case 'offer':
        this.handleOffer(data.from, data.payload);
        break;
        
      case 'answer':
        this.handleAnswer(data.from, data.payload);
        break;
        
      case 'ice-candidate':
        this.handleIceCandidate(data.from, data.payload);
        break;
        
      case 'request-comments':
        this.sendComments();
        break;
        
      case 'new-comment':
        this.addComment(data.comment, false);
        break;
        
      case 'sync-comments':
        this.receiveComments(data.comments);
        break;
    }
  }
  
  connectToPeer(peerId) {
    if (this.peers.has(peerId)) return;
    
    const pc = new RTCPeerConnection(this.pcConfig);
    
    // Create data channel for this connection
    const channel = pc.createDataChannel('comments', { ordered: true });
    this.setupDataChannel(channel, peerId);
    
    pc.onicecandidate = (event) => {
      if (event.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'ice-candidate',
          payload: event.candidate
        }));
      }
    };
    
    pc.onconnectionstatechange = () => {
      console.log(`Connection state with ${peerId}:`, pc.connectionState);
    };
    
    this.peers.set(peerId, { pc, channel });
    
    // Create and send offer
    pc.createOffer()
      .then(offer => pc.setLocalDescription(offer))
      .then(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({
            type: 'offer',
            payload: pc.localDescription
          }));
        }
      })
      .catch(error => console.error('Error creating offer:', error));
  }
  
  async handleOffer(fromPeerId, offer) {
    let peerInfo = this.peers.get(fromPeerId);
    
    if (!peerInfo) {
      const pc = new RTCPeerConnection(this.pcConfig);
      
      pc.ondatachannel = (event) => {
        this.setupDataChannel(event.channel, fromPeerId);
      };
      
      pc.onicecandidate = (event) => {
        if (event.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({
            type: 'ice-candidate',
            payload: event.candidate
          }));
        }
      };
      
      peerInfo = { pc };
      this.peers.set(fromPeerId, peerInfo);
    }
    
    await peerInfo.pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerInfo.pc.createAnswer();
    await peerInfo.pc.setLocalDescription(answer);
    
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'answer',
        payload: peerInfo.pc.localDescription
      }));
    }
  }
  
  async handleAnswer(fromPeerId, answer) {
    const peerInfo = this.peers.get(fromPeerId);
    if (!peerInfo) return;
    
    await peerInfo.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }
  
  async handleIceCandidate(fromPeerId, candidate) {
    const peerInfo = this.peers.get(fromPeerId);
    if (!peerInfo || !candidate) return;
    
    try {
      await peerInfo.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      console.error('Error adding ICE candidate:', error);
    }
  }
  
  setupDataChannel(channel, peerId) {
    channel.onopen = () => {
      console.log(`Data channel open with ${peerId}`);
      const peerInfo = this.peers.get(peerId);
      if (peerInfo) {
        peerInfo.channel = channel;
      }
      this.updatePeerCount();
      
      // Request comments from this peer
      this.sendComments();
    };
    
    channel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleDataChannelMessage(data, peerId);
      } catch (error) {
        console.error('Error parsing data channel message:', error);
      }
    };
    
    channel.onclose = () => {
      console.log(`Data channel closed with ${peerId}`);
      this.peers.delete(peerId);
      this.updatePeerCount();
    };
    
    channel.onerror = (error) => {
      console.error(`Data channel error with ${peerId}:`, error);
    };
  }
  
  handleDataChannelMessage(data, peerId) {
    switch (data.type) {
      case 'comments':
        this.mergeComments(data.comments);
        break;
        
      case 'new-comment':
        this.addComment(data.comment, false);
        break;
    }
  }
  
  loadLocalComments() {
    const key = `p2p-comments-${this.roomId}`;
    const stored = localStorage.getItem(key);
    if (stored) {
      this.comments = JSON.parse(stored);
      this.onCommentsUpdate(this.comments);
    }
  }
  
  saveLocalComments() {
    const key = `p2p-comments-${this.roomId}`;
    localStorage.setItem(key, JSON.stringify(this.comments));
  }
  
  sendComments() {
    // Send comments to all connected peers via signaling server
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'sync-comments',
        pageId: this.roomId,
        comments: this.comments
      }));
    }
    
    // Also send via P2P channels
    this.peers.forEach((peerInfo) => {
      if (peerInfo.channel && peerInfo.channel.readyState === 'open') {
        peerInfo.channel.send(JSON.stringify({
          type: 'comments',
          comments: this.comments
        }));
      }
    });
  }
  
  receiveComments(comments) {
    this.mergeComments(comments);
  }
  
  mergeComments(newComments) {
    if (!Array.isArray(newComments)) return;
    
    const existingIds = new Set(this.comments.map(c => c.id));
    const added = [];
    
    newComments.forEach(comment => {
      if (!existingIds.has(comment.id)) {
        this.comments.push(comment);
        added.push(comment);
      }
    });
    
    if (added.length > 0) {
      this.comments.sort((a, b) => b.timestamp - a.timestamp);
      this.saveLocalComments();
      this.onCommentsUpdate(this.comments);
    }
  }
  
  addComment(comment, broadcast = true) {
    const newComment = {
      id: comment.id || `comment-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      author: comment.author || 'Anonymous',
      content: comment.content,
      timestamp: comment.timestamp || Date.now(),
      parentId: comment.parentId || null
    };
    
    this.comments.push(newComment);
    this.comments.sort((a, b) => b.timestamp - a.timestamp);
    this.saveLocalComments();
    this.onCommentsUpdate(this.comments);
    
    if (broadcast) {
      // Broadcast via signaling server
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'new-comment',
          roomId: this.roomId,
          comment: newComment
        }));
      }
      
      // Broadcast via P2P channels
      this.peers.forEach((peerInfo) => {
        if (peerInfo.channel && peerInfo.channel.readyState === 'open') {
          peerInfo.channel.send(JSON.stringify({
            type: 'new-comment',
            comment: newComment
          }));
        }
      });
    }
    
    return newComment;
  }
  
  updatePeerCount() {
    const count = this.peers.size + 1; // +1 for self
    this.onPeerCountChange(count);
  }
  
  getComments() {
    return [...this.comments];
  }
  
  getPeerCount() {
    return this.peers.size + 1;
  }
  
  destroy() {
    if (this.ws) {
      this.ws.close();
    }
    
    this.peers.forEach((peerInfo) => {
      if (peerInfo.channel) {
        peerInfo.channel.close();
      }
      if (peerInfo.pc) {
        peerInfo.pc.close();
      }
    });
    
    this.peers.clear();
  }
}

// Make it available globally for easy embedding
if (typeof window !== 'undefined') {
  window.P2PComments = P2PComments;
}

export default P2PComments;
