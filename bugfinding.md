# Bug Findings & Code Review (`beikao`)

> Rà soát ngày: 2026-12-20  
> Stack: TypeScript · Cloudflare Workers / Durable Objects / D1 (SQLite) · React 18 / Zustand / Three.js (`@react-three/fiber`)

---

## [BLOCKER]

### Backend (Cloudflare Worker / Durable Object / Authority)

- [x] **1. Rời phòng giữa `DEALING` làm reset sạch số dư D1 của người rời về `0`**
  - **Files:** `src/features/room/authority.ts:275-293`, `cloudflare/src/stats.ts:19-23`, `cloudflare/src/roomDO.ts:187-194`
  - **Chi tiết:** `leave(playerId)` xóa `playerId` khỏi `this.state.players` *trước* khi gọi `this.settleRound()`. Khi settle xong, `settleRound()` không tìm thấy player để cộng/trừ `balance`, và `roundResults()` (`stats.ts:21-22`) lookup `byId.get(id)` ra `undefined` → ghi `balance: 0` đè vào bảng `profiles` trên D1.
  - **Hướng sửa:** Giữ player trong `state.players` cho tới khi `settleRound()` + `recordRoundResult()` hoàn tất (hoặc lưu post-settle balance vào `RoundResult`), sau đó mới rút khỏi `state.players` và `commit()`.
  ```ts
  // authority.ts — settle trước rồi mới lọc khỏi players:
  if (this.state.status === 'DEALING' && this.state.round?.flipped?.[playerId]) {
    this.revealPlayerCards(playerId);
    if (this.allFlipped()) {
      this.settleRound();
    }
  }
  this.state.players = this.state.players.filter((q) => q.id !== playerId);
  this.commit();
  ```

- [x] **2. Bão ghi D1 + broadcast Lobby trên mọi mutation (kể cả `CHAT`, `FLIP_CARD`, `PLACE_BET`)**
  - **File:** `cloudflare/src/roomDO.ts:266-283`
  - **Chi tiết:** `afterMutation()` luôn chạy `upsertDirectory(this.env.DB, ...)` và `this.notifyLobby()` sau mỗi intention. Mỗi tin nhắn chat hoặc mỗi lá bài được lật đều ghi D1 và đẩy `CHANGED` tới toàn bộ client ở HomePage khiến tất cả đồng loạt gọi `GET /api/rooms`.
  - **Hướng sửa:** Cache digest các trường của directory (`roomName`, `mode`, `status`, `connectedCount`, `maxPlayers`, `isPublic`), chỉ `upsertDirectory` + `notifyLobby()` khi digest thay đổi.
  ```ts
  private lastDirKey = '';

  private async syncDirectory(st: RoomState): Promise<void> {
    const connected = st.players.filter((p) => p.connected).length;
    const key = `${this.roomName}|${st.config.mode}|${st.status}|${connected}|${st.config.maxPlayers}|${this.isPublic}`;
    if (key === this.lastDirKey) return;
    this.lastDirKey = key;
    await upsertDirectory(this.env.DB, {
      code: this.code ?? '', name: this.roomName, mode: st.config.mode,
      status: st.status, playerCount: connected, maxPlayers: st.config.maxPlayers,
      isPublic: this.isPublic, createdAt: this.createdAt,
    });
    this.notifyLobby();
  }
  ```

- [x] **3. `enqueue()` nuốt sạch exception; lỗi D1 làm lệch state memory vs. storage**
  - **File:** `cloudflare/src/roomDO.ts:402-405`
  - **Chi tiết:** `.catch(() => undefined)` triệt tiêu mọi lỗi trong `runIntent`, `alarm`, `recordRoundResult`, `persist`. Nếu D1 fail sau khi `this.auth.submit()` đã mutate in-memory, `afterMutation()` không chạy → DO storage không lưu, alarm không được đặt, lỗi hoàn toàn vô hình.
  - **Hướng sửa:** Log rõ lỗi trong `enqueue()` và tách `persist()` + `scheduleAlarm()` chạy độc lập để lỗi D1 (`upsertDirectory` / `recordRoundResult`) không chặn lưu DO storage.
  ```ts
  private enqueue(fn: () => Promise<void>): Promise<void> {
    this.tail = this.tail.then(fn).catch((err) => {
      console.error('[RoomDO] queued op failed', { code: this.code, err });
    });
    return this.tail;
  }
  ```

- [x] **4. Fire-and-forget `fetch` tới `LobbyDO` không dùng `ctx.waitUntil` và không bắt rejection**
  - **File:** `cloudflare/src/roomDO.ts:343-350`
  - **Chi tiết:** `try/catch` đồng bộ không bắt được promise rejection từ `fetch()`, và trong Cloudflare Workers/DO promise không gắn `waitUntil` có thể bị hủy sớm hoặc gây unhandled rejection.
  - **Hướng sửa:**
  ```ts
  private notifyLobby(): void {
    const id = this.env.LOBBY.idFromName('global');
    this.ctx.waitUntil(
      this.env.LOBBY.get(id)
        .fetch('https://lobby/notify', { method: 'POST' })
        .catch((err) => console.warn('[RoomDO] notifyLobby failed', err)),
    );
  }
  ```

