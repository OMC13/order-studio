// Server-sent events: tells open windows that data changed (e.g. when Claude edits through MCP)
const clients = new Set();
let timer = null;

function subscribe(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 2000\n\n');
  clients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(res); });
}

// debounce bursts of writes into one "changed" event
function changed(source = 'app') {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const msg = `data: ${JSON.stringify({ type: 'changed', source, at: Date.now() })}\n\n`;
    for (const res of clients) res.write(msg);
  }, 120);
}

module.exports = { subscribe, changed };
