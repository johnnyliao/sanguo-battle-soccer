# 小任務（2026-12-09）：營帳選單與外觀頁
- [x] 1. 營帳／出戰準備的武器選單改成可捲動（三排可見）— me — files: client/storyUi.ts optionGrid
- [x] 2. 外觀頁加「裝備」格（列出有 _set 資產且擁有的新裝備，例玄武；點了送 SetOutfit）＋中間即時 3D 預覽（重用 previewStage，跟著看到的 look／裝備更新，可拖曳轉）— worker — files: client/lookUi.ts, client/storyUi.ts, client/previewStage.ts — verify: npm run build
- [x] 3. 使用者實測：預覽 OK，但要「玄武拆部位、各格隨意搭配」（12-09）
## 裝備拆部位（使用者決定 12-09）
- 沿用舊 5 格：頭盔 helm／肩甲 pauldron+crests／胸甲＝其餘全部（cuirass、belt、bracer、tasset、greave、boot、戰袍 cloth、底衣染色、腰扣）／披風 RuntimeCape／背飾（玄武沒有）。外觀頁另加「武器外觀」格：只換刀的樣子，能力值照營帳武器；武器種類不同就不顯示。
- 存檔 profile.gear.pieces（格→裝備 id）；同格選舊部件或「不穿」會清掉裝備部件；自動穿最新清全部手選含裝備部件。試衣間「穿上出戰」＝所有格都設成該裝備。
- 特效：金／紅階盔甲特效跟著胸甲走，刀特效跟著武器外觀走。
- [x] 4. 資料＋伺服器：GearPieces 型別、gearPiece 指令、存檔清理、SetOutfit 相容、SetupPlayer.gearPieces（不再改主公武器種類）— worker — files: shared/equipment.ts, shared/net.ts, server/match.server.ts, server/profile.ts
- [x] 5. 客戶端穿戴：equipGear 依格過濾、多件混搭、特效容錯、render.ts／previewStage.ts 改吃 gearPieces — worker
- [x] 6. 外觀頁：拿掉「裝備」格、各格列出有該部位的裝備、加「武器外觀」格 — worker
- [ ] 7. 使用者實測

# Goal（2026-12-07 裝備重做：9 套 × 4 階 = 36 件＋關卡掉落）
舊收集裝備（COSMETICS 的盔甲部件、主公舊武器）全部換成高細節新裝備。初階白／中階藍／高階金／傳說紅；金、紅帶高品質特效。

# Constraints / decisions
- **使用者決定（18:55 後）：玩家自己的 Roblox 角色穿上裝備**（保留玩家的頭、臉、方塊手與身形），不換身體；generate_avatar 整身人偶作廢。
- 一件＝畫在玩家四肢軀幹上的高細節戰袍（GearMeshes.<id>_cloth，優先 1024 SurfaceAppearance）＋少量 3D 零件（頭盔、肩甲、胸甲、腰甲、披風，階級越高越多）＋武器。四肢硬殼作廢。使用者強調衣服不可粗糙。
- 同套 4 階同主題，但輪廓要逐階變複雜，不可只換色。
- 三個付費將軍保留不動；不得用其專屬主題／特效（火龍、雷、虎風）。
- 刀 sword：tortoise 玄武、wolf 蒼狼、bloodmoon 血月；槍 spear：phoenix 白鳳、scale 龍鱗、cavalry 鐵騎；扇 fan：crane 鶴羽、star 星宿、bamboo 墨竹。
- id＝<set>_<1..4>；資產 ReplicatedStorage.GearMeshes.<id>_set（盔甲部件）／<id>_weapon；equipment.ts 的 bodyAsset 之後改名。
- 使用者決定：36 件一律不做手指，用玩家原本的 Roblox 手。
- 舊裝備等新的驗收過再刪；開工前 rbxl 已備份。

# 最新交接（2026-12-08 收工，先讀這段；下面的舊交接只當歷史）
**現況**：玄武紅階 tortoise_4 造型（v9）使用者說可以；刀光＋腳下法陣被退回後重做（xw12），審查各 8 分，**等使用者實玩回覆**。沒有工人在跑，Studio 已存檔，全部未 commit。
**下一步**：1) 問使用者紅階特效可不可以；2) 可以才做玄武藍、白（tortoise_1/2 的 _set 已退件，目前穿不了）；3) 再做其他 8 套；4) 掉落、存檔、背包 UI、刪舊裝備。
**做法**：
- 盔甲＝client/gearOrnate.ts 程式建模（set 屬性 Ornate；新設計在 DESIGNS 加一筆）＋tools/make-ornate-textures.mjs 雕花 PBR 圖。
- 特效＝client/gearLegendFx.ts（寶石光、光點、法陣、刀光）＋gearSwing.ts、matchFx.ts（命中星芒）、render.ts（紅裝腳圈變細外框）；貼圖 tools/make-legend-fx-textures.mjs。
- 流程：能看圖的美術工人（opus）＋獨立審查員對照評分，8 分以上才給使用者看；主 agent 只看文字。一個工人一輪 20～30 萬 token，修改要一次列完。
**使用者退件標準**：只換色不行；要細節、細緻、有質感，讓人想收集。退過：粗六角線、均勻半透明的刀光、AI 重畫貼圖、AI 小飾品。審查員退過：像足球的胸徽、青蛙臉、像火焰的頭盔翅。不加手甲（用玩家原本的手）。
**今天的 BUG**：穿套裝不能動＝工人中斷留下 DebugFreezeAI。已清並改 debugHook.ts 不凍真人。**除錯屬性只准在 Play 中設，不准在 Edit 設**（下面舊測試法寫 Edit 設的作廢；DebugGear 在 Client 設、送 story 指令前設即可）。DebugRun（Server）讓主公真的跑；DebugFxHold 定格刀光。
**已知未修**：普攻前臂進胸甲最深 0.27、刀柄尾碰肩甲 1 格（要動揮刀動作）；金階背後像尾巴的東西＝推測是戰裙穿披風（要改 tortoise_3，未動）；法陣暗紅底偏棕。
**未驗證**：特效實際動態、命中星芒畫面、比賽真倒地、試衣間、手機、其他體型（戰袍 UV 與彎角照使用者身形；標準身形仍未問）、多人同場 EditableMesh 額度（約剩 6，每件披風用 1）、金階共用披風程式（xw8-gold 看過正常，之後沒再拍）。
**圖**：scratch-shots/xw12-*（特效）、xw10-red-*（盔甲）。舊版備份 scratch-shots/backup/ornate_v6、v8、v9；退件在 ServerStorage.GearRejects。

# 舊交接（2026-12-08 早上，歷史）
**現況**：樣板「玄武金階 tortoise_3」第 6 版已在故事關穿在使用者自己的角色上，圖已給使用者（scratch-shots/gear-v6-*.png）。**使用者還沒回覆造型可不可以**；沒過關，其餘 35 件未開始。沒有工人在跑。全部未 commit。

**第 7 版（12-08，圖 scratch-shots/gear-v7-*.png 已給使用者，等回覆）**
- 披風卡腿已修：站立＋普攻 226 格、一般跑動 180 格皆 0（衝刺未驗）。戰裙改素黑（貼圖 119151688470747，沒有金邊：UV 碎島；舊版在 GearRejects.tortoise_3_skirt_busy_old）。
- 刀：普攻收招約 0.2 秒擦右肩 0.43（以軀幹外框估），頭 0.08。未修。握點誤差 0。
- 外觀項（戰裙質感、腰扣、刀光、領口、膝蓋）圖檔判讀多為 UNSURE，未過。
- 測試法補充：Actors 只在 Client；Play 前在 Edit 設 DebugFreezeAI=true 比賽才不會被打完；DebugAct="lord_<UserId>:attack" 出招；特寫鏡頭用 Workspace 屬性 DebugWho=charId＋DebugView=Vector3(偏角,距離,高度)＋DebugPart；DebugCape=true 後讀 GearWear 的 CapeDepth／CapeBoost。execute_luau 自己設相機會被遊戲蓋掉。

**第 8 版（12-08）：使用者說造型可以，只嫌刀柄沒拿好；要求先弄完這套。** 圖 scratch-shots/gear-v8-*.png。
- 刀：GripRot 69→0（69 度刀貼著前臂，整段動作穿手臂）、刀放大 1.2、RightGrip=(0.081,-1.716,0)。純動畫 θ=0 待機／跑／普攻 0 穿模；實戰收招淡出時拳頭經過下巴旁約 1～2 格（頭 0.4），是動作本身，未修。
- 戰裙金邊貼圖 109773098209707／金屬 108978013413183；金階特效 GearFx（gearWear.ts 尾端）已做。量產其他武器時握把一律：角度 0、柄要比拳頭（0.94 格）長。

**普攻與試衣間（12-08）**
- 試衣間（出征台→F8）右側改成新裝備清單，「穿上出戰」可穿裝備；shared/creator.ts 的帳號每次載入自動擁有全部物品。
- 刀的普攻：client/gearSwing.ts 共用 bladePose.ts 程式橫斬（刀焊在手上不動，手臂 IK 帶刀；舊的角度表會反握，已廢）。刃向在 GearMeshes.tortoise_3_weapon 的 EdgeDir（真刃＝凸弧 +X，另斜 25 度讓手肘降低；-X 會變刀背砍）。改 EdgeDir／Slash* 後要重跑 anim-check，bladePose 快取不看 EdgeDir。收招 0.95 秒（太快刀面會彈翻）。使用者 12-08 說可以了（跑動出招、刀光、鏟球、收招末段 agent 沒驗過）。槍、扇還沒做。
- Lessons：量測前先確認手上的武器名稱是 <id>_weapon；不要在使用者自己的 Play 裡下指令（先停掉重開）。

**等使用者決定**
1. 第 6 版整體造型可不可以（可以才修下面的清單；要改造型就先改，免得動畫驗兩次）。
2. 各玩家身形 UV 不同，貼圖不通用。建議：穿裝備時換成同一種標準方塊身形，臉、頭髮、配件保留。未問到答案。

**第 6 版待修／待驗**
- 待修：戰裙花紋太雜；披風亂戰中卡腿（約 175 格有 4～10 格，深約 0.6）。
- 待重測：亂戰普攻刀穿頭 36 格、軀幹 61 格，數據不穩（單獨普攻軀幹 2 格，原本的刀 8 格）。
- 沒驗到：握刀近照、腰扣、刀光、披風貼背、膝蓋花紋對齊、披風跳動；animation-reviewer 這輪沒跑。
- 還沒做：金／紅階特效。

**測試方法（必照做）**
- 編輯模式設 Workspace.DebugGear="tortoise_3"、DebugOutfit=nil（平常值 inferno，測完還原），Play 後開**故事關** Net.Command {cmd="story",stageId=1}，不可用 cmd="start"（會穿到武將）。
- 先確認 Player0 的 UpperTorso MeshId 含 8650168468 才往下測。

**檔案**
- roblox/src/shared/equipment.ts：36 件資料＋掉落表＋rollDrop（未接伺服器；bodyAsset 欄位是舊做法，要改成 _set／_cloth）。
- roblox/src/client/gearWear.ts：穿盔甲、戰袍貼圖、武器、執行時披風與腰扣；render.ts 的 debugGear 段呼叫它。infernoArmor.ts 的 fitTemplate、rankGear.ts 的 hideHair 改 export。
- tools/make-tortoise-cloth.mjs（把戰袍畫到肢體 UV）、tools/make-tortoise-cape-texture.mjs、art-src/tortoise/。
- Studio：ReplicatedStorage.GearMeshes.tortoise_3_set／_cloth／_weapon；ServerStorage 的 Mannequin_A_UserAvatar、GearRejects、tortoise_3_old_v3、Tortoise3_GenSources 是工作暫存。
- 備份：scratch-shots/backup/sanguo-before-gear36.rbxl（開工前）。
- 掉落規則（已告知使用者）：教學關不掉；1～7 關贏了 35%，第 8 關必掉；白藍金紅機率見 equipment.ts 的 QUARTER_WEIGHTS；不掉重複。

**使用者要求**：品質細節拉滿、驗收要確實、最小 token、樣板好了直接給圖。

# Steps
- [x] 1. 樣板 tortoise_3（金）：使用者 12-08 說可以了
- [x] 2. shared/equipment.ts 36 件資料＋掉落表
- [ ] 3. 金／紅特效樣板 — verify: studio-checker
- [ ] 4. 玄武其餘 3 階，再做其他 8 套，分批、每套都驗（使用者 12-08 說繼續做）
  - 1/2/4 階武器已存在（EdgeDir 未驗、握柄未照第 8 版修）。身形資料已存 art-src/tortoise/geo。
  - [x] 4a. 三階戰袍顏色圖（法線／金屬／粗糙沿用金階，只上傳顏色）＋紅階特效 — implementer
  - [x] 4b. 三階盔甲零件＋武器握柄刃向 — Studio worker
  - [x] 4c. 上傳戰袍圖、建 _cloth（upload_image 只收網址：python http.server 綁 127.0.0.1 開 cloth 資料夾） — Studio worker
  - 12-08 使用者退回第一版三階（「爛死了」）：盔甲已移到 ServerStorage.GearRejects，白、藍兩階等紅階點頭才做。
  - [ ] 4d. 紅階重做第 5 版（審查員 7/10，金階 6.5）已給圖 scratch-shots/xw5-red-*.png，等使用者回覆。做法：金階零件＋tools/recolor-tortoise-red.mjs 逐像素換色、肩甲放大 1.2、刀＝金階刀 1.06 倍。未驗：動作中肩甲、新刀普攻、披風上的尾巴狀物（金階也有）。
  - 使用者 12-08 回覆 v5：還不夠，要更多細節、更細緻、更有質感（有動力收集），最高品質。
  - [x] 4e. 紅階 v9 造型使用者 12-08 說可以；v10＝打磨＋特效（gearLegendFx.ts），圖 scratch-shots/xw10-red-*.png 已給。做法：client/gearOrnate.ts 程式建模（set 屬性 Ornate，DESIGNS 加一筆）＋tools/make-ornate-textures.mjs 雕花圖。已知：普攻時左前臂進胸甲最深 0.27、刀柄尾碰肩甲 1 格；未驗：手機、其他體型、換裝後特效清除、多人時 EditableMesh 額度（約 6）。測跑動用 DebugRun。
  - [ ] 4f. 紅階刀光＋腳下法陣使用者退回後重做（gearLegendFx.ts、tools/make-legend-fx-textures.mjs），審查各 8 分，圖 xw12-*.png 等使用者回覆。除錯屬性只准在 Play 中設，不准在 Edit 設（曾留下 DebugFreezeAI 凍住使用者主公）。
  - Lessons：美術交給「自己看得到圖的工人」＋獨立審查員並排評分最有效；避開足球狀六角圓徽、獸臉、像火焰的尖形。
  - Lessons：generate_texture 重畫已認可零件＝被退；AI 生成小飾品（蛇冠、蛇頭、盔纓）三次全失敗，不要再用；先跟金階並排給審查員打分，高過金階才給使用者。
  - Lessons：角色只在 Client 的 Workspace.Actors.Player0；DebugAct 要在 **Server** 設（Client 設無效，checker 兩輪因此沒拍到普攻）；全身鏡頭 DebugView=(0,17~20,0)；故事關開始後等 18 秒貼圖才下載完；生成頭盔先量正面最低點（≥0.28 頭高）確認開臉再採用。
- [ ] 5. 存檔 v4、伺服器掉落發放、穿脫、比賽套用（含標準身形，若使用者同意）— verify: build＋Play
- [ ] 6. 背包與掉落 UI
- [ ] 7. 刪舊裝備與引用（COSMETICS 盔甲部件、主公舊武器）、舊存檔轉換 — 新的驗收過才刪
- [ ] 8. 全 36 件總驗收，圖給使用者

# Lessons learned
- 走過的錯路：①整身 AI 人偶（被退：頭手怪）②四肢每節套硬殼（露膚、穿模）③測到趙雲身上。現行＝畫的戰袍＋少量 3D 零件。
- 先做 1 件給使用者看再量產。
- generate_mesh 做披風是硬板；EditableMesh 不能烤成資產（CreateAssetAsync 被拒），所以披風執行時建立。generate_texture 畫戰袍會糊，改用程式畫。
- 武器網格要有 RightGrip attachment（刀柄中央）；tortoise_3_weapon 有 GripRot=(69,0,0)。
- 截圖只有 studio-checker 能拍（hook 擋）；人要佔畫面 80%，否則看不清，白拍。大工人一輪吃 25～34 萬 token，派工要更小更窄。

---

# Goal（2026-12-07 15 名武將普攻／大招檢視，不含三個套裝將軍）
動作順、打擊感好、大招看得清楚。

# Constraints / decisions
- 使用者決定：三個將軍是課金頂級規格，其他武將只做普通規格，華麗程度必須明顯低於將軍。
- 只改 roblox/src/client 表現層，不改 src/sim 規則與數值。比賽路徑（match*.ts）為準，specials*.ts 只給武將展示。
- 命中停頓 0.045 秒（將軍 0.065）。

# Steps
- [x] 1. 共用普攻手感：收招放慢、命中停頓、5 人補刀光、命中特效量控管 — worker — verify: npm run build
- [x] 2. Studio 專用除錯鉤子：指定球員出普攻／大招 — worker — verify: npm run build
- [x] 3. 15 人逐一看普攻與大招 — worker（studio-checker）
- [x] 4. 只修 3 找出的缺點（普通規格）— worker
- [ ] 5. anim-check＋animation-reviewer，截圖給使用者確認

# Lessons learned
- 自動截圖：先在背景啟動 shots 腳本（T0＝現在+200 秒），再讓 Studio 配合 T0；整批拍前先驗一張。execute_luau 執行期間若遊戲改鏡頭，結束時會被還原成 Custom，開賽要用 task.delay／屬性觸發。
- Studio 測試先清 Workspace.DebugOutfit，否則操控的武將會變成套裝將軍。
- fx 貼圖內容碰到格子邊緣會露直邊，抬高或 ZOffset 治不了，只能不用該圖或重做。

---

# Goal（2026-12-05 套裝上線：閃電將軍／烈火將軍）
主公可永久擁有並穿上兩套套裝；取得方式＝遊玩（烈火：任務線；閃電：收集雷紋令）或 Robux 直接買（Game Pass）。

# Constraints / decisions
- 使用者決定：遊玩取得＋Robux 購買兩條路都要。
- 存檔 v3：新增 `outfits: { owned: string[]; wear?: string; quest: Record<outfitId,{step,count}>; tokens: Record<outfitId,number> }`；sanitize 舊存檔補空值。套裝定義集中在 shared/outfits.ts（之後加套裝只加一筆）。
- 進度只在「有獎勵的比賽」（故事關，含組隊幫手）結算時計算；伺服器從 matchInstance 事件累計主公的 進球 / special / hit。
- 烈火任務線（依序）：1 贏 3 場；2 放大招 10 次；3 單場主公進 2 球；4 打通第一章（stage 8）；5 主公 Lv10。第 3 關先送龍炎寶刀（之後再做單獨裝備）。
- 閃電雷紋令：贏 3、輸 1、主公每進一球 +1（每場最多 +2）；60 片兌換。
- 購買：Game Pass（UserOwnsGamePassAsync＋PromptGamePassPurchaseFinished），買到即寫入 owned。Pass id 放 shared/outfits.ts，未建立前為 0＝不顯示購買鍵。建立 Game Pass 前先問使用者價格。
- canWearOutfit 改成查存檔 owned（Studio 保留全開）；SetOutfit 改成寫存檔 wear，比賽讀存檔。

# Steps
- [x] 1. shared/outfits.ts 定義＋存檔 v3 欄位與 sanitize — me 定格式／worker — verify: npm run build
- [x] 2. 伺服器：擁有權檢查、穿脫寫存檔、比賽套用 — me — verify: build
- [x] 3. 進度累計（matchInstance 統計＋settleStory 結算任務與雷紋令、達成即解鎖、結果畫面提示）— worker — verify: build＋vitest（純函式）
- [x] 4. 營帳「套裝」分頁：鎖頭、進度條、穿上／脫下、購買鍵 — worker — verify: build
- [ ] 5. Game Pass：建立兩個 pass（問價格）、伺服器購買處理 — me — verify: Studio 測試購買
- [ ] 6. Studio 實玩驗證＋截圖給使用者 — worker（studio-checker）

# Lessons learned
- 2026-12-07 套裝大招沒跟武器走（比賽與出戰準備畫面已改、編譯通過；**使用者尚未重測確認**）：
  - 原因：applyOutfit 只換外觀（虎風另換普攻），大招仍用存檔 loadout；出戰準備畫面也只讀 loadout。
  - 作法：shared/outfits.ts 的 OUTFIT_GEAR 定義每套的武器與大招（烈火 sword/whirl、閃電 spear/dragonspear、虎風 fan/featherfan）；match.server.ts 的 applyOutfit（比賽）與 storyUi.ts 的 renderLoadout（出戰準備，穿套裝時兩格固定）都讀它。新增套裝要補一筆。
  - 營帳頁仍顯示主公自己的裝備；快速比賽的武將不受影響。

---

# Goal（2026-12-03 將軍動作整合）
動作跟著武器走、將軍只是外觀：刀的動作做一次，烈火／閃電誰拿刀都能用；槍同理。以後烈火可拿槍、閃電可拿刀。

# Constraints / decisions
- 已確認：inferno_body 與 lightning_body 骨架完全相同（16 部位、37 Bone、15 AnimationConstraint，名稱與階層一致），只差網格胖瘦（閃電軀幹手臂較細、腿較長）。
- 武器資產：LookMeshes.inferno_weapon＝龍炎寶刀（blade），lightning_weapon＝長槍（spear）；握法屬性（HoldOffset/HoldRot…）在武器上。
- 共用 IK 已抽到 roblox/src/client/warlordRig.ts（findArm/solveArm 因刀槍握法不同各自保留）。
- 姿勢程式不得出現將軍名稱；武器選擇集中在一張表（outfit→weapon），換武器只改一行。

# Steps
- [x] 1. 抽共用 IK 到 warlordRig.ts — verify: npm run build（PASS）
- [x] 2. 通用命名：身體/手/武器 weld 改成 Outfit* 通用名，姿勢程式改收 body、weapon 參數 — files: infernoSlashPose→bladePose、lightningSpearPose→spearPose、dragonBlade、lightningPreviewFx、bladeAttack、render、previewStage — verify: npm run build
- [x] 3. 武器表＋依武器種類分派姿勢（試穿＋比賽）— verify: build
- [ ] 4.（數據已過：4 組合握持＋出招 OK；待使用者看圖、比賽中閃電持槍未驗）交叉驗證：閃電拿刀、烈火拿槍，anim-check 看手握住、不穿模；握點若因手大小不同跑掉，改成依身體 HandScale 修正 — verify: anim-check + 使用者看圖

# Lessons learned
- 手部焊法不同：烈火的手焊在前臂（id==="inferno"），閃電的手焊在骨架手部（IK 可動）。烈火拿槍時 spearPose 的 findArm 會失敗而停用 → 步驟 3 要統一手部焊法。
- 龍炎寶刀 2026-12-03 放大 1.5 倍（Studio 模板 Size；原尺寸存在屬性 SizeBefore15x）。

---

# Goal
關羽大招改為「騎士衝擊」：3 秒無敵、撞到敵人撞飛倒地、可帶球衝進球門線（門框內）直接得分、也可按攻擊遠射；火龍特效在關羽身上，不在球上。AI 更常放大招。做完 commit、push main、部署 gh-pages、正式網址 e2e，通知使用者。

# Constraints / decisions
- 進門得分與撞飛倒地套用所有 rampage 型武將（趙雲突進撞人共用 rampageBump，也會倒地）。
- commit 不加 Co-Authored-By；push 前先 git fetch；部署流程見 CLAUDE.md / 前次 session。
- 不碰 src/ai/zz_debug.test.ts（不在 git）。

