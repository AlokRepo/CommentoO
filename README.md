# P2P Comment Section Platform

A decentralized, peer-to-peer comment system that requires **no hosting** for storage. Comments are distributed across all visitors' browsers using WebRTC data channels. As long as one peer exists, the data remains available and accessible.

## 🚀 Features

- **Zero Hosting Required**: No database or backend server needed for comment storage
- **P2P Data Distribution**: Comments sync directly between visitors using WebRTC
- **Automatic Load Balancing**: Load is distributed equally among all connected peers
- **Persistent Storage**: Comments stored in localStorage survive browser restarts
- **Real-time Sync**: New comments appear instantly across all connected peers
- **Easy Integration**: Embed with a single script tag
- **No Vendor Lock-in**: Open source and self-hostable signaling server

## 📦 How It Works

1. **Signaling Server**: A lightweight WebSocket server helps peers discover each other (only needed for initial connection)
2. **WebRTC Connections**: Peers establish direct connections using WebRTC data channels
3. **Distributed Storage**: Each peer stores comments in their browser's localStorage
4. **Automatic Sync**: Comments automatically sync across all connected peers
5. **Mesh Network**: As more visitors arrive, the network becomes more resilient

## 🛠️ Installation

### 1. Install Dependencies

```bash
npm install
```

### 2. Start the Signaling Server

```bash
npm run start:server
```

The signaling server runs on port 8080 by default.

### 3. Serve the Demo Page

```bash
npm run start:demo
```

Or open `demo/index.html` in your browser.

### 4. Test P2P Functionality

Open the demo page in multiple browser tabs or windows. You'll see:
- Peer count increase as you open more tabs
- Comments sync instantly across all tabs
- Data persists even after closing tabs (stored in localStorage)

## 🔧 Usage

### Basic Integration

```html
<!-- Add to your website -->
<script src="https://your-cdn.com/p2p-comments.js"></script>
<script>
  const comments = new P2PComments({
    signalingServer: 'ws://your-signaling-server:8080',
    roomId: window.location.href, // Unique ID for each page
    onCommentsUpdate: (comments) => {
      console.log('Comments updated:', comments);
      // Render comments to your UI
    },
    onPeerCountChange: (count) => {
      console.log('Active peers:', count);
    }
  });

  // Add a comment
  comments.addComment({
    author: 'John Doe',
    content: 'This is awesome!'
  });

  // Get all comments
  const allComments = comments.getComments();
</script>
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `signalingServer` | string | `ws://localhost:8080` | WebSocket server URL |
| `roomId` | string | `location.href` | Unique room/page identifier |
| `onCommentsUpdate` | function | `() => {}` | Callback when comments change |
| `onPeerCountChange` | function | `() => {}` | Callback when peer count changes |

### API Methods

- `addComment(comment)`: Add a new comment (broadcasts to all peers)
- `getComments()`: Get all comments
- `getPeerCount()`: Get number of connected peers
- `destroy()`: Clean up connections and resources

## 🏗️ Architecture

```
┌─────────────┐         ┌─────────────┐
│   Browser   │◄───────►│   Browser   │
│   (Peer 1)  │  WebRTC │   (Peer 2)  │
│  Comments   │◄───────►│  Comments   │
│  Storage    │         │  Storage    │
└──────┬──────┘         └──────┬──────┘
       │                       │
       │ WebSocket             │ WebSocket
       │ (Signaling only)      │ (Signaling only)
       │                       │
       └──────────┬────────────┘
                  │
         ┌────────▼────────┐
         │ Signaling Server│
         │  (Stateless)    │
         └─────────────────┘
```

## 🌐 Deployment

### Signaling Server

Deploy the signaling server anywhere Node.js runs:

```bash
# Using PM2
pm2 start server/signaling-server.js --name p2p-signaling

# Using Docker
docker run -p 8080:8080 your-image

# Using any cloud provider
# Heroku, Railway, Render, etc.
```

### Client Library

Host `demo/p2p-comments.js` on your CDN or include it directly in your project.

## 🔒 Security Considerations

- **XSS Prevention**: Always escape user input before rendering
- **Content Moderation**: Implement moderation logic as needed
- **Rate Limiting**: Add rate limiting on the client side
- **HTTPS Required**: WebRTC requires HTTPS in production

## 📝 Data Structure

```javascript
{
  id: "comment-1234567890-abc123",
  author: "Anonymous",
  content: "Comment text here",
  timestamp: 1699123456789,
  parentId: null // For threaded comments
}
```

## 🎯 Use Cases

- **Blogs**: Add comments without backend infrastructure
- **Documentation Sites**: Community feedback sections
- **Static Sites**: Dynamic features without databases
- **Prototypes**: Quick comment functionality for MVPs
- **Internal Tools**: Team collaboration features

## ⚠️ Limitations

- **First Visitor**: The first visitor won't see existing comments if no peers are online
- **Browser Support**: Requires WebRTC-compatible browsers
- **Persistence**: Comments exist as long as at least one peer has them
- **Moderation**: No built-in moderation system

## 🔄 Future Enhancements

- [ ] IPFS integration for permanent storage
- [ ] End-to-end encryption
- [ ] Threaded/reply comments
- [ ] Comment reactions (likes, emojis)
- [ ] Rich text support
- [ ] Image attachments
- [ ] Public TURN servers for NAT traversal

## 📄 License

MIT License - Feel free to use in personal and commercial projects!

## 🤝 Contributing

Contributions welcome! Please feel free to submit issues and pull requests.

---

**Built with ❤️ using WebRTC and vanilla JavaScript**
