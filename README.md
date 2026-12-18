# JobFlow

一个自己做的 B某直聘求职助手，v0.4.2。用于自动筛选岗位自动海投。

## 现在能做什么？

- 按岗位名称筛选，支持组合关键词，例如 `(AI|Agent|智能体)+产品经理`。
- 排除不感兴趣的关键词、公司以及已沟通过的岗位。
- 自己勾选想联系的岗位，再批量发起沟通。
- 继续加载新岗位、查看处理结果，随时停止。

不需要接 AI，也不用配置 API Key。

## 怎么用？

1. 给电脑浏览器安装 [Tampermonkey（油猴）](https://www.tampermonkey.net/)。
2. 安装 [JobFlow 脚本](jobflow.user.js)。
3. 打开  B某直聘网页版，登录后刷新，右下角就能看到求职助手。

第一次用油猴的朋友，可以看看[新手安装说明](docs/INSTALL.md)。建议先从一个确认合适的岗位开始试。

**目前仅支持 B某直聘网页版。** 网站改版可能影响脚本运行，最新版尚未完成全面实站回归；遇到验证或异常提示请停止操作。脚本发起的是沟通，不代表简历附件已经送达。

[产品设计](docs/PRODUCT.md) · [技术实现](docs/ARCHITECTURE.md) · [更新记录](CHANGELOG.md) · [使用说明](DISCLAIMER.md) · [English](README.en.md)

如果你也在找工作，希望它能帮你省点时间。遇到问题或者有其他想法，欢迎提 [Issue](https://github.com/zasybird/jobflow-assistant/issues)，也欢迎点个 Star :)
