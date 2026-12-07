# 圣诞粒子树 · 手势展开照片

摄像头识别手掌动作：**张开手掌 → 光点展开成一张照片**，同时圣诞树的旋转变慢、整体压暗，形成「回忆浮出来」的节奏。松开手 / 握拳，照片收拢回树心。

线上地址：<https://wukexingtiantiankaixin.github.io/christmas/>

## 怎么用

1. 直接打开页面，浏览器会请求摄像头权限，允许后把手抬到镜头前。
2. 张开五指（手掌正对镜头）→ 照片从中心展开并放大。
3. 合拢手指 → 照片收起，树恢复正常转速。
4. 没有摄像头也不影响看效果：**按空格**切换展开/收起，或**按住鼠标/手指**按住即展开。
5. 想自动循环演示：地址后面加 `?demo=1`。

## 换成你们的照片

把照片放到 `assets/photo.jpg` 覆盖即可，不用改代码：

- 建议 4:3 或 1:1，边长 1200px 以上
- 横图展示宽度约 4.55 个场景单位，竖图为 3.55，会自动按比例适配
- 换图后刷新页面即可，部署到 Pages 后同样生效

未放照片时会读 `assets/photo-placeholder.svg` 占位。

## 目录结构

```
christmas/
├── index.html          # 页面骨架 + importmap
├── styles.css          # HUD、状态条、摄像头预览
├── js/app.js           # 场景、粒子、手势、动画全部逻辑
├── js/vendor/
│   ├── three.module.js # Three.js r160（本地化，不依赖 CDN）
│   ├── addons/         # EffectComposer / Bloom 等后处理
│   └── mediapipe/      # 手部关键点识别运行时（wasm）
└── assets/
    ├── hand_landmarker.task     # 手部模型（21 个关键点）
    ├── photo-placeholder.svg    # 占位图
    └── photo.jpg                # 你的照片（自己放入）
```

依赖全部本地化，断网、CDN 被墙都能跑。

## 实现要点

- **树**：18000 个粒子，82% 沿 3 条螺旋灯串分布、18% 锥体内填充，配合前后景深度着色做出体积感；自定义 shader 做圆形软边、闪烁与呼吸。
- **光**：UnrealBloomPass 泛光 + ACES 色调映射，顶部五角星是 canvas 绘制的独立 sprite。
- **手势**：MediaPipe HandLandmarker（GPU delegate）取 21 个关键点，用「指尖到手腕 / 掌心尺度」的比值判断每根手指伸展度，再加拇指-小指张角，得到 0–1 的张开度；经 smoothstep 与指数平滑后驱动动效，避免抖动。
- **过渡**：所有状态都用指数阻尼插值，展开约 0.3 秒、收起约 0.4 秒，转速、亮度、机位同步联动。

## 本地预览

```powershell
# 任意静态服务器都行，注意 .mjs 要返回 application/javascript
npx serve .
```

注意：摄像头只在 `localhost` 或 `https` 下可用，直接双击 `file://` 打开会被浏览器拦截。