# 交接文件（給 Codex，2026-11-29；11-30 更新閃電將軍）

三國戰鬥足球：Roblox 版（只維護 Roblox，網頁版不動）。目標玩家是小學生。
詳細的專案規則在 `CLAUDE.md`，進度和計畫在 `PLAN.md`，美術需求在 `docs/art/README.md`。**開工前三份都先讀。**

## 跟使用者溝通的規則（重要）
- **一律用繁體中文回覆**，包含總結和報告。使用者明確要求過，不要用英文。
- 一次只問一個決策問題，句子短、用白話。
- **push 前必須等使用者當次訊息明確說「推」。** commit 可以在本機做。
- commit 訊息用繁體中文，**不要加 Co-Authored-By**。
- 改了遊戲畫面的東西，先自己在 Studio 用 MCP 驗證（截圖），確認沒問題再請使用者試玩。
- 需要新美術時，告訴使用者，並把需求寫進 `docs/art/README.md`。出圖的人會交到 `art-delivery` 分支。

## 派工流程（規劃者／打工仔）
使用者習慣這樣分工：主模型只負責規劃和審查，實作交給便宜的子代理（打工仔）。Codex 能開子代理就照做；不能的話，自己照同樣的步驟走。
1. **理解**：需求不清楚先問使用者，一次只問一題。要搜尋 3 個以上的檔案或讀很長的檔，交給搜尋用的子代理。
2. **規劃**：超過 2 步的工作，寫進 `PLAN.md`（格式：Goal / Constraints / Steps / Lessons learned）。每一步是一個可以驗證的小單位，寫清楚要改哪些檔、用什麼指令驗證。只有規劃者能改 PLAN.md，每完成並驗證一步就打勾。
3. **派工**：打工仔不知道之前的對話，所以每份派工都要能單獨看懂，照這個格式寫：
   ```
   Goal: 1～2 句
   Context: 為什麼要做、相關發現、要照的寫法（路徑:行號）
   Read first: 要先讀的檔
   Change: 改哪些檔、具體行為、函式簽名、邊界情況
   Do not touch: 不能動的檔或範圍
   Verify: 確切的驗證指令（build＋vitest）
   Done when: 完成條件清單
   ```
   每份派工都要加兩句：「**同一個問題失敗 3 次就停下回報，不要硬改**」「**回報用繁體中文**」。
   互不相干、檔案不重疊的步驟可以同時派。
4. **審查**：看打工仔的回報和 `git diff`，確認有沒有超出範圍、測試有沒有被改弱、是否符合規格。
   - 小問題規劃者自己修。
   - 方向錯了就把規格寫得更清楚再派一次。還是不行就換強一點的模型，最後才自己做。
   - 同一步失敗兩次，就停下來把學到的寫進 PLAN.md 的 Lessons learned，重新規劃。
5. **畫面驗證**：截圖、試玩這類視覺檢查交給視覺 QA 子代理，給它檢查清單，要它每項回答 YES / NO / UNSURE 並附文字描述。規劃者只重拍 UNSURE 或 NO 的項目。
6. **收尾**：規劃者自己跑完整的 build 和測試，看過完整 diff。一個驗證過的步驟做一筆 commit。push 要等使用者說「推」。新增套件要先問使用者。

## 工具鏈
- roblox-ts 3.0 ＋ Rojo 7.7.1，程式在 `roblox/src`（client / server / shared）。
- 共用的模擬程式在 repo 根目錄 `src/sim`、`src/ai`、`src/data`，建置時會同步到 `roblox/src/shared/game/**`。**不要直接改 shared/game 底下的副本。**
- 常用指令（Windows PowerShell，先重載 PATH）：
  ```
  $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
  cd C:\Users\Johnny\sanguo-battle-soccer\roblox
  npm.cmd run build      # 建置，必須 0 錯誤、check-locals OK
  npm.cmd run serve      # Rojo 伺服器（背景跑；Studio 按 外掛程式 → Rojo → Connect）
  cd C:\Users\Johnny\sanguo-battle-soccer
  npx.cmd vitest run     # 測試，基準 821 個全過
  ```
- `roblox/src/server/golden.ts` 的 golden 結果不能變。
- `.gitignore` 有 `*.png`，美術檔要用 `git add -f`。
- 抓 art-delivery 分支要強制更新：`git fetch origin +refs/heads/art-delivery:refs/remotes/origin/art-delivery`

