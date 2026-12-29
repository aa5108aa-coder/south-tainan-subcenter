# 南臺南站副都心（NCKU G6｜城南新序・聚合心城）展示網頁

- **固定正式網址**：`https://aa5108aa-coder.github.io/south-tainan-subcenter/`
- **團隊**：國立成功大學 都市計劃學系｜第六組（115 學年度）
- **特色**：手機優先（Mobile-first）、開場定案影片播放、Sasaki 3D 互動基地模型與 30° 等角構想圖雙切換、7 處特色街廓圓形圖示點擊展開渲染圖集。
- **所有永久印刷 QR Code 皆指向固定網址**，日後更新內容**完全不需要重印 QR Code**。

## 日後更新內容的 3 步驟

1. **修改文字／標題／連結（只改一個檔案）**
   開啟 `content.json`，直接編輯標題、副標、街廓說明文字、雲端連結或照片清單（`hotspots[].photos`）。版面會自動讀取，不需改動 `index.html` 或 `app.js`。

2. **替換圖片或影片**
   將新圖檔放進 `media/blocks/`（建議寬度 1920 px 以內、JPG 壓縮），影片放進 `media/hero_film.mp4`（建議 H.264 壓縮低於 50 MB）。同檔名覆蓋即可生效，或改用新檔名並同步修改 `content.json` 對應路徑。

3. **推送上線（QR Code 免重印）**
   在專案資料夾執行：
   ```bash
   git add .
   git commit -m "更新展覽內容"
   git push
   ```
   約 1～2 分鐘後 GitHub Pages 會自動重建，掃描原本印好的 QR Code 就會看到最新內容。（也可以直接在 GitHub 網頁版開啟 `content.json` 點編輯並 Commit！）

## QR Code 印刷資產（`qr_assets/`）
- `qrcode_navy_163345.svg` — 深藍 `#163345` 透明底向量檔（報告書／簡報淺色封面）
- `qrcode_white.svg` — 純白透明底向量檔（藍調夜景深色封面）
- `qrcode_navy_300dpi.png` — `2000 × 2000 px`，`300 DPI` 去背 PNG
- `qrcode_white_300dpi.png` — `2000 × 2000 px`，`300 DPI` 去背 PNG
