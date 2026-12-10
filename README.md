# mistery-recovery

《灵异公交车》是一款六站的规则怪谈文字生存游戏。[在线试玩](https://ghost-bus-game.lyifei20050128.workers.dev/)

## 本地运行

```sh
npm ci
npm run dev
```

## 部署

Cloudflare Workers Builds 监听 `main`，将游戏发布到 `ghost-bus-game` Worker。构建命令为 `npm run build`，部署命令为 `npx cf deploy --prebuilt`。