# Steps
- [x] 1. sim：tickRampage 在門框內球門線得分（rampageAtGoalMouth + ballIntoGoal）；rampageBump 一律倒地、RAMPAGE_BUMP_SPEED 380、VZ 220 — files: src/sim/actions.ts, constants.ts
- [x] 2. 改名 騎士衝擊；specialText 文字 — files: src/data/characters.ts, specialText.ts
- [x] 3. 修測試：specialText 長度測試（縮短文字）、kick.test「straight only hitstuns」、lunge/rampage 改期待 down；新增 rampage 進門測試（得分／門柱外不得分／不會烏龍） — verify: npx vitest run
- [x] 4. AI：src/ai/ai.ts SHOT_FULL_CHANCE 0.005→0.02、SPECIAL_RANGE 400→480、rampage/lunge 去掉 nearestOpponent 淨空條件
- [x] 5. 渲染：MatchScene rampageStartFx 加 'dragon' 跟隨關羽（rampageOf、mirror）；移除球上的火龍（dragonShotFx/drawDragonBall/endDragon/clearDragon）
- [x] 6. CLAUDE.md 大招規則更新
- [x] 7. tsc、vitest、build、本機 e2e（preview/special）→ commit、push、部署 gh-pages、正式網址 e2e → 通知使用者

# Lessons learned
- 背景 worker 在 session 結束時會中斷；使用者關機前要提醒。

---
# Goal 2（2026-11-20 下午）
蜀國大招都不需持球；接觸扣體力改百分比（關羽 15%、趙雲 20%、馬超鐵騎 10%）；諸葛亮大招改為隨機打一名敵人（擊倒 1 秒、扣 30%）；張遼新大招「遼來了」（所有敵人恐懼定身 3 秒、扣 10%），新角色圖與紫色特效。完成後 commit、push、部署、正式網址 e2e。

# Constraints / decisions
- 扣 X% ＝ 最大體力的 X%。
- 關羽不持球也能衝撞，只是沒有射門；其他國家的 rampage 武將維持原本扣 8。
- 諸葛亮：不再限前半場；目標＝隨機一名未倒地的敵人（含守門員）。
- 張遼：不需持球；被定身的敵人持球則球掉出（鬆球），人恐懼不能動 3 秒。
- 圖：art-src/zhangliao-sheet.png（5×4 角色）、art-src/zhangliao-fx.png（5 排特效：X 斬、鬼臉爆、鎖鏈鬼手、驚嘆號恐懼、鎖鏈碎裂）。

# Steps 2
- [x] 1. sim：蜀國大招不需持球（資料旗標）＋接觸扣百分比 — worker — verify: vitest
- [x] 2. sim：諸葛亮新大招（隨機擊倒） — worker — verify: vitest
- [x] 3. sim：張遼「遼來了」恐懼定身 — worker — verify: vitest
- [x] 4. AI：新規則下的放招時機 — worker
- [x] 5. 張遼角色圖＋特效切圖、sprites.ts、MatchScene 特效 — worker（me 看截圖）
- [x] 6. specialText、CLAUDE.md、預覽 e2e 更新 — me/worker
- [x] 7. tsc、vitest、build、本機 e2e → commit、push、部署、正式網址 e2e — me＋worker

---
# Goal 3（2026-11-20 晚）
司馬懿新大招：後跳後往前飛一大段，落地小範圍扣 15% 體力＋沉默 2 秒（不能放大招、不能攻擊）。新角色圖（6 排）與綠色烏鴉特效。完成後 commit、push、部署、正式網址 e2e。

# Constraints / decisions
- 不需持球；持球則球跟著飛、落地仍在腳下。
- 後跳 ~30px（9 tick），前飛 ~320px（30 tick），全程無敵；落地半徑 ~70px。
- 沉默 120 tick：不能 L、J（攻擊／鏟球／撲救／射門／蓄力）、K（傳球／叫球）；只能移動（持球可帶球）。
- 圖：art-src/simayi-sheet.png（1024×1536，6×4：待機、走、扇攻擊、起跳 4 格、空中/落地/起身、受擊/倒地/起身）、art-src/simayi-fx.png（1122×1402，5×4：羽扇斬、黑煙後跳、烏鴉飛行尾跡、落地綠焰圈、命中爆）。

# Steps 3
- [x] 1. sim：mode 'leap' + 沉默狀態 + 測試 — worker — verify: vitest
- [x] 2. AI：放招時機 — worker（與 3 平行）
- [x] 3. 切圖、sprites.ts、MatchScene 特效、e2e — worker（me 看截圖）
- [x] 4. CLAUDE.md、tsc/vitest/build → commit、push、部署、正式網址 e2e — me＋worker

---
# Goal 4（2026-11-20 晚）
許褚（GK）新大招「惡虎吞天」：背後召喚虎頭，自動吞下一次射正球門的射門，吐出成超遠高飛球；砸到敵人扣 80%＋暈眩 3 秒；沒吞到則往前小範圍震退扣 10%。新角色圖（6 排）與火虎特效。完成後 commit、push、部署、正式網址 e2e。

# Constraints / decisions（未指定處由 me 先定，已告知使用者）
- 不需持球；按下後「虎守」最長 5 秒（300 tick），許褚倒地時不攔。
- 攔截：敵方射正球門的射門（含必殺球）進入許褚 150px 內 → 吞；不含帶球衝門。
- 吞後球留虎口 0.5 秒，往敵方方向吐出高飛球 ~450px；落下途中碰到敵人扣 80%、暈眩 180 tick。
- 5 秒內沒吞到：前方 ~90px 半圓震退、扣 10%。
- 圖：art-src/xuchu-sheet.png（6×4：待機、走、攻擊、撲救 4 格、吼叫/持錘、受擊/倒地/起身）、art-src/xuchu-fx.png（5×4：地面爆裂、火虎環、虎頭吞（張口/漩渦/閉口發光）、虎頭吐、火虎尾跡）。

# Steps 4
- [x] 1. sim：mode 'tiger' + 測試 — worker — verify: vitest
- [x] 2. AI：放招時機 — worker（與 3 平行）
- [x] 3. 切圖、sprites.ts、MatchScene 特效、e2e — worker（me 看截圖）
- [x] 4. CLAUDE.md、驗證 → commit、push、部署、正式網址 e2e — me＋worker

---
# Goal 5（2026-11-20 晚）
曹操（MF）新大招「霸刀連斬」：5 秒內每秒 2 刀（共 10 刀），每刀朝前方最近敵人射出短程刀氣；命中扣對方 5%、曹操回 5%、對方硬直 0.3 秒。不需持球、可移動、持球時球留腳下。新角色圖（6 排）與七星刀氣特效。完成後 commit、push、部署、正式網址 e2e。

# Constraints / decisions（未指定處由 me 先定，已告知使用者）
- 刀氣射程 ~120px、命中第一個敵人即消失；目標＝面向那側最近敵人，沒有則正前方。
- 扣對方 5%（對方最大體力）、回曹操 5%（曹操最大體力，不超過上限）；硬直 18 tick。
- 不無敵；倒地／硬直中不出刀但 5 秒照算；J 照常。
- 體力歸零倒地改 1.5 秒（DOWN_TICKS_EXHAUSTED 150→90，使用者 11-20 決定），起身回 50% 不變；併入 sim worker。
- 圖：art-src/caocao-sheet.png（6×4：待機、跑、攻擊、第 4 排起手（舉刀×2、刺、架式）、第 5 排連斬循環、受擊/倒地/起身）、art-src/caocao-fx.png（5×4：藍色刀弧、七星點亮、刀氣飛行、紅色受傷火花、紅旋→藍金回復光圈）。

# Steps 5
- [x] 1. sim：mode 'slash' + 測試 — worker — verify: vitest
- [x] 2. AI：放招時機 — worker（與 3 平行）
- [x] 3. 切圖、sprites.ts、MatchScene 特效、e2e — worker（me 看截圖）
- [x] 4. CLAUDE.md、驗證 → commit、push、部署、正式網址 e2e — me＋worker

# Steps 5b（使用者 11-20：張遼太強）
- [x] 5. 張遼「遼來了」改成以自身為中心半徑 FEAR_RADIUS=200px（不再全體）；AI 改成範圍內有敵方持球者或 ≥2 人才放；preview e2e 的「5 人被定身」改成範圍內人數；特效爆圈大小對應範圍 — worker（已派；e2e 檢查由曹操畫面 worker 放寬為 ≥1）

---
# Goal 6（2026-11-20 晚）重做關羽
平常步行（新圖），大招才騎車：騎車往前衝一小段，上下有範圍，碰到的敵人被往外推擠、扣 20%；新特效。完成後 commit、push、部署、正式網址 e2e。

