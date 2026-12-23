# Non-stop

在 Claude 裡讀論文或投影片的單頁互動工具:依序分段閱讀、限時作答(停筆就清空,馬上接著寫才會回來)、Claude 出題、追問、批改和解釋。

- 入口是 `index.html`,樣式在 `css/`,程式在 `js/`(一般 script,依 `index.html` 的順序載入,沒有打包步驟),以 Claude artifact 發布。
- 呼叫 Claude 用平台的 `sample` 能力(`{sample:{images:true}}`),用量算在使用者自己的帳號。
- 外部元件:pdf.js、JSZip(cdnjs);KaTeX、DOMPurify、OpenCC(jsDelivr)。

## 分享給別人用
- 用邀請的方式分享 artifact,對方用自己的 Claude 帳號登入。沒登入或組織外的人從公開連結打開時,Claude 的功能不能用,等於不能出題和批改。
- 用量算在對方自己的額度。14 頁論文用「正常」讀完約 50 萬 token(估計),首頁會依文章顯示這次大約用多少(`js/settings.js` 的 `useOf()`)。
- 閱讀記錄和設定只存在每個人自己的瀏覽器,彼此看不到。

## 調整成自己的版本
1. **只改設定**:首頁的「個人設定」可以寫給 Claude 的要求,調作答時間、停筆多久清空、Claude 用的語言。「複製設定」會變成一段文字,別人在「貼上設定」貼上就能用。
2. **改功能**:複製一份 artifact 或 fork 這個 repo,再請 Claude 改。改過的是獨立的一份,不會自動跟著這裡更新。

從 repo 做出自己的 artifact:
1. 在 Claude Code 打開 fork 的 repo。
2. 請它把 `index.html`、`css/`、`js/` 做成一個 artifact,入口是 `index.html`。
3. 請它替這個 artifact 宣告兩個能力:`sample`(`{images:true}`,用來呼叫 Claude)和 `downloads`(存檔用)。少了 `sample` 就不能出題和批改。
4. 在 Claude App 或 claude.ai 打開,第一次開始時按允許。

常改的地方:

| 想改什麼 | 檔案 |
|---|---|
| 各深度的段落大小、秒數、追問次數和評分標準 | `js/core.js` 的 `DEPTH` |
| 出題和批改的提示詞 | `js/prompts.js` |
| 解釋的寫法、用哪個模型 | `js/explain.js` |
| 個人設定的項目 | `js/settings.js`,允許的值在 `js/core.js` |
| 顏色、字級、間距 | `css/tokens.css` |

## 支援的內容
- 檔案:PDF、PPTX、Markdown、HTML、TXT。
- 貼上:文章、Markdown、從網頁複製的內容、HTML 原始碼。HTML 會先轉成 Markdown(`js/markdown.js`)。
- 網址不能直接抓(平台不讓頁面連外),會提示改用複製或下載 PDF。

## 先定時間
- 首頁先選這次讀 30、45 或 60 分鐘,`js/text.js` 的 `buildChunks()` 再決定段落多大。段落有上限(`DEPTH.max`),放不下就分次讀,時間到會在段落結束時停下來存檔。
- 有章節的文章可以勾選要讀哪幾節。附錄和致謝預設不讀;精讀預設只勾方法章節裡放得進這次時間的部分。
- 只讀部分章節時,總結、閉卷回想、出題和批改都只看這次讀的章節;讀完可以接著讀其他章節。
- 閱讀時間依段落長度給 30 到 180 秒。

## 待讀清單
存在瀏覽器的 IndexedDB(`js/queue.js`,最多 10 篇,PDF 連原檔一起存),不跨裝置同步。一次放多個檔案會直接進清單。按「開始」時,有章節的文章會先停在首頁讓人挑章節;略讀和沒有章節的直接開始。

## 閱讀記錄
- 回答一送出就存,批改失敗或關掉頁面都不會不見,下次會接著批改。
- 每段各存一筆(IndexedDB `feynman-notes`,`js/history.js`):題目、回答、批改和參考答案。讀新的一份不會蓋掉舊的,從首頁「讀過的」可以打開。
- 目前讀到哪裡存在 localStorage。另開一篇時,讀到一半的那份會移到 IndexedDB(`feynman-park`,`js/park.js`),連同 PDF 一起保留,首頁列出全部。
- 隔 15 分鐘以上再回來,會先列出最近幾段的要點,按了才計時。
- 同一份開兩個分頁時,較舊的分頁會先接上新的進度。
- 讀完 3 天後,首頁會從讀過的段落挑一題閉卷複習(`js/review.js`),一次一題,不計時、不清空、不發通知。70 分以上就隔 10 天、再隔 30 天,共三次;低於 70 分,3 天後再考。
- 都只在這個瀏覽器裡,不跨裝置同步。

## 發布
每次修改先 commit,再發布到 artifact,版本說明和 commit 訊息對應。
