[![ID Ink · 给证件加水印，照片不上传，断网也能用](public/cover.png)](https://idink.stv1024.asia/)

# ID Ink · 证件水印

**[在线使用 ID Ink](https://idink.stv1024.asia/)** · [本地运行](#本地运行) · [MIT 许可证](LICENSE)

需要提交身份证正反面时，选中两张照片，输入「办理宽带」，ID Ink 会在两张图上平铺「仅供办理宽带使用，他用无效」。确认预览后，即可保存或分享。相册原图保持不变。

ID Ink is an offline-capable PWA for adding purpose-specific watermarks to document photos. It processes photos on your device, with no account, uploads or runtime dependencies.

## 在手机上使用

1. 用浏览器访问 <https://idink.stv1024.asia/>。在 iPhone 上，可用 Safari 点「分享」→「添加到主屏幕」。首次在线加载并完成缓存后即可离线使用。
2. 选择照片或拍照。一次最多处理 6 张，每张不超过 25 MB。
3. 填写用途，或点「自定义全文」写完整声明。日期可以关闭。切换照片，确认水印覆盖了关键区域，且证件信息仍清晰可读。
4. 点「保存或分享」。如果浏览器不支持系统分享，可分别下载 JPEG。

支持 JPEG、PNG、WebP，以及浏览器可解码的 HEIC、HEIF 和 AVIF。导出时会将水印绘入新图片，不复制原文件名和 EXIF。长边最多 4096 像素，总像素最多 1200 万。

## 选择水印密度

![同一张虚构样卡上，稀疏、标准和密集三种水印的覆盖效果](docs/density.png)

水印密度有五档。默认「标准」使用深灰色、30% 不透明度和 30° 倾角。向右拖动「水印密度」会缩小横向和纵向间距，字号和不透明度保持不变。

如果裁切后容易留下没有水印的区域，可试试「较密」或「密集」。如果文字影响识别，先降低不透明度。应用会记住样式，点「恢复默认」可重置。

**水印只能声明用途。** 它不能隐藏证件信息，也不能保证图片不被篡改。请只向可信的接收方分享必要的资料。

## 照片保存在哪里

- **默认仅在当前页面处理。** 应用不上传照片，不加载第三方脚本、字体或统计服务。静态托管方能看到常规网页访问请求。分享后，系统和接收应用负责处理导出的文件。
- **可选本机加密保存。** 导入后点「本机证件」，使用独立的长口令保存一组原图。建议先从主屏幕打开应用再保存，浏览器和主屏幕应用可能使用不同的存储空间。忘记口令或清除网站数据后无法恢复，请保留原件。
- **清空与删除。** 「清空」只清空编辑区。要删除已存照片，点「已存证件」→「删除本机证件」。解锁后离开页面超过一分钟，返回时编辑区自动清空。

<details>
<summary>存储和加密细节</summary>

`localStorage` 只保存样式偏好，不保存用途文字。`Cache Storage` 只缓存应用静态资源。选择保存证件后，应用通过 Web Crypto 的 PBKDF2-SHA-256 和 AES-GCM 加密原图（包括原有元数据），再把密文、盐和初始化向量写入 IndexedDB。应用不保存口令或密钥。加密保护静态存储，无法保护已被控制的设备或运行恶意脚本的页面。

</details>

## 本地运行

安装 Node.js 20 或更新版本。运行应用无需安装依赖。

```sh
git clone https://github.com/stv1024/id-ink.git
cd id-ink
npm run dev
```

打开 <http://127.0.0.1:41987/>。应用使用原生 JavaScript、Canvas、Web Crypto 和 Service Worker，无构建步骤。

## 测试

```sh
npm ci
npx playwright install chromium --only-shell
npx playwright install webkit
npm test
```

Playwright 在 Chromium 和 WebKit 中使用合成图片测试预览、密度、导出、加密存储和离线启动。设置 `TEST_URL` 可对已部署的网站运行同一套测试。系统分享使用模拟接口，拍照、HEIC 解码、保存到相册和主屏幕启动仍需在目标设备上验证。

图标源文件在 [assets/icon.svg](assets/icon.svg)。修改后运行 `npm run icons`，即可生成主屏幕和浏览器使用的 PNG 图标。

## 自行部署

仅发布 `public/` 目录到独立 HTTPS 站点的根路径。使用支持 `_headers` 的静态托管服务，或在服务器端设置等效响应头。保留 `no-transform` 和内容安全策略，避免托管平台插入分析脚本。自托管时可将 `index.html` 的 `og:image` 改为自己的宣传图地址。

更新应用资源时，同步更新 `public/sw.js` 中的缓存版本和资源清单。关闭所有旧页面，再打开应用即可使用已下载的新版本。

## 参与贡献

欢迎提交 Issue 或 Pull Request。请只使用虚构样卡复现问题，勿上传证件、口令、密钥或含个人信息的截图。提交界面或导出逻辑变更前请运行测试。

项目采用 [MIT 许可证](LICENSE)。仓库中的宣传图和密度示例均使用虚构样卡。
