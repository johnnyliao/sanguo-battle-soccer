-- 雙手長槍架構範例：槍用 Motor6D 接在 UpperTorso，雙手用 IKControl 抓槍。
-- ServerScriptService.SpearSetup (Script)
--
-- 槍的模型（ServerStorage.Spear）需求：
--   * 所有 Part 都 Weld 到 Handle；Anchored=false、CanCollide=false、Massless=true
--   * Handle 底下有三個 Attachment：
--       GripR = 後手握點（靠近槍尾）
--       GripL = 前手握點（往槍頭方向，大約一個肩寬）
--       Tip   = 槍尖
--   * 不要用 Tool（Tool 會自動產生 RightGrip Weld，跟 Motor6D 打架）
--
-- 重要：
--   * Animation Editor 裡用的 rig，槍的接法和名字必須跟這裡一模一樣
--     （Part0 = UpperTorso、Part1 名稱 = Handle），不然槍的 keyframe 會失效
--   * 手掌方向不對 → 調 GripR / GripL 的 Orientation，不要去調手臂
--   * 手肘方向怪 → 給 IKControl 加 Pole

local ServerStorage = game:GetService("ServerStorage")
local Players = game:GetService("Players")

local SPEAR_C0 = CFrame.new(0.3, -0.6, -0.8) -- 待機時槍相對於 UpperTorso 的位置，需微調

local function handIK(char: Model, hum: Humanoid, name: string, upperArm: string, hand: string, gripAtt: string, target: Attachment)
	local ik = Instance.new("IKControl")
	ik.Name = name
	ik.Type = Enum.IKControlType.Transform -- 位置 + 方向都對齊，手掌才會握對
	ik.ChainRoot = char:WaitForChild(upperArm)
	ik.EndEffector = char:WaitForChild(hand):WaitForChild(gripAtt)
	ik.Target = target
	ik.Parent = hum
	return ik
end

local function setupSpear(char: Model)
	local torso = char:WaitForChild("UpperTorso") :: BasePart
	local hum = char:WaitForChild("Humanoid") :: Humanoid

	local spear = ServerStorage:WaitForChild("Spear"):Clone()
	local handle = spear:WaitForChild("Handle") :: BasePart
	spear.Parent = char

	local joint = Instance.new("Motor6D")
	joint.Name = "SpearJoint"
	joint.Part0 = torso
	joint.Part1 = handle
	joint.C0 = SPEAR_C0
	joint.Parent = torso

	handIK(char, hum, "RightHandIK", "RightUpperArm", "RightHand", "RightGripAttachment", handle:WaitForChild("GripR"))
	handIK(char, hum, "LeftHandIK", "LeftUpperArm", "LeftHand", "LeftGripAttachment", handle:WaitForChild("GripL"))
end

Players.PlayerAdded:Connect(function(plr)
	plr.CharacterAdded:Connect(setupSpear)
end)
