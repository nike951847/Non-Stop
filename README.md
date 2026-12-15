# Non-Stop:費曼限時閱讀

在 Claude 裡讀論文或投影片的單頁互動工具:依序分段閱讀、限時作答(停筆就清空)、Claude 出題、追問、批改和解釋。

- 只有一個檔案:`index.html`,以 Claude artifact 發布。
- 呼叫 Claude 用平台的 `sample` 能力(`{sample:{images:true}}`),用量算在使用者自己的帳號。
- 外部元件:pdf.js、JSZip、KaTeX(cdnjs);DOMPurify、OpenCC(jsDelivr)。

## 發布
每次修改先 commit,再發布到 artifact,版本說明和 commit 訊息對應。
