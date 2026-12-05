// 組隊服務的啟動點：只在大廳功能開啟時啟動（大廳 place 或 Studio local 模式）。
import { isLobbyEnabled } from "shared/placeRole";
import { initPartyService } from "./partyService";

if (isLobbyEnabled()) {
	initPartyService();
}
