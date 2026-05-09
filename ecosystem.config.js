/**
 * PM2 配置文件
 * 用法：pm2 start ecosystem.config.js
 */
module.exports = {
  apps: [
    {
      name: "nvwaskills",
      script: "npm",
      args: "run start",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      watch: false,
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      // 内存超过 1G 自动重启
      max_memory_restart: "1G",
      // 日志
      error_file: "./logs/pm2-err.log",
      out_file: "./logs/pm2-out.log",
      merge_logs: true,
      time: true,
      // 启动重试
      min_uptime: "10s",
      max_restarts: 10,
    },
  ],
};
