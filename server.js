const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Deriv WS Proxy OK");
});

const wss = new WebSocket.Server({ server });

wss.on("connection", (clientWs, req) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const appId = urlObj.searchParams.get("app_id") || "1089";

  const derivUrl = `wss://ws.derivws.com/websockets/v3?app_id=${encodeURIComponent(appId)}`;
  console.log("Conectando na Deriv com app_id:", appId, "->", derivUrl);

  const derivWs = new WebSocket(derivUrl, {
    headers: {
      Origin: "https://app.deriv.com",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    },
  });

  const queue = [];
  let derivReady = false;

  derivWs.on("open", () => {
    derivReady = true;
    console.log("Conectado na Deriv com sucesso!");
    while (queue.length > 0 && derivWs.readyState === WebSocket.OPEN) {
      derivWs.send(queue.shift());
    }
  });

  derivWs.on("message", (data) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(data.toString());
    }
  });

  clientWs.on("message", (msg) => {
    const text = msg.toString();
    if (derivReady && derivWs.readyState === WebSocket.OPEN) {
      derivWs.send(text);
    } else {
      queue.push(text);
    }
  });

  const closeBoth = (code, reason) => {
    if (derivWs.readyState === WebSocket.OPEN || derivWs.readyState === WebSocket.CONNECTING) {
      derivWs.close();
    }
    if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
      try {
        clientWs.close(code || 1000, reason || "");
      } catch (_) {
        clientWs.terminate();
      }
    }
  };

  derivWs.on("unexpected-response", (request, response) => {
    console.error("Resposta inesperada da Deriv HTTP status:", response.statusCode);
  });

  derivWs.on("close", (code, reason) => {
    console.log("Deriv fechou conexão:", code, reason ? reason.toString() : "");
    closeBoth(1000, "Deriv closed");
  });

  derivWs.on("error", (err) => {
    console.error("ERRO DERIV WS:", err && err.message ? err.message : err);
    closeBoth(1011, "Deriv WS error");
  });

  clientWs.on("close", () => closeBoth());
  clientWs.on("error", (err) => {
    console.error("ERRO CLIENT WS:", err && err.message ? err.message : err);
    closeBoth();
  });
});

server.listen(PORT, () => {
  console.log(`Proxy rodando na porta ${PORT}`);
});