# Constraints / decisions（未指定處由 me 先定，已告知使用者）
- 新 mode 'ride'（取代關羽的 rampage；其他國家 rampage 不變）：不需持球；衝刺 260px／30 tick，全程無敵；持球則球跟著，門框內過球門線直接得分（同 lunge）。
- 碰撞帶：路徑上下 ±45px；碰到的敵人往遠離關羽路徑的方向推開（側向為主＋往前），扣 20%（bumpPct 0.2），硬直 18 tick，不倒地；每人一次。
- 舊 3 秒 rampage、J 必殺球拿掉。舊圖移到 art-src/old/*-v2.png。切圖：--rows 6 --keep-white --clear-pockets。
- 圖：art-src/guanyu-sheet.png（1024×1536，6×4：待機、走、攻擊、第 4 排（吼、上車、跳上、騎）、第 5 排（翹孤輪、騎刀前指、騎、下車）、受擊/倒地/起身）；art-src/guanyu-fx.png（1024×1536，6×4，256px 格：綠色刀弧、綠焰圈、排氣火焰、綠龍環、地面火痕、命中爆）。

# Steps 6
- [x] 1. sim：mode 'ride' + 測試 — worker — verify: vitest
- [x] 2. AI — worker（與 3 平行）
- [x] 3. 切圖、fx、sprites.ts、MatchScene、e2e — worker（me 看截圖）
- [x] 4. CLAUDE.md、驗證 → commit、push、部署、正式網址 e2e — me＋worker

---
# Goal 7（2026-11-20 晚）曹操自動揮刀
大招 5 秒內每 0.3 秒（18 tick）自動揮一刀（共 16 刀）：每刀＝前方近身攻擊判定（效果同普通攻擊）＋射一道刀氣（命中扣 5%、回 5%、硬直 0.3 秒）。揮刀不鎖移動、可帶球。每刀播一輪第 5 排揮刀動畫（約 0.3 秒）。

# Steps 7
- [x] 1. sim＋render＋e2e — worker — verify: vitest、e2e
- [x] 2. CLAUDE.md、commit、push、部署、正式網址 e2e — me＋worker
- 11-20：許褚 preview e2e「spits the ball」偶發失敗＝讀取時機太晚（吐球只飛約 0.9 秒）；已改為逐格記錄（已修）。

---
# Goal 8（2026-11-20 晚）
趙雲突進每撞到 1 敵人回自己 20%；張飛 AI 敵方射門時能放就放怒吼，怒吼能把範圍內的球震開（含高球、必殺球）；己方每人頭上顯示龍頭體力條（敵方不顯示，左上主角體力條移除）；大招不再在畫面中間顯示招式名。

# Constraints / decisions
- 怒吼範圍維持（中心前 30px、半徑 105px：站門中央時兩門柱距圓心約 50px，已全覆蓋），只新增震球。
- 體力條顏色：>60% 綠、30~60% 黃、<30% 紅。素材 art-src/stamina-bar.png（1448×1086 RGBA，三條：綠滿、黃半、紅少）。

# Steps 8
- [x] 1. sim＋AI（趙雲回血、怒吼震球、張飛 AI）— worker A — verify: vitest
- [x] 2. render（頭上體力條、移除中央招式名、移除左上體力條）＋e2e — worker B（與 1 平行）
- [x] 3. CLAUDE.md、commit、push、部署、正式網址 e2e — me＋worker
- [x] 4. 許褚顯示放大：displayHeight 60→84（縮放比 0.21→0.29，張飛 0.28、關羽 0.27），只動畫面 — me

---
# Goal 9（2026-11-20 晚）甄姬
魏國陣容改為 許褚 GK／曹操 DF／甄姬 MF／司馬懿 MF／張遼 FW（典韋下場，列入未入選）。甄姬大招「冰雨招來」：以施放位置為中心半徑 110px 的冰雨＋冰刺圈，持續 4 秒，固定在原地；範圍內敵人速度剩 15%（離開即恢復），每 0.5 秒扣 5%（最多 8 次）；持球不持球皆可。

# Constraints / decisions
- 甄姬：體型 S，能力 4/6/5/9/5（技巧型中場）；曹操改 DF 能力 7/5/7/6/8（使用者要求依位置調整）；每隊總和自動正規化 150。
- 圖：art-src/zhenji-sheet.png（1122×1402，5×4：待機、走、鏈攻擊、施法姿勢（甩鏈、舉鏈旋、閉眼施法、收）、受擊/倒地/起身）、art-src/zhenji-fx.png（1122×1402，5×4：冰弧（攻擊）、冰雨（循環）、冰刺圈（地面）、雪花爆（施放）、冰晶碎（命中/結束））。

# Steps 9
- [x] 1. data＋sim：陣容、mode 'icefield'＋測試 — worker — verify: vitest
- [x] 2. AI — worker（與 3 平行）
- [x] 3. 切圖、fx、sprites.ts、MatchScene、e2e — worker（me 看截圖）
- [ ] 4. CLAUDE.md、commit、push、部署、正式網址 e2e — me＋worker
- 11-20：諸葛亮 e2e 偶發失敗的真因＝擊倒後才截圖、受害者已起身；改成每格記錄是否有人倒地。e2e/sprite-machao.mjs、sprite-zhaoyun.mjs 截圖路徑仍指向舊 session，待改。

---
# Goal 10（2026-11-20 晚）角色音效（先蜀國 5 人）
每人：普攻音、大招音（依大招事件分段）、無字吶喊（formant 合成）。Web Audio 程式合成，不用音檔、不加套件。網址 ?sfx=1 試聽頁。非蜀國維持原通用音效。

# Steps 10
- [x] 1. synth.ts、characterSounds.ts、AudioPlayer 依角色、試聽頁、測試、WAV 檢查 — worker
- [x] 2. me 審 → commit、push、部署 → 使用者在 ?sfx=1 試聽 → 調整 → 再套魏、吳
- 11-20：體力條加粗採 A 版（寬 76、等比例，STAMINA_BAR_W/VSCALE 常數，B 版＝寬 60、垂直 1.5 倍）。
- 11-20：使用者試聽後「呼喊全部不夠兇」→ 重做 warCry（3 聲部、喉音、失真、沙啞、回音、shout bus），舊版保留為 X.shoutOld 供對照。
- 11-20：關羽／馬超／趙雲呼喊不行 → 各做 A 低沉吼、B 氣音喊、C 短促爆喝（X.shoutA/B/C）放試聽頁，待使用者挑選。
- 11-20：使用者選定 關羽 C、馬超 C、趙雲 C（短促爆喝）為遊戲內呼喊；張飛、諸葛亮維持 warCry 版。下一步：魏、吳角色音效。

---
# Goal 11（2026-11-20 晚）魏國五人音效
同蜀國：普攻、大招分段、呼喊（預設：許褚低沉長吼、其餘短促爆喝；每人另有 A/B/C 候選），試聽頁加魏國區。

# Steps 11
- [x] 1. 魏國 recipes、STAGES、試聽頁、測試、WAV 檢查 — worker
- [ ] 2. me 審 → commit、push、部署 → 使用者試聽挑呼喊 → 套用
- 11-20：魏國音效完成待試聽。已知：冰雨背景音固定 4 秒，提前結束（換場）時不會跟著停，只在離開比賽時停。
- 11-20：使用者選定魏國五人全部用 C 短促爆喝（含許褚）。

---
# Goal 12（2026-11-20 晚）
- [x] 1. 手機選角後黑畫面：原因＝比賽開始一次載入全部 15 人＋特效約 28MB、無載入畫面（舊版同樣慢，非退化）；已加載入進度條
- [x] 2. 曹操霸刀：普攻/鏟球/蓄力時照樣自動揮刀；0.3→0.2 秒一刀（25 刀）— worker
- [x] 3. 吶喊全部移除（遊戲內與試聽頁；未用到的 shout recipe/warCry 一併清掉）— 等 1 完成再派（避免同改 src/audio）
- [ ] 4. 部署（含 0202ddb 魏國呼喊 C）＋正式網址 e2e
- [x] 5. 載入優化：只載上場兩國角色、角色圖縮到 2.2× displayHeight、fx 180→120 格、選角後背景預載（SheetLoadScene）；首次 27.7→14 MB，慢 3G 137→68 s
- 待辦：machao-cavalry 與 181px fx（趙雲/諸葛亮/馬超/張飛）還沒縮；體力條圖片仍在比賽開始時才載（約 2 秒）。

---
# Goal 13（2026-11-24）孫策「揚帆起航」
孫策（吳 FW）大招：上船滑行 4 秒、移速 +50%；碰到敵人→下船（大招結束），該敵人被擊飛空中再落地共 1 秒；滑行中碰到的第一名隊友上船同行；持球不持球皆可，持球時球跟著船。新角色圖（大鎚）與水花特效。

# Constraints / decisions（未指定處 me 先定，已告知使用者）
- 持續 4 秒；船上孫策與乘客無敵；玩家照常操控方向（1.5 倍速），J/K 照常（射門、傳球不會結束航行）。
- 撞敵：只擊飛第一個碰到的敵人（不扣體力，可再調），持球者掉球；孫策下船、乘客一起下船。
- 乘客：第一個碰到、未倒地的隊友；上船後位置跟船走、不能自己動，下船後恢復。
- 圖：art-src/sunce-sheet.png（1122×1402，5×4：待機、跑、鎚擊、船（跳上、航行×2、跳下）、受擊/倒地/起身）；art-src/sunce-fx.png（1402×1122 橫式，5×4：地面爆裂、水花圈（召船）、浪花尾跡、水爆木屑（撞擊）、星星爆（擊飛落地））。

# Steps 13
- [x] 1. sim：mode 'sail'＋測試 — worker
- [x] 2. AI — worker（與 3 平行）
- [x] 3. 切圖、fx、sprites.ts、MatchScene（乘客上船繪製）、e2e — worker（me 看截圖）
- [x] 5. CLAUDE.md、commit、部署、正式網址 e2e — me＋worker
- [-] 4. 音效：使用者 11-24 喊停（要改用網路素材包整合）。孫策合成音效半成品備份在 scratchpad/sunce-sounds-wip.patch，src/audio 已還原。

---
# Goal 14（2026-11-24）小喬「吹飛」
吳國陣容：黃蓋 GK／太史慈 DF／周瑜 MF／小喬 MF／孫策 FW（甘寧下場，列入未入選）。小喬（S，3/6/5/9/5）大招：瞄準面向方向最近敵人（≤300px，沒有則前方 150px）腳下放櫻花陣，0.5 秒後原地櫻花龍捲風，半徑 90px 內敵人擊飛 1 秒、扣 50%、持球者掉球；施放點固定；持球不持球皆可。音效暫不做。

# Constraints
- 圖：art-src/xiaoqiao-sheet.png（1122×1402，5×4：待機、走、扇攻擊、施法（甩扇、舉扇、揮扇、收）、受擊/倒地/起身）；art-src/xiaoqiao-fx.png（1122×1402，5×4：櫻花扇弧、櫻花陣、櫻花龍捲、落地花圈、花爆）。

# Steps 14
- [x] 1. data＋sim：陣容、mode 'gust'＋測試 — worker
- [x] 2. AI — worker（與 3 平行）
- [x] 3. 切圖、fx、sprites、MatchScene、e2e — worker（me 看截圖）
- [x] 4. CLAUDE.md、commit、部署、正式網址 e2e — me＋worker（preview.mjs 首跑一次失敗：孫策預覽 pageerror「drawImage of null」，重跑 PASS；疑似預覽啟動競態，待觀察）
- 11-24：擊飛（孫策撞船、小喬吹飛）改為空中 0.6 秒（LAUNCH_AIR_TICKS 36，最高約 40px）＋落地躺 0.4 秒，總 1 秒；原本 1 秒全在空中會飛到約 116px 出畫面。

# Goal 15（2026-11-24）大喬「時空之門」
吳國陣容：黃蓋 GK／大喬 DF／周瑜 MF／小喬 MF／孫策 FW（太史慈下場，列入未入選）。大喬（M，5/6/7/6/8）大招：施放點開大範圍法陣（半徑 140px，固定原地，持續 2 秒）；施放後 0.5 秒把場上隊友（不含守門員；倒地、無敵、坐船中的不拉）瞬移到她身邊一圈約 50px，持球隊友帶球過來；法陣內敵人速度剩 30%，每 0.5 秒扣 5%（最多 4 次）。持球不持球皆可。武器花舞扇。音效暫不做。

# Constraints
- 圖：art-src/daqiao-sheet.png（1122×1402，5×4：待機、走、扇攻擊、施法（蹲、舉扇、張口、持扇）、受擊/倒地/跪/起身）；art-src/daqiao-fx.png（1448×1086，6 列×4：扇弧、法陣成形、法陣煙霧循環、召喚光柱、落地爆、鎖鏈）。
- 範本：甄姬冰雨（iceFields）＝固定法陣＋緩速＋DoT。

# Steps 15
- [x] 1. data＋sim：陣容、mode 'portal'＋測試 — worker（556 tests）
- [x] 2. AI — worker（與 3 平行）（敵持球者在 140px 內或 140px 內 ≥2 敵就放；563 tests）
- [x] 3. 切圖、fx、sprites、MatchScene、e2e — worker（me 看截圖；法陣 ADD 疊草地變黃白 → fx 轉透明圖＋法陣 NORMAL 混合）
- [x] 4. CLAUDE.md、commit（dfa5977）、部署（index-CQNt4CXb.js）、正式網址 e2e 7 支全 PASS — me＋worker

# Goal 16（2026-11-24）孫權「受箭回舟」（守門員）
吳國陣容：孫權 GK／大喬 DF／周瑜 MF／小喬 MF／孫策 FW（黃蓋下場，列入未入選）。孫權（M，6/5/7/6/9）大招：自家球門前召喚戰船橫擋門口（固定），持續 2 秒；期間擋下所有朝球門的球（射門、必殺球、傳球皆彈回成鬆球）、敵人穿不過船身、孫權無敵；每擋下一次（擋球或打孫權）船上多插一支箭（只是畫面）；第 2 秒戰船回轉射箭（沒擋到也射）：船前方約 300px×寬 240px 敵人擊退、扣 30%、持球者掉球。持球不持球皆可。音效暫不做。

# Constraints
- 圖：art-src/sunquan-sheet.png（1402×1122，5×4：待機、走、劍攻擊、施法（舉劍、指劍喊、收劍、指劍）、受擊/倒地/跪/起身）；art-src/sunquan-fx.png（1402×1122，5×4：箭矢、戰船浮現（水圈→出船）、戰船插箭 1～4 階、回轉萬箭齊發、箭落地爆）。

# Steps 16
- [x] 1. data＋sim：陣容、mode 'arrowship'＋測試 — worker（579 tests；球 z≤60 才擋；擋攻擊掛在 applyHit/applySpecialHit）
- [x] 2. AI — worker（與 3 平行）（敵方射門 |vx|≥200 且離門 250px 內，或敵持球者離門中心 200px 內；586 tests）
- [x] 3. 切圖、fx、sprites、MatchScene、e2e — worker（me 看截圖；戰船改 NORMAL 混合、放大 230px 並往場內偏；預覽改在門前）
- [x] 4. CLAUDE.md、commit、部署、正式網址 e2e — me＋worker（與周瑜一起；f55e2e1，index-DgV2ZIE1.js，正式網址 8 支全 PASS）

# Goal 17（2026-11-24）周瑜「赤壁東風」（中場；使用者要求沿用舊名，效果換新）
周瑜原本只有舊的持球必殺（赤壁東風蛇行球）、沒有角色圖。新大招：以施放位置為中心半徑 150px 東風陣（固定原地 3 秒）；施放瞬間範圍內敵人被吹到範圍外（擊退＋短暫硬直，持球者掉球）；之後 3 秒範圍內敵人速度剩 15%（緩速 85%，與冰雨／法陣取最慢）、每秒扣 10%（第 1、2、3 秒各一次，最多 30%）。持球不持球皆可。數值不變（5/6/5/10/4）。
- 圖：art-src/zhouyu-sheet.png（1122×1402，5×4：待機、走、劍攻擊、施法（舉手、按劍閉目、張臂、指劍）、受擊/倒地/躺/起身）；art-src/zhouyu-fx.png（1402×1122，5×4：火焰劍弧、龍捲成形、吹開爆環、東風陣循環、緩速下壓箭頭）。

# Steps 17
- [x] 1. sim：mode 'eastwind'＋測試 — worker（608 tests；靠邊者沿 170px 圈滑到場內）
- [x] 2. AI — worker（敵持球者 150px 內或 ≥2 敵；614 tests）
- [x] 3. 切圖、fx、render、e2e — worker（me 看截圖；拿掉過時的「需持球」e2e）
- [x] 4. 文件、commit、部署（孫權＋周瑜一起）、正式網址 e2e（f55e2e1，8 支全 PASS）

# Goal 18（2026-11-24）音效包整合（孫權、周瑜上線後）
- 來源：/home/safe3admin/150gameeffectsounds/（150 個 WAV，56 MB；LICENSES.txt：全部 CC0 1.0，不需標註；來源 CoMiGo、Kenney、Kronbits、lentikula）。分類：01 近戰（拳擊打擊、刀出鞘、刀切）、02 遠程（射擊、雷射）、03 爆炸破壞、04 魔法（火、冰、水、風、雷、土、植物、治療衝擊、充能）。
- 使用者要求：我自己配，先做試聽頁給他聽，確認後才接進比賽。舊 Sun Ce 合成音效 WIP 在 scratchpad/sunce-sounds-wip.patch（可能不再需要）。
- 做法草案：挑選的檔案轉 ogg/mp3（mono、短、裁靜音）放 public/sfx；15 名武將普攻、大招（分段：施放／命中／結束）＋通用（踢球、倒地、進球）對應表；?sfx=1 試聽頁改為播放檔案。
- 使用者提醒：有些檔案試聽聽不到聲音。挑選前先逐檔量峰值／RMS（含只有極低頻或極短的檔），過濾掉近乎無聲的，再挑。
- 掃描結果（scratchpad/sfx/scan.tsv）：沒有完全無聲的檔；排除 29 個重低音（手機／筆電喇叭聽不到，最可能是使用者說的「沒聲音」）＋3 個極小聲拔刀聲。
# Steps 18
- [x] 1. 候選素材＋試聽頁 ?sfx=pack（每格 A/B/C，音量拉齊）— worker；已部署（99 檔 5.6 MB）
- [x] 2. 使用者挑選 → 接進比賽 — worker（33 格；hit_punch=Break_01、hit_heavy=BlastImpact_03＋impact_punch_heavy_003@0.8）
- [x] 3. 文件、commit（1f8828b）、部署、正式網址 e2e（sfx 33 檔全 200、special、mobile PASS）

- 2026-11-24 使用者第一輪選擇（v2 試聽頁）：
  - kick_pass = B：SmallImpact_02_s01.wav
  - kick_shot = A：Impact_01_s01.wav
  - down = C：Break_02_s01.wav
  - goal = C：Retro Explosion Short 01_s05.wav
  - swing_heavy = C：ShootShort_s01.wav
  - swing_blade = A：knife_slice_48kHz_16bit_0.51s_9438a1db_s03.wav
  - swing_fan = C：Healing Spell Impact 9_s08.wav
  - zhangfei_roar = B：explosion_crunch_002_48kHz_16bit_1.26s_e0852ce0_s04.wav
  - guanyu_ride = A：Retro Explosion Swoshes 04_s05.wav
  - zhugeliang_charge = B：Healing Spell Impact 6_s08.wav
  - zhugeliang_hit = C：Healing Spell Impact 12_s08.wav
  - machao_cavalry = C：explosion_crunch_002_48kHz_16bit_1.26s_e0852ce0_s04.wav
  - zhaoyun_lunge = A：ZapLauncher_01_s01.wav
  - xuchu_guard = B：Earth Spell Impact 2_s07.wav
  - xuchu_swallow = A：EnergyZap_s01.wav
  - xuchu_spit = B：Shoot_04_s01.wav
  - caocao_wave = C：Shoot_03_s01.wav
  - zhenji_ice = B：Ice Spell Impact 2_s06.wav
  - zhenji_pulse = B：BreakGlass_01_s01.wav
  - simayi_leap = B：Retro Charge Off 11_s05.wav
  - simayi_land = A：EMP_02_s01.wav
  - zhangliao_fear = B：explosion_crunch_002_48kHz_16bit_1.26s_e0852ce0_s04.wav
  - sunce_sail = A：Water Spell Impact 2_s06.wav
  - sunce_crash = B：BlastImpact_03_s01.wav
  - xiaoqiao_gust = B：Wind Spell Impact 1_s07.wav
  - daqiao_portal = A：Healing Spell Impact 6_s08.wav
  - daqiao_summon = A：Healing Spell Impact 4_s08.wav
  - sunquan_ship = B：Water Spell Impact 2_s06.wav
  - sunquan_block = A：Impact_02_s01.wav
  - sunquan_volley = A：Laser Rifle 2_s09.wav
  - zhouyu_wind = B：Wind Spell Impact 3_s07.wav
  - hit_punch：重找（三個 impact_punch_medium 都不要）；hit_heavy：A（impact_punch_heavy_000）暫留但要再找更好的。
- 720b69b 部署後正式網址 e2e：sfx/preview/sprite/mobile/stamina PASS；special 首跑 waitForFunction 逾時一次、重跑 PASS（未查，待觀察）。

# Goal 19（2026-11-24）Roblox demo（規劃書 docs/roblox-rpg-plan.md）
- 使用者要求：先做一個 Roblox demo 給他看。
- 做法：另開 ~/sanguo-roblox（不動網頁版）；roblox-ts 把 src/sim 複本編譯成 Luau；Rojo 在 122 build 出 .rbxlx，使用者在筆電 Studio 開啟按 Play。Lune（Luau 執行器）在 122 跑 AI 對 AI 驗證規則。
- demo 範圍：色塊／方塊角色＋名字（圖片要上傳 Roblox 才能用，先不做）、斜側固定鏡頭、1 真人＋AI 5v5、鍵盤＋手機按鈕。
# Steps 19
- [ ] 1. 工具＋R0 可行性：裝 roblox-ts、Rojo、Lune；編譯 sim 複本、列不相容處並修到能編譯；Lune 跑 AI 對 AI 一場 — worker
- [ ] 2. 遊戲腳本：伺服器 60Hz 跑 step、客戶端送按鍵、畫面同步、鏡頭、UI — worker
- [ ] 3. rojo build → .rbxlx，交給使用者在 Studio 試玩 — me

---
# Goal R0（2026-11-24）Roblox 可行性試驗
src/sim（＋ai、data）用 roblox-ts 編譯成 Luau，在 Roblox 伺服器跑一場 AI 對 AI，結果（比分、最終狀態 hash）跟網頁版（Node）一致。

# Constraints / decisions
- 開發全在 Windows 這台；Roblox 專案在 roblox/（roblox-ts 3.0 + Rojo 7.7.1）。
- 唯一來源是 ../src/{sim,ai,data}：roblox/scripts/sync-game.mjs 把非 test 的 .ts 複製到 roblox/src/shared/game/（gitignore），不在 roblox/ 裡手改規則。
- 相容性修改改在 ../src，網頁版行為與 vitest 必須不變（亂數、hash 結果要跟原本逐位元相同）。
- 實作、編譯、跑測試一律派 Haiku 打工仔；me 只規劃、審查 diff。
- 平台差異集中在 src/sim/num.ts（PI、INF、abs/sqrt/min/max/floor/sign/sin/cos/atan2、round、len、fail、sortBy、imulU）；Roblox 版用 roblox/overrides/ 的同名檔覆蓋（sync 時蓋上）。sim/ai/data 不得直接用 Math、Infinity、陣列/字串 .length、throw new Error、Array.sort、Array.from、flatMap、null。
- 亂數：imulU 用純算術（16 位元拆半），兩邊同一份程式；web 結果須跟 Math.imul 版逐位元相同（測試比對）。
- round：web 用 Math.round；Roblox 用 floor(x+0.5)。sortBy 回新陣列且穩定（Luau table.sort 不穩定，Roblox 版自己寫插入排序）。
- hash.ts（JSON/structuredClone）只給 web；Roblox 版覆蓋，跨平台比對用第 3 步的正規化摘要（數字比 64 位元原始位元）。
- sync 改成只寫有變的檔、刪多的檔，不整個資料夾刪（整個刪會讓 rojo serve 當掉）。

# Steps R0
- [x] 1. sync 腳本 ＋ 首次 rbxtsc 編譯，分類統計錯誤（不修）：235 錯，見 roblox/R0-SURVEY.md — worker
- [x] 2a. src：新增 num.ts，sim/ai/data 全改用它＋null→undefined＋rng 改 imulU — worker — verify: 根目錄 vitest＋tsc
- [x] 2b. roblox：overrides（num、hash）、sync 支援覆蓋與增量寫入 — worker（與 2a 平行）
- [x] 2c. 合併後 rbxtsc 第二輪錯誤清到 0（只剩 `next` 是 Luau 保留字，已改名）— worker
- [x] 3. 對答案（web：25 checkpoints，蜀 1:0 魏，tick 14851 結束）：num.ts 加 f64hex/entriesSorted/kindOf/fnv1aUtf8；src/sim/digest.ts 正規化摘要；src/ai/selfplay.ts 可分段跑的 AI 對 AI；web 產生 golden（每 600 tick 比分＋摘要）寫成 roblox/src/server/golden.ts；Roblox 伺服器腳本分段跑（每段 task.wait）並自動比對，印 R0 PASS / 第一個不一致的 checkpoint — worker（me 定介面）
- [x] 3b. Luau 200 local 上限：actions.ts 改 `import * as C`、constants 拆 3 檔、build 加 check-locals — worker
- [x] 3c. 修 -0 語意（sign/min/max/round 照 JS，src/sim/jsmath.ts）＋ fdlibm sin/cos/atan2 純 TS 移植（src/sim/fdlibm.ts，Roblox 用；web 仍用 Math，測試比對 ~180 萬組逐位元相同）— worker；-0 字面值改成執行期算（Luau 可能把 -0 常數折成 +0）— me
- [x] 4. Studio 實跑：**2026-11-24 R0 PASS**（25 checkpoints 全一致，tick 14851，蜀 1:0 魏，Roblox 2.6s 含每段 task.wait）→ 結論已寫進 docs/roblox-rpg-plan.md

# 下次接續（R0 完成後）
- 還沒 commit（使用者沒要求；這台的 push 權限也還沒設）。下次先問要不要 commit／怎麼設 push。
- roblox/overrides/sim/hash.ts 還是舊版（hashState 會 error、多一個 cloneState）；web 的 hash.ts 已改成 hashState＝stateDigest。之後讓 Roblox 版也改成 stateDigest。
- 下一階段 R1（單人可玩）：斜側鏡頭、2D 看板角色、球場、手機搖桿＋按鈕、1 真人 vs AI。開工前先跟使用者確認範圍。

# Lessons learned（R0）
- Luau 每個函式（含模組最外層）最多 200 個 local；roblox-ts 把每個具名 import 和頂層 const/function 都變成 local。大檔用 `import * as C`，常數檔拆小；build 加 check-locals（>180 報錯）。
- Rojo 只能在 Studio 編輯模式 Connect（Play 中按會出現 "Http requests can only be executed by game server"）。
- 整個刪掉被同步的資料夾會讓 rojo serve 當掉 → sync 用增量寫入。

---
# Goal R1a（2026-11-25）Roblox 單人可玩（2.5D：3D 場景＋色塊角色）
在 Studio（含手機模擬）能 1 真人 vs AI 5v5 打完一場（含 PK）。R1b 再換 2D 看板角色圖。

# Constraints / decisions
- 使用者定案：3D 場景＋2D 看板角色（不做 3D 模型）；R1a 先用色塊＋名字。
- 伺服器權威：server 60Hz 跑 step（Heartbeat 累積，單幀最多補 4 tick）；client 只送原始按鍵；server 端做按鍵 latch（兩 tick 間按下又放開不漏）。
- 介面合約在 roblox/src/shared/net.ts（me 寫）：Remote 名稱、Setup/Snapshot/ClientInput/Command 型別、座標換算（1px = 0.2 stud；sim x→World X、y→World Z、z→World Y）。
- 快照 30Hz（每 2 tick）用 RemoteEvent（可靠）；client 內插。事件（goal 等）跟快照一起送。
- R1a 選國家：開場 GUI 選蜀／魏／吳，對手隨機另一國；真人操作前鋒（idx 4）。PK 順序兩隊都自動（autoPkOrders(state, -1)）。
- R0 檢查改成只在 Workspace 屬性 RunR0=true 時跑。
- 不加音效（R1b 以後）。共用規則不動 src/sim/ai/data。

# Steps R1a
- [x] 1. shared/net.ts 介面合約 — me
- [x] 2. server：match.server.ts 比賽迴圈、Remote、輸入 latch、快照、R0 開關 — worker A — verify: cd roblox; npm run build
- [x] 3. client：場地／球門／看台、色塊角色、球、特效區域、鏡頭、快照內插（render.ts、world.ts、camera.ts、main.client.ts）— worker B（與 2、4 平行）
- [x] 4. client：鍵盤（WASD/方向鍵、J/K/L、雙擊衝刺＋Shift）、手機搖桿＋三按鈕、HUD（比分、時間、階段橫幅、大招冷卻、PK 提示）、選國家畫面（input.ts、touch.ts、hud.ts）— worker C
- [ ] 5. 整合 build、審 diff、使用者 Studio 試玩 — me
- [ ] 6. overrides/sim/hash.ts 改成 hashState＝stateDigest — worker

# 下次接續（R1a，2026-11-25）
- 步驟 1–4 完成、build 過。已修：world.ts colourOf 先用後定義；input.ts 等 PlayerModule 卡住；main.client.ts 關掉聊天視窗與玩家清單（蓋住國家卡）。
- **Studio MCP 自動測試通過（邏輯面）**：選國家→開賽、快照 30Hz、WASD 移動（D 2 秒 +263px）、L 大招（遼來了）、AI 進球與各大招、上下半場換邊、平手進 PK、PK 打完（人類輪到時 5 秒自動踢）、結束畫面、再來一場 全部正常；輸出無錯誤（只有 Studio 預設的 rbxassetid://203785492 警告，非本專案）。
- **待使用者肉眼確認**：screen_capture 在這台拍不到 3D 視窗（Edit 模式預設底板也是全白，GUI 拍得到），所以場地、鏡頭角度、色塊角色、球、特效圈要使用者看。另：J/K 手感、手機觸控（Device Simulator）未測。
- rojo serve 在背景，新 session 要重開（cd roblox; rojo serve；若埠被占＝已在跑）。

# R1c（2026-11-25）改 3D 角色
- 使用者看過 2D 看板張遼覺得突兀，試做 3D 張遼後決定全部改 3D。15 武將用 Studio MCP generate_avatar（pipeline npc，文字描述，無武器）生成 R15 模型，存在 roblox/sanguo.rbxl 的 ServerStorage.Avatars（以 charId 命名）。
- 模型沒有整體資產 ID（只有各 MeshPart 的 MeshId），所以靠 sanguo.rbxl 進 git；ServerStorage 不歸 Rojo 管，不會被同步清掉。
- 生成會在 client 端 timeout，但 Studio 內仍會跑完（約 1.5～3 分）；要一個一個做、輪詢 Workspace。許褚第一次失敗（描述含裸露字眼），改皮背心後成功。
- 下一步：比賽中把色塊換成 3D 模型＋動作（跑、攻擊、倒地…，generate_animation）；再做武器（generate_mesh 綁手上）；特效沿用原 fx 圖做粒子序列圖／地面貼圖，戰船、鐵騎、虎等做 3D。

# Lessons learned（R1a）
- roblox-ts：頂層 const 呼叫「後面才定義」的 function 會是 nil（JS 有提升、Luau 沒有）。helper 函式放在最上面。build 後可掃 out/ 找 `local X` 前置宣告後頂層先呼叫。
- 沒有 avatar 時 PlayerScripts.PlayerModule 可能不出現，不要無限 WaitForChild 擋住啟動。
- 不用 @rbxts/services（沒裝）；用 game.GetService("...")。
- Studio MCP：user_mouse_input 的座標是 GUI 座標（扣掉頂欄 58px），截圖座標要減 58 才點得到；或先用 execute_luau 讀按鈕 AbsolutePosition。
- Studio MCP：screen_capture 這台抓不到 3D（全白），只能驗 GUI；邏輯用 execute_luau 在 Client 掛 Snapshot 監聽讀數據驗證。

# R1d 計畫（2026-11-25，待使用者確認）武器／普攻／受傷／大招／載具／特效，先做在武將展示
## 展示場
- 介面小視窗（ViewportFrame）不能顯示粒子、光束特效 → 新增 3D「展示場」（場外一塊平台＋木樁靶子＋環繞鏡頭）；格狀總覽保留。
- 每位武將按鈕：待機／跑步／普攻（打木樁，顯示刀光＋命中火花）／受擊／倒地起身／大招（含特效、載具）＋慢動作。
- 驗證：數據（動作幅度、位移、物件存在、跟手）＋介面小視窗截圖看武器與載具外型；粒子特效只能使用者肉眼看。
## 武器（generate_mesh，綁右手握點；雙持左右手）
- 劍：曹操（寶劍）、孫權（長劍）、周瑜（長劍）
- 長槍：張飛（銀頭紅纓蛇矛）、趙雲（銀槍紅纓）、馬超（長槍紅纓）
- 偃月刀：關羽（綠桿金刃）
- 雙月牙戟：張遼（雙持）
- 錘／棒：孫策（金龍頭錘）、許褚（鐵刺狼牙棒＋鐵鍊）
- 扇：諸葛亮（白羽扇）、司馬懿（黑摺扇）、大喬（紅金大摺扇）、小喬（粉色花扇）
- 鞭：甄姬（水晶珠鏈鞭）
## 動作（generate_animation，依武器類共用）
- 普攻 7 種：劍斬、槍刺、大刀橫掃、雙戟交叉砍、重錘砸、扇揮、鞭甩
- 受傷 4 種共用：受擊後仰、被擊飛倒地、起身、暈眩／恐懼發抖
- 大招 15 個：每人一個專屬施放動作
## 特效
- 普攻：武器刀光軌跡（Trail，依角色配色）＋命中火花（沿用原版 slash/impact 圖）
- 大招：沿用原版 fx 圖（重排成 Roblox 粒子序列圖上傳）＋地面法陣貼圖＋發光；每人對應原版事件
## 載具／召喚物（generate_mesh）
- 關羽：坐騎車（騎乘衝刺）；孫策：小船（可載隊友）；孫權：門前戰船＋箭；馬超：鐵騎（騎兵 ×5）；許褚：虎口
## 分批（每批做完先給使用者看）
- B1：展示場＋15 把武器＋7 普攻動作＋4 受傷動作＋刀光／火花
- B2：魏 5 人大招（許褚虎口、曹操霸刀連斬、甄姬冰雨、司馬懿鷹視狼顧、張遼遼來了）
- B3：蜀 5 人大招（張飛怒吼、關羽騎車、諸葛亮光彈、馬超鐵騎、趙雲遊龍穿刺）
- B4：吳 5 人大招（孫權戰船萬箭、大喬時空之門、周瑜東風、小喬櫻花龍捲、孫策揚帆）
- B5：接進正式比賽（依伺服器事件播放）
## R1d 進度（2026-11-25 使用者外出期間一次做完）
- [x] 展示場（3D 舞台＋木樁＋環繞鏡頭）、特效引擎 fx.ts、15 人大招表演（specialsWei/Shu/Wu.ts）— worker（sonnet）
- [x] 77 段原版特效重排 2×2 序列圖並上傳 → fxIds.ts（來源 roblox/fx-upload/fx-ids.json）
- [x] 15 把武器（ServerStorage.Weapons，RightGrip/LeftGrip 握點；幾何檢查 12/15 過，周瑜、許褚、司馬懿桿與前臂角度待目視）
- [x] 動作 25/26：普攻 7 類、受傷 4 種、大招 14（趙雲大招借用槍刺）
- [x] 載具／召喚物 6 個（ServerStorage.Props；關羽車、孫策船、箭的朝向待目視）
- [x] 整合測試 15×7 按鈕全過；修 3 處特效殘留；展示畫面改不蓋 Roblox 頂欄
- [ ] 待使用者回來螢幕開啟後：截圖目視武器握法、載具朝向、特效效果

# R1e（2026-11-25 夜）規格對齊＋實裝進比賽，目標：使用者起床時有可玩 demo
## 大招演出規格（依 CLAUDE.md 規則；展示場與比賽都照這個，驗收逐條比對）
| 武將 | 必須的演出順序（關鍵點） |
|---|---|
| 張飛 當陽怒吼 | 原地怒吼姿勢 → 從他「前方」擴散衝擊波環＋塵土 → 範圍內敵人被震退＋頭上暈眩星星；球被震開 |
| 關羽 騎士衝擊 | 立刻騎上摩托車（坐在座位、手握把手、車頭朝前）→ 0.5 秒往面向方向衝刺一段 → 路徑上下的敵人被往兩側推開、硬直；衝完下車 |
| 趙雲 遊龍穿刺 | 按下「立刻」往前突進（不先攻擊幾下）0.25 秒、槍朝前、龍形螺旋殘影 → 撞到的敵人被撞飛倒地 → 結束球在腳下 |
| 諸葛亮 破魔光彈 | 原地集氣 0.5 秒（手中光球變大發光）→ 光彈「水平往前飛」直線/追蹤飛向目標敵人（不是往上再掉下）→ 命中爆炸，敵人倒地 1 秒 |
| 馬超 西涼鐵騎 | 揮手召喚＋煙塵 → 5 名鐵騎從他身後衝出、各自衝向敵人（朝行進方向）→ 撞倒敵人；馬超本人照常行動 |
| 張遼 遼來了 | 戰吼姿勢 → 以自己為中心大範圍紫色鬼影/恐懼波擴散 → 範圍內敵人被鎖鏈定住、頭上驚嘆號、發抖 3 秒 |
| 司馬懿 鷹視狼顧 | 先「往後」小跳 → 往前飛撲一大段（烏鴉殘影）→ 落地圓形衝擊 → 附近敵人硬直＋頭上沉默符號 |
| 許褚 惡虎吞天（守門） | 身上出現虎形氣場（虎頭）→ 球飛來被虎口吞下 → 0.5 秒後吐出高吊火球砸向敵人 → 敵人暈眩；（沒吞到則前方小範圍震退） |
| 曹操 霸刀連斬 | 5 秒內自動連續揮刀（不停的斬擊）→ 每刀朝最近敵人飛出刀氣 → 命中硬直＋曹操身上綠色回血光 |
| 甄姬 冰雨招來 | 以施放點為中心地面冰霜圓陣＋天降冰雨＋冰刺 → 圈內敵人變慢、結霜、間歇受傷（不是整個冰封） |
| 孫策 揚帆起航 | 站在船甲板上（船頭朝前）滑行、浪花尾跡 → 撞到第一個敵人擊飛 → 下船 |
| 小喬 吹飛 | 最近敵人腳下出現櫻花印記 → 0.5 秒後原地捲起櫻花龍捲 → 敵人被捲上天再落下 |
| 大喬 時空之門 | 她腳下開大法陣 → 0.5 秒後隊友化光柱傳送到她身邊 → 陣內敵人變慢、被鎖鏈纏住 |
| 孫權 受箭回舟（守門） | 自家門前升起戰船橫擋 → 飛來的球被彈開、船上插箭 → 第 2 秒萬箭齊發射向前方敵人 → 擊退 |
| 周瑜 赤壁東風 | 施放點周圍風圈 → 敵人被吹出圈外 → 原地留下東風陣（風線旋轉）3 秒、陣內敵人變慢 |
## 步驟
- [x] E1 展示場依規格修正（關羽待機握刀、許褚狼牙棒過大、全員待機握武器、趙雲普攻＋大招、諸葛亮光彈、15 大招逐條比對）— sonnet＋截圖
- [x] E2 比賽實裝：比賽中普攻動作＋武器揮擊、受擊／倒地／起身／暈眩動作、15 大招依伺服器事件與區域播放特效與載具 — sonnet（純程式，與 E1 平行，不改 E1 的檔案）
- [x] E3 比賽實測：三國各打一場、截圖大招與普攻、修 bug — sonnet＋截圖
- [ ] E4 commit（push 需使用者同意）

## R1e 結果（2026-11-26 清晨）
- 比賽：普攻／受傷動作、15 大招特效與載具全部接進正式比賽；整場含 PK 無錯誤、60 FPS、特效清理正常。
- 測試開關（Workspace 屬性，預設關）：DebugSpecialIdx、DebugMatchSpeed、DebugNoAISpecial、DebugShootAtGoal（server）、DebugCamFocusIdx（client）；展示場 DebugSpeed、DebugCamScale。
- 教訓：新上傳圖片要等 Roblox 處理完（期間畫成方框／空白），測特效前先確認 ImageLabel 能顯示；程式產生的大光球、平板是蓋住球員的主因。

# 交接（2026-11-26，開新對話從這裡接）
## 現況
- 正式比賽可玩：普攻／受傷／15 大招／載具都在比賽裡；整場到 PK 無錯誤、60 FPS。
- 普攻已加快 2 倍（a8496d8）：比賽普攻 0.15 秒、鏟球 0.21 秒（avatars.ts startCur、render.ts PUNCH_SWING/TACKLE_SWING，速度上限 8）；展示場 stage.ts doAttack 以 2 倍播放。等使用者試玩回饋。
- 2026-11-26 下午：起跑滑步修正＋跑步動畫約 2 倍（84037d0，avatars.ts START_HOLD/RUN_START_FADE/RUN_REF_SPEED）；場地畫面放大 1.5 倍（dab20d2，STUDS_PER_PX 0.2→0.3，只改畫面不改 sim；大招範圍、鏡頭邊界跟著換算）。待使用者試玩：普攻／大招會不會看起來隔空打人；不行再考慮真的改 sim 場地（會影響網頁版與 AI 平衡）。
- 跑步動畫注意：8 個角色的跑步 clip 約 5.9 秒，頭尾有起跑／減速靜止段 → avatars.ts RUN_LOOP 只循環中段（接點用 KeyframeSequence 比對姿勢算出）。換新跑步動畫要重算接點。
- 本機 commit 領先 origin 5 個（93c0b27、7f04102、60a9caf、a8496d8、063ba64 交接文件），**未 push**；使用者在同一則訊息說「推上去」才 push。
- Studio id 重開會變，先 list_roblox_studios。Rojo serve 埠 34872；改完 build 後要「停止再 Play」才會載到新程式（Play 中的副本是舊的）。
- 已知無害訊息：ContentId rbxassetid://203785492 "Asset type does not match"。

## 省 token 規則（使用者要求）
- 截圖檢查一律派 `studio-checker`（Haiku，~/.claude/agents/studio-checker.md）：給它「怎麼進到畫面」＋逐條 YES/NO 檢查單，它只回文字。我只對 NO/UNSURE 自己截圖。
- 能用 execute_luau 量數字就不截圖（例：量 AnimationTrack Length/Speed）。
- 幾行的數值調整自己改，大量修改才派 implementer。

## 待確認（還沒親眼看過）
1. 大招後段：張飛暈眩星星、張遼鎖鏈＋「!」、司馬懿落地「沉默」、周瑜把敵人吹出圈、孫權萬箭箭矢飛行。
2. 比賽中：錘／狼牙棒砸地、劍扇揮擊、倒地起身的特寫。
3. 大喬展示場只有光柱沒有隊友模型；趙雲大招借用普攻突刺動作。
→ 下一步：派 studio-checker 逐條檢查，NO 的再修。

# R1f 場地放大 1.5 倍（Roblox only，2026-11-26）
## Goal
Roblox 版遊戲場地真的放大 1.5 倍（sim FIELD 1200×260 → 1800×390），速度不變；畫面比例改回 STUDS_PER_PX 0.2。網頁版不變。
## Decisions
- src/sim/constants-core.ts 加 `FIELD_SCALE = 1`；FIELD_W/FIELD_D 由它算。sync-game.mjs 複製時把這一行改成 1.5（找不到就讓 sync 失敗）。網頁版 ×1 結果完全不變。
- 只放大「位置／區域」：FIELD_W/D、隊形 DF/MF/FW 的 x（GK 不動）、AI DF_BEHIND。射程、傳球、大招範圍、GK_AREA_DEPTH、PK 站位都不放大（跟球速／招式有關）。
- R0 golden（roblox/src/server/golden.ts，只給 Roblox 用）改用 FIELD_SCALE 1.5 產生（vitest vi.mock constants-core）。
## Steps
- [x] 1. sim/ai 倍率＋sync patch＋Roblox golden — files: src/sim/constants-core.ts, src/sim/field.ts, src/ai/ai.ts, roblox/scripts/sync-game.mjs, src/ai/selfplay*.test.ts — verify: npx vitest run; cd roblox && npm run build — worker A
- [x] 2. Roblox 畫面端 — files: roblox/src/shared/net.ts, client/world.ts, client/camera.ts, server/match.server.ts — verify: cd roblox && npm run build — worker B
- [ ] 3. 審 diff、Studio 實測（需使用者重連 Rojo）、commit — me
- 平衡快檢（2026-11-26，AI 對 AI 各 30 場、只算正規時間）：網頁場地 84 球（2.8/場），Roblox 1.5 倍場地 34 球（1.1/場、10 場 0:0）。待使用者決定要不要調（半場加長、AI 射門距離等）。
- 注意：selfplay 不會呼叫 autoPkOrders，平手會卡在 PK order 階段；量平衡時只跑正規時間（tick < 14600）。遊戲本身（MatchScene／match.server）有呼叫，沒問題。

# R1g 場地與觀眾美術（Roblox，2026-11-26）
## Goal
比賽場地從色塊升級成三國戰場風（沿用網頁版主題）：遠景營帳、士兵觀眾、軍旗、拒馬、金龍門柱、火盆。
## Decisions
- 鏡頭在近側（+Z）往 -Z 看、俯角 38°：近側（Z > FIELD_WID）只放 ≤2.5 studs 的矮物（拒馬），遠側與兩端可高。
- 只用 Part/Wedge/材質/ParticleEmitter，不上傳素材。共用 worldParts.ts（part、colourOf、FIELD_LEN/WID）。
- 觀眾用 template Model Clone，降低建構成本；進球時歡呼（跳動 2 秒），平常靜止（省效能）。
- 檔案分工：world.ts＝草地／線／球門／圍欄（worker A）；worldCrowd.ts＝看台＋士兵觀眾＋歡呼（worker B）；worldDecor.ts＝營帳、軍旗、火盆、燈光（worker C）；接線 me。
## Steps
- [x] 1. 場地本體 — files: roblox/src/client/world.ts — verify: cd roblox && npm run build — worker A
- [x] 2. 看台觀眾 — files: roblox/src/client/worldCrowd.ts（新） — verify: build — worker B
- [x] 3. 背景裝飾＋燈光 — files: roblox/src/client/worldDecor.ts（新） — verify: build — worker C
- [ ] 4. 接線（world.ts 呼叫 B/C、render 進球觸發歡呼）、Studio 截圖檢查、commit — me
- 2026-11-26：接線完成、build OK、Play 無錯誤（場景 8086 parts）。左球門截圖 OK；之後 Studio 畫面全白（編輯模式也白，判斷是電腦不出圖），其餘畫面待使用者在場時再檢查。楔形高邊在本地 +Z（射線實測），營帳屋頂與龍嘴方向已用數值確認。

# R1h BGM（Roblox，2026-11-26）
- roblox/src/client/bgm.ts：setBgm(menu|match|pk|victory|none)，1 秒淡入淡出；hud.ts 在選國家/比賽/PK/結束（我方贏才播勝利）切換。
- 已選：menu=Echoes of the Great Wall (112388981050505)、pk=Territory Conquest Alternate 2 (9041879299)、victory=Winning Spirit (1836860398)。
- match 第一輪全不要；第二輪（武俠曲）待選：https://claude.ai/artifact/SKjWoEKt1GPWAzrWRgyitp ，同頁附馬超馬叫聲 3 選 1。
- 場地放大後進球變少：使用者決定不調（2026-11-26）。
- 2026-11-26：match BGM＝A/D/F 三首隨機（晨风剑影破长空、以鋒對鋒、峰頂之敵）；馬超 summonStart＝Horse Neigh 2 (117237268224853)。
- 關羽騎士衝擊（共用 sim，網頁同步）：0.75 秒、判定 ±70px、接觸 35px、前推 300；Roblox 特效放大（光環 16 studs、兩側能量粒子）。Studio 實測 OK。

---
# Goal R2：故事模式「主公征戰」＋收集（Roblox，2026-11-27 起）
玩家自己的 Roblox 角色當主公，親自上場。開場選陣營（魏蜀吳），再選一位初始武將當手下，接著照簡單劇情一關一關打。故事前幾關是 1v1，人數慢慢加到 5v5。打贏魔王就收服他，主公升級，進度存檔。
動機：參考 RIVALS／Steal an Egg／Dragon Arena 的研究（收集、短局、存檔成長、可炫耀）；現況是「踢完一場就走」。
整體順序（使用者 2026-11-27 同意）：**R2 故事＋收集 → R3 開放式主城（取代選單、展示武將、社交）→ R4 擂台快速 1v1 真人單挑＋排行榜**。

# Constraints / decisions
- **2026-11-27 使用者決定：以後只做 Roblox 版，網頁版不再維護。** 共用 sim（src/sim、ai、data）可以直接為 Roblox 修改，不必顧網頁渲染、gh-pages 和網頁 e2e；網頁程式碼先留著不刪。vitest 和 R0 golden 照用（改了規則就重產 golden）。R0 的 Luau 相容寫法規則照舊。
- 主公上場（使用者選 A）：玩家預設操控主公；切換操控武將排在後面。
- **人數可變**：sim 改成每隊 N 人（1～5），故事關卡從 1v1 → 2v2 → 3v3 → 5v5。現在寫死 5 人的地方：state.ts:69-75、types.ts:487、field.ts:52-58、match.ts:120、pk.ts:21/64/134、ai.ts:896/953、match.server.ts:32-33。
- 小人數的預設（我先定，使用者不滿意再改）：1v1、2v2 用**小場地＋小球門、沒有守門員**（AI 不撲救）；3v3 起有守門員、正常場地。場地大小改成每場的設定（取代寫死的 FIELD_SCALE）。PK：1v1 兩人輪流射門、對方守門；N 人時每人都要踢。
- 隊伍在 Roblox 端組裝：主公、小兵的 CharacterDef 在 Roblox 端建立；故事隊伍**不經過 normalizeTeam**（否則小兵變弱、主公成長會被抵銷）。武將的 role 衝突時複製 def 改 role。
- 主公大招：第一版先借用一個現有 special mode（步驟 6 決定），新招「主公號令」排到 R2 之後。
- **伺服器要支援多場比賽同時進行**（為 R3 主城預留）：比賽改成「一個玩家一個 MatchInstance」，各自有狀態、真人名單和場地位置。R2 只實作伺服器端的多場結構，畫面一次只顯示自己那場；場地錯開擺放留到 R3。
- 存檔用 DataStoreService；Studio 需要已發佈的 place＋開啟「Studio Access to API Services」，拿不到時退回記憶體存檔並印警告。
- 初始武將（使用者 2026-11-27 確認）：蜀 關羽／趙雲／諸葛亮；魏 張遼／許褚／司馬懿；吳 周瑜／孫策／小喬。曹操、孫權、張飛等留到故事後期當魔王收服。
- 派工：每份 delegation 都寫上「同一個問題試 3 次失敗就停下回報」。

# Steps R2
- [ ] 0. 前置：確認 Studio place 已發佈、DataStore 可用（list_roblox_studios 看 persistedToCloud；不行就請使用者發佈）— me
- [x] 1a. 人數可變（state.teamSize、各人數陣型、開球、PK 每人踢／無 GK 時 slot 0 守門、AI 中場分路、digest 略過 teamSize）— 2026-11-27 完成：709 tests PASS、golden 不變、roblox build OK（未 commit）
- [x] 1b. 場地／球門大小改成每場設定（state.field、defaultFieldFor：1人 0.5×0.75、2人 0.6×0.8、3–4人 0.8×0.9；陣型按比例）— 2026-11-27 完成：713 tests、golden 不變、build OK
- （原步驟 1 全文）sim 人數可變：MatchSetup 改成每隊 1～5 個 def；各人數的陣型表、開球位置、開球者、AI 分路（ai.ts 的 idx % 5）、PK（TEAM_SIZE、守門員 index）、沒有 GK 時的處理；場地／球門大小改成 MatchSetup 設定（Roblox 1.5 倍的大場地是 5v5 預設，sync-game 的 FIELD_SCALE patch 拿掉或改成預設值）— files: src/sim/{state,types,field,match,pk,step,constants-core}.ts、src/ai/ai.ts、roblox/scripts/sync-game.mjs — verify: npx vitest run（新增 1v1／2v2／3v3 測試：跑完整場＋PK 不出錯、有進球）＋重產 golden＋roblox npm run build — worker（effort high）
- [x] 2. 存檔模組（profileTypes.ts、profile.ts、profile.server.ts；讀檔失敗＝本局唯讀）：roblox/src/server/profile.ts — schema {version, country?, starter?, lordLevel, lordXp, coins, recruited: charId[], stage, cleared: string[]}；缺少的欄位補預設值；每 60 秒＋PlayerRemoving＋BindToClose 存檔；UpdateAsync＋重試；Studio 沒有 API 時用記憶體 — files: profile.ts（新）、net.ts — verify: build＋Studio Play 印出載入／存檔 log — worker
- [ ] 3. 多場比賽伺服器：match.server.ts 重構成 MatchInstance（每位玩家一場、各自 tick／輸入／廣播只給該玩家）；新增 {cmd:"story", stageId}（伺服器從 profile 組隊，不信任 client 傳的隊伍）；保留 {cmd:"start", country} 快速比賽 — files: match.server.ts、matchInstance.ts（新）、net.ts、client 收狀態的地方 — verify: build＋Studio 開故事關卡和快速比賽都正常 — worker
- [ ] 4. 隊伍組裝：roblox/src/shared/teamBuilder.ts — buildStoryTeam({country, lordLevel, generals, size}) → N 個 def（主公一定上場、武將填入、空位補小兵）；buildEnemyTeam(stageDef)；主公、小兵數值表（主公隨等級成長）— files: teamBuilder.ts、storyStats.ts（新）— verify: build＋Studio 開 1v1（主公對小兵）、2v2、5v5 各跑完一場 — worker
- [ ] 5. 小兵 3D 模型：黃巾（黃）＋魏蜀吳三色，R15，放 ServerStorage.Avatars（xiaobing_huangjin／_wei／_shu／_wu），配長槍；動畫用預設 idle/run＋共用 hit — files: sanguo.rbxl（MCP generate_avatar）、animIds.ts — verify: studio-checker 截圖 — me＋worker
- [ ] 6. 主公模型：伺服器用 GetHumanoidDescriptionFromUserId＋CreateHumanoidModelFromDescription(R15) 建模型，放 ReplicatedStorage.Avatars.lord_<userId>；client 用 bbox 縮放成統一身高（處理極端體型）；配通用的劍；動畫和大招借用某位武將 — files: lordAvatar.server.ts（新）、avatars.ts、weapons.ts、animIds.ts — verify: studio-checker（玩家造型、身高正常、拿武器、動作正常）— worker
- [ ] 7. 開場流程 UI：第一次進遊戲 → 軍帳旁白 → 選陣營 → 選初始武將（3 選 1 卡片）→ 存 profile → 進第一關；舊玩家直接到關卡地圖 — files: storyUi.ts（新）、hud.ts、main.client.ts — verify: studio-checker 走完一遍 — worker
- [ ] 8. 故事資料＋關卡地圖：roblox/src/shared/story.ts — 每個陣營第一章約 6 關，人數 1v1 → 1v1 魔王 → 2v2 → 3v3 → 5v5（敵隊組成、魔王武將、收服獎勵、1～2 句對話）；關卡地圖 UI（已過／目前／鎖住）— **關卡內容先給使用者看過再寫** — files: story.ts（新）、storyUi.ts — verify: build＋studio-checker — me 設計，worker 實作
- [ ] 9. 結算與成長：勝負 → 經驗、銅錢（輸了也給少量經驗）→ 主公升級 → 打贏魔王跳「收服 XXX！」橫幅並寫入 recruited → 解鎖下一關；存檔 — files: story.server.ts（新）、storyUi.ts、profile.ts — verify: Studio 打兩關、重進遊戲進度還在 — worker
- [ ] 10. 整合測試：npm test、roblox npm run build、R0 PASS、Studio 從新玩家玩到第 3 關、重進確認存檔；更新 CLAUDE.md（網頁版停止維護、R2 新架構）；commit — me

# 之後（另開計畫）
- R3 主城：取代選單；主公在城裡走動、收服的武將跟著或站在自己營帳展示；「出征」入口進故事、「擂台」入口；多場比賽的場地錯開擺放。
- R4 擂台：主公對主公 1v1 真人單挑、排行榜／段位。
- 其他：切換操控武將、主公號令、每日任務、外觀商店。

# Lessons learned R2

## R2 故事設計草案（第一章，me 2026-11-27）
- 每國 5 將。初始三選一 s；其餘兩位初始候選 a、b ＋ 兩位非候選 c、d 依序在故事裡收服。
  - 蜀：候選 關羽／趙雲／諸葛亮；c=張飛、d=馬超。魏：候選 張遼／許褚／司馬懿；c=甄姬、d=曹操。吳：候選 周瑜／孫策／小喬；c=大喬、d=孫權。
- 上場名單（第一版自動）：主公一定上（FW 位）＋ s ＋ 依收服順序補滿 N-1 人；不夠就補我方小兵。
- 關卡：
  1. 1v1 對 黃巾兵（教學：移動、射門）
  2. 1v1 對 黃巾頭目（教學：攻擊搶球、大招）
  3. 1v1 魔王 a（單挑招賢）→ 收服 a
  4. 2v2（主公＋s）對 黃巾兵×2（教學：傳球）
  5. 2v2 魔王 b＋黃巾兵 → 收服 b
  6. 3v3 魔王 c＋黃巾兵×2 → 收服 c
  7. 4v4 魔王 d＋黃巾兵×3 → 收服 d
  8. 5v5 對 敵國完整隊伍（蜀→魏、魏→吳、吳→蜀）→ 第一章完
- 魔王數值 ×0.75（關卡內可調），黃巾兵 3/4/4/3/3、頭目 5/5/5/4/4（力/速/體/技/守）。
- 主公：Lv1 5/6/6/5/4、體型中；每升 1 級總和 +1（輪流加，單項上限 9，Lv 上限 30）；大招借用「rampage」（3 秒無敵帶球衝），名稱「主公衝鋒」。
- 結算：贏 經驗 100、銅錢 50；輸 經驗 30、銅錢 10。升到 Lv n+1 需 100×n 經驗。銅錢第一版只存不花（之後商店／主城用）。
- 對話：每關開場 1～2 句（武將名套模板），收服時一句台詞。

---
# Goal R2b：主公三武器＋教學關（2026-11-27 使用者同意設計）
主公開場選武器（劍／槍／扇，地圖上可隨時換），每把武器有自己的普攻和大招；新增第 0 關教學；第 4 關（第一次 2v2）開場提示傳球。

# 設計（定案）
| 武器 | 普攻 | 大招（不需持球，冷卻 12 秒、耗體力 20，與其他武將同規則） |
|---|---|---|
| 劍 sword | 快速二連斬：出手比預設快（約 0.7 倍時間），一次攻擊判定兩下（第二下約 0.15 秒後），距離同預設 | 天子劍・旋風斬 whirl：原地旋轉 1.2 秒（可慢速移動 50%），半徑 90px 內敵人各被打中一次：向外擊退、扣 20%、持球者掉球 |
| 槍 spear | 突刺：距離 1.5 倍、出手 1.2 倍時間、擊退 1.3 倍 | 破陣槍・龍騰 dragonspear：0.25 秒蓄力後往面向方向射出金龍槍氣，直線穿透 400px，路徑敵人倒地 1 秒、扣 25%、持球者掉球 |
| 扇 fan | 扇風彈：射出小風團（約 160px），打中敵人推開約 60px、傷害為一般普攻 30%；碰到自由球會推動球 | 鳳翼扇・羽風陣 featherfan：前方 90° 扇形、半徑 160px：範圍內敵人速度剩 50% 持續 3 秒；範圍內 200px 以內的球（自由球或敵人持球）被吸到主公腳下（變成主公持球） |
教學關 stage 0：主公＋所選武器 對 1 名黃巾兵（先不動）。步驟：移動到球 → 帶球射進空門 → 黃巾兵開始動並搶球、打他搶回 → 按大招 → 完成「你已經是合格的主公了！」。每步做到自動下一步，大字提示＋箭頭，鍵盤與觸控提示都要有。

# Steps R2b
- [x] W1. （2026-11-27 完成：736 tests、golden 不變；常數在 constants-skills-lord.ts；client 事件 whirl*/dragon*/windpuff*/feather*、zone whirl/spear/puff）sim：CharacterDef 加 weapon?: 'sword'|'spear'|'fan'（只有主公用）；三種普攻差異；三個新 special mode（whirl／dragonspear／featherfan）＋測試；不影響現有 15 將（golden 不變）— files: src/data/types.ts、src/sim/*、src/ai/ai.ts（AI 不用管新招，只要不壞）— verify: npx vitest run、golden 不變、roblox build — worker（effort high）
- [x] W2. 存檔＋伺服器＋UI：profile.lordWeapon、{cmd:"chooseWeapon"}、lordDef 帶 weapon 與對應 special；開場流程加「選主公武器」三張卡；地圖上可換武器 — files: profileTypes.ts、profile.ts、teamBuilder.ts、match.server.ts、net.ts、storyUi.ts — worker
- [x] W3. 畫面：三種武器模型（劍＝caocao 劍、槍＝zhaoyun 槍、扇＝zhugeliang／xiaoqiao 扇模板）、動作、扇風彈與三招特效（旋風斬刀光環、金龍槍氣、羽毛旋風＋吸球軌跡）、音效 — files: client（weapons.ts、animIds.ts、specials*.ts、matchFx 等）— worker＋studio-checker
- [x] W4. 教學關：story stage 0（伺服器：黃巾兵 AI 依步驟開關）、client 教學提示層（偵測移動到球、進球、搶回球、放大招）；新玩家選完武將先進第 0 關；地圖顯示第 0 關可重玩 — files: story.ts、matchInstance.ts、match.server.ts、tutorialUi.ts（新）、storyUi.ts — worker
- [x] W5. 第 4 關開場傳球提示（第一次）— files: storyUi.ts／tutorialUi.ts — worker
- [ ] W6. Studio 全流程測試（studio-checker）、使用者試玩、commit — me

---
# Goal R3：主公養成（裝備、位置、大招自選）（2026-11-28 使用者定方向）
主公成為主角：可選場上位置（前鋒／中場／後衛）、裝備武器（決定普攻類型＋小幅能力加成）、裝備大招（依位置可選）。打敗魔王武將＝獲得他的武器＋大招，且武將本人也收服入隊（使用者選「兩個都要」）。

# Constraints / decisions
- 主公原本的劍／槍／扇＋旋風斬／龍騰／羽風陣變成新手裝備，不刪。
- 大招位置池（依武將原本位置）：前鋒＝趙雲、張遼、孫策、馬超(?)；中場＝諸葛亮、周瑜、小喬、甄姬、司馬懿；後衛＝關羽、曹操、大喬＋守門員招（張飛、許褚、孫權）。主公三招：旋風斬→前鋒、龍騰→後衛?、羽風陣→中場（待定）。
- 武器→普攻類型：劍類（曹操、孫權、周瑜、天子劍）、長兵類（關羽、張飛、趙雲、馬超、破陣槍）、扇類（諸葛亮、司馬懿、大喬、小喬、鳳翼扇）、重兵類（許褚狼牙棒、孫策大錘、張遼雙斧）、鞭類（甄姬→歸扇類或新類，待定）。
- 最大工程：大招特效目前綁武將 charId（client specials*.ts、props、坐騎），要改成依 special mode 播放，主公才能用別人的招。
- 所有 sim 改動維持原 15 將 golden 不變。

# Steps R3
- [x] P1 存檔＋營帳頁：profile 加 owned.weapons[]、owned.specials[]、loadout{weapon, special, position}；舊存檔轉換（lordWeapon→裝備）；地圖上「主公營帳」頁：三格（位置／武器／大招）點選更換、顯示能力值
- [x] P2 位置：前鋒／中場／後衛 → 主公 role、在隊伍中的 slot、基礎能力分配（前鋒速度射門、中場技巧、後衛體力守備）；teamBuilder 依位置排隊形
- [x] P3 大招通用化：每個武將大招可由主公（任意 charId）施放——sim 檢查是否有綁 charId 的地方；client 特效／道具／坐騎改成依 mode 播放＋主公模型掛載；大招池依位置限制
- [ ] P4 武器裝備化：15 把武將武器 → 普攻類型＋能力加成＋手持模型；新增重兵類普攻（sim）
- [ ] P5 掉寶：首次打敗魔王 → 獲得武器＋大招＋收服武將；結算畫面「獲得 青龍刀！」「習得 騎士衝擊！」「收服 關羽！」
- [ ] P5b 外觀強化：精鐵／兵書掉落、營帳強化頁、武器外觀 +3/+6/+10、大招外觀 Lv3/Lv5、腳下光環（見「R3 取得與強化」）
- [ ] P6 平衡與美術：各位置×大招組合實測、營帳頁美術（需要新圖：裝備格、武器圖示 15 張）

## R3 取得與強化（2026-11-28 改版：強化只換外觀，不加能力）
- P3～P5 照 README.md「主公裝備設計」（大招通用化 → 武器裝備化 → 首勝獎勵：武器＋大招＋收服，舊存檔補發）。
- 使用者決定：強化不加能力值，改成「看得到的外觀升級」（小孩喜歡看得到的好處；也不影響平衡，擂台不必另設公平模式）。
- 資源：精鐵（武器強化）、兵書（大招強化）、金幣（已有）。每場勝利都掉精鐵（普通關 2～4、魔王關 5～8，重打也掉），敗場給 1；兵書由魔王關勝利、每日首勝給。強化一定成功。
- 武器外觀 +0～+10（每階段明顯不同）：
  - +3 武器發光（依流派色：猛將紅、軍師綠、鐵壁藍）
  - +6 揮擊拖尾＋命中火花加大
  - +10 傳說型態：武器換金色材質＋持續火焰／雷光粒子，名字前加「傳說」
- 大招外觀 Lv1～Lv5：Lv3 特效換華麗配色＋更多粒子；Lv5 施放時招式名特寫（金色大字＋震畫面）。
- 主公腳下光環：依全部裝備強化總和升級（銅 → 銀 → 金 → 彩虹），在主城和比賽都看得到。
- 強化等級顯示在營帳裝備格（+N 角標、星星）。
- 實作：純客戶端外觀＋存檔欄位（owned 物品帶 level），sim 完全不動、golden 不變。

## R3 流派定案（2026-11-28 使用者同意）
- 猛將 mengjiang＝前鋒 FW：被動「破陣」持球被打時有護盾不掉球（每 3 秒一次）、擊倒敵人大招冷卻 −2 秒；成長 力量／速度；偏好武器 長兵／重兵；新手裝備 破陣槍＋破陣槍・龍騰。
- 軍師 junshi＝中場 MF：被動「運籌」大招冷卻 ×0.75、傳球被隊友接到後接球者加速 2 秒；成長 技巧／體力；偏好 扇類；新手裝備 鳳翼扇＋鳳翼扇・羽風陣。
- 鐵壁 tiebi＝後衛 DF：被動「固守」鏟球判定範圍 ×1.4、被打倒地每隔一次改成只硬直、搶到球時全隊加速 1.5 秒；成長 守備／體力；偏好 劍類／重兵；新手裝備 天子劍＋天子劍・旋風斬。
- 偏好武器加成：裝偏好類型時全能力 +1（上限 10）。
- 開場流程改成：選國 → 選流派（三張卡，取代選武器）→ 選初始武將 → 教學。營帳裡可隨時換流派與裝備。
- 物品 id：武器＝"lord_sword"/"lord_spear"/"lord_fan" 或武將 charId（代表該武將的武器）；大招＝"whirl"/"dragonspear"/"featherfan" 或武將 charId（代表該武將的大招，P3 後才能裝）。

---
# Goal R3b：主公階級＋部件外觀（2026-11-28 使用者定案：浮誇版、裝備拆部件自由搭配）
主公等級 1～30 共 11 階。升階**解鎖外觀部件**，玩家在營帳「外觀」頁每個部位自由搭配已解鎖的部件。只換外觀與稱號，不加能力。
預設「自動穿最新」：沒去搭配的小孩升階也會自動換上最新部件；手動選過的部位就照玩家選的。

## 階級表（解鎖時機）
| 階 | 等級 | 階級 | 解鎖部件 |
|---|---|---|---|
| 1 | 1 | 小兵 | 頭盔：布頭巾；胸甲：破布衣；稱號：小木牌 |
| 2 | 3 | 伍長 | 頭盔：皮盔；肩甲：皮護肩；足跡：塵土 |
| 3 | 6 | 什長 | 胸甲：皮甲；披風：褐披風；背飾：小三角旗 |
| 4 | 9 | 百夫長 | 頭盔：鐵盔紅纓；披風：紅披風；足跡：火星；進場：火光 |
| 5 | 12 | 校尉 | 胸甲：鐵甲；頭盔：發光眼縫盔；披風：流派色火焰邊 |
| 6 | 15 | 都尉 | 胸甲：反光亮銀甲；肩甲：亮銀護肩；背飾：雙靠旗；環繞：小兵器繞圈 |
| 7 | 18 | 偏將軍 | 胸甲：銀甲金邊；足跡：流派色光軌；進球：巨大流派徽章；進場：旗海 |
| 8 | 21 | 中郎將 | 肩甲：獅頭噴氣護肩；背飾：四面靠旗、戰氣光翼 |
| 9 | 24 | 鎮軍將軍 | 胸甲：金甲；頭盔：鳳翅盔；披風：金紋披風；神獸：赤虎、青鸞、玄龜（三選一）；進場：神獸咆哮 |
| 10 | 27 | 驃騎將軍 | 胸甲：雷紋流光金甲；環繞：頭頂光環；足跡：戰氣漩渦；神獸變大、放大招會咆哮 |
| 11 | 30 | 大將軍統領 | 全套金龍：龍首盔（噴金焰）、金龍甲、金龍肩甲、金龍披風；背飾：金色光翼；神獸：金龍盤繞全身；足跡：金龍鱗光軌；進場：天降金光柱＋全場廣播「大將軍統領 ○○○ 登場！」；進球：金龍飛越全場 |

## 部位（10 格）
- 裝備（3D 模型）：頭盔、肩甲、胸甲、披風、背飾（靠旗／光翼）
- 特效：神獸、足跡、環繞、進場演出、進球特效
- 每格可選「無」。配色：布料主色依流派（猛將紅、軍師綠、鐵壁藍），金屬依部件本身。
- 之後擴充：魔王首勝、成就、活動也能發部件（例如關羽綠袍披風），部件表是資料驅動。

## 其他
- 頭上稱號「階級名 Lv.N」；營帳顯示目前階級、下一階等級、經驗條；升階結算「晉升！」演出並列出新解鎖部件。
- 經驗：升到下一級需要 60＋20×目前等級（約 100 場勝利到 30 級）。
- 效能：比賽中只有自己的主公放全特效，其他玩家簡化（以後連線用）。
- 實作順序：
  - [x] R3b-1 階級表、經驗曲線、稱號、營帳階級條、晉升演出、簡易零件（已完成 1239da1）
  - [x] R3b-2 部件化：部件資料表（id、部位、解鎖階、名稱、圖示）、存檔 cosmetics（每格選擇＋自動穿最新）、營帳「外觀」頁（10 格、點格子選部件、未解鎖顯示「○○階解鎖」）、rankGear 改成依各格部件拼裝
  - [x] R3b-3 特效：足跡、環繞、光翼、神獸虛影（先用發光零件／粒子）、進場演出（開賽鏡頭帶主公 1 秒）、進球特效
  - [ ] R3b-4 美術到後：照第 7 批部件概念圖生成 3D 頭盔、肩甲、胸甲、披風、背飾，換掉簡易零件；神獸、光翼換成貼圖
    - [x] 2D 貼圖已套用（698b252）：部件圖示、階級徽章、晉升標題；神獸、光翼、光環、漩渦、金龍鱗光軌改用貼圖；Studio 測試主公截圖確認
    - 3D 試做（2026-11-28）：generate_mesh（文字）做出的龍首盔可用但偏米白；generate_procedural_model 照部件表會把灰色方頭一起拼進去，不能用 → 3D 部件一律用 generate_mesh，提示詞加「亮金、金屬光澤」
    - [x] 3D 頭盔 6 頂（generate_mesh）存在 place 的 ReplicatedStorage.LookMeshes（以部件 id 命名，Rojo 不管這裡）；屬性 FitDepth / FitOffsetY / FitRotX / HideHair 在 Studio 調；rankGear.addMeshHelmet 有模型就用、沒有就退回 Part。龍首、鳳翅用 SurfaceAppearance 上金色。**改模型後要存 sanguo.rbxl 並發佈**
    - [ ] 下一步：肩甲 4 種、胸甲 8 種（胸甲較難，可能保留 Part＋貼圖）、靠旗
    - 未驗：營帳外觀頁圖示、階級徽章、晉升畫面（studio-checker 找不到營帳入口，要先打完教學）
- 美術：第 7 批（docs/art/README.md 第十一節，部件版）。

---
# Goal R2c：第二、三章「出征他國」（2026-11-28 使用者同意；排在 R3 之後、R4 主城之前）
- 第一章不變（已做好）：本國 5 將收服完（第 3、5、6、7 關收服其餘 4 將，加上起手武將），第 8 關 5v5 決戰。
- 第一章通關後解鎖「出征」：從另外兩國選一國先打，打完再打最後一國（第二章、第三章）。
- 每國一張地圖約 7 關：
  - 前 2 關：該國小兵（魏＝魏兵、吳＝吳兵），熱身。
  - 中間 5 關：該國 5 名武將各當一次魔王，打贏 → 收服＋拿武器和大招（接 R3 P5 掉寶）。
  - 最後一關：該國全隊決戰（固定 5v5，使用者 2026-11-28 確認）。
- 每一關開打前選人數：1v1、2v2、3v3、4v4、5v5。
  - 我方＝主公＋從麾下挑（人數−1）名武將；出戰準備頁加「選隊友」。
  - 敵方＝魔王武將＋該國其他武將／小兵補滿。
  - 場地大小照人數（已支援 1～5 人）。
  - 獎勵不分人數（首勝就算），讓小孩選自己喜歡的玩法；結算記錄「用幾人制過關」做成就星星（之後再說）。
- 三章打完收服 15 將，名將殿全滿（接 R4 主城）。
- 依賴：R3 P3（大招通用化）、P5（掉寶）先做完。
- 美術：魏兵、吳兵小兵模型（ServerStorage.Avatars 已有 xiaobing_wei／xiaobing_wu），兩張新地圖背景（魏、吳）→ 寫進美術清單第 7 批。

---
# Goal R4：主城＋組隊打劇情（2026-12-01 使用者定案，只規劃、晚點實作）
三國軍營小城取代選單。主公在城裡走動，可以邀請其他玩家組隊（最多 5 人），從出征台單人或組隊打「主公征戰」劇情（PvE）。PvP 排隊台、擂台、名將殿、排行榜都排在之後。

## 決定（2026-12-01）
- 架構 A：**主城 place＋比賽 place**（同一個 universe，共用 DataStore）。出征時用 TeleportService 把整隊傳到比賽 place 的專屬伺服器（reserved server），打完傳回主城。
  - 同一份程式（同一個 Rojo 專案）發佈到兩個 place，用 PlaceId 判斷角色；**Studio 一律是「本機模式」**：主城和比賽在同一個伺服器（就是現在這樣，每人一場 MatchInstance），因為 Studio 不能測傳送。
- PvE 先做；之後 PvP 用排隊台（1v1／2v2／3v3／5v5，走上去排隊，隊長帶整隊，人不夠就用 AI 補）。
- 劇情就是現有的「主公征戰」，不另外寫。單人＝只有自己的隊伍。
- 組隊陣容：每位隊員帶自己的主公上場，空位由隊長的麾下武將補滿；人數至少要「隊員人數 v 隊員人數」。
- 進度 A：隊長選關，只能選隊長已解鎖的。打贏時，這關隊員自己也已解鎖 → 正常過關（首勝獎勵、收服、掉寶）；還沒解鎖 → 只拿經驗和銅錢（幫打），進度不跳。
- 主城第一版 A（最小）：軍營走動、頭上稱號（流派＋等級）、出征台、主公營帳入口（開現有營帳頁）、組隊（點玩家邀請、接受／拒絕）、聊天用 Roblox 內建。
- 地圖 A：先用方塊排出格局（灰盒），流程跑通後再換美術。
- 預設（沒問使用者，有異議再改）：隊員斷線 → 他的主公改由 AI 操控，照樣結算給還在場的人；隊長離開 → 下一位隊員接任隊長；快速比賽保留在本機模式。

## 實作決定（2026-12-02 開工）
- 主城位置：LOBBY_ORIGIN (0,0,-600)，地面 220×240，南邊（+Z）營門；格局資料在 shared/lobbyLayout.ts（錨點名稱＝之後美術模型名稱）。
- 美術掛勾：ServerStorage.LobbyArt/<錨點名> 有模型就放到錨點並拿掉該錨點灰盒；3D 由 Studio AI 生成存在 rbxl 裡。2D（第 5 批）先留空，等使用者給圖再接 ART5。
- 主城裡玩家用真的 Character（LoadCharacter＋主公 HumanoidDescription），鏡頭在主城用 Custom、比賽中改回 Scriptable；比賽中凍結主城角色。

## 步驟（晚點實作）
- 2026-12-02 Studio 2 玩家實測：組隊、隊長出征、同場、各自結算 OK。場景殘留 Baseplate 會和地面重疊閃爍，lobbyMap 開局移除。Studio 測試用 Workspace 屬性 DebugQuickStart=N 跳過新手。
- 注意：vitest 在 Git Bash 會報 "reading config" 假失敗，請用 PowerShell 跑。
- [x] L1. 地點角色：shared/placeRole.ts — getPlaceRole(): 'lobby'|'match'|'local'（RunService:IsStudio() 一律 local；PlaceId 對照表留空，等發佈後填）— files: placeRole.ts（新）— verify: build — worker
- [x] L2. 主城灰盒地圖：方塊排出營門、廣場、出生點、出征台、主公營帳、預留空地（名將殿、擂台、排行榜、PvP 排隊台）；每個點放具名錨點（Folder Lobby/Anchors），之後換美術只換模型不改程式 — files: client 或 server lobbyMap.ts（新）— verify: studio-checker（走得到、出征台／營帳有提示）— me 定格局尺寸，worker 實作
- [x] L3. 主公在主城走動：玩家角色＝主公造型（沿用 lordAvatar），頭上稱號 BillboardGui（流派＋等級，所有人看得到）；營帳 ProximityPrompt 開現有營帳頁 — files: lobby.client.ts（新）、lordAvatar.server.ts、storyUi.ts — verify: studio-checker — worker
- [x] L4. 組隊（伺服器）：party.server.ts — invite／accept／decline／leave／kick，隊長、最多 5 人、邀請 30 秒逾時、同時只屬於一隊、隊長離開換人；全部檢查在伺服器做（不信任 client）— files: party.server.ts（新）、net.ts — verify: vitest 純邏輯測試（party 狀態機抽成 shared/partyLogic.ts）＋Studio 2 玩家測試（Test → Clients and Servers）— me 寫規格，worker 實作
- [x] L5. 組隊介面：點其他玩家 → 「邀請組隊」；收到邀請跳卡片（接受／拒絕）；左側隊伍名單（頭像、等級、隊長標記、離隊）— files: partyUi.ts（新）— verify: studio-checker 2 玩家 — worker
- [x] L6. 出征台：隊長走上去開關卡地圖（沿用 storyUi 地圖，用隊長進度）；人數選項過濾掉小於隊伍人數的；隊員看到「等待隊長選關」；單人照舊 — files: storyUi.ts、match.server.ts — verify: studio-checker — worker
- [x] L7. 多真人比賽：MatchInstance 從「一位擁有者」改成「多位真人」（每人各自的 humanIdx、輸入、快照廣播給全隊）；teamBuilder 組隊陣容（全隊主公＋隊長武將補滿）；斷線改 AI — files: matchInstance.ts、match.server.ts、teamBuilder.ts — verify: 單人 golden／故事關照常；Studio 2 玩家打完一關 — me 設計，worker（effort high）
- [x] L8. （結算按鈕列置中、幫打／隊伍標示 2026-12-02）多人結算：照進度規則 A 各自結算、各自存檔；結算畫面顯示每人拿到什麼（幫打的人標「幫打」）— files: match.server.ts 結算處、storyUi.ts — verify: Studio 2 玩家（一人進度落後）— worker
- [ ] L9. 傳送（只在正式 place 生效）：主城 ReserveServer＋TeleportAsync 整隊；關卡、人數、隊員名單**寫在 MemoryStore（以 reserved server 為 key），不靠 TeleportData**（TeleportData 經過 client，可被竄改）；比賽 place 讀 MemoryStore、等全員到齊（逾時 AI 補）、開賽；打完整隊傳回主城並保留隊伍；傳送失敗重試＋提示 — files: teleport.server.ts（新）、match.server.ts — verify: 發佈後實測 — me（信任邊界）
- [ ] L10. 發佈：使用者在 Studio 建第二個 place（同一個 universe），填 PlaceId 對照表；手機＋電腦實測組隊出征一輪 — 使用者＋me
- [ ] L11. 換美術：照下方美術清單把灰盒換成模型 — worker（生成）＋使用者驗收

## 美術支援（共 23 項：3D 12、材質／天空 3、2D 8）
**3D 模型**（Studio generate_mesh／generate_procedural_model；統一加風格尾巴：`stylized hand-painted low-poly, Three Kingdoms era Chinese military camp, warm wood and red cloth, game-ready, mobile friendly`）
| # | 項目 | 提示詞 |
|---|---|---|
| 1 | 營門牌樓 | `wooden military camp gate archway, two thick red pillars, tiled roof, blank wooden plaque in the middle, war banners on both sides` |
| 2 | 主公大帳 | `large command tent of a warlord, red and gold fabric, wooden frame, open front entrance with curtains tied back, small flag on top` |
| 3 | 一般營帳（3 色各一） | `soldier camp tent, canvas fabric, wooden poles and ropes, {green / blue / red} trim` |
| 4 | 出征台 | `square stone muster platform with steps, large war drum on the side, two tall flag poles, bronze braziers at the corners` |
| 5 | 木柵欄（可接成一排） | `wooden palisade fence segment, sharpened log tips, rope bindings, tileable` |
| 6 | 拒馬 | `wooden cheval de frise barricade, crossed sharpened stakes` |
| 7 | 軍旗旗桿 | `tall war flag pole with rectangular cloth banner, blank cloth for a texture` |
| 8 | 兵器架 | `wooden weapon rack holding spears, halberds and swords` |
| 9 | 火盆 | `bronze fire brazier on three legs`（火焰用粒子另做） |
| 10 | 戰鼓 | `large Chinese war drum on a wooden stand, red drum body, gold studs` |
| 11 | 糧草堆 | `stack of grain sacks and wooden crates, supply pile` |
| 12 | 箭塔 | `small wooden watchtower, ladder, roofed lookout platform` |

**材質／天空**（generate_material／generate_texture）
| # | 項目 | 提示詞 |
|---|---|---|
| 13 | 廣場地面 | `packed dirt ground with scattered gravel and worn footpaths, seamless tileable` |
| 14 | 石板路 | `old grey stone paving slabs, Chinese courtyard style, seamless tileable` |
| 15 | 天空盒 | 遠山＋晚霞（六面）`distant misty mountains, warm sunset sky, painterly`；或先用 Roblox 內建 Sky 調色 |

**2D**（已列在 docs/art/README.md 第 5 批，本次補組隊用的 4 張）
| # | 檔名 | 內容 |
|---|---|---|
| 16～19 | sign_chuzheng／yingzhang／leitai／mingjiang.png | 木匾招牌（已列） |
| 20 | title_badge.png | 頭上稱號底板（已列） |
| 21 | party_invite.png | 組隊邀請卡底板 |
| 22 | party_panel.png | 隊伍名單外框 |
| 23 | party_leader.png | 隊長標記 |
- 原則：全部原創三國軍營風，不模仿既有遊戲；3D 生成後先給使用者看照片，再決定換不換。
- 排行榜外框（leaderboard_frame.png）屬於之後的排行榜，第一版不用。

---
# 下次接續（2026-11-27 收工）
- 已完成：R3 P1＋P2（流派、存檔裝備包、營帳、出戰準備、收服劇情、隊友依位置站、手機按鈕修正、全關先進 3 球、第 4 批美術）。
- 今晚追加：選流派／選將卡片重排（artCard 改成卡框子圖＋圖窗底色，UIListLayout 置中，流派卡下方詳細資訊列，名牌金字，能力條金色實心）；鏡頭兩模式（camera.ts：預設側面跟主公、V 鍵／右側「視角」按鈕切背後視角，input 經 mapMove 轉成世界方向）。Studio 已驗證，唯「視角」按鈕新位置（右側 30% 高）未實看。
- 使用者還沒試玩這兩項；手機試玩前要在 Studio「檔案 → 發佈至 Roblox」。
- roblox/sanguo.rbxl 本機有修改但未提交（是否含 5 個小兵模型待確認）。
- 下一步：等使用者回饋卡片／鏡頭 → R3 P3 大招通用化。
- 背後視角目前固定朝敵方球門、不能自轉鏡頭；使用者覺得需要再加。

# Goal R3b-T 外觀試衣間（開發用，2026-11-29 定案）
只在 Studio 試玩時出現的預覽畫面：主公站在轉台上，45 個外觀部件可以自由換穿、轉角度看、播特效，並能即時調整 3D 模型的對位數值。

# Constraints / decisions
- 只做開發版：RunService.IsStudio() 才顯示入口（主選單「🔧 試衣間」按鈕＋F8）。程式要寫成之後能改成玩家版（營帳試穿未解鎖部件）。
- 只改 client，新檔 roblox/src/client/previewUi.ts。伺服器、存檔都不動；試穿不寫回存檔。
- 沿用 avatars.makeAvatar / drawAvatar、rankGear.applyLook、lookFx.createLookFx（每幀呼叫 frame(dt, foot, facing)）。
- 轉台放在場景遠處的獨立位置，用 Scriptable 鏡頭（BindToRenderStep 優先序要高於 camera.ts）。不用 ViewportFrame：它不顯示粒子、BillboardGui、SurfaceGui。
- 部件清單直接讀 cosmetics.ts（COSMETICS、Slot）；圖示用 artIds.PART_ICON，沒有圖示的顯示名稱。

# Steps R3b-T
- [x] T1 轉台、鏡頭、主公模型。Studio 確認主選單和 F8 都能開啟，F8 關閉後還原原本介面。暫時移走個人範本時，成功以趙雲 R15 預覽。
- [x] T2 右側 10 部位有分頁與「不穿」。Studio 用滑鼠換過皮盔、皮護肩、皮甲，模型有更新。
- [x] T3 Studio 驗證拖曳旋轉、正面／側面／背面、拉近、原地跑、進場金柱及進球金龍。
- [x] T4 Studio 驗證流派切換、階級 1～11 套裝及隨機搭配。
- [x] T5 Studio 驗證 3D 對位滑桿。皮護肩 FitDepth 從 1.20 調成 2.23 即時更新模型，可印出兩個數值，範本屬性不變。
- [x] T6 試衣間截圖檢查通過。試穿四種 R15 樣本並記錄肩甲的貼合限制。Roblox 建置、check-locals 與 Vitest 821 項通過。

## Lessons learned

- 四款肩甲已在使用者的主公身上驗證。亮銀護肩在方塊與寬扁上身樣本沉入肩線，瘦長樣本露出部分甲片，模擬厚外套的加厚衣袖遮住大部分肩甲。下一次試做胸甲前，先用左右肩位置調間距並重驗。厚外套為測試替身，實際分層服裝仍需另外試穿。

# Goal R3b-4 第 8 批肩甲

讓主公能試穿皮護肩、亮銀護肩、獅頭噴氣護肩、金龍肩甲的 3D 模型。依本次交接先做肩甲。

## Constraints

- 只改 Roblox。沿用存檔部件 ID，模型放在本機場景的 `ReplicatedStorage.LookMeshes`。缺模型時沿用現有肩甲。
- 視覺驗證使用 Studio MCP。場景由使用者存檔與發佈。

## Steps

- [x] 接上 `roblox/src/client/rankGear.ts` 的肩甲模型與獅口粒子，記錄 `docs/art/README.md` 的匯入對照。`npm.cmd run build`（`roblox/`）與 `npx.cmd vitest run`（根目錄，821 項）通過。
- [x] 在 Studio 生成並對位四款肩甲，放進 `ReplicatedStorage.LookMeshes`。主公試穿的正面、側面及背面截圖已通過檢查。
- [x] 在 Studio 驗證肩甲縮放及焊接、混搭頭盔、切換、清除、缺模型時回退到暫代版，以及獅嘴噴氣。四款的網格與貼圖均成功載入。
- [x] 使用者在 Studio 按 Ctrl+S，四款肩甲已存進 `roblox/sanguo.rbxl`。
- [x] 使用者再次存檔後，核對場景檔時間已更新，Studio 確認獅嘴 `SteamVent` 存在並可噴氣。

## Lessons learned

- 肩甲交付檔名與現有部件 ID 不同，匯入 Studio 時要依對照改名。

# Goal R3b-4 肩甲適配與胸甲原型

改善不同 R15 體型的肩甲對位，再試做金甲一件，確認胸甲殼的穿戴方式。

## Constraints

- 只改 Roblox。沿用現有部件 ID、原來的暫代外觀和試衣間對位控制。
- 胸甲先試一件。模型與角色分開匯入，Studio 截圖驗證後由使用者儲存場景。

## Steps

- [x] `roblox/src/client/rankGear.ts` 依左右上臂靜止肩位各自對位。Studio 確認四種測試體型都看得到肩甲，缺肩接點仍可穿，獅嘴仍會噴氣。Roblox 建置、check-locals、Vitest 821 項通過。
- [x] 試做金甲前後網格，接上 `LookMeshes.chest_gold` 和試衣間對位，補上 `docs/art/README.md` 匯入方式。Studio 已看過方塊、瘦長、寬肩樣本的正背及跑步姿勢，在玩家主公上混搭獅頭肩甲。
- [ ] 使用者在 Studio 按 Ctrl+S，將金甲模型存進 `roblox/sanguo.rbxl`。

## Lessons learned

- 肩關節接點落在上臂內側，光對準關節仍會被上臂遮擋。以靜止的上臂肩飾接點對位，能保留武打動畫所需的活動空間。
- 金甲原型以兩張分開的甲片生成。整套生成時容易多出肩甲和下襬。模擬厚外套在預設 FitDepth 1.04 會遮住金甲，把深度調到 1.52 後可看到前甲。實際分層服裝仍需另外驗證。

# Goal R3b-A 11 階外觀美術重製

讓每一階都有能辨識的造型與材質。布料、皮革、鐵、銀、金到金龍逐階建立輪廓，搭配能在球場上讀得清楚的火焰鬥氣。

## Constraints

- 只做 Roblox 原創外觀，沿用外觀 ID、階級解鎖和玩家搭配。材質在明暗處都要看得出層次。
- 參考 Riot 的特效可讀性與 Warframe 分階外觀的辨識方式。每一階都驗，並檢查戰鬥時視線。

## Steps

- [ ] 工作者重做外觀部件造型與材質。檔案 `rankGear.ts` 與新的外觀模型程式。Roblox 建置後在 Studio 擷取 11 階依序搭配。
- [ ] 工作者加強火焰、光軌、進場及進球。檔案 `lookFx.ts` 與新的特效程式。Studio 驗證站立、跑步、進場、進球和拆換。
- [ ] 工作者調整試衣間照明與鏡頭預覽。檔案 `previewStage.ts`。Studio 近看低階布面和最高階金屬材質。
- [ ] 規劃者覆核完整 diff，跑 Roblox `npm.cmd run build`、根目錄 `npx.cmd vitest run`，送 11 階截圖做獨立視覺驗收。

## Lessons learned

- 試衣間的強光會把橘金、淺金和白色亮部洗成一片。金龍胸甲的方板暫代版缺少可辨識的輪廓與層次。

---

# Goal R3b-B 裝備與特效質感細節全面升級

參考現代 Roblox 熱門動作／動漫遊戲（如 Blade Ball、Blox Fruits 等）的商業化外觀設計方向（多層次粒子氣場 Aura、高對比 Neon 發光細節、金屬 Reflectance 層次、動態懸浮光軌與衝擊波），全面提升 11 階裝備與特效的賣相與細節。

## Constraints

- 只改 Roblox 端（`roblox/src/client/`），沿用現有外觀 ID、解鎖階級與存檔格式。
- 維持 `check-locals` ≤ 180 與建置 0 錯誤，所有零件保持 `Massless = true`、`CanCollide = false`。
- 不影響球場戰鬥可讀性，發光部件強度適中不死白。

## Steps

- [ ] 1. 升級 `armorDetail.ts` 與 `rankGear.ts`：強化金屬 Reflectance 與材質對比、加入 Neon 寶石核心／雷紋／龍眼與微光粒子、優化披風／背旗／光翼／頭盔立體細節。
- [ ] 2. 升級 `lookFx.ts`：重做立體雙劍飛劍造型與劍氣尾跡、雙層光環與晶球、多層次足跡與漩渦氣場、四神獸元素粒子與大招爆氣環、真正天降金光柱與進球雙層金龍尾跡。
- [ ] 3. 驗證 `npm.cmd run build`、`npx.cmd vitest run`（821 項），並透過 Studio MCP 進入試衣間截圖檢查各階裝備與特效實際畫面。

## Lessons learned

- （待補）

# Goal R3b-C 三國裝備輪廓與鬥氣演出重製

依試穿回饋，把 11 階外觀統一到中國古代奇幻方向。低階有衣襟與編縫，中階以札甲、甲繩、雲雷紋分級，高階用明光甲式護心鏡、獸首吞肩、鳳羽、盤龍和靠旗。

## Constraints

- 沿用外觀 ID 與階級，保持現有體型對位和試衣間控制。避免西洋長面罩、盾牌形胸甲和天使式翅膀輪廓。
- 常駐鬥氣、移動拖焰與短暫演出的強度分開。金屬和火焰需要保留暗部，球、臉和球門可辨識。

## Steps

- [ ] 工作者改 `armorDetail.ts`、`rankGear.ts`，以 11 階預設穿法截圖確認各階輪廓與材質。
- [ ] 工作者改 `lookFx.ts`，驗證腳邊鬥氣、側背衝刺、進場蓄勢與爆發、進球穿場與收束。
- [ ] 規劃者整合、比對 Studio，執行 Roblox `npm.cmd run build`、根目錄 `npx.cmd vitest run`。

## Lessons learned

- 造型要先從衣襟、甲片排列和剪影統一。單純調亮或在舊盾形胸板上加飾物，仍會留下西洋騎士的輪廓。

# Goal R3b-D 烈火戰神整套試穿

依使用者提供的烈火戰神拆解圖，先在 Studio 做一套可試穿的黑鐵、朱紅和暗金重甲，包含雙炎刀、熔岩足球與鬥氣。這一輪先驗收整套。

## Constraints

- 只做 Studio 試衣間預設。沿用 R15 主公與原本拍攝角度，保留各階裝備選擇及存檔。
- 雙長翎、雙龍吞肩、厚胸裙甲、殘邊披風和背旗是整套的主要剪影。熔岩只從甲縫、刀刃和球的裂紋透出。

## Steps

- [ ] 工作者依參考圖製作 `infernoArmor.ts`。主代理製作並匯入紋飾，前後照檢查全身甲和殘披風。
- [ ] 工作者實作 `infernoPreviewFx.ts` 的雙炎刀、熔岩球、待機鬥氣、跑步拖焰及進場／進球演出。
- [ ] 工作者在 `previewUi.ts`、`previewStage.ts` 接上「烈火戰神」預設。Studio 驗證開關、裝備清除、站立、旋轉與跑步，再跑 build 和 Vitest。

## Lessons learned

- 先驗整套比例和旗、披風、長翎的位置，再從近照驗證暗色底、金邊和小面積炎光。

---

# Goal R3b-E 烈火戰神重做（AI mesh + 華麗火焰）

Codex 版用 Part 拼裝太雜亂。改用 Roblox generate_mesh 分零件生成盔甲，掛到 R15；火焰特效是重點，目標 8 成像使用者的成品預覽圖。這輪不做武器。

## Constraints / decisions
- 沿用 previewStage 的 setInferno 開關與 equipInfernoArmor(avatar, gear)、createInfernoPreviewFx(avatar, gear, stage) 介面。
- mesh 模板放 ReplicatedStorage.LookMeshes.inferno_*（存進 sanguo.rbxl）。
- 火焰：少量大顆 Flipbook 粒子＋Neon 紋路＋Beam，不靠大量小粒子。三段強度：待機／跑步／進場進球爆發。不用 PointLight 陰影。
- 不做刀；拿掉 InfernoSabre。

## Steps
- [x] 1. me：generate_mesh 生頭盔（雙紅翎）、龍頭肩甲、胸甲、護腕、裙甲、靴、殘破披風，挑選後存 LookMeshes — verify: Studio 截圖
- [x] 2. me：找／做火焰 Flipbook 貼圖並取得 asset id — verify: 粒子在 Studio 可見
- [x] 3. worker：重寫 infernoArmor.ts 改掛 mesh 模板 — verify: npm run build；Studio 截圖
- [x] 4. worker：重寫 infernoPreviewFx.ts 火焰三段、移除刀 — verify: npm run build；Studio 截圖
- [~] 5. me：對位、配色、火焰調校，和預覽圖比對；量效能 — verify: 截圖、MicroProfiler

## Lessons learned
- 商店貼花的 Decal ID 不能當粒子貼圖，要用 InsertService:LoadAsset(id) 取 Decal.Texture 的 Image ID（通常差 20~40）。
- 主公身體視覺比 R15 零件 Size 寬，盔甲 Scale 要約 1.45~1.55 倍才包得住。
- generate_mesh 做胸甲一定附袖子；用 segmentation explicit 拆「胸甲／左袖／右袖」再分別掛。
- 火焰 ZOffset 要負值（-1～-2.5）推到角色後面，否則擋臉。
- 硬殼疊在主公身上一定會在關節露肉／穿模。改用 generate_avatar 生整隻 R15 盔甲人偶（骨骼蒙皮＋AnimationConstraint），存 LookMeshes.inferno_body，穿上時藏主公身體、每幀鏡像主公動畫軌（TimePosition／Weight）。
- generate_avatar 會回 Request timeout 但仍在背景生成，數分鐘後出現在 Workspace；Play 模式中呼叫會失敗。
- 手改用主公原生方塊手（黑色），以 WristRigAttachment 對齊接在人偶前臂，方便之後接武器。
- R15+ AI 人偶（Clavicle/Chest 骨、A-pose 網格）一定要保留自己的 Humanoid＋HumanoidRigDescription，Animator 才會把標準 R15 動畫 retarget；用 AnimationController 會手臂亂甩。
- Studio MCP 滑鼠座標是 GUI 座標（不含頂列 58px inset），點底部按鈕要用 AbsolutePosition 算。

## 現況（2026-11-29 收工）
- 烈火戰神＝AI 整隻 R15+ 盔甲人偶（LookMeshes.inferno_body，保留 Humanoid 做 retarget）＋ inferno_set（頭盔、雙龍肩甲、披風）＋火焰特效＋暖色燈。
- 手：主公原生方塊手染黑，接人偶前臂 WristRigAttachment；模板屬性 HandScale 0.75、HandOffset (0,-0.18,0.07)（程式同預設）。使用者說「還有一點不完美」，下次再微調手的位置。
- 待辦：手微調；甲片熔岩發光線；披風飄帶 Beam 貼圖 133611931002938 載入失敗；接進比賽角色並量 10 人效能；ServerStorage.InfernoReview 舊零件備份可清；試衣間「正面/背面」按鈕顛倒（舊問題）。
- 火焰貼圖來自 Creator Store 免費素材（Image 17703243127 / 17703378809 / 17703352839），上線前建議換自製。
- Studio 改程式流程（Rojo 沒連時）：npm run build → out/client 開 python http.server 34999 → execute_luau 用 HttpService:GetAsync 寫入 StarterPlayerScripts.TS.<模組>.Source → save_place。

## 2026-11-30 微調
- 肩甲龍頭 Rot Y ±90 朝外。
- 頭盔：segment_mesh 把舊頭盔拆成本體／左右角／翎，只留本體（helmet_shell，拆出來前後顛倒，已整組轉 180°）；兩側各 3 片單片金刃羽（helm_bladeL/R1-3，貼圖拿掉改金色 Metal）扇形往後上。
- 披風：AI 披風太厚，分段後像木板 → 改 Beam（InfernoFx_Cape，貼圖 tools/make-cape-texture.mjs 產生 art-src/inferno/cape_beam.png，rbxassetid://106072003553126），每幀改終點與 CurveSize 做飄動。
- 使用者看過後：金翼頭盔與 Beam 披風都不要（備份在 InfernoReview.helmet_winged_v2、tools/make-cape-texture.mjs 留著）。改回：頭盔＝舊頭盔拆出的本體＋左右牛角（helmet_shell、helmet_hornL/R，不要紅翎）；披風＝原本單片 mesh，擺動改柔和（慢 easing、跑/停 blend、多頻疊加、左右擺與扭轉）。龍頭 Scale X 0.54→0.85 加寬。
- 龍頭「破」＝單軸拉寬造成變形；改成照網格原比例等比放大（每邊約 1.65 studs，Scale (0.756,0.579,1.148)），Offset (±0.62,0.45,0) 避開人偶肩甲。

# Goal R3c — 閃電將軍＋試衣間調整滑桿（2026-11-30）
# Constraints / decisions
- 省 token：主 agent 不截圖（hook 擋），畫面驗收派 studio-checker；程式派 implementer；對位數值由使用者用滑桿調好貼回。
- 參考烈火戰神結構：LookMeshes.<id>_body（generate_avatar R15+）＋ LookMeshes.<id>_set（generate_mesh 零件，Attribute Body/Offset/Rot/Scale）。
- 閃電將軍：紫藍閃電／電弧特效用 ParticleEmitter＋Beam；獅頭肩甲 shoulder_left/right 用硬邊 low-poly 獅頭塊面；頭冠＋光環、披風。
# Steps
- [x] A. 裝備系統改成 outfit id（inferno/lightning）＋ lightningPreviewFx ＋ 試衣間「閃電將軍」按鈕（缺素材時只顯示特效）— worker — verify: cd roblox; npm run build
- [x] B. 試衣間零件調整滑桿（選零件、Offset/Rot/Scale 9 軸、輸出 SetAttribute 程式碼）— worker — verify: npm run build
- [x] C. Studio 產 lightning_body（generate_avatar）與 lightning_set（肩甲×2、頭冠、披風）— me（MCP，不截圖）
- [~] D. studio-checker 驗收正／背／側／跑步；使用者滑桿微調後貼數值寫回模板並存檔 — checker＋使用者
- D 驗收（11-30）：盔甲、頭盔、披風、閃電特效 OK；獅頭肩甲臉朝前（應朝外），待使用者用滑桿調 Rot Y；滑桿面板 checker 點不開（GUI 點擊不穩），待使用者手動測。烈火的 cape 特效抓 InfernoMesh_cape，滑桿 refit 後可能不跟。
- D2（11-30）：換男性人偶（舊女版移 ServerStorage.lightning_body_female_old）；肩甲 ×1.35、Rot L180/R0；披風 Scale X 1.75；加 claw_left/right（LowerArm）；特效重寫為 Neon 鋸齒雷（boltFx.ts）＋地面電網＋衝擊環＋天雷閃光＋眼睛發光，移除光環。checker：電弧、電網、天雷、披風 YES；天雷那幀略過曝；肩甲朝向、眼睛、爪子方向 UNSURE，待使用者看。
- Lessons：studio-checker 點不到 Studio GUI → 試衣間用 F8 開，套裝/視角用 LookPreviewGui 的 Attribute DebugOutfit / DebugView 切換。
- Lessons（11-30）：studio-checker 不要叫它「試數值」——它會亂調（Offset 飄到腰邊）。零件朝向用 EditableMesh 讀頂點算重心偏移決定（獅頭、護臂的臉/爪都在 mesh -Z → 左 Rot Y 90、右 -90）；微調交給使用者滑桿。checker 只做 YES/NO 驗收。
- 身體部位被零件取代：body 模板 HideParts="LeftLowerArm,RightLowerArm" → 改塗黑（不隱形）。眼睛改掛在頭盔 clone 上、用 raycast 貼到面罩表面（EYE_OFFSET 以頭盔 Size 為單位）。
- D3（11-30）：頭盔重生成尖刺版（舊的在 ServerStorage.lightning_helmet_old），Scale ×0.8；眼睛＝面罩後方 Neon 板（helmet 屬性 EyeBacking/EyeBackingSize，EyeNeon=false），光從挖空眼縫透出；護臂換實心版、AlignJoints="Elbow,Wrist"；19 張貼圖轉藍紫重傳（原 ID 存在 PinkTextureID/PinkColorMap 屬性）；試衣間閃電套裝改冷色舞台燈（applyInfernoBase cool）。checker 最終驗收：顏色一致藍紫、眼縫藍紫、獅口電弧 YES。
- Lessons：偏色先查燈光（試衣間舞台燈原本一律橘紅）；SurfaceAppearance.Color 染色會變黑且對 AI 零件無效，改貼圖色相才穩；眼縫位置用 EditableMesh 正面 z 掃描找挖空處最準。
- D4（11-30 晚）：頭盔改用烈火頭盔（helmet_shell→helmet、hornL/R）＋火焰→閃電配色貼圖 109808225173595（tools/studio-tex-recv-fire2lightning.py），眼睛靠貼圖發光；拿掉 EyeBacking 發光板。checker 驗收 YES。交接摘要寫在 AGENTS.md「2026-11-30 進度」。
# Goal R3d 頭盔主題差異（2026-11-30）

## Goal
修改烈火將軍與閃電將軍頭盔，使正面與側面輪廓、面甲和紋飾都有主題差異。

## Constraints
- 只修改兩套頭盔素材，沿用 outfit 與模板對位。保留現有成品備份，可回復。
- 烈火採後掠火舌冠、厚眉獸炎面甲、黑鐵朱紅暗金與窄熔岩縫。閃電採上揚分叉雷冠、稜角面甲、深藍紫與窄藍白眼縫。
- 沿用已完成的身體、肩甲、護臂、披風及特效。模型先備份至 ServerStorage，驗收後儲存本機 place。
- 工作由實作子代理執行，獨立 studio-checker 截圖，只做 YES / NO / UNSURE 驗收。

## Steps
- [ ] worker 檢查模板、備份現有頭盔，製作兩款主題頭盔，沿用模板屬性並接入試衣間。驗證 Studio 模板、正常換裝與 refit。閃電已通過，烈火未完成，依失敗三次停止規則恢復原頭盔。
- [ ] studio-checker 驗收兩套同角度全身與頭盔近照、側面、跑步，確認冠飾剪影明顯不同、眼縫可見、材質有暗部、與護肩有間距，完成後清除 PreviewCloseup。
- [ ] me 審查修改與儲存狀態，執行 roblox/npm.cmd run build 與根目錄 npx.cmd vitest run，記錄結果。此輪本機既有未提交變更另行保留，push 等使用者明確說推。

## Lessons learned
- 頭盔差異須由冠飾、面甲輪廓與紋樣共同建立。近照與全身同角度驗收。
- 第一輪 QA 未通過。烈火生成冠自帶空眼框，疊在原面罩上造成雙層眉眼，須分割移除。閃電被生成為三根直槍尖與星飾，比例過高，須改成短折線雷枝並移除星飾。
- 第二輪烈火分割方案失敗，殘留帽殼遮住眼縫與破碎紅薄片。停止冠環分割方案，重規劃為左右獨立純火舌側飾，避免額框與面罩語義。新附件由頂點邊界量測放在眼線上方，保留原面罩的乾淨輪廓。
- 閃電第二輪 QA 通過。兩側雷枝具大折角與藍白內線，冠高約面罩 2/3，原眼縫清楚，保留這版。Mesh 82301678314872，Texture 120387587987371。
- 烈火獨立側飾已解決遮眼，但根部呈花狀、側面過粗。改依截面藏入根部和粗筒，只露後掠尖刃。使用者需求為兩款主題有差異，火舌為本輪自行選的方向，可採熔岩後掠刃冠，避免為自訂形狀持續重生模型。
- 關粒子 A/B 最後複驗仍失敗。烈火耳後粗筒外露、背面側飾相互重疊，依使用者失敗三次停止規則結束此方案，恢復本輪原烈火頭盔與牛角。失敗素材保留備份，閃電採驗收通過的第二版。
- 主代理已重跑 Roblox build（check-locals OK）與 Vitest（42 檔、821 項全過），本輪沒有修改 TypeScript。
- 收尾已儲存 roblox/sanguo.rbxl。烈火三件原頭盔的 MeshId、TextureID、Size、全部 Attributes 與本輪初始備份逐一相同。閃電保留第二版。備份位於 ServerStorage.HelmetThemeBackup_20261130，失敗素材在 inferno_failed_active_before_restore。Studio 留在 Edit，未發佈。
- 使用者實拍否決閃電第二版。中央大型鏤空、鹿角般細枝與重甲不協調，先前 QA 通過判斷錯誤。先恢復原閃電頭盔，再改為封閉實心額甲與短厚雷刃附件。驗收必須關閉粒子看清楚本體，正側背確認沒有開放冠環大洞、細枝鹿角或懸浮框架。

## 修正步驟
- [x] worker 恢復閃電原頭盔並儲存，確保使用者可回到原成品。
- [ ] worker 製作封閉額甲與短厚折角雷刃，先檢查獨立幾何有無洞，再裝入套裝。
- [ ] studio-checker 關閉粒子截正側背近照與全身，逐項確認額頭封閉、無大洞、無細枝、貼合面罩、眼睛完整可見，恢復特效及鏡頭。

## 修正結果
- 鏤空雷冠已撤除，閃電恢復原面罩與雙角並核對 Mesh、Texture、Size、全部 Attributes。失敗冠在 HelmetThemeBackup_20261130.lightning_rejected_hollow_crown_restore。
- 新額甲第一件比例不合，未安裝。第二件 Server 可讀網格，但 Client Mesh 載入 Failure，無法可靠驗收，未採用。停止生成，專屬重設計仍未完成。
- QA 必須先查資產載入狀態，載入失敗的佔位形體不能作為模型實際造型判斷。中央無洞也不足以判定美術合格。

# Goal R3e 完整專屬頭盔重設計（2026-11-30）

## Goal
依使用者重新交辦，完成閃電與烈火兩頂主題不同、與已完成重甲配套的頭盔。

## Constraints
- 完整覆面頭盔由連續盔殼、面甲、護頰與短厚主題飾刃組成，先驗一頂閃電，再驗烈火。設計代理出規格，worker實作，studio-checker獨立截圖。
- 額頭、顳部與後腦連續覆蓋，眼縫細窄且清楚。閃電低額雷紋與短厚折角刃，烈火獸炎眉與後掠火脊，兩款幾何辨識清楚。
- 備份原件，沿用套裝模板屬性與既有換裝流程。保留其他成品，只存本機。主代理不截圖。
- 同一問題失敗三次停下回報，兩次驗收失敗先記錄與重規劃。生成資產須查Client載入成功才能視覺驗收。

## Steps
- [x] design reviewer 審查原成品與失敗教訓，給兩款具體形體與短生成提示，me審查。閃電採完整實額覆面、斜削護頰、短厚後掠折角雷刃。烈火採寬獸眉、寬下顎、層疊護頸、中央三瓣低火脊。兩款整體替換面罩與雙角。
- [ ] worker 備份、生成完整頭盔，量測對位並先接入閃電。studio-checker關粒子驗正側背與全身，確認盔殼連續、眼縫、材質、厚實輪廓與肩距。
- [ ] worker 接入烈火，studio-checker同角度驗兩款差異、跑步、換裝與refit，恢復鏡頭與特效。
- [ ] me 覆核完整變更，跑Roblox build與根目錄Vitest，確認本機存檔與備份狀態，記錄結果。

## Lessons learned
- 前輪附件生成留下空冠環、二次眼框與粗筒，這輪以完整戰盔設計建立連續輪廓。
- 新閃電完整盔 Mesh 71093710340290 / Texture 101871852237122，已接入待QA。Client直接Preload資產字串回Failure，但PreloadAsync傳實際MeshPart後Mesh與Texture皆Success，GetAssetFetchStatus也Success。往後以實際Instance預載與畫面為依據，前輪單憑字串Failure的結論有限。

# Goal R3f 閃電將軍頭盔 V2（外部設計稿，2026-12-01）
## Goal
照 art-src/lightning/helmet_v2_concept.png（Lightning General Helmet V2）做出閃電將軍頭盔，目標像概念圖約 80%。
## Constraints / decisions
- 拆零件分開生成再組：盔體（深色圓盔＋金邊＋護頰＋尖鼻甲＋窄藍眼縫）、額頭金獅頭、頂上金框藍閃電冠、左右藍閃電側角、紅色馬鬃（後方往後垂）。
- 藍色閃電部分優先用 Neon／發光；紅鬃用程式小幅擺動（同披風作法），不做骨架。
- 沿用 LookMeshes.lightning_set 模板屬性（Body/Offset/Rot/Scale）與試衣間；新零件全部先放 ServerStorage.HelmetV2_work，現役頭盔先備份，失敗可回復。
- 主 agent 不截圖；Studio 生成派 general-purpose worker，程式派 implementer，驗收派 studio-checker（只 YES/NO，不試數值），對位由使用者滑桿微調。
- 同一零件失敗三次停下回報；生成資產先確認 Client 載入成功再驗收（PreloadAsync 傳實際 MeshPart）。
## Steps
- [x] 1. 偵察：Explore 整理頭盔零件掛載程式；worker 盤點 Studio 現役閃電頭盔與 generate_mesh 能力 — Explore＋worker
- [x] 2. me 依偵察結果寫各零件生成提示與組裝規格
- [x] 3. worker 備份現役頭盔，生成 5 類零件、檢查載入與幾何、組裝進 lightning_set — worker
- [x] 4. （若需要）implementer 加紅鬃擺動／Neon 閃電支援 — verify: cd roblox; npm run build
- [ ] 5. studio-checker 關粒子驗正／左 3/4／右側／背面與全身 — checker
- [ ] 6. 使用者滑桿微調；me 寫回數值、跑 build＋vitest、存檔
## Lessons learned
- 偵察（12-01）：generate_mesh 只吃文字、不能吃參考圖 → 零件提示要具體描述。現役閃電頭盔＝與烈火共用盔殼 113795315601467＋雙角，只換貼圖（R3e 完整盔未裝上）。set 零件 Scale＝頭部 Size 倍數、Offset 以頭部 Size 為單位；同一 Head 可掛多件；gearTuner 自動列出所有 MeshPart。
- 零件名：helmet（盔殼，保留名稱給眼睛程式用）、helmet_lion、helmet_crown、helmet_boltL/R（Neon）、helmet_plume（長軸 Y、頂端支點，lightningPreviewFx 擺動）。
- 生成（12-01）：6 件都第一次成功並裝入 lightning_set、已存檔。helmet 127417226836681/95926478139034（正面 -Z，Rot 0）、lion 121262381649631、crown 113543884419292、boltL/R 98139961675252（Neon）、plume 109943375569944（直的，沒有弧度）。備份 ServerStorage.HelmetV2_work.lightning_before_v2。Workspace 留有 5 個生成原始 Model 待清。獅頭正反面是猜的。
- 驗收 1（12-01）：studio-checker 截圖 6 次全白（3D 視窗沒渲染進截圖），視覺項目全 UNSURE。數據：頭盔罩住頭、獅頭在前 -Z、紅鬃在後、雙閃電對稱、頂冠貼在圓頂上。Console：4 張新貼圖還在 "Asset content representation is being generated"。待使用者實看或稍後重跑。
- 驗收 2（12-01，使用者說「像一場災難」）：最差＝頂冠（扁平、粉紅框、下面一根膚色柱子、浮在頭頂上 0.4）；紅鬃頂端是有肋紋的紅球＋奶油色領圈、太長；獅頭位置朝向對但奶油白色（貼圖可能還在處理）；左右閃電名稱裝反、離殼 0.1。盔殼可用。
- 修正 2：重生頂冠（金框、有厚度、無柱）與紅鬃（只有髮絲、無球無領），獅頭先查貼圖色、仍白就重生金色；閃電左右互換並貼緊殼。Lessons：生成提示要明寫 no stem/no ball/no collar 與顏色禁止詞；生成後用 EditableImage 平均色相檢查配色。
- 修正 2 結果：頂冠重生 3 次（85909542709536，真的鋸齒閃電、無柱、Z 拉厚到 0.13），但貼圖仍偏橘銅；紅鬃第 2 次合格（96847735868637，頂窄底散、紅色、長 1.0、不超過盔底）；獅頭貼圖平均色相 44° 判定金色未動；閃電左右已對調並貼殼。
- 下一步：Workspace.HelmetShowcase 編輯模式展示台（使用者可即時看，不花看圖 token）；頂冠貼圖色相轉金（tools/studio-tex-recv-gold.py）。
- 使用者看圖回饋（12-01，第 2 輪）：①整體太寬肥、沒殺氣 ②頂冠與側閃電不夠銳利 ③紅鬃太貼，要像披風飄起來 ④眼睛沒發光 ⑤裝飾太喜感（可愛獅頭、卡通閃電），重做。
- 第 3 輪：盔殼 Scale ×(0.82,1.06,0.97)；頂冠／側閃電改低面數剃刀刃重生；獅頭改兇猛魔獅重生；眼睛用 EyeNeon 屬性；紅鬃後移＋後傾 25°（worker）；程式加 PLUME_BASE_LIFT 20° 與加大擺幅（implementer）。
- Lessons：展示台人偶臉朝向與 Head.LookVector 相反，上一輪「正面」照其實是背面；截圖前先確認臉的世界方向。
- 第 3 輪結果：盔殼 Scale (1.468,1.382,1.199)；頂冠 5 次、側閃電 6 次才得到細長匕首刃（生成器常忽略長寬比，要用 dagger blade/spike 字眼）；獅頭重生後用 Color3 偏色拉金；眼睛 EyeNeon=true 等屬性已設；紅鬃後移、Rot X -25，靜止時仍插進披風約 0.15。照片 v2r3_* 已傳使用者。備份 HelmetV2_work/*_r2。
- 使用者第 3 輪判定：寬度 OK、獅頭 OK；匕首刃頂冠／側閃電「怪東西」不要 → 退回第 2 輪閃電、只靠 Scale 變細變長銳利化；紅鬃改放頭頂往後掃；發光眼不在盔甲眼縫 → 用貼圖＋幾何找真眼縫，Play 中量 neon 眼實際位置誤差 ≤0.02 再定案。
- 第 4 輪結果：頂冠／側閃電退回 r2 網格，Scale X×0.6、Y×1.3；紅鬃 Offset (0.006,0.500,0.845) Rot (-55,0,0) 插在頭頂冠後方，Play 中離披風 0.55；眼縫用貼圖 UV 光柵化＋凹槽找到（中心 x±0.136、y 0.08、平的），EyeY 0.0774/Inner 0.085/Outer 0.208/Tilt 0/Height 0.066/Front 0.02，helmet CollisionFidelity=PreciseConvexDecomposition（射線才打進凹槽）；Play 實測誤差 ≤0.011。備份 *_r3。照片 v2r4_* 已傳。
- 使用者第 4 輪：刪頂冠；遊戲裡比例比預覽「癡呆」；側閃電移到額頭上方（V 字鍬形）；紅鬃放頭頂正中。
- Lessons：遊戲裡頭盔焊在主公方頭（約 1.32 立方），展示台用 lightning_body 瘦長頭（0.62×0.98×0.79），Scale 是按頭部尺寸逐軸乘 → 比例不同。修法：helmet* 設 OnBody=true 掛外裝身體的頭（第 5 輪驗證中）。
- 第 5 輪結果：helmet* 全設 OnBody=true，改焊 OutfitBody.Head（0.775×1.212×0.976，與模板等比），遊戲比例＝展示台；頂冠移出（helmet_crown_removed_r4）；側閃電改額頭上方 V 字（Rot (-30,0,±22)）；紅鬃頭頂正中 Rot (-70,0,0)。遊戲眼睛紫色（EYE_COLOR c478ff）、展示台青色，未改。備份 *_r4。照片 v2r5_*（含 game_*）已傳。
- 使用者第 5 輪：閃電左右要鏡像（同一網格只旋轉不會對稱）；照藍線放在獅頭上角往外上 ~42° 的寬 V；眼睛再斜（內低外高 ~18–20°）。第 6 輪派工：薄板繞平面內軸轉 180° 做鏡像，用頂點 x 取負比對誤差驗證。
- 第 6 輪結果：boltL Offset (-0.649,0.916,-0.138) Rot (-26.3,-19.2,40.7)；boltR Offset (0.650,0.915,-0.092) Rot (-153.7,19.2,-139.3)（PCA 找薄板中面做鏡像，誤差平均 2.1%、最大 7.3%）；外傾 42°、無後仰；根部在獅頭上角內側 (±0.14,0.59)。眼睛 EyeTilt 0.0288、EyeY 0.063，實測斜 19°。備份 *_r5。照片 v2r6_* 已傳。
- 使用者第 6 輪：眼睛特效很蠢（紫色厚板、邊緣與後方沒處理）→ implementer 改青藍細長漸尖光縫＋半透明光暈＋PointLight＋暗色襯板；閃電鏡像 OK 但位置錯（根部躲在獅頭後方 z -0.12）→ 往前移到獅頭上角；肩甲獅頭變大 → 等比縮到頭盔約 4/3、不穿模（worker）。
- 截圖改派 Haiku 小工（不看圖、只回檔名），主 agent 只傳檔給使用者。
- 第 7 輪結果：眼睛改青藍細光縫＋光暈＋暗襯板＋PointLight（implementer；我修正光暈/襯板 z 位移正負號：helmet 前方是 -Z，後方要 +Z）；閃電 Offset L (-0.668,0.837,-0.556) R (0.668,0.837,-0.506)，根部在獅頭上角、鏡像誤差 2.1%/7.6%；肩甲原本焊主公 UpperTorso（2.14×1.92×2.21），改 OnBody=true、等比 ×0.83（幾何平均為頭盔 1.32 倍），Offset (±0.7396,0.5516,0)、Rot (0,±90,0)，不穿模。備份 *_r6。
- 使用者第 7 輪：肩甲用使用者滑桿值 L Offset (-0.61,0.17,0) Rot (0,90,0) Scale (0.77,0.50,1.03)，R 鏡像；眼睛暫時過關；閃電改回頭盔兩側（鏡像保留）。Lessons：肩甲 Offset Y 0.55 太高，貼肩位置以使用者滑桿為準，worker 不要自己推高度。
- 第 8 輪結果：肩甲 L (-0.61,0.17,0)/(0,90,0)/(0.77,0.50,1.03)，R 鏡像，鏡像誤差 0.2%；閃電回兩側眉高：L Offset (-0.760,0.570,-0.033) Rot (-118.47,13.56,132.82)，R (0.735,0.570,-0.033) Rot (-118.47,-13.56,-132.82)，外傾 ~27°、後仰 ~10°，誤差 2.0%/7.3%，離肩甲 ≥0.36。備份 *_r7。照片 v2r8_* 已傳。
- 第 9 輪：使用者覺得閃電頭比例與烈火不同 → helmet* 全部 Scale、Offset ×1.2（以頭中心等比放大）。備份 *_r8。照片 v2r9_* 已傳。
- 第 10 輪：使用者近看眼睛穿幫，要求特效後方全黑。發現 Studio 仍跑舊紫色眼睛程式（LightningEyeRim）——rojo serve 沒在跑，第 7 輪眼睛改動從未同步。已加大暗襯板（EYE_BACK_LENGTH 1.35、EYE_BACK_RATIO 5）、build、啟動 rojo serve，待使用者在編輯模式按 Rojo → Connect。
- Lessons：改 TS 後要確認 rojo serve 在跑且 Studio 已連線，否則 Play 測到的是舊程式；可用 Client 端找 LightningEyeHalo／LightningEyeRim 判斷版本。

# Goal R3g 烈火將軍特效精簡（2026-12-01）
## Constraints / decisions
- 只留三種火：兩邊龍頭肩甲嘴巴微噴火、披風最下緣燒火、雙腳觸地處火燒；其他火特效刪除。只改 roblox/src/client/infernoPreviewFx.ts。
- 龍嘴位置由 Studio worker 量測寫入 inferno_set.pauldron_L/R 屬性 MouthOffset（零件本地、Size 比例）／MouthDir，程式讀屬性。
## Steps
- [x] 1. worker 量龍嘴位置與朝向、設屬性 — verify: 左右鏡像誤差
- [x] 2. implementer 改 infernoPreviewFx.ts — verify: cd roblox; npm run build
- [ ] 3. 確認 Rojo 已連線（Client 端看新特效零件名），小工截圖給使用者
- 結果：龍嘴 MouthOffset (0,-0.08,-0.48)、MouthDir (0,-0.15,-1).Unit（左右同網格，Rot ±90 自然鏡像），也寫成程式預設值；刪除肩口火、背光環、披風舊火、餘燼、煙、熔岩球火與射門火尾、舊地火與火柱；保留暖光與 Bloom。Rojo 已連線同步，已存檔。
- 使用者：火沒氣勢 → 選 A 中等：每處三層火（芯／身／尖）＋煙＋火星、閃爍 PointLight、龍嘴每 ~3 秒吐息 0.5 秒、腳底焦痕 Neon 圓盤。build 過、Rojo 同步確認，照片 fire2_* 已傳。

# Goal R3h 主公在正式對局穿外裝（開發開關，2026-12-01）
## Constraints / decisions
- 先做 Studio 限定開關：Workspace 屬性 DebugOutfit（"lightning"/"inferno"），server 開局時讀取寫入 SetupPlayer.outfit；正式上架路徑（擁有／購買）之後再做。
- client render.ts makePlayer：applyLook 之後 equipInfernoArmor；每幀同步 OutfitBody 姿勢；結束時 releaseInfernoBody。
- 第一版只上身體＋零件，對局版特效（眼睛發光、紅鬃擺動）另一步做。
## Steps
- [x] 1. implementer：net.ts＋match.server.ts＋render.ts 接 outfit — verify: cd roblox; npm run build
- [ ] 2. me：設 Workspace.DebugOutfit、Play 開一場，小工截圖給使用者
- [ ] 3. 對局版閃電特效（眼睛、紅鬃）
- 改規格（使用者）：可選閃電／烈火 → remote SetOutfit 寫 Player 屬性 Outfit（canWearOutfit 目前＝IsStudio，日後換成擁有檢查）；試衣間加「穿上出戰」按鈕與「出戰外裝」標籤，QA 掛鉤 DebugEquip。對局姿勢同步沿用 syncInfernoBody（對局主公也是 Animator 動畫軌）。
- 對局實測（12-01）：試衣間 DebugEquip→Outfit=lightning、標籤正確；故事第 0 關開打，Player0 有 OutfitGear（OutfitBody＋10 件 OutfitMesh），跟著主公移動，Console 無相關錯誤。未驗：主公原 avatar 是否確實隱藏（worker 查的是外層透明殼）、大招／倒地姿勢。照片 match_* 已傳。對局版特效未做。

# Goal R3i 烈火將軍武器「龍炎寶刀」（2026-12-01）
## Goal
照 art-src/inferno/dragon_blade_concept.webp 做龍炎寶刀（紅色火紋刀身、金色鋸齒刀背、金龍頭護手、紅色鱗紋握柄、金色柄頭、紅色流蘇），刀身有火焰環繞；先在試衣間讓烈火將軍拿著；刪掉試衣間那顆熔岩球。
## Constraints / decisions
- 刀模型放 ReplicatedStorage.LookMeshes.inferno_weapon（MeshPart，屬性標握把位置與刀尖方向），失敗零件保留在 ServerStorage.WeaponWork。
- 火焰特效走程式（infernoPreviewFx.ts），不烤進模型。
- 主 agent 不看圖；截圖由小工存檔傳給使用者。
## Steps
- [ ] 1. Explore 查武器握持程式（試衣間與對局）；Studio worker 生成刀模型、量握把與刀尖
- [x] 2. implementer：刪熔岩球、烈火 OutfitBody 右手握刀、刀身火焰 — verify: cd roblox; npm run build
- [x] 3. 小工截圖給使用者
- 刀模型（12-01）：LookMeshes.inferno_weapon Mesh 110620361040018 / Tex 97620677060180，長 4.2 studs（長軸在本地 XY 斜對角），屬性 GripOffset/BladeDir/EdgeDir/BladeStart/BladeEnd/Length；候選在 ServerStorage.WeaponWork。EdgeDir、GripOffset 信心中等。
- 掛點：gear/InfernoBody/InfernoHandRight，握姿屬性 HoldOffset/HoldRot 給使用者調；對局裡原生劍未隱藏，之後帶進對局要處理。
- 結果：新模組 dragonBlade.ts attachDragonBlade(gear)；刀焊 InfernoHandRight（HoldOffset/HoldRot 屬性可調）；刀身火 InfernoBladeCore/Fire/Tips/Embers＋Light＋兩條螺旋 Trail；熔岩球已刪。Play 實測刀在、球無、刀中心距手 1.5、無錯誤。照片 blade_* 已傳。待使用者看握姿與刃向。
- 刀柄不見（12-01）：模型有刀柄（柄頭、握柄、龍頭護手佔 1431 頂點中約 800），是刀往前下指時整個刀柄埋進 InfernoBody 大腿甲。改模板屬性 HoldOffset (0.35,0.4,-0.4)、HoldRot (0,0,-14)，刀改成幾乎水平朝前；刀柄頂點在身體盒內 360/363 → 60/365（剩下多是柄頭沿前臂）。照片 blade2_* 已傳。
- 握刀修正：上一輪 HoldOffset 讓握柄離拳 0.65。改為握柄中心在拳頭網格重心（誤差 0.0001），只搜轉角：HoldOffset (0.0077,0.0347,0.0082)、HoldRot (20,25,-50)，刀朝右前 45° 水平、刃朝下，刀頂點在大腿甲內 22/358（拳頭本身在大腿甲體積內，0 不可能）。save_place 回 NotNeeded，存檔待確認。照片 blade3_* 已傳。
- Lessons：避穿模不能犧牲「手握住」；握持類要先鎖接觸點再只調角度。檢查身體要用可見的外裝零件（InfernoBody），不要抓到被隱藏的原始 avatar 同名零件。
- 使用者：刀太小 → inferno_weapon Size ×1.25（4.02×3.58×1.29，長 5.25），Length 屬性同步；握法屬性不變（握柄按比例仍在拳頭）。備份 WeaponWork.inferno_weapon_before_x125，已存檔。照片 blade4_* 已傳。

# Goal R3j 龍炎寶刀普攻動作（2026-12-01）
- 動作：單手把刀橫舉到左側（另一手方向）→ 由左往右水平橫斬 → 收勢，約 0.85 秒；橫斬時拖火焰弧光。程序化（不上傳動畫資產），刀的世界方向每幀算成水平，確保「橫舉／橫揮」。
- 新模組 bladeAttack.ts（之後對局可重用）；試衣間加「普攻」按鈕；QA 掛鉤 DebugPlay="attack"、DebugAttackPhase（0..1 定格）。
## Steps
- [x] 1. implementer 寫 bladeAttack.ts＋接線 — verify: cd roblox; npm run build
- [x] 2. 小工用定格拍蓄勢／揮到一半／揮完給使用者
- 實作：bladeAttack.ts 用 PreSimulation 覆寫 AnimationConstraint RightShoulder/RightElbow/Waist 的 Transform（2-bone IK，手目標在肩膀周圍水平圓），刀 weld C0 每幀算成水平；InfernoSlashTrail 火焰弧光；按鈕「普攻」；QA 掛鉤 DebugPlay／DebugAttackPhase。關節名稱未實測（QA 中）。
- QA：RightShoulder/RightElbow/Waist 都是 AnimationConstraint、名稱正確；無錯誤；結束會回待機握法。DebugAttackPhase 是總長 0.85 秒的比例：蓄勢頂點 0.33、橫斬中 0.43、揮完 0.54。照片 attack2_* 已傳。
- 使用者回饋：普攻不要蓄力、要全身動作、要有打擊感 → 重做 bladeAttack.ts：0.56 秒（0.07 小預備、0.10 快斬、0.065 命中停頓、帶過頭、回穩）；全身關節（Root 下蹲前移、Waist、Neck、左手後甩、左腳前踏、右腳後撐）；鏡頭震動、命中閃光＋火花＋衝擊環、加大火焰弧光（implementer sonnet, effort high）。
- 普攻 v2 完成（build 過）：0.56 秒，定格比例 預備結束 0.125／命中 0.304（停頓中 0.362）／帶過頭結束 0.554；驅動 Root/Waist/Neck/左手/雙腿＋右手 IK；命中 InfernoImpactLight/Flash/Sparks/Ring、鏡頭震動 impactShake；InfernoSlashTrail 加寬＋InfernoSlashCore。風險：左腳可能陷地約 0.09、衝擊環是實心圓盤。
- 使用者：程式擺姿勢太死板 → 改試 AI 生成動畫（generate_animation）。Studio worker 生成 3 種橫斬（A 標準踏步轉腰、B 重刀劈砍、C 快速武術），存 ReplicatedStorage.LookMeshes.inferno_anims（Animation＋Duration/ImpactTime 屬性）。之後 implementer 讓外裝身體播放、保留命中頓幀與特效。木樁與音效待使用者決定。
- AI 動畫結果：generate_animation 同步回傳且已發佈（不用另上傳），長度固定 0.967 秒、Loop=true。slash_A 85363339716015（手沒過中線，弱）、slash_B 82240688255874（後段反向揮到身後，錯）、slash_C 93349415732022（左下往右斜斬，最接近，命中 0.68 秒）。KeyframeSequence 在 ServerStorage.AnimWork。
- 下一步：implementer 讓外裝身體播動畫（Action4、不循環），保留頓幀／命中特效／鏡頭震動，A/B/C 可切換（DebugAttackAnim），DebugAttackPhase=2 定格在命中。
- AI 動畫接入完成：bladeAttack 預設動畫模式（Action4 track 掛 InfernoBody Animator，不受 syncInfernoBody 影響），命中頓幀 AdjustSpeed(0) 0.065 秒＋特效＋震動；「招式」按鈕 A/B/C（預設 C）；可選 AttackHoldRot 屬性。Play 驗證無錯誤，照片 anim_{A,B,C}_{early,impact} 已傳，待使用者挑。
- Bug（使用者）：普攻時頭盔、肩甲不動 → inferno_set 零件焊在隱藏的主公身體上，攻擊動畫只播在 InfernoBody。修法：攻擊 track 改播主公 Animator，靠 syncInfernoBody 鏡像到外裝身體（implementer 修中）。
- Lessons：外裝零件焊在誰身上，動畫就要播在誰身上；新增動作要播在主公 Animator，讓既有鏡像帶動外裝身體。
- 實測：攻擊播主公後頭盔肩甲會動，但主公（重定向）與 InfernoBody 姿勢不同 → 命中時頭盔偏離外裝頭 ~0.6、肩甲 >1。根治：inferno_set 全部改 OnBody=true，依待機姿勢換算 Offset/Rot/Scale 保持外觀不變（同閃電做法；worker 進行中，備份 WeaponWork.inferno_set_before_onbody）。
- 根治完成：inferno_set 6 件（helmet_shell、hornL/R、pauldron_L/R、cape）OnBody=true，依待機換算新值，待機外觀誤差 ≤0.03；招式 C 命中與前段時頭盔／肩甲相對外裝頭／上身零偏移。刀「距手 1~2」是量刀中心非握點（刀長 5.25、握點在一端），屬正常。照片 fix2_C_* 已傳。
- 使用者選招式 B、要再快 → bladeAttack 讀 Animation 屬性 Speed（播放倍率，頓幀後也恢復此倍率），slash_B Speed=1.4；預設招式改 B（bladeAttack／previewStage／previewUi）。build 過、Rojo 同步、已存檔，試衣間開著待使用者看。

# Goal R3k 烈火將軍正式上場過關（2026-12-01）
使用者帳號可在故事關卡穿烈火將軍出戰；比賽中拿龍炎寶刀、普攻播 slash_B；主公身高跟對手差不多；比賽有烈火特效。
## Constraints / decisions
- 權限：canWearOutfit = IsStudio 或 player.UserId == game.CreatorId（CreatorType User）；日後換成購買檢查。
- 大小：LORD_HEIGHT_FACTOR 0.72 → 1.0（所有主公，試衣間同步變大；外裝依主公高度等比）。
- 比賽特效沿用 infernoPreviewFx，抽出可給比賽用的入口（位置／面向／跑動改用比賽資料），閃電之後再做。
- 省 token：不亂截圖；驗證派 studio-checker 回文字，給使用者的照片存 PNG。
## Steps
- [x] 1. implementer（effort high）：權限、大小、比賽刀＋slash_B＋特效 — verify: cd roblox; npm run build
- [x] 1b. implementer：旋風斬刀火（InfernoMatchFx.special）、outfitGate.ts 讓擁有者在正式遊戲開試衣間
- [x] 2. studio-checker 驗證（教學關，測試帳號流派猛將＋槍）：主公 10.55 vs 黃巾兵 9.02（含頭盔角）；龍刃在手、原生武器透明；腳火＋刀火；普攻播 slash_B（82240688255874）、頭盔跟著；無 inferno 錯誤。未驗：旋風斬（測試帳號裝的是龍騰）、倒地。照片 scratch-shots/inferno_match.png。
- QA 技巧：選單點不動時從 client FireServer Command：chooseClass "mengjiang" → chooseStarter(shu, guanyu) → story stageId 0。
- 既有錯誤待查：story.ts:66 getStages find(nil)；rbxassetid://203785492 型別不符。

# Goal R3l 閃電將軍武器「暴雷長槍」（2026-12-02）
## Goal
照 art-src/lightning/thunder_spear_concept.png 做暴雷長槍（冰藍水晶槍頭帶雷紋、金色獅頭吞口＋藍眼、兩側金色叉刃、紅纓、深藍槍桿＋金箍＋皮革纏握、金色三叉槍鐏），槍身有藍白電弧；先在試衣間讓閃電將軍拿著。
## Constraints / decisions
- 照 R3i 模式：模板 ReplicatedStorage.LookMeshes.lightning_weapon（MeshPart，屬性 GripOffset/BladeDir/EdgeDir/BladeStart/BladeEnd/Length/HoldOffset/HoldRot），候選與備份放 ServerStorage.WeaponWork。
- 電弧特效走程式，不烤進模型。主 agent 不看圖。握持先鎖握點在拳頭，再只調角度。
## Steps
- [x] 1. Studio worker：generate_mesh 長槍、量握點與槍尖方向、設屬性、存檔 — verify: execute_luau 讀屬性
- [x] 2. implementer：dragonBlade.ts 泛化成 outfit 武器；閃電 OutfitHandRight 握槍＋槍身電弧 — verify: cd roblox; npm run build
- [x] 3. 小工截圖（snap-studio.ps1）給使用者
- 槍模型（12-02）：LookMeshes.lightning_weapon Mesh 102836311235869 / Tex 74404223325311，Size (1.87,7.5,1.86)，長軸 +Y＝槍尖；GripOffset (0,-0.15,0)、BladeStart (0,0.09,0)、BladeEnd (0,0.5,0)、HoldOffset/HoldRot 0；候選 WeaponWork.spear_candidate1。已存檔。
- 程式（12-02）：dragonBlade.ts 新增 attachOutfitWeapon（attachDragonBlade 包裝、烈火不變）；閃電握槍 LightningThunderSpear＋LightningSpearLight/Spark/Arc（ARC_FLIP，boltFx 顏色寫死紫色故沒用）。build PASS。
- 截圖（12-02）：spear_front/side/back.png。槍中心距手 1.125＝GripOffset×7.5，握點在手上；槍尖朝前、略上略右；無錯誤。槍貼圖 74404223325311 當時仍在生成，截圖可能沒貼圖。待使用者看。
## R3l-2 使用者回饋（12-02）：槍柄 ×1.3、槍頭寬度減半要銳利、獅頭看不出來要重設計、電弧要佈滿整個槍頭
- 決定：模板改成 Model（PrimaryPart＝Shaft，其他零件 WeldConstraint 到 Shaft，屬性放 Shaft、分數可超出 ±0.5），槍桿用程式零件才能單獨拉長；槍頭與獅頭分開 generate_mesh。舊單件模型備份 WeaponWork.lightning_weapon_v1。
- [x] 4. Studio worker：重組槍 Model — verify: execute_luau 讀屬性
- [x] 5. implementer：attachOutfitWeapon 支援 Model 模板；電弧沿槍頭多點分佈 — verify: cd roblox; npm run build
- [x] 6. 小工截圖
- 程式 v2（12-02）：Model 模板用 PivotTo＋焊 PrimaryPart，weaponRoot(part) 給清理用；電弧 5 點、火花 16／電弧 10，靠槍頭底部兩點電弧 ×1.25。build PASS。
- 模型 v2（12-02）：Shaft 0.28×4.9×0.28（+Y）、Grip、Ring1-5、ButtCap（簡單圓柱）、LionHead Mesh 125619177844450/Tex 75121069364529（假設正面 -Z，未驗）、Blade Mesh 91970568740496/Tex 115472350925583 寬 0.35。總長 9.125。BladeStart (0,0.745,0)、BladeEnd (0,1.337,0)。已存檔。
- 截圖 v2（12-02）：spear2_front/side/back/closeup.png；10 零件全在、握點離手 0.05、電弧火花各 5 組、無錯誤。槍朝前平舉，獅臉（-Z）因此朝上偏右，待使用者看是否要轉。
## R3l-3 重做（12-02）：使用者嫌 v2 草率要重做；握姿改直立
- 決定：維持 Model 結構（程式不改）；每件照設計圖細節生成（槍頭含金叉、獅頭、紅纓、金箍、槍桿、三叉槍鐏），worker 自己截圖檢查品質；握姿用 HoldRot/HoldOffset 屬性調到槍近直立、獅臉朝前（Play 量測數值，不靠猜）。v2 備份 WeaponWork.lightning_weapon_v2。
- [x] 7. Studio worker：重做槍＋調直立握姿＋截圖給使用者
- v3（12-02）：五件 MeshPart（Spike/Shaft/Collar/LionHead/Blade），全長 9.1；Shaft 屬性 GripOffset (0,-0.0652,0)、BladeStart (0,0.891,0)、BladeEnd (0,1.196,0)。HoldRot (2,52.6,-34.3)、HoldOffset (0,-0.05,0) 設在 Model 上（程式從 template 讀；Model 模板時要放 Model，不是 Shaft）。Play：槍尖前傾 14.6°、獅臉朝前、握點離手 0.05。生成件在 WeaponWork.spear_v3_generated_pieces。外觀未驗證（worker 截圖被 hook 擋、checker 截圖逾時）；spear3_*.png 槍被特效遮住。待使用者在 Studio 看。
## R3l-4 使用者回饋（12-02）：手掌太大、沒有握槍待機姿勢、找 Roblox 官方長槍普攻動畫、槍頭要精緻
- [x] 8. Studio worker A（只在 Edit）：查手掌過大原因並修；搜長槍攻擊／握槍待機動畫候選給使用者
- [x] 9. Studio worker B（只在 Edit）：槍頭重做精緻版（只換 Blade）
- [x] 10. 依 8 的結果做握槍待機（me 決定做法 → implementer）
- 12-02：手大＝claw_right/left（0.90×1.30×0.756→0.80×1.10×0.68，OrigSize 備份）。動畫無官方，改 generate_animation：待機 125213674970323（循環）、突刺 140376871715548（1 秒，AdjustSpeed 1.3）；接在 lightningPreviewFx（animIds.ts LIGHTNING_ANIMS，試衣間普攻鍵 attack()）。槍頭 v4 Mesh 72910577173967/Tex 115153225628269，0.354×2.4×0.16，BladeStart (0,0.9565,0)、BladeEnd (0,1.413,0)；v3 在 WeaponWork.blade_v3。
- [x] 11. 截圖給使用者
- spear4_*.png（12-02）：待機槍尖 (0.36,0.93,-0.05) 近直立、握點 0.05；獅臉朝角色右側（要繞槍軸轉約 -90°）；突刺中段槍尖朝上偏後，不是水平前刺（AI 動畫手腕角度不合）。無錯誤。
## R3l-5 使用者回饋（12-02）：待機要雙手握槍桿、槍頭朝前；突刺 OK；爪甲再縮一半；獅頭兩面都要有臉
- [x] 12. Studio worker：爪甲 ×0.5、獅頭背面複製一張臉、生成雙手握槍待機動畫
- [ ] 13. me：animIds 換待機 id
- [ ] 14. Studio worker：Play 量右手→左手方向，算 HoldRot 讓槍桿穿過雙手、槍頭朝前；截圖
- 12-02：爪甲 0.40×0.55×0.34；LionHeadBack 已加（LionHead 移 -Z 0.28，OrigCFrame 備份）。雙手待機 AI 動畫 120077074082249 不合格（兩手左右分開），重試 2 次生成失敗 → 不用。
- 決定：改用 IKControl 程式擺雙手握槍（待機時右手 Transform IK 讓槍水平朝前，左手 Position IK 握槍桿前段；普攻／跑步時關掉），步驟 13/14 改為：
- [ ] 13'. implementer：待機雙手 IK — verify: npm run build
- 13' 實測（12-02）：IK 有生效，但可見手 OutfitHandRight 焊在前臂、離 RightHand 1.5，槍跟可見手走 → 槍朝右側 87°；左手離槍桿遠。
- 修法（me）：待機時槍不靠手決定方向，每幀把焊接 C0 設成讓槍＝G（root 基準朝前）；IK 端點改成前臂上的 Attachment（位置＝可見手），兩手都 Position IK 拉到槍桿上的兩個握點；普攻時恢復原 C0。
- 13' 第二次實測（12-02）失敗：槍角度在 0～43° 間晃（每幀用上一幀手的 CFrame 算 C0，追不上動畫）；握點在胸口；左手離槍桿遠、右手離 1.16。IK 兩次都沒把可見手帶到槍上。
## Lessons learned
- AI 生成動畫無法做出雙手前後握槍；生成工具最短 1 秒、常失敗。
- 閃電 OutfitBody 手臂由 AnimationConstraint 驅動、可見手 OutfitHand* 焊在前臂，IKControl 拉 RightHand 帶不動可見手；用手的 CFrame 反推槍 C0 會因幀序抖動。
- 下一步候選：A 待機時槍改焊 UpperTorso（穩定朝前）＋自寫兩節臂解算、在動畫後寫關節 Transform；B 退回單手直立握槍。待使用者選。
- 決定（12-02，使用者同意）：只改閃電——可見手改焊在隱藏的 rig 手（RightHand/LeftHand）上，不焊前臂；IK 回到端點＝rig 手，槍焊接不再每幀改 C0。烈火不動。
- 第三次實測（12-02）：可見手已跟 rig 手、右手貼握點（0.03）、抖動降到 ±6°；但槍仍朝側面約 80°（Transform IK 轉不動手腕到要的朝向），左手離槍桿 0.93。下一步：待機時槍改焊 OutfitBody root（固定 C0＝G，不抖），兩手都 Position IK 到槍桿兩點；普攻時換回手握。
- 第四次實測（12-02）：槍朝前 0°、不抖、左手貼槍桿；右手離 1.79。使用者：握點往右前移；手腕／手套仍太大未處理；槍整體 ×1.3（長、粗）。握點改模板屬性 IdleGripOffset/IdleLeftGrip 可調。

# Goal R3l-6 閃電將軍雙手持槍待機
## Goal
試衣間站立時雙手握同一根槍桿，左手在前、右手在後，槍尖朝角色前方。
## Constraints
沿用現有閃電外裝與暴雷長槍，保留跑步、突刺的原本持槍流程。
## Steps
- [x] 規劃者用 Studio Client 量測兩手、關節與握點，確認現行 IK 左右各有約 0.93、1.25 studs 落差。
- [x] 實作者在閃電試衣間用同一槍桿座標解雙臂和手腕，執行 `cd roblox; npm.cmd run build`。
- [x] 規劃者與視覺驗收代理於 Studio Play 驗證待機、跑步、突刺與返回待機，規劃者執行 `npx.cmd vitest run`。
- 已寫入本機 `roblox/sanguo.rbxl`。預設槍尖朝左前約 34°、微抬 5°。45 幀內雙手離槍桿各小於 0.005 studs、前後相距約 1.68 studs。重套、跑步、突刺與回到待機皆通過，839 個測試通過。
## Lessons learned
- 用可見手和實際槍桿握點做驗收，手臂動畫約束與手掌中心都不能代替實際接觸位置。
- 在動畫更新後同時解肩、肘、腕。先固定槍桿，再用肘的方向回算手掌角度，避免只對準位置卻把手腕反折。
- 決定（12-02，使用者）：雙手握槍先放棄，改回單手直立握槍（雙手 IK 程式留著、用開關關掉）。手已改焊 rig 手，HoldRot 要重算。
- 單手直立（12-02）：SPEAR_TWO_HAND=false；Model HoldRot (-178,-52.6,34.3)（OrigHoldRot 備份），待機槍尖前傾 14.5°、獅臉朝前，已存檔。突刺中段槍尖朝右上 40°，像橫掃不像刺。spear10_*.png。
## R3l-6（12-02）使用者：待機再斜一點；普攻時槍沒在手上、刺不出來 → 換普攻做法
- 決定：普攻改用遊戲現成主公長槍攻擊 CHAR_ANIMS.zhaoyun.attack（100367276490268，LORD 'spear' 備援也用它）；出招時槍焊接 C0 換成「順前臂」握法（槍軸＝手的 -Y），手臂往前伸槍就往前刺；收招換回待機握法。待機前傾改 30°。
- [x] 15. implementer：attack() 換動畫＋順前臂握法 — verify: npm run build
- [x] 16. Studio worker：待機 30°、量出招中槍尖方向與槍離手距離、截圖
- 12-02：HoldRot (172.74,-42.15,27.41)（HoldRotPrev 備份）待機前傾 30.5°；ThrustHoldRot (31.65,61.88,-50.61)，最伸出時槍與前臂差 0.7°、與正前方差 7.5°。spear11_*.png。疑似攻擊動畫取樣時重播（約 0.3 秒一輪），待確認。

# Goal R3l-7 閃電雙手待機＋程式雙手突刺（12-03，用 anim-check 流程）
- 待機：SPEAR_TWO_HAND=true、槍頭朝正前（yaw 0）。普攻：lightningSpearPose 程式突刺（後拉→刺出→收回 0.5 秒，命中 F7/15），兩手 IK 貼槍桿；取代趙雲動畫。
- 探針：gear 屬性 SpearThrustProbe（0~1）固定姿勢；Probe* Attachment 量手與握點距離。
- [ ] 1. implementer：程式突刺＋探針 — verify: npm run build
- [ ] 2. 第 1 層數據：Play 逐格量握點誤差 <0.05、握點軌跡直線
- [ ] 3. 第 2 層畫面：studio-checker 截關鍵格→animation-reviewer
- [x] 1～3 完成（12-03）：第 1 層全 0.000、腳 0.014、F7 命中；reviewer 第 4 輪 PASS。報告 anim-check-out/LightningSpear/report.md。
- Lessons：Attachment.WorldCFrame 慢一個物理步（含上一幀的腰彎），同幀改 Transform 後要從 HRP 一節節 FK 算；閃電 OutfitBody 的鎖骨是 Bone（父為 Chest），FK 要乘 Bone.Transform。腰部平移 Root 會帶腳滑，改用前傾。
- 12-03 重做（使用者指出右手怪）：右腕原本轉 144～170°。根因與修正：①手肘當鉸鏈，轉軸用骨架 rest 上臂×前臂（此 rig 手臂 rest 為張開 50°、前臂已彎 24°，不是 attachment X）②手的扭轉交給前臂 ③拳頭方向用 rest 前臂軸 ④槍桿斜穿掌心 tilt R40/L30 ⑤上身側轉 -45°、兩手距 1.5×縮放、最小手距 0.65×縮放 ⑥手套 OutfitHand* 縮 0.6（原本黑色大塊）。reviewer 第 9 輪 PASS（手肘被肩甲擋住，依數值：純鉸鏈）。
- Lessons：probe 要量關節角（腕彎、前臂扭、肘扭）不只量握點；snap-studio.ps1 要加 -Front；用模型實體中心驗收不要只用 attachment；搜尋要抽全部 16 格。

## R3l-7b 閃電將軍長槍：弓步刺擊（2026-12-03 下午）
- 握拳改深鋼紫（原本近黑、看不見），後手移到右髖外側握槍桿（原本握在槍尾尖刺、槍插進身體）。
- 前手沿槍桿滑到構得到的位置；刺出時槍斜角 30°→20°。
- 弓步：骨盆前 1.6、降 0.2，左腳踏 2.1，後腳釘住（腿 IK，膝蓋純鉸鏈），上身前傾 18°。槍尖前推約 4.7。
- 披風掛在隱藏的原身體上：用 CapeShift（背部上緣位移）＋ CapeLift（往後掀，至少補回下沉量）讓它跟著弓步。
- 截圖：snap-studio 在 Studio 不在前景時改用 PrintWindow（不搶焦點）；鏡頭用 WorldToViewportPoint 自動框（3D 視窗只有 935×484）。
### Lessons
- 量「接觸點在槍上」不等於「看得到手」：要加可見度（射線）與顏色對比檢查。
- 比較待機與出招必須用同一個鏡頭，否則位移會被鏡頭移動抵消。
- 盔甲外掛件（披風）可能焊在隱藏的原身體上，身體位移時要一起帶。
- 胸甲的碰撞外形不完整，射線內外判定不可靠，穿模深度只能看畫面。

---
# Goal 2026-12-03：烈火將軍揮刀重新設計（程序式 IK，照 anim-check 新流程）
一手龍炎寶刀「正手橫斬」：刀舉在右肩後蓄力 → 左腳踏步、髖→胸→肩→手→刀依序發力 → 刀正對前方命中（停頓）→ 收到左側 → 回待機。
最高品質；主 agent 不看圖，數據給 studio-checker 量、圖給 animation-reviewer／使用者看。

# Constraints / decisions
- 新模組 roblox/src/client/infernoSlashPose.ts，實作 bladeAttack.ts 的 BladeAttack 介面；createBladeAttack 預設改走它，舊動畫版／舊程序版保留（模板屬性 SlashMode="anim"|"proc1" 切回）。
- IK 手臂＋腿 IK 弓步（參考 lightningSpearPose.ts 的 solveArm/solveLeg），所有調整值是 inferno_weapon 模板屬性（Slash*）。
- 時間點與 onSlash/onImpact/onBurst/setFreeze/impactAge 語意不變，特效與命中判定不用改。
- 頭看刀方向（上限）、披風／肩甲跟身體走。

# Steps
- [x] 1. 量測：臂長、肩→握點、刀長、哪些配件焊在隱藏身體、目前 slash_B 的時間 — studio-checker
- [x] 2. 寫 infernoSlashPose.ts＋接線＋build — implementer
- [ ] 3. 第 1 層 probe（逐格：握點、手腕 swing/扭轉、肘膝鉸鏈、支撐腳漂移、披風離地、穿模、頭朝向、刀尖最快格＝命中格） — studio-checker
- [ ] 4. 第 2 層拍照（AnimShot，成對相機、4 角度）— studio-checker；審查 — animation-reviewer
- [ ] 5. 品味項給使用者看圖、調屬性；commit（使用者要求時）
# Lessons learned
- (12-03 烈火橫斬) 刀穿身修 2 輪沒好 → 診斷出兩個根因：(1) 手腕 twist 被 ±60° clamp 靜默吃掉，實際刀方向跟目標差 40°+（命中時刀朝上 46°）；搜尋要用與實際套用同一套 solve 評估。(2) InfernoBody.UpperTorso.Size=(9.62,5.15,3.01) 是 mesh 外框，不能拿來當軀幹體積；改用 rig attachment 推軀幹 OBB。
