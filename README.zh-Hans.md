<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <b>中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Three.js 房屋建造器

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> 本文是[英文 README](README.md) 的译文。两者如有出入，以英文 README 为准。

<!-- readme:intro -->
一款轻量、开源的房屋建造器，完全在浏览器中运行。规划地块、砌墙、添加楼层、楼梯和屋顶，布置每个房间，然后以第一人称在房屋中漫游，或导出平面图用于打印和 CAD。你可以把它当作游戏来玩，为客户建造房屋，让他们入住并打分；也可以只为自己建房。

无需后端，也无需账号：房屋保存在你的浏览器中，发送一个链接即可分享。应用支持十种语言，中文也在其中。

**[打开应用](https://ch-bas.github.io/threejs-sims-house-builder/)**

![3D 编辑器：黄金时刻一栋布置好家具的两层房屋，墙体已剖切，花园里有露台、木平台、池塘和泳池](docs/images/editor-3d.png)

| | |
|---|---|
| ![夜晚的房屋，灯已点亮，住户在厨房和客厅中走动](docs/images/night.png) | ![以第一人称在房屋中漫游，穿过客厅走向通往花园的门](docs/images/explore.png) |
| ![底层的 2D 平面图，显示房间、门的开启方向、楼梯、家具和花园地面](docs/images/plan-2d.png) | ![同一栋房屋在手机上的样子，带有触控工具栏和目录条](docs/images/phone.png) |

<!-- readme:features -->
## 功能

- **游戏或自由建造**：为客户建造房屋，他们会入住、生活一天并打分；也可以只建你自己的家。
- **真正的建筑**：最多四个楼层，带楼梯，矩形或 L 形平面，平屋顶、双坡屋顶或四坡屋顶。
- **家具布置**：丰富的家具和装饰目录，自定义家具，还有主题和房间模板。
- **3D 与 2D**：在 3D 中或 2D 平面图上编辑，支持吸附、多选，所有操作都可撤销。
- **漫游**：以第一人称在房屋中漫游，与此同时，住户会做饭、吃饭、睡觉，还会去花园里走走。
- **光照与天气**：可调节一天中的时间，带日照阴影、夜空和灯光，还有雨雪天气。
- **保存与分享**：自动保存、资料库、分享链接、恢复点和备份。
- **导出**：PNG 图片、GLB 模型、SVG 和 DXF 平面图，按比例打印，手机上还能用 AR 查看。

<!-- readme:run -->
## 本地运行

Node 22 需要 Node.js 22.22.2 或更高版本，Node 24 需要 24.15 或更高版本，或者使用 Node 26 及更高版本。

```bash
npm install
npm run dev
```

生产构建的产物是 `out/` 目录中的一组静态文件：

```bash
npm run build
npm start
```

<!-- readme:docs -->
## 文档

用户指南见 [Wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki)（英文）。每个版本新增的内容见[更新日志](CHANGELOG.md)。贡献者可以在 [docs/architecture.md](docs/architecture.md) 中查看模块结构，其余内容见 [CONTRIBUTING.md](CONTRIBUTING.md)。

<!-- readme:privacy -->
## 隐私

在线站点使用 [GoatCounter](https://www.goatcounter.com/) 匿名统计访问量：不使用 Cookie，不会识别你的身份，也绝不会收集你的房屋或分享链接。如需关闭，请在**存储与备份**中取消勾选**匿名使用统计**。

<!-- readme:license -->
## 许可证

[MIT](LICENSE)。第三方许可证列于 [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt)。

人物：Microsoft Rocketbox 虚拟形象（MIT 许可证，Copyright (c) 2020 Microsoft），使用 [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs) 转换。本项目与 Microsoft 无关。