- [x] **5. Fallback HMAC secret hardcoded công khai trên production**
  - **File:** `cloudflare/src/auth.ts:90-92`
  - **Chi tiết:** Nếu thiếu secret `AUTH_SIGNING_KEY` khi deploy, mọi token được ký bằng `'dev-insecure-signing-key'` có sẵn trong git → bất kỳ ai cũng giả mạo được `uid` của người chơi khác để chiếm ghế hoặc cộng chip.
  - **Hướng sửa:** Throw error nếu thiếu `AUTH_SIGNING_KEY`; dùng `.dev.vars` (gitignored) cho local dev.
  ```ts
  export function signingKey(key: string | undefined): string {
    if (!key) throw new Error('AUTH_SIGNING_KEY is required');
    return key;
  }
  ```

---

### Client Transport & Store

- [x] **6. Rò rỉ timer & `drainPending()` cắt nhầm request mới trong `CloudflareSession`**
  - **File:** `src/app/session/cloudflareSession.ts:73-80, 188-190`
  - **Chi tiết:**
    - Mỗi lần `send()` tạo một `setTimeout(() => this.drainPending(), 12000)` không lưu handle và không clear khi đã nhận `STATE` → 12s sau timer cũ nổ sẽ drain nhầm `pendingSends` của một lệnh *mới* đang bay.
    - Timer reconnect ở dòng 188 cũng không được clear trong `leave()`.
  - **Hướng sửa:** Gắn timer riêng theo từng entry trong `pendingSends`, `clearTimeout` trong `drainPending()`, và lưu + clear `reconnectTimer` trong `leave()`.
  ```ts
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSends: Array<{ resolve: () => void; timer: ReturnType<typeof setTimeout> }> = [];

  send(intention: Intention): Promise<void> {
    if (this.disposed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const entry = {
        resolve,
        timer: setTimeout(() => {
          const i = this.pendingSends.indexOf(entry);
          if (i !== -1) this.pendingSends.splice(i, 1);
          resolve();
        }, SEND_RESOLVE_TIMEOUT_MS),
      };
      this.pendingSends.push(entry);
      this.sendFrame({ t: 'INTENT', intention });
    });
  }

  private drainPending(): void {
    const items = this.pendingSends;
    this.pendingSends = [];
    for (const { resolve, timer } of items) {
      clearTimeout(timer);
      resolve();
    }
  }
  ```

- [x] **7. Race condition khi `createRoom` / `joinRoom` / `leave` chồng lên nhau trong lúc `await ensureIdentity()`**
  - **File:** `src/app/store/store.ts:146-176`
  - **Chi tiết:** Nếu user bấm "Huỷ" (`leave()`) hoặc tạo/vào phòng khác trong khi `await ensureIdentity()` đang pending, lệnh cũ sau khi resolve vẫn khởi tạo `new CloudflareSession(...)` → sinh ra WebSocket mồ côi ghi đè state vào store.
  - **Hướng sửa:** Dùng `sessionSeq` tăng dần ở `createRoom`, `joinRoom`, `leave`; sau `await ensureIdentity()` kiểm tra `if (seq !== sessionSeq) return;`.

- [x] **8. Race condition trên `optimisticBet` và `pending.bet`**
  - **File:** `src/app/store/store.ts:214-225`
  - **Chi tiết:** Nếu user bấm `placeBet` / `clearBet` liên tiếp, response của request 1 về trước sẽ chạy `set({ optimisticBet: null })` và tắt `pending.bet = false` dù request 2 vẫn đang bay.
  - **Hướng sửa:** Gắn `betSeq` (hoặc reference counter cho `pending`) để chỉ clear `optimisticBet` khi response thuộc về lần gọi mới nhất.
  ```ts
  let betSeq = 0;
  placeBet: async (amount) => {
    const seq = ++betSeq;
    const round = get().room?.round?.roundNumber;
    if (round != null) set({ optimisticBet: { round, amount } });
    await command('bet', { type: 'PLACE_BET', amount });
    if (seq === betSeq) set({ optimisticBet: null });
  },
  ```

---

### 3D / WebGL Resource & Memory Leaks

- [x] **9. GPU memory leak: `THREE.MeshStandardMaterial` tạo trong `useMemo` không `.dispose()`**
  - **Files:** `src/components/table3d/Card3D.tsx:68-88`, `src/components/table3d/PlayerHand3D.tsx:214-237`, `src/components/table3d/DeckShoe3D.tsx:35-39`
  - **Chi tiết:** Mỗi ván mới `key={`${round.roundNumber}-...`}` remount toàn bộ lá bài 3D (hoặc khi `golden`/`dim`/`cardBack` đổi), tạo mới hàng chục `MeshStandardMaterial` nhưng không có `useEffect` cleanup gọi `.dispose()`.
  - **Hướng sửa:**
  ```tsx
  useEffect(() => {
    return () => {
      new Set(materials).forEach((m) => m.dispose());
    };
  }, [materials]);
  ```

