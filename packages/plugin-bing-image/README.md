# @qqbot-kit/plugin-bing-image

qqbot-kit 官方插件：`/image` 返回每日 Bing 壁纸。

## 使用

```bash
qqbot plugin add @qqbot-kit/plugin-bing-image
```

命令：

- `/image`
- `/bing`
- `/壁纸`
- `/每日壁纸`

## 配置

```json
{
  "plugins": ["@qqbot-kit/plugin-bing-image"],
  "options": {
    "@qqbot-kit/plugin-bing-image": {
      "market": "zh-CN",
      "resolution": "1920x1080",
      "caption": true
    }
  }
}
```

- `market`：Bing 市场，默认 `zh-CN`。
- `resolution`：`1920x1080` 或 `UHD`。
- `caption`：是否附带标题与版权信息。

插件会按北京时间按天缓存图片，同一天内重复调用不会重复下载。
