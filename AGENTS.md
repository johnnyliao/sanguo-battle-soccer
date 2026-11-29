# 交接文件（給 Codex，2026-11-29）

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
