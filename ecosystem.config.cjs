// PM2: pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: "matrix",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3100 -H 127.0.0.1",
      cwd: __dirname,
      env: { NODE_ENV: "production" },
      max_memory_restart: "700M",
      time: true,
    },
    {
      // Servicio de terminal SSH (WebSocket). Lee el mismo .env.
      name: "matrix-terminal",
      script: "terminal/server.mjs",
      node_args: "--env-file=.env",
      cwd: __dirname,
      env: { NODE_ENV: "production" },
      max_memory_restart: "300M",
      time: true,
    },
  ],
};
