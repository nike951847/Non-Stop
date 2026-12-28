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
1. **只改設定**:首頁的「設定」可以開關語音、短休息和防掛機,寫給 Claude 的要求,調作答時間、停筆多久清空、Claude 用的語言。「複製設定」會變成一段文字,別人在「貼上設定」貼上就能用。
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
| 「設定」裡的項目 | `js/settings.js`,允許的值在 `js/core.js` |
| 顏色、字級、間距 | `css/tokens.css` |

## 支援的內容
- 檔案:PDF、PPTX、Markdown、HTML、TXT,以及連圖片一起打包的 ZIP。
- 貼上:文章、Markdown、從網頁複製的內容、HTML 原始碼。HTML 會先轉成 Markdown(`js/markdown.js`)。
- 網址不能直接抓(平台不讓頁面連外),會提示改用複製或下載 PDF。

## 連圖片一起讀
平台不讓頁面載入其他網站的圖,所以圖要和文章放在同一個 ZIP。放進來之後,圖會顯示在原位、可以放大,Claude 出題、解釋和批改時也看得到。

**用 Claude Code 打包**(需要 Python 3.8 以上和 curl;首頁「連圖片一起讀網頁」裡也有這兩行)。先安裝一次:

```
/plugin install nonstop --marketplace nike951847/Non-Stop
```

之後每篇輸入一行,再把做好的 ZIP 拖進首頁:

```
/nonstop:pack https://example.com/article
```

- 網址、`.html` 和 `.md` 檔都可以。打包由 `tools/nonstop/skills/pack/pack.py` 完成,只換圖片位址,不改寫內文。沒有 Claude Code 也能直接用 Python 執行這個檔案。
- 也可以請 Claude Code 把一個主題或專案整理成教材,再用同一個指令打包。這種教材開頭有 `explained: true`,Non-stop 會預設不再附 Claude 的解釋。
- 要登入、付費,或要在瀏覽器裡才會顯示內容的網頁抓不到,請改存成 PDF。

**其他 ZIP 也能讀**:一個 Markdown 或 HTML 檔加上圖片檔就可以,Notion 匯出的 ZIP、瀏覽器「另存完整網頁」後自己壓縮的 ZIP 都行。有好幾篇文章時,優先開 `article.md`,沒有就開最外層、最大的一篇。圖片內嵌在檔案裡的 Markdown(例如 Google 文件匯出的)不用打包。

圖由 `js/pack.js` 處理:一篇最多 80 張,太大的先縮小,圖示略過,存在瀏覽器的 IndexedDB,和 PDF 用同一套清理規則。每段最多送 6 張給 Claude,每張大約讓那一段多用 5 千 token(估計)。

## 要不要附 Claude 的解釋
放進文章後,在首頁選「每段附上 Claude 的解釋」,會記住上次的選擇。沒附的時候,每段仍有「請 Claude 解釋這段」,打開才會問 Claude,只用那一段的用量。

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
- 目前讀到哪裡存在 localStorage。另開一篇時,讀到一半的那份會移到 IndexedDB(`feynman-park`,`js/park.js`),連同 PDF 一起保留。首頁最上面只放一張卡片(進行中的,沒有就放最近讀到一半的或下一篇待讀),其他收在下面。
- 上次的總結從「讀過的」那一筆打開(`openLast()`)。
- 隔 15 分鐘以上再回來,會先列出最近幾段的要點,按了才計時。
- 同一份開兩個分頁時,較舊的分頁會先接上新的進度。
- 讀完 3 天後,首頁會從讀過的段落挑一題閉卷複習(`js/review.js`),一次一題,不計時、不清空、不發通知。70 分以上就隔 10 天、再隔 30 天,共三次;低於 70 分,3 天後再考。
- 都只在這個瀏覽器裡,不跨裝置同步。

## 發布
每次修改先 commit,再發布到 artifact,版本說明和 commit 訊息對應。

## 參考來源
這個工具借用下面這些想法,程式、介面和文字是另外寫的,和這些作者或單位沒有關係。

- 停筆就清空:[The Most Dangerous Writing App](https://github.com/maebert/themostdangerouswritingapp)(Manuel Ebert)。
- 用自己的話講給別人聽,再找出卡住的地方:一般稱為費曼學習法。
- 學習方法的整體想法:[Learning How to Learn](https://www.coursera.org/learn/learning-how-to-learn)(Barbara Oakley、Terrence Sejnowski)。
- 解釋的寫作規範:參考 [ASD-STE100](https://www.asd-ste100.org/) 的原則,改寫成適合中文的簡短規則,不是官方版本,也沒有收錄規範原文。ASD-STE100 是 ASD(布魯塞爾)的著作和商標。
- 閉卷回想和隔幾天複習的設計依據:[Roediger & Karpicke 2006](https://pubmed.ncbi.nlm.nih.gov/16507066/)、[Karpicke & Blunt 2011](https://pubmed.ncbi.nlm.nih.gov/21252317/)、[Dunlosky 等 2013](https://www.psychologicalscience.org/journals/pspi/1529100612453266/)。這些研究沒有測過這個工具,不能當作它有效的證明。

## 授權
程式和文字採用 [MIT 授權](LICENSE)。外部元件(pdf.js、JSZip、KaTeX、DOMPurify、OpenCC)和 Google Fonts 的字型從 CDN 載入,沒有放在這個 repo,各自依原本的授權。你放進去讀的文章不受這個授權影響。