## Roblox Studio MCP
- Studio 開的是本機檔 `roblox/sanguo.rbxl`，不是雲端版。手機要看到更新，需要使用者在 Studio 按「檔案 → 發佈至 Roblox」。
- MCP 啟動指令：`cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat`（Studio 要先打開）。
- 每次先呼叫 `list_roblox_studios` 取得 studio_id，因為 id 會變。
- 上傳圖片：`upload_image` 只吃 http 網址。在 `art/incoming` 跑 `python -m http.server 8765`，再傳 `http://localhost:8765/batchN/xxx.png`。拿到的 id 寫進 `roblox/src/client/artIds.ts`。
- 3D 生成：用 `generate_mesh`（文字描述）效果比較好。`generate_procedural_model`（照參考圖）會把參考圖裡的方頭也做進去，不要用。
- 生成的 MeshPart 顏色太淡時，加 SurfaceAppearance（ColorMap = 原 TextureID，Color 設金色），Material 改 Metal。
- 試玩時遊戲的鏡頭腳本會蓋掉 `screen_capture` 指定的鏡頭位置。驗證外觀的做法：在 Client 端用 `execute_luau` require `rankGear` / `lookFx` / `avatars` 模組，把測試主公放在目前鏡頭前方 13～18 studs 再截圖。avatar 載入要等幾秒再拍。
- 除錯用的 Player 屬性（只在 Studio 有效，在 Server 端設）：
  - `DebugLordLevel = n`：主公等級。
  - `DebugGrantAll = true`：全武器、大招解鎖。
  - `DebugStoryWin = true`：比賽直接 1:0 獲勝。
  - `DebugResetProfile`：重置存檔。
- ScreenGui 是 Global ZIndex：ZIndex ≤ 0 會跑到暗色背景底下。

## 2026-11-30 進度：閃電將軍＋試衣間工具（**尚未 commit**）
未 commit 的檔案：`infernoArmor.ts`、`previewStage.ts`、`previewUi.ts`（改動），以及新檔 `lightningPreviewFx.ts`、`lightningTextures.ts`、`boltFx.ts`（已不使用，可刪）、`gearTuner.ts`、`tools/make-lightning-textures.mjs`、`tools/make-helmet-glow.mjs`、`tools/studio-tex-recv*.py`；另外還有 `.claude/`（hook）、`CLAUDE.md`、`PLAN.md`、`sanguo.rbxl`。PLAN.md 的「Goal R3c」記錄了每一輪調整與教訓。

### 做了什麼（使用者已認可的部分）
- **套裝系統**：試衣間的 outfit 可以是 `"none" | "inferno" | "lightning"`。`infernoArmor.ts` 的 `equipInfernoArmor(avatar, gear, id)` 讀 `LookMeshes.<id>_set` 和 `<id>_body`。
- **零件模板屬性**（在 `<id>_set` 的 MeshPart 上）：
  - `Body`、`Offset`、`Rot`、`Scale`：原本就有的對位參數。
  - `OnBody=true`：焊在可見的套裝身體上，不焊在隱藏的主公身上。
  - `AlignJoints="Elbow,Wrist"`：用兩個關節 Attachment 建座標，處理 AI 盔甲身體前臂座標軸是斜的問題。
- **身體模板屬性**（在 `<id>_body` 上）：
  - `ArmSpread`：手臂外張度數。左右肩的 Attachment 座標是鏡像的，所以兩邊用同一個正負號。
  - `HideParts="LeftLowerArm,RightLowerArm"`：被零件取代的部位會塗黑，不是隱形。
- **閃電將軍 Studio 素材**（`ReplicatedStorage.LookMeshes`）：
  - `lightning_body`：generate_avatar 生成的古風男性重甲。
  - `lightning_set`：shoulder_left／right（低多邊形獅頭）、claw_left／right（實心獅爪護臂）、cape、helmet＋helmet_hornL／R。頭盔是**烈火頭盔改閃電配色**，眼睛發光就畫在貼圖裡，`EyeNeon=false`。
  - 舊版和備份都放在 `ServerStorage.lightning_*_old`。
- **配色**：19 張貼圖從粉色轉成藍紫色後重新上傳。原本的 ID 存在零件屬性 `PinkTextureID`／`PinkColorMap` 裡。試衣間的閃電套裝用冷色舞台燈：`applyInfernoBase(avatar, cool)`。
- **特效**：`lightningPreviewFx.ts` 用 `lightningTextures.ts` 和自製貼圖（`tools/make-lightning-textures.mjs` 產生，已上傳，ID 寫在檔頭）。閃電集中在雙肩獅口、披風下緣、雙腳，登場和進球時落雷；披風跑步會飄。
- **試衣間調整滑桿**：`gearTuner.ts`，點「調整」打開。可以選零件，調 Offset／Rot／Scale 各三軸，「輸出」會把 SetAttribute 程式碼印到 Output。使用者用它調好數值再貼回來，是最有效的對位方式。

### QA 工具（打工仔點不到 Studio 的 GUI）
- 開試衣間：F8。
- 切換套裝／視角／跑步／重套裝備：在 `LookPreviewGui` 上設 Attribute `DebugOutfit`、`DebugView`、`DebugRun`、`DebugRefit`。
- 特寫鏡頭：設 `workspace:SetAttribute("PreviewCloseup", "OutfitMesh_helmet")`。**驗收完一定要設回 nil**，不然使用者的鏡頭會卡在特寫。

