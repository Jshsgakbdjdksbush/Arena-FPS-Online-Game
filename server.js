const WebSocket = require("ws");

const server = new WebSocket.Server({ port: process.env.PORT || 3000 });

let players = {};

server.on("connection", (socket) => {
    const id = Math.random().toString(36).slice(2, 10);

    players[id] = { x: 0, y: 0, z: 0, health: 100 };

    socket.send(JSON.stringify({ type: "welcome", id }));

    socket.on("message", (message) => {
        try {
            const data = JSON.parse(message);

            if (data.type === "move") {
                players[id] = { ...players[id], ...data };
            }
        } catch (e) {}
    });

    socket.on("close", () => {
        delete players[id];
    });
});

setInterval(() => {
    const data = JSON.stringify({ type: "players", players });

    server.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(data);
        }
    });
});

console.log("ArenaFPS Online hazır!");
