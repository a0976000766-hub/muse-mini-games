// BackendGateway：未來後端接口預留（會員認證/付款通知/交易紀錄/會員到期/
// 雲端存檔/權益驗證）。目前無後端，全部 stub 明確回報未啟用，不假裝成功。
// 安全原則：付款資訊與秘密金鑰永遠不放前端/Repo；正式會員權益必須由
// 可信任後端驗證，前端 LocalStorage 旗標不得作為付款證明。
export class BackendGateway {
  constructor({ baseUrl = null } = {}) {
    this.baseUrl = baseUrl; // 未設定 = 後端未啟用
  }
  get enabled() { return !!this.baseUrl; }
  _notAvailable() { return { ok: false, enabled: false, reason: 'backend-not-available' }; }
  async authenticate() { return this._notAvailable(); }        // 會員認證
  async paymentNotification() { return this._notAvailable(); } // 付款通知（webhook 由後端接收）
  async transactions() { return this._notAvailable(); }        // 交易紀錄
  async membershipExpiry() { return this._notAvailable(); }    // 會員到期時間
  async cloudSave() { return this._notAvailable(); }           // 雲端存檔
  async verifyEntitlement() { return this._notAvailable(); }   // 權益驗證（正式 Premium 唯一依據）
}