### Studio 寫入流程（Rojo 沒連時）
- **程式**：`npm run build` → 在 `roblox/out/client` 跑 `python -m http.server 34999` → 用 execute_luau 以 `HttpService:GetAsync` 寫入 `StarterPlayerScripts.TS.<模組>.Source` → `save_place`。
- **只改 Attribute 時**：Studio 可能回報「沒有變更」而不存檔。先改一個 Instance（例如 `ServerStorage.LightningTuneStamp.Value`）再存。在 Play 中存檔會失敗。
- **貼圖改色**：
  1. 跑 `tools/studio-tex-recv*.py <輸出資料夾>`（埠 34997）。
  2. 在 Studio 用 `EditableImage:ReadPixelsBuffer` 讀貼圖，分 8 段 base64 POST 過去（單次上限 1MB）。
  3. 腳本會轉色並存成 PNG，再用 `upload_image` 上傳，換掉 TextureID 或 ColorMap。
- **量模型**：用 `AssetService:CreateEditableMeshAsync(Content.fromUri(MeshId))` 讀頂點。可以用重心或頂點數算零件朝向；沿 z 掃描「最前面的面」可以找到挖空的眼縫。Raycast 打 MeshPart 用的是碰撞外殼，洞會被填滿，不能拿來判斷遮擋。

### 這兩天的教訓（使用者很在意）
- **主 agent 不准自己截圖**：hook 會擋，要派 studio-checker。checker 只能做「是／否」驗收，**不能讓它試數值**，它會亂調。
- **checker 的結論常常不可靠**：例如回報「眼睛有亮」，但其實被擋住。要用可量化或 A/B 對照的方式驗收（開／關某個物件各截一張比對），通過後才能回報使用者。
- **偏色先查燈光**：試衣間原本一律打橘紅火光。
- **SurfaceAppearance.Color 不要用**：拿來染色會讓身體變黑，對 AI 零件也沒效果。
- **外加 Neon 光件容易穿幫或被泛光洗成粉白**：能畫在貼圖上就畫在貼圖上。
- **使用者要求「看過、調好才回報」**：一次一個決策問題，繁體中文。

### 下一步建議
1. commit：問使用者要不要 commit。`boltFx.ts` 已經沒有在用，可以刪。
2. 閃電將軍接進正式比賽角色，並量 10 人同場的效能，烈火也還沒做。
3. 試衣間「正面／背面」按鈕顛倒的舊問題。

## 目前狀態
- 本機還有幾筆沒推（3D 頭盔、第 8 批美術需求、這份交接文件），用 `git log origin/main..HEAD` 查。
- 主公外觀部件共 45 個、10 個部位（`roblox/src/shared/cosmetics.ts`），階級 11 階（`roblox/src/shared/rank.ts`）。
- 外觀拼裝在 `roblox/src/client/rankGear.ts`，特效在 `roblox/src/client/lookFx.ts`，營帳外觀頁在 `roblox/src/client/lookUi.ts`。
- **已完成**
  - 頭盔 6 頂是 3D：模型存在 place 的 `ReplicatedStorage.LookMeshes`，用部件 id 命名，Rojo 不管這個資料夾。
    - 模型上的屬性：`FitDepth`（頭盔深度 ÷ 頭深）、`FitOffsetY`（中心往上幾個頭高）、`FitRotX`（選填）、`HideHair`（選填）。
    - `rankGear.addMeshHelmet` 有模型就用，沒有就退回 Part 拼的版本。
  - 神獸 4 隻、光翼 2 種、光環、漩渦、金龍鱗光軌改用美術貼圖。
  - 營帳部件圖示（`PART_ICON`）、階級徽章、晉升標題已接上。
- **未驗證**：營帳外觀頁的圖示、營帳的階級徽章、晉升畫面在 Studio 的實際畫面。教學關打完才進得了營帳。

## 接下來要做的（依順序）
0. **外觀試衣間（開發用）**：規劃在 PLAN.md「Goal R3b-T」，步驟 T1～T6。做完後，第 8 批部件就能在試衣間即時調整對位。
1. **第 8 批：缺的 20 個外觀部件**，需求在 `docs/art/README.md` 第十二節。
   - 肩甲 4、胸甲 8：3D。
   - 披風 5、靠旗 3：2D 貼圖。
   - 有兩種做法：使用者請人出圖，交到 art-delivery 的 `art/incoming/batch8/`；或直接在 Studio 用 `generate_mesh` 生成。
   - 程式要擴充：
     - 肩甲、胸甲照 `addMeshHelmet` 的模式讀 LookMeshes，對位到 UpperTorso。
     - 披風、靠旗改用 SurfaceGui 貼圖，參考 `addWings`。
2. R3 P4 武器裝備化 → P5 首勝掉寶 → P5b 外觀強化（第 6 批鍛造圖已上傳，id 在 artIds.ts）→ P6 平衡。
3. R2c 出征他國：收服本國 5 將後打他國；每關可選 1v1～5v5，各國最後決戰固定 5v5。
4. R4 主城。
