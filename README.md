# Non-stop

在 Claude 裡讀論文或投影片的單頁互動工具:依序分段閱讀、限時作答(停筆就清空,馬上接著寫才會回來)、Claude 出題、追問、批改和解釋。

- 只有一個檔案:`index.html`,以 Claude artifact 發布。
- 呼叫 Claude 用平台的 `sample` 能力(`{sample:{images:true}}`),用量算在使用者自己的帳號。
- 外部元件:pdf.js、JSZip(cdnjs);KaTeX、DOMPurify、OpenCC(jsDelivr)。

## 支援的內容
- 檔案:PDF、PPTX、Markdown、HTML、TXT。
- 貼上:文章、Markdown、從網頁複製的內容、HTML 原始碼。HTML 會先轉成 Markdown(`js/markdown.js`)。
- 網址不能直接抓(平台不讓頁面連外),會提示改用複製或下載 PDF。

## 先定時間
- 首頁先選這次讀 30、45 或 60 分鐘,`js/text.js` 的 `buildChunks()` 再決定段落多大。段落有上限(`DEPTH.max`),放不下就分次讀,時間到會在段落結束時停下來存檔。
- 有章節的文章可以勾選要讀哪幾節。附錄和致謝預設不讀;精讀預設只勾方法章節裡放得進這次時間的部分。
- 閱讀時間依段落長度給 30 到 180 秒。

## 待讀清單
存在瀏覽器的 IndexedDB(`js/queue.js`,最多 10 篇,PDF 連原檔一起存),不跨裝置同步。一次放多個檔案會直接進清單。

## 閱讀記錄
- 回答一送出就存,批改失敗或關掉頁面都不會不見,下次會接著批改。
- 每段各存一筆(IndexedDB `feynman-notes`,`js/history.js`):題目、回答、批改和參考答案。讀新的一份不會蓋掉舊的,從首頁「讀過的」可以打開。
- 目前讀到哪裡存在 localStorage。同一份開兩個分頁時,較舊的分頁會先接上新的進度。
- 讀完 3 天後,首頁會從讀過的段落挑一題閉卷複習(`js/review.js`),一次一題,不計時、不清空、不發通知。70 分以上就隔 10 天、再隔 30 天,共三次;低於 70 分,3 天後再考。
- 都只在這個瀏覽器裡,不跨裝置同步。

## 發布
每次修改先 commit,再發布到 artifact,版本說明和 commit 訊息對應。
