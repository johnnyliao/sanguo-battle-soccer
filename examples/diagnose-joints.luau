-- 診斷：列出角色身上所有關節、Weld，以及被 Anchor 的零件
-- Play 模式下，在 Command Bar（切到 Server）執行
local char = game.Players:GetPlayers()[1].Character
for _, d in ipairs(char:GetDescendants()) do
	if d:IsA("JointInstance") or d:IsA("WeldConstraint") then
		print(d.ClassName, d.Name, "|", d.Part0 and d.Part0:GetFullName(), "->", d.Part1 and d.Part1:GetFullName(), "| parent:", d.Parent.Name)
	end
	if d:IsA("BasePart") and d.Anchored then
		warn("Anchored:", d:GetFullName())
	end
end
for _, d in ipairs(char:GetDescendants()) do
	if d:IsA("IKControl") then
		print("IKControl", d.Name, d.ChainRoot and d.ChainRoot.Name, "->", d.EndEffector and d.EndEffector.Name, "target:", d.Target and d.Target:GetFullName(), "enabled:", d.Enabled)
	end
end