- [x] **10. GPU memory leak: cloned `CanvasTexture` và `TubeGeometry` không `.dispose()` khi unmount**
  - **Files:** `src/components/table3d/textures.ts:352-424`, `src/components/table3d/CardTable3D.tsx:13-14`, `src/components/table3d/SalonRoom3D.tsx:18-45`
  - **Chi tiết:** `getGreekKeyRailTexture` và `getMahoganyWoodTexture` gọi `.clone()` mỗi lần gọi nhưng `CardTable3D` và `SalonRoom3D` không dispose khi unmount (toggle 3D↔2D hoặc rời phòng). `SalonRoom3D` cũng tạo 7 `new THREE.TubeGeometry(...)` không dispose.
  - **Hướng sửa:** Cache texture theo key `${repeatX}x${repeatY}` trong `textures.ts` (hoặc dispose khi unmount), và gọi `ropeSegments.segs.forEach((g) => g.dispose())` trong cleanup `useEffect` của `SalonRoom3D`.

- [x] **11. Leak `window` pointer listeners nếu `InteractiveHandCard3D` unmount giữa lúc đang kéo bài**
  - **File:** `src/components/table3d/PlayerHand3D.tsx:252-294`
  - **Chi tiết:** `handlePointerDown` đăng ký `pointermove`/`pointerup`/`pointercancel` lên `window`. Nếu ván timeout sang `REVEAL` hoặc user tắt 3D khi đang giữ chuột kéo bài, component unmount mà không gỡ listener.
  - **Hướng sửa:** Lưu hàm cleanup vào `cleanupDragRef`, gọi trong `useEffect(() => () => cleanupDragRef.current?.(), [])` và reset `null` khi `finish()`.

---

### React / Frontend

- [x] **12. Rò rỉ mảng `timersRef` và race khi mở/đóng drawer trong `useChatPopups`**
  - **File:** `src/components/useChatPopups.ts:31-54`
  - **Chi tiết:** `timersRef.current.push(setTimeout(...))` không bao giờ xóa timer đã chạy xong (tích lũy vô hạn suốt phiên), và khi `open === true` không hủy các timer cũ.
  - **Hướng sửa:** Đổi sang `Set<ReturnType<typeof setTimeout>>`, tự `.delete(id)` khi timer fire, và clear toàn bộ `Set` khi `open === true` hoặc unmount.

- [x] **13. Double-submit `/api/wallet/topup`, stale closure `wallet`, và `setTimeout` không cleanup**
  - **File:** `src/components/WalletPanel.tsx:42-66`
  - **Chi tiết:**
    - Nút `＋ Nạp chip` không disable khi request đang bay → click liên tiếp bắn nhiều `POST /api/wallet/topup`.
    - `credited` dùng `setWallet({ ...wallet, ... })` (stale closure) thay vì functional updater `setWallet((prev) => ...)`.
    - `setTimeout(() => setFlash(null), ...)` không clear khi unmount hoặc khi flash mới ghi đè.
  - **Hướng sửa:** Thêm `topupBusy`, chuyển sang functional updater cho `setWallet`, và lưu + clear `flashTimer` bằng `useRef`.

---

## [NITPICK]

- [x] **Draw calls thừa trong 3D:** `src/components/table3d/PlaqueStack3D.tsx:53-82` render tối đa `3 × 10 × 2 = 60` `<mesh>` riêng lẻ với `<boxGeometry>` / `<meshStandardMaterial>` inline cho mỗi stack; bàn 8–16 người tạo hàng trăm draw calls. Nên share geometry/material ở module scope hoặc dùng `InstancedMesh`.
- [x] **Dead code & comment lỗi thời sau migration Supabase → Cloudflare:** `src/features/room/authority.ts:340-351` vẫn còn `reconcilePresence()` không dùng ở runtime; nhiều comment trong `authority.ts`, `messages.ts`, `RoomPage.tsx`, `WalletPanel.tsx` vẫn mô tả kiến trúc cũ ("Phase 3", "Supabase Realtime", "Edge Function", "pg_cron").
- [x] **Timer không cleanup ở `copyLink`:** `src/components/GameTable.tsx:110-114` dùng `setTimeout(() => setCopied(false), ...)` không lưu ref / không clear khi unmount hoặc click liên tiếp.
- [x] **Await tuần tự trong vòng lặp IndexedDB:** `src/features/history/db.ts:50-59` `await tx.store.put(rec)` từng phần tử; nên dùng `await Promise.all([...rounds.map((r) => tx.store.put(...)), tx.done])`.
- [x] **Gửi trùng frame `STATE` khi tạo phòng:** `cloudflare/src/roomDO.ts:151-159` — `createRoom()` gọi `this.auth.setBalance()` đã broadcast `STATE`, ngay sau đó `onHello()` dòng 159 gửi thêm 1 frame `STATE` nữa cho chính host.
- [ ] **File quá dài / khó bảo trì:** `src/components/GameTable.tsx` (766 dòng) và `src/features/room/authority.ts` (828 dòng); `GameTable` cũng lặp lại nhiều lần lọc `room.players` trên mỗi render. *(Đã gom các filter `room.players` lặp lại trong `GameTable.tsx`; chưa tách file để tránh refactor rủi ro.)*
