# Backlog Triển Khai Nâng Cấp Beikao (`backlog_enhan.md`)

> **Nguồn thiết kế:** [enhan_plan.md](./enhan_plan.md)  
> **Đối tượng thực thi:** Gemini Helium (thực hiện tuần tự từng task, mỗi task tương ứng 1 PR/commit gọn và tự kiểm chứng xanh toàn bộ pipeline).  
> **Trạng thái kiểm duyệt kiến trúc:** Đã rà soát toàn bộ codebase (`src/`, `cloudflare/`) và bổ sung đầy đủ ràng buộc kỹ thuật (D1, Durable Object single-alarm, WebGL memory disposal, provably-fair, tránh đè balance / loop reconnect).

---

## 0. Quy Tắc Bắt Buộc Trước Khi Code (Đọc Trước Mọi Task)

### 0.1. Bất biến kiến trúc (KHÔNG ĐƯỢC PHÁ VỠ)
1. **Tiền là số nguyên (integer chips):** Không dùng số thực; mọi phép nhân thưởng dùng `Math.floor(...)`. Hiển thị tiền bằng `formatChips()` (`src/utils/money.ts`).
2. **RNG an toàn mật mã:** Luôn dùng `crypto.getRandomValues` / `randomSeed()` (`src/utils/crypto.ts`). **Cấm dùng `Math.random()`** trong mọi logic gameplay/bot/modifier.
3. **Bất biến Cái/Authority:** `src/features/cao/` và logic chia/chấm bài trong `src/features/room/authority.ts` **không bao giờ** rẽ nhánh ưu ái theo `isHost` / `isCai`.
4. **Bảo mật lá bài ẩn:** Không bao giờ đưa lá chưa lật của người khác vào `RoomState` broadcast trước `REVEAL`. `round.myCards` chỉ gắn cục bộ qua `GameAuthority.getStateFor(playerId)`.
5. **Tập trung timing animation:** Mọi hằng số thời gian animation/UX đặt trong `src/config/animation.ts` (`ANIM`), không rải magic number vào component/CSS.
6. **Typography tiếng Việt:** Mọi chữ tiếng Việt dùng font **Be Vietnam Pro**; **Playfair Display** chỉ dùng cho chữ Latin `"BEIKAO"`.
7. **Kỷ luật WebGL / Three.js:**
   - Mọi `BufferGeometry`, `Material`, `CanvasTexture` tạo động trong `useMemo` **bắt buộc** có `useEffect` cleanup gọi `.dispose()`.
   - Với mesh lặp lại nhiều (ghế 16 người, plaque, khán giả), dùng singleton geometry/material ở module scope kèm `dispose={null}`.
   - Mọi tính toán vật lý/spring trong `useFrame((_, delta) => ...)` **bắt buộc** clamp `const dt = Math.min(delta, 0.05)` để không văng NaN khi chuyển tab.
8. **Giữ file gọn:** `GameTable.tsx` (~757 dòng) và `authority.ts` (~837 dòng) đã dài. Ưu tiên tạo hook/component/helper mới đúng tên đã chỉ định trong từng task thay vì nhồi thêm logic dài vào file cũ.
9. **Test gotcha (`crypto.subtle`):** Mọi file test gọi `beginRound()` hoặc `crypto.subtle` bắt buộc có dòng đầu `// @vitest-environment node`.
10. **Không rò rỉ dữ liệu nhạy cảm:** Mã PIN phòng (`pin`) chỉ lưu trong `Persisted` của `RoomDO`, **tuyệt đối không** đưa vào `RoomState`.

### 0.2. Quy trình thực thi chuẩn cho từng Task
1. Đọc kỹ task `T-XX`, chỉ sửa/tạo đúng các file trong phạm vi task (và file test liên quan).
2. Không làm trước tính năng của task sau.
3. Chạy đầy đủ bộ kiểm chứng trước khi đánh dấu hoàn thành:
   ```bash
   npm run typecheck
   npm run cf:typecheck
   npm run lint
   npm run test
   npm run build
   ```
   *(Với task có migration D1 như `T-19`, chạy thêm `npx wrangler d1 migrations apply beikao --local`.)*
4. Cập nhật `[ ]` → `[x]` tại bảng tiến độ và tiêu đề task tương ứng trong file này.

---

## 1. Bảng Tiến Độ Tổng Quan (20 Tasks · 4 Sprints)

| ID | Sprint | Ưu tiên | Tên Task | Phụ thuộc | Phạm vi | Trạng thái |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: |
| `T-01` | S1 | P0.1 | Spring physics helper + căn lại camera POV, nameplate & spread bài `Seat3D` + landing settle `Card3D` | — | 3D | [x] |
| `T-02` | S1 | P0.1 | Căn lại `PlayerHand3D` (lộ tay tuxedo) + elastic push-apart hover, 3D tilt, trọng lực nặn bài & cổ tay recoil | `T-01` | 3D | [x] |
| `T-03` | S1 | P0.1 | Tách sạch HUD khỏi tay bài 3D (`MyHandBar`, thu gọn `ReactionBar` thành popover `😊`, dời `SeatSwap`) | `T-01`, `T-02` | FE | [x] |
| `T-04` | S1 | P0.2 | Xây dựng bộ tổng hợp Web Audio `src/utils/sound.ts` (Foley đa lớp, Pitch-Escalation, BGM 1930s) & `prefs.ts` | — | FE / Audio | [x] |
| `T-05` | S1 | P0.2 | Hook `useGameAudio` đồng bộ toàn bàn + nút Mute HUD + slider `AppearancePanel` + duck BGM ở `WalletPanel` | `T-04` | FE / Audio | [x] |
| `T-06` | S2 | P1.0 | Mở rộng API D1 `fetchWallet` (thống kê), `listDirectory` (hiện phòng đang chơi), `presets.ts` & `store.createRoom` | — | BE / Shared | [x] |
| `T-07` | S2 | P1.0 | Tái thiết kế `HomePage` thành Main Menu điện ảnh (nền 3D lazy, modals Tạo sảnh/Luật/Hồ sơ/Vào mã, nâng cấp `RoomBrowser`) | `T-04`, `T-06` | FE / 3D | [x] |
| `T-08` | S2 | P1.1 | Nâng cấp tạo hình `Seat3D` (tuxedo bo tròn, phụ kiện 1930s, ngôn ngữ cơ thể, Dealer Button 3D) & `SalonRoom3D` (đèn, bụi vàng) | — | 3D | [x] |
| `T-09` | S2 | P1.1 | Dynamic Camera Director (góc nhìn theo pha, lia & spotlight người thắng, ưu tiên chuột phải, micro-shake) | `T-01`, `T-08` | 3D | [x] |
| `T-10` | S2 | P1.2 | Riffle-shuffle nhiều tầng & chia bài đúng hướng (`DeckShoe3D`) + trượt plaque (`PlaqueStack3D`) + gom bài (`SweepingCards3D`) | `T-01` | 3D | [x] |
| `T-11` | S2 | P1.2 | 3D Reveal Sheen + stagger `ResultOverlay` + Rolling Chip Counter (không hỏng `BalanceFlash`) + phím tắt + dọn dead code | `T-01`, `T-04`, `T-09`, `T-10` | FE / 3D | [x] |
| `T-12` | S3 | P2.1 | Engine/Protocol cho Bot AI (`isBot`, `ADD_BOT`/`REMOVE_BOT`, cấm đôn Bot làm Cái, lọc Bot khỏi D1 stats) | — | BE / Shared | [x] |
| `T-13` | S3 | P2.1 | `RoomDO` Bot Scheduler (multiplex DO alarm) + UI nút "Chơi ngay với Bot" (`HomePage`) & `＋/－ Bot` (`GameTable`) | `T-07`, `T-12` | Full-stack | [x] |
| `T-14` | S3 | P2.2 | Rebet / 2× (`BettingBar`), Tự động sẵn sàng, và Nạp chip trong phòng an toàn qua intention `SYNC_WALLET` | `T-05` | Full-stack | [x] |
| `T-15` | S3 | P2.2 | Preset luật nhanh (`SettingsModal`) & Chế độ phụ **Tiệc Thần Bài** (`partyMode`, server mask `BLIND_BETS`) | `T-06` | Full-stack | [x] |
| `T-16` | S3 | P2.2 | Tương tác **"Đập bàn!"** (`TABLE_SLAM`) & **Quick Callouts** bong bóng thoại trên `Seat3D`/`Seat` | `T-03`, `T-04`, `T-09` | Full-stack | [x] |
| `T-17` | S4 | P3.1 | WebSocket Heartbeat `PING`/`PONG` (fast-path ngoài `enqueue()`), tự reconnect sau 5s mất PONG & badge RTT trên HUD | — | Full-stack | [x] |
| `T-18` | S4 | P3.2 | Quyền Chủ phòng trong `LOBBY`: `KICK_PLAYER` (close code `4003` chống loop reconnect) & `TRANSFER_CAI` | `T-12` | Full-stack | [x] |
| `T-19` | S4 | P3.2 | Phòng khóa mã PIN 4 số (D1 migration `0002`, lưu private trong `RoomDO`, miễn PIN khi reload, form nhập PIN ở `RoomPage`) | `T-07`, `T-18` | Full-stack | [x] |
| `T-20` | S4 | P3.3 | Hoàn thiện bộ unit test hồi quy, checklist QA đa thiết bị & đồng bộ tài liệu `CLAUDE.md`, `TDD.md` | `T-01`..`T-19` | QA / Docs | [x] |

---

## SPRINT 1 — P0: Sửa Lỗi Khung Hình 3D/HUD & Xây Hệ Thống Âm Thanh

### [x] T-01 — Spring Physics Helper, Căn Lại Camera POV, Nameplate & Spread Bài `Seat3D`, Landing Settle `Card3D`
- **Sprint:** 1 · **Ưu tiên:** P0.1 · **Phụ thuộc:** Không · **Phạm vi:** 3D (`src/components/table3d/`)
- **Mục tiêu:** Tạo bộ giải spring vật lý nhẹ dùng chung (không thêm dependency), căn lại góc nhìn mặc định của `TableScene3D` để thấy trọn tay bài + mặt bàn + nameplate đối thủ đối diện + cửa sổ Art Deco, đồng thời tăng độ dễ đọc cho bài đối thủ và thêm nhịp đáp nảy cho `Card3D`.
- **Files cần tạo / sửa:**
  - **Tạo:** `src/components/table3d/spring.ts`
  - **Tạo:** `src/components/table3d/spring.test.ts`
  - **Sửa:** `src/components/table3d/TableScene3D.tsx`
  - **Sửa:** `src/components/table3d/Seat3D.tsx`
  - **Sửa:** `src/components/table3d/Card3D.tsx`
- **Chi tiết triển khai:**
  1. `src/components/table3d/spring.ts`:
     - Export `interface SpringState { value: number; velocity: number }`.
     - Export `stepSpring(state: SpringState, target: number, stiffness: number, damping: number, rawDelta: number): number`:
       - Clamp `const dt = Math.min(Math.max(rawDelta, 0), 0.05);`
       - Tính lực lò xo giảm chấn: `const accel = (target - state.value) * stiffness - state.velocity * damping;`
       - Cập nhật `state.velocity += accel * dt; state.value += state.velocity * dt;`
       - Nếu `Math.abs(target - state.value) < 1e-4 && Math.abs(state.velocity) < 1e-4`, snap về `target` và đặt `velocity = 0`.
       - Trả về `state.value`.
     - Viết unit test trong `spring.test.ts`: kiểm tra hội tụ về `target`, có overshoot khi `damping` nhỏ (underdamped), và an toàn không nổ khi truyền `rawDelta = 10` (mô phỏng chuyển tab).
  2. `src/components/table3d/TableScene3D.tsx`:
     - Cập nhật hằng số camera mặc định (đã kiểm chứng góc nhìn frustum):
       - `DEFAULT_CAM_POS = new THREE.Vector3(0, 1.82, 3.28)`
       - `DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0.34, -0.35)`
       - `Canvas camera.fov`: nâng từ `44` lên `46`.
       - Điều chỉnh `OrbitControls` `minDistance={2.35}`, `maxDistance={4.9}` tương ứng.
  3. `src/components/table3d/Seat3D.tsx`:
     - Hạ `<Html position={[0, 1.18, 0]} ...>` xuống `position={[0, 0.98, 0]}` (`distanceFactor={6.0}`) để nameplate đối thủ đối diện luôn nằm thoải mái dưới header HUD ở các tỉ lệ 16:9, 16:10, và 4:3.
     - Nới khoảng cách 3 lá bài đối thủ: đổi `const spread = (i - 1) * 0.25 * pose.scale;` thành `const spread = (i - 1) * 0.30 * pose.scale;`.
  4. `src/components/table3d/Card3D.tsx`:
     - Thêm nhịp đáp nảy (landing settle) nhẹ sau khi kết thúc pha lật (`flipElapsed >= ANIM.flipMs`, trong khoảng `180ms` tiếp theo): dùng damped sine `Math.exp(-s * 5.5) * Math.sin(s * Math.PI * 2.5) * 0.022` cho `y` và nhẹ `rotation.x` (`0.06`) để lá bài chạm mặt nỉ có trọng lượng thật rồi dừng phẳng.
- **Lưu ý kỹ thuật:** Không thay đổi `Card3D` props hay cơ chế `revealStartAt` đang hoạt động đúng. Giữ nguyên `dispose()` cho `materials`.
- **Tiêu chí hoàn thành:**
  - `spring.test.ts` pass 100%.
  - Ở góc camera mặc định 16:9 và 4:3, nhìn thấy đầy đủ nameplate + badge `"Đang lật X/3"` của đối thủ đối diện và vòm cửa sổ Art Deco phía sau.
  - 3 lá bài đối thủ tách thoáng, không đè che mất góc số.
- **Lệnh kiểm chứng:** `npx vitest run src/components/table3d/spring.test.ts && npm run typecheck && npm run lint && npm run build`

---

### [x] T-02 — Căn Lại `PlayerHand3D` (Lộ Trọn Tay Tuxedo) + Vật Lý Đàn Hồi Balatro & Trọng Lực Nặn Bài Card Shark
- **Sprint:** 1 · **Ưu tiên:** P0.1 · **Phụ thuộc:** `T-01` (`spring.ts`) · **Phạm vi:** 3D (`src/components/table3d/PlayerHand3D.tsx`)
- **Mục tiêu:** Đưa trọn 3 lá bài và cổ tay áo tuxedo trắng + khuy măng sét vàng vào khung hình foreground; thay `lerp` đều bằng spring có overshoot, hiệu ứng hover đẩy nhẹ 2 lá cạnh + nghiêng 3D bắt sáng, kéo lật có trọng lực kéo về mắt, và cổ tay giật nhẹ (recoil) khi đón bài / kéo bài.
- **Files cần sửa:**
  - `src/components/table3d/PlayerHand3D.tsx`
- **Chi tiết triển khai:**
  1. **Căn lại vị trí & tỉ lệ `PlayerHand3D`:**
     - Trong `useFrame` của `PlayerHand3D`:
       - `zDist`: `isPortrait ? -2.35 : isSquare ? -1.96 : -1.82`
       - `yOff`: `isPortrait ? -0.29 : isSquare ? -0.24 : -0.22`
       - `s` (scale): `isPortrait ? 0.58 : isSquare ? 0.62 : 0.64`
     - Tinh chỉnh group của `TuxedoHandMesh`: dời từ `position={[-0.44, -0.3, -0.02]}` lên `position={[-0.36, -0.22, -0.02]}` với `rotation={[0.10, 0.18, -0.26]}` sao cho toàn bộ bàn tay, cổ tay áo sơ mi trắng, khuy măng sét vàng, và một đoạn rõ tay áo vest trắng nằm trọn trong góc dưới trái/giữa màn hình (không bị cắt mất cổ tay).
  2. **Elastic Push-Apart & 3D Tilt (*Balatro*):**
     - Trong `PlayerHand3D`, dùng `hoveredIndexRef = useRef<number | null>(null)` (dùng ref, **không** dùng `useState` cho tọa độ chuột để tránh React re-render 60fps).
     - Truyền `hoveredIndexRef` vào mỗi `InteractiveHandCard3D`.
     - Trong `InteractiveHandCard3D`:
       - Lưu `pointerTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })` cập nhật trong `onPointerMove`: tính vị trí tương đối trên mặt bài từ `e.uv` (`(uv.x - 0.5) * 2`, `(uv.y - 0.5) * 2`), reset về `{ 0, 0 }` khi `onPointerOut`.
       - Dùng `stepSpring` (từ `spring.ts`, stiffness `~240`, damping `~18` → có overshoot nhẹ) cho:
         - `liftSpring`: target `0.14` khi drag, `0.095` khi hover, `0` khi nghỉ.
         - `pushXSpring`: nếu `hoveredIndexRef.current !== null && hoveredIndexRef.current !== index`, đẩy nhẹ `Math.sign(index - hoveredIndexRef.current) * 0.055`, ngược lại `0`.
         - `tiltXSpring`, `tiltYSpring`: khi hover (và chưa drag), nghiêng nhẹ `rotX = -ny * 0.14`, `rotY = nx * 0.18` để mặt bài bắt ánh đèn vàng.
  3. **Trọng lực nặn bài (*Card Shark*) & Flip Overshoot:**
     - Thay `progressRef` lerp bằng `flipSpring` (`stiffness = 220, damping = 18` khi snap; `stiffness = 380, damping = 28` khi đang scrub drag) để qua ngưỡng `0.32` lá bài bật "tách!" dứt khoát có độ nảy nhẹ cuối hành trình.
     - Trong khi đang kéo (`dragProgressRef.current !== null`): kéo nhẹ lá bài về phía mắt (`+0.09 * dragP` theo trục `Z`) và tăng viền sáng vàng (`materials.edge.emissiveIntensity`) tỉ lệ theo `0.35 + dragP * 0.65`.
  4. **Cổ tay recoil (`TuxedoHandMesh`):**
     - Nhận `handImpulseRef` (hoặc `mountedAt`, `dealDelays`, `activeDragRef`) để trong `useFrame` của `TuxedoHandMesh`:
       - Mỗi khi 1 lá bài kết thúc pha bay vào tay (`dealDelayMs + ANIM.dealFlightMs`), kích một nhịp giật cổ tay nhẹ (`recoilY = -0.025`, `recoilRotZ = 0.045`) rồi hồi bằng spring.
       - Khi user đang kéo lật bài, nghiêng nhẹ cổ tay (`rotation.z += dragP * 0.05`, `position.z += dragP * 0.03`).
  5. **Hook âm thanh chuẩn bị cho `T-05`:**
     - Thêm prop tùy chọn `onCardHover?: (index: number) => void` vào `PlayerHand3D` (gọi khi `onPointerOver` lá bài chưa lật).
- **Lưu ý kỹ thuật:** Giữ nguyên toàn bộ cơ chế `cleanupDragRef`, `onSetOrbitEnabled`, `materials.dispose()`, và `e.stopPropagation()` để kéo bài không bao giờ làm xoay OrbitControls.
- **Tiêu chí hoàn thành:**
  - Nhìn rõ trọn 3 lá bài + cổ tay áo tuxedo trắng + khuy măng sét vàng ở cả desktop 16:9, 4:3 và mobile dọc.
  - Rê chuột qua từng lá thấy lá nảy lên mượt, nghiêng theo chuột, và 2 lá bên cạnh hơi dạt ra.
  - Kéo lật bài có cảm giác kéo gần về mắt, viền vàng sáng dần, buông qua 32% bật nảy rõ ràng; cổ tay có nhịp recoil khi nhận bài.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-03 — Tách Triệt Để HUD Khỏi Vùng Tay Bài 3D (`GameTable`, `MyHandBar`, `Reactions`)
- **Sprint:** 1 · **Ưu tiên:** P0.1 · **Phụ thuộc:** `T-01`, `T-02` · **Phạm vi:** FE (`src/components/`)
- **Mục tiêu:** Loại bỏ hoàn toàn tình trạng thanh prompt lật bài, nút `👁 Chuyển sang xem`, và dải emoji `ReactionBar` đè lên 3 lá bài 3D ở giữa cạnh dưới.
- **Files cần sửa:**
  - `src/components/GameTable.tsx`
  - `src/components/table/MyHandBar.tsx`
  - `src/components/Reactions.tsx`
- **Chi tiết triển khai:**
  1. **Thu gọn `ReactionBar` thành nút trigger popover `😊` (`src/components/Reactions.tsx`):**
     - Thêm prop `compact?: boolean` cho `ReactionBar` (hoặc tạo `ReactionPopover` export cùng file):
       - Khi `compact` là `true`: hiển thị 1 nút `h-11 w-11` (`btn-ghost` / `btn-gold` khi mở) có icon `😊`, `title="Biểu cảm"`, `aria-expanded={open}`.
       - Click mở popover nhỏ nổi lên phía trên nút (absolute `bottom-full right-0 mb-2`), chứa lưới 4×2 các `REACTIONS`.
       - Tự đóng khi chọn emoji, click ra ngoài (`pointerdown` outside), hoặc nhấn `Escape`.
     - Trong `GameTable.tsx`: **xóa** khối `<div className="pointer-events-auto mb-14 tab:mb-0"><ReactionBar /></div>` ở giữa cạnh dưới; đặt `<ReactionBar compact />` ngay bên trái cụm nút góc dưới phải (`⚙`, `🕘`, `🎴`). Vùng giữa cạnh dưới lập tức hoàn toàn thông thoáng!
  2. **Tách vùng `MyHandBar` khi `use3d && (dealing || reveal)` (`GameTable.tsx` + `MyHandBar.tsx`):**
     - Trong `GameTable.tsx`, ngay dưới thanh sub-header (`FairnessBadge` + `↺ Góc nhìn` + `🎬 3D`), thêm vùng **Top-Center Status Dock** (`pointer-events-none z-10 mt-1.5 flex justify-center px-3`):
       - Khi `use3d && round && (dealing || reveal)`: render `<MyHandBar ... mode3d />` ở **dải trên này** thay vì ở bottom dock!
       - Trong `MyHandBar.tsx` khi `mode3d === true`:
         - Khi `dealing && !myAllFlipped`: thanh gọn 1 hàng (`TimerRing` + `Lật bài trên tay 3D (${flippedCount}/3)` + nút `Lật tất cả`).
         - Khi `dealing && myAllFlipped`: pill gọn hiển thị điểm của bạn (`handLabel`) + `Chờ người khác (${doneFlippers}/${dealParticipants.length})…`.
         - Khi `reveal && myAllFlipped`: pill gọn 1 dòng hiển thị điểm + thắng/thua + `±chip`.
       - Khi `use3d && reveal && isHost`: đặt `<RevealControls />` gọn ngay bên dưới top-center pill (hoặc cạnh phải) sao cho khi user đóng `ResultOverlay` để ngắm bài 3D, nút `Chơi tiếp →` vẫn không che 3 lá bài!
       - **Chế độ 2D (`!use3d`):** giữ nguyên `MyHandBar` ở bottom dock như hiện tại.
  3. **Dời `SeatSwap` (`👁 Chuyển sang xem` / `🪑 Vào bàn chơi`) khỏi vùng bài 3D (`GameTable.tsx`):**
     - Khi `use3d === true`: đưa `<SeatSwap />` (kiểu nút pill nhỏ gọn `px-2.5 py-1 text-[11px]`) lên **dải utility phía trên** (cạnh nút `🎬 3D`), tự ẩn trong `BETTING` / `DEALING` như logic sẵn có. Không render `SeatSwap` ở đáy màn hình trong `REVEAL` khi ở chế độ 3D.
     - Trong `LOBBY` (cả 2D/3D) và `REVEAL` (2D), giữ nguyên trải nghiệm thuận tiện cho người chơi.
- **Lưu ý kỹ thuật:**
  - Giữ `pointer-events-none` trên các wrapper trống trong chế độ 3D và `pointer-events-auto` chỉ trên các nút/pill thật sự để thao tác click/drag bài 3D và xoay chuột phải không bị chặn!
  - Kiểm tra không tạo 2 bản `MyHandBar` đồng thời trong DOM.
- **Tiêu chí hoàn thành:**
  - Trong `DEALING` và `REVEAL` ở chế độ 3D, **0%** diện tích 3 lá bài và tay tuxedo bị bất kỳ phần tử HUD nào che khuất (trừ `ResultOverlay` có thể đóng).
  - `ReactionBar` mở/đóng mượt ở góc dưới phải, chọn emoji gửi và nổi `FloatingReactions` bình thường.
  - Chế độ 2D không bị vỡ layout.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-04 — Hệ Thống Tổng Hợp Âm Thanh Web Audio (`src/utils/sound.ts`) & Lưu Tùy Chọn (`prefs.ts`)
- **Sprint:** 1 · **Ưu tiên:** P0.2 · **Phụ thuộc:** Không · **Phạm vi:** FE / Audio
- **Mục tiêu:** Xây dựng module âm thanh procedural 0 KB bằng Web Audio API (Foley đa lớp, Pitch-Escalation 3 lá, Acoustic Tension + sub-bass, nhạc nền salon 1930s tùy chọn) và tích hợp cấu hình âm thanh vào `usePrefs`.
- **Files cần tạo / sửa:**
  - **Tạo:** `src/utils/sound.ts`
  - **Tạo:** `src/utils/sound.test.ts`
  - **Sửa:** `src/utils/prefs.ts`
- **Chi tiết triển khai:**
  1. `src/utils/prefs.ts`:
     - Mở rộng `PrefsState` thêm:
       - `sfxEnabled: boolean` (default `true`)
       - `sfxVolume: number` (default `0.75`, clamp `0..1`)
       - `bgmEnabled: boolean` (default `false`)
       - `bgmVolume: number` (default `0.32`, clamp `0..1`)
       - Các setter `setSfxEnabled`, `setSfxVolume`, `setBgmEnabled`, `setBgmVolume` + persist chung vào key `beikao.uiPrefs` (tương thích ngược với localStorage cũ chưa có 4 trường này).
  2. `src/utils/sound.ts`:
     - Lazy-init singleton `AudioContext` (hỗ trợ `webkitAudioContext`), tách 2 kênh gain: `sfxGain` và `bgmGain` nối tới `masterGain → destination`.
     - Export `unlockAudio()`: gắn listener 1 lần (`{ once: true, passive: true }`) lên `pointerdown` / `keydown` để `ctx.resume()` đúng chuẩn autoplay policy Chrome/Safari.
     - Bảo vệ toàn bộ hàm bằng kiểm tra `typeof window === 'undefined' || !AudioContext` và `try/catch` để **không bao giờ ném lỗi** trong jsdom/Vitest/Safari chưa unlock.
     - Tạo sẵn shared white-noise `AudioBuffer` (1s) tái sử dụng cho mọi Foley (tránh tạo buffer mới mỗi lần click!).
     - Export đầy đủ các hàm SFX:
       - `playShuffle()`: 6–8 xung bandpass noise ngắn nhịp nhanh (~45ms/xung) mô phỏng xào bài riffle.
       - `playChipClick()`: 1 tiếng sứ/gỗ clink ngắn (sine + triangle high transient ~2.4kHz & 3.8kHz, decay 45ms).
       - `playChipStack()`: 3 tiếng clink lệch nhau `0ms`, `22ms`, `48ms` với cao độ hơi lệch nhau.
       - `playCardDeal()`: filtered noise swoosh mềm (~70ms, sweep bandpass `900 → 2200Hz`).
       - `playCardHover()`: micro-foley giấy sột soạt ~22ms âm lượng thấp (`0.18`), có throttle nội bộ tối thiểu `60ms`.
       - `playCardFlip(isSelf: boolean, flipIndex: 0 | 1 | 2 = 0)`: Foley 2 lớp (*paper slide* bandpass ~35ms + *card snap* mid-transient ~18ms), nhân cao độ theo `PITCH = [1.0, 1.12, 1.28][flipIndex]`; khi `!isSelf`, hạ âm lượng (`×0.48`) và lowpass nhẹ để tạo cảm giác âm thanh ở xa.
       - `playTimerTick(urgent = false)`: click gỗ sắc gọn (`urgent ? 1250Hz : 880Hz`, 30ms).
       - `playWin()`: arpeggio 3 nốt sáng ấm (C5–E5–G5, triangle + sine shimmer).
       - `playLose()`: 2 nốt trầm ngắn mềm (E3 → C3, không chói).
       - `playCaoJackpot()`: **Acoustic Tension** — hạ nhẹ `bgmGain` 1 nhịp, sau `70ms` thả cú **sub-bass thud** (`90Hz → 44Hz`, 260ms) + hợp âm đồng/chuông vàng 1930s (C4–G4–B4–D5–G5, sawtooth qua lowpass + chime).
       - `playTableSlam()`: tiếng đập mặt bàn gỗ trầm nặng (sub-thud `130Hz → 38Hz` + lowpass noise thump 160ms).
       - `playChipRollTick(step: number)`: tick cực ngắn (15ms), cao độ tăng dần theo `Math.min(step, 20)`.
       - `playChatPop()`, `playReaction()`, `playUiClick()`: phản hồi ngắn, mềm tai.
     - Nhạc nền Salon 1930s (`syncBgmState()`, `setBgmDucked(ducked: boolean)`):
       - Khi `bgmEnabled === true && !ducked`: chạy loop nhẹ tiếng nền phòng salon (filtered pink/brown noise cực nhỏ ở `320Hz`) + vòng hợp âm Jazz/Swing 1930s chậm rãi (Cmaj7 – Am7 – Dm7 – G7 bằng warm sine/triangle qua lowpass ~650Hz, mỗi hợp âm ~3.2s), fade mượt `250ms`.
       - Khi tắt hoặc ducked: ramp `bgmGain` về `0` mượt trong `200ms` và dọn interval.
     - Subscribe `usePrefs` (hoặc export `syncAudioPrefs()`) để mọi thay đổi volume/toggle có hiệu lực tức thì.
  3. `src/utils/sound.test.ts`:
     - Test toàn bộ hàm `play*()` không throw trong môi trường không có `AudioContext`.
     - Test `usePrefs` đọc/ghi đúng `sfxEnabled`, `sfxVolume`, `bgmEnabled`, `bgmVolume` và clamp giá trị vượt `[0, 1]`.
- **Tiêu chí hoàn thành:**
  - Tất cả 13 SFX + BGM tổng hợp rõ ràng, dễ chịu, không clipping, không tạo memory leak node (mọi oscillator/bufferSource tự `stop()` và ngắt).
  - Unit test xanh 100%.
- **Lệnh kiểm chứng:** `npx vitest run src/utils/sound.test.ts && npm run typecheck && npm run lint && npm run build`

---

### [x] T-05 — Hook `useGameAudio`, Nút Mute Trên HUD, Slider `AppearancePanel` & Tự Duck BGM Ở `WalletPanel`
- **Sprint:** 1 · **Ưu tiên:** P0.2 · **Phụ thuộc:** `T-04` · **Phạm vi:** FE / Audio
- **Mục tiêu:** Nối hệ thống âm thanh vào toàn bộ vòng đời ván bài (dùng chung cho cả 3D và 2D mà không nổ trùng), thêm nút tắt/bật tiếng 1 chạm trên HUD, điều chỉnh âm lượng trong `AppearancePanel`, và tự hạ BGM khi phát video YouTube nạp chip.
- **Files cần tạo / sửa:**
  - **Tạo:** `src/hooks/useGameAudio.ts`
  - **Sửa:** `src/main.tsx` (gọi `unlockAudio()` 1 lần khi app boot)
  - **Sửa:** `src/components/GameTable.tsx`
  - **Sửa:** `src/components/table/TimerRing.tsx`
  - **Sửa:** `src/components/table/BettingBar.tsx`
  - **Sửa:** `src/components/table3d/TableScene3D.tsx` (chuyển tiếp `onCardHover` nếu cần)
  - **Sửa:** `src/components/AppearancePanel.tsx`
  - **Sửa:** `src/components/WalletPanel.tsx`
- **Chi tiết triển khai:**
  1. `src/hooks/useGameAudio.ts`:
     - Signature: `useGameAudio(room: RoomState, me: PlayerView | undefined, reactions: ReactionMsg[], settleBeatMs: number)`.
     - **Chống nổ âm thanh cũ khi mới vào phòng / F5 reconnect:** Khởi tạo các `useRef` (`prevStatus`, `prevRoundNum`, `prevBets`, `prevFlipped`, `prevChatId`, `prevReactionId`) bằng snapshot ở lần render đầu tiên! Chỉ phát SFX khi có **thay đổi mới** sau mount.
     - Các sự kiện được phát:
       - Chuyển sang `BETTING` (hoặc `roundNumber` mới): `playShuffle()`.
       - Khi 1 player khác tăng/đặt cược mới trong `BETTING`: `playChipClick()`.
       - Chuyển `BETTING → DEALING`: phát chuỗi `playCardDeal()` cách nhau `ANIM.dealStepMs` (tối đa 12 nhịp để không bị ồn khi 16 người), nhớ clear toàn bộ timeout nếu unmount / đổi pha.
       - Khi `round.flipped[pid]` tăng số lá `true` trong `DEALING`: phát `playCardFlip(pid === me?.id, flipOrderIdx)` với `flipOrderIdx` tăng `0 → 1 → 2`; nếu cùng 1 lúc nhiều lá chuyển `true` (do `flipAll`), stagger mỗi lá cách `65ms`.
       - Khi chuyển sang `REVEAL`: sau `settleBeatMs` (clear timeout khi đổi ván/unmount), kiểm tra kết quả của `me`:
         - Nếu nổ Ba Tiên / Cào 9 và thắng (hoặc thắng hũ `potWinner === me.id`): `playCaoJackpot()`.
         - Nếu thắng thường: `playWin()`.
         - Nếu thua: `playLose()`.
       - Tin nhắn chat mới không phải của mình: `playChatPop()`.
       - Reaction mới: `playReaction()`.
  2. `src/components/table/TimerRing.tsx`:
     - Theo dõi `seconds`: mỗi lần `seconds` giảm xuống `5, 4, 3, 2, 1` (và `endsAt != null`), gọi `playTimerTick(seconds <= 2)`.
  3. `src/components/table/BettingBar.tsx`:
     - Nút chip nhanh gọi `playUiClick()`; nút `Đặt cược` gọi `playChipStack()`.
  4. `src/components/GameTable.tsx`:
     - Gọi `useGameAudio(room, me, reactions, settleBeatMs)`.
     - Nối `onCardHover={() => playCardHover()}` xuống `TableScene3D` → `PlayerHand3D`.
     - Thêm nút Mute nhanh `🔊 / 🔇` trên thanh sub-header cạnh nút `🎬 3D` (click đổi `sfxEnabled`, nếu đang tắt cả BGM cũng hiển thị rõ trạng thái).
  5. `src/components/AppearancePanel.tsx`:
     - Thêm section **"🔊 Âm thanh"**:
       - Toggle `Hiệu ứng (SFX)` + thanh trượt âm lượng `0–100%`.
       - Toggle `Nhạc nền Salon 1930s (BGM)` + thanh trượt âm lượng.
  6. `src/components/WalletPanel.tsx`:
     - Thêm `useEffect`: khi `showTopup` là `true` gọi `setBgmDucked(true)`; cleanup / khi `false` gọi `setBgmDucked(false)`.
- **Tiêu chí hoàn thành:**
  - F5 reload giữa ván đang `REVEAL` không bị nổ tiếng thắng/thua hay tiếng chat cũ.
  - Mọi pha xào/chia/cược/lật (pitch tăng 1→2→3)/5s cuối/chốt ván/chat/emoji phát tiếng chuẩn ở cả 3D và 2D.
  - Nút `🔊/🔇` trên HUD có tác dụng ngay và giữ sau reload; mở modal YouTube tự hạ BGM.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

## SPRINT 2 — P1: Game Menu Điện Ảnh, Mỹ Thuật 3D & Animation Juice

### [x] T-06 — Backend & Shared Prep cho Main Menu: Thống Kê Hồ Sơ D1, Phòng Đang Chơi & `presets.ts`
- **Sprint:** 2 · **Ưu tiên:** P1.0 · **Phụ thuộc:** Không · **Phạm vi:** BE (`cloudflare/`) + Shared (`src/`)
- **Mục tiêu:** Cung cấp đầy đủ dữ liệu D1 (thống kê `roundsPlayed / wins / totalNet`), mở bộ lọc `listDirectory` để sảnh công khai hiển thị cả phòng đang chơi (cho phép vào xem), tách `presets.ts` dùng chung, và mở rộng `store.createRoom` nhận `roomName`.
- **Files cần tạo / sửa:**
  - **Tạo:** `src/features/room/presets.ts`
  - **Sửa:** `cloudflare/src/d1.ts`
  - **Sửa:** `src/network/cf/profile.ts`
  - **Sửa:** `src/app/store/store.ts`
- **Chi tiết triển khai:**
  1. `cloudflare/src/d1.ts` & `src/network/cf/profile.ts`:
     - Mở rộng interface `Wallet` (cả 2 file khớp nhau):
       ```ts
       export interface Wallet {
         name: string | null;
         balance: number;
         lastGiftAt: string | null;
         roundsPlayed: number;
         wins: number;
         totalNet: number;
       }
       ```
     - Cập nhật query trong `fetchWallet`:
       `SELECT name, balance, last_gift_at, rounds_played, wins, total_net FROM profiles WHERE id = ?1`
       và map sang các field camelCase (fallback `0` cho số).
  2. `cloudflare/src/d1.ts` (`listDirectory`):
     - Đổi câu SQL từ `WHERE status = 'LOBBY' AND is_public = 1 AND player_count > 0` thành:
       ```sql
       SELECT code, name, mode, status, player_count, max_players, created_at
       FROM room_directory
       WHERE is_public = 1 AND player_count > 0
       ORDER BY CASE WHEN status = 'LOBBY' THEN 0 ELSE 1 END, created_at DESC
       LIMIT 50
       ```
     - Nhờ đó phòng đang `BETTING`/`DEALING`/`REVEAL` vẫn hiện trong `RoomBrowser` kèm trạng thái rõ ràng để người chơi bấm "Vào xem".
  3. `src/features/room/presets.ts`:
     - Định nghĩa hằng số `ROOM_PRESETS` gồm 3 preset dùng chung cho `CreateRoomModal` và `SettingsModal`:
       - `basic`: **Vui vẻ (1×)** — `mode: 'CAO_CAI', minBet: 10, maxBet: 500, bettingSeconds: 15, baTienPayout: 1, caoPayout: 1`
       - `highstakes`: **Sát phạt (×2 Ba Tiên)** — `mode: 'CAO_CAI', minBet: 20, maxBet: 1000, bettingSeconds: 15, baTienPayout: 2, caoPayout: 1.5`
       - `rua_fast`: **Cào Rùa nhanh (10s)** — `mode: 'CAO_RUA', minBet: 50, maxBet: 500, bettingSeconds: 10, baTienPayout: 1, caoPayout: 1`
  4. `src/app/store/store.ts`:
     - Mở rộng `createRoom`:
       ```ts
       export interface CreateRoomOptions {
         config?: Partial<RoomConfig>;
         isPublic?: boolean;
         roomName?: string;
       }
       ```
       Hỗ trợ `createRoom(name: string, configOrOpts?: Partial<RoomConfig> | CreateRoomOptions, isPublic?: boolean)` (hoặc cập nhật chữ ký rõ ràng `createRoom(name, opts)` + sửa điểm gọi duy nhất ở `HomePage.tsx`). Truyền `roomName` vào `new CloudflareSession({ ..., roomName })` (trường này `protocol.ts` và `roomDO.ts:228` đã hỗ trợ sẵn!).
- **Tiêu chí hoàn thành:**
  - `GET /api/wallet/:uid` trả thêm `name, roundsPlayed, wins, totalNet`.
  - `GET /api/rooms` trả về phòng công khai ở mọi trạng thái, ưu tiên `LOBBY` lên đầu.
  - Tạo phòng với `roomName` tùy chỉnh hiển thị đúng tên trên `RoomBrowser`.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test`

---

### [x] T-07 — Tái Thiết Kế `HomePage` Thành Main Menu Chuẩn Game PC/Indie + Nền 3D Lazy + Modals & Nâng Cấp `RoomBrowser`
- **Sprint:** 2 · **Ưu tiên:** P1.0 · **Phụ thuộc:** `T-04`, `T-06` · **Phạm vi:** FE / 3D (`src/pages/HomePage.tsx`, `src/components/home/`, `src/components/RoomBrowser.tsx`)
- **Mục tiêu:** Biến trang chủ từ web form đăng nhập thành **Cinematic Title Screen** kiểu game bài PC/Indie (nền 3D lia chậm quanh bàn salon, menu dọc bất đối xứng cột trái, đầy đủ Tạo sảnh nhanh / Tìm sảnh / Vào mã dán link / Tủ giao diện / Luật chơi trực quan / Hồ sơ thành tích).
- **Files cần tạo / sửa:**
  - **Tạo:** `src/components/home/HomeBackdrop3D.tsx`
  - **Tạo:** `src/components/home/CreateRoomModal.tsx`
  - **Tạo:** `src/components/home/JoinCodeModal.tsx`
  - **Tạo:** `src/components/home/RulesModal.tsx`
  - **Tạo:** `src/components/home/ProfileModal.tsx`
  - **Tạo:** `src/components/home/RoomBrowserModal.tsx` (hoặc hiển thị inline drawer/modal gọn)
  - **Sửa:** `src/components/RoomBrowser.tsx`
  - **Sửa:** `src/pages/HomePage.tsx`
  - **Sửa:** `src/components/WalletPanel.tsx` (tùy chọn nhận `onWalletLoaded` hoặc chia sẻ dữ liệu gọn nếu cần)
- **Chi tiết triển khai:**
  1. `src/components/home/HomeBackdrop3D.tsx` (**bắt buộc lazy-load** trong `HomePage` bằng `React.lazy` để không làm phình initial bundle!):
     - Bọc WebGL `ErrorBoundary` (tự fallback về `<Stage variant="lacquer" motif="fret" />` nếu GPU lỗi).
     - Mount chỉ khi `usePrefs(s => s.table3d)` là `true` và không bật `prefers-reduced-motion: reduce`.
     - Hiển thị `SalonRoom3D drama="none"` + `CardTable3D` + `DeckShoe3D` (idle) + 3 lá bài vàng mẫu (`A♦`, `K♥`, `Q♦` — Ba Tiên / điểm nhấn thương hiệu) xoay lơ lửng chậm phía trên bàn nỉ.
     - Camera tự động lia chậm hình cung (`sin(t * 0.14)`) nhìn chếch sang phải sao cho không gian bên trái tối/vignette hơn giúp chữ menu cực kỳ dễ đọc, còn bàn bài hiện rõ ở nửa phải màn hình!
  2. `src/components/home/CreateRoomModal.tsx`:
     - Input **Tên sảnh** (tùy chọn, VD `"Sảnh Thượng Hải VIP"`, `maxLength={32}`).
     - Chọn **Chế độ chơi** dạng 2 thẻ trực quan: **Cào Cái** (*Con đấu điểm với Cái, cược tự do*) vs **Cào Rùa** (*Cả bàn góp hũ, cao điểm nhất ăn trọn*).
     - 3 nút **Preset luật nhanh** từ `ROOM_PRESETS` (`Vui vẻ`, `Sát phạt ×2`, `Cào Rùa nhanh`).
     - Toggle **Công khai / Riêng tư** (`listPublicly`).
     - Phím `Enter` gửi tạo phòng.
  3. `src/components/home/JoinCodeModal.tsx`:
     - Ô nhập mã phòng tự động tách mã nếu người chơi dán full link mời (regex `/[?&]room=([A-Z0-9-]+)/i` hoặc cắt khoảng trắng & uppercase).
     - Checkbox `Vào xem (không chơi)`.
     - Hỗ trợ nhấn `Enter` để vào thẳng.
  4. `src/components/home/RulesModal.tsx`:
     - Trình bày trực quan luật Bài Cào với bộ lá mẫu thật dùng `<PlayingCard>`:
       - Hạng 1: **Ba Tiên** (`J♦ Q♥ K♠`) — thắng tuyệt đối mọi điểm số.
       - Hạng 2: **9 nút (Cào)** (`A♦ 8♥ K♣`) > 8 > ... > **0 nút (Bù)** (`4♠ 6♣ K♥`).
       - Quy tắc phá hòa theo **chất**: `♦ Rô > ♥ Cơ > ♣ Chuồn > ♠ Bích` (`A♦` lá mạnh nhất bộ bài).
       - So sánh ngắn 2 cột: **Cào Cái** vs **Cào Rùa**.
  5. `src/components/home/ProfileModal.tsx`:
     - Gọi `peekIdentity()` → `fetchWallet(id)` hiển thị: `Avatar`, tên người chơi, số dư ngân khố, `Tổng số ván`, `Số ván thắng` + `Tỉ lệ thắng (%)`, `Tổng lãi/lỗ` (xanh lá nếu dương, đỏ nhạt nếu âm).
     - Nếu `wallet === null`: hiển thị trạng thái lịch sự *"Bạn chưa chơi ván nào — vào bàn đầu tiên để nhận 1.000 chip khởi điểm và lưu thành tích!"*.
  6. `src/components/RoomBrowser.tsx`:
     - Export hook `useRoomDirectory()` để `HomePage` lấy số lượng sảnh đang mở (`● X sảnh đang mở`).
     - Thêm bộ lọc 3 nút: `Tất cả` | `Cào cái` | `Cào rùa`.
     - Hiển thị badge trạng thái: `● Đang chờ` (`LOBBY`) vs `🎴 Đang chia bài` (các trạng thái khác).
     - Đổi prop `onJoin: (code: string, asSpectator?: boolean) => void`, thêm prop tùy chọn `onCreateRoom?: () => void`, `onQuickBot?: () => void`.
     - Trên thẻ phòng **đã đầy** hoặc **đang chơi**, hiện nút phụ **"👁 Vào xem"** (`onJoin(r.code, true)`).
     - Khi danh sách trống (`rooms.length === 0`), hiện CTA 1 chạm **"Tạo sảnh mới"** (và nút Bot khi `onQuickBot` được truyền ở `T-13`).
  7. `src/pages/HomePage.tsx`:
     - **Top-right bar:** `WalletPanel` + nút `🔊/🔇` + nút `🏆 Hồ sơ`.
     - **Cột trái (Left Editorial Menu):**
       - `BeikaoLogo` + tagline.
       - Thẻ người chơi gọn: `Avatar` theo tên + ô chỉnh tên inline (lưu `setStoredName` khi đổi) + badge số ván/thắng nếu có.
       - Danh sách menu dọc kiểu game PC (có thanh gạch vàng trượt khi hover + gọi `playUiClick()`):
         1. **Tạo sảnh riêng** *(Primary CTA; ở `T-13` sẽ thêm **Chơi với Bot** lên vị trí #1)*
         2. **Tìm sảnh công khai** *(kèm chấm xanh live count `● X`)*
         3. **Vào bằng mã phòng**
         4. **Tủ đồ & Giao diện** *(mở modal chứa `AppearancePanel`)*
         5. **Luật chơi & Bảng điểm**
       - Tự mở `JoinCodeModal` điền sẵn mã khi URL có `?room=BAC-XXXX`.
     - **Responsive mobile:** Ẩn khoảng trống stage thừa, giữ menu + top bar gọn gàng, không tràn ngang ở `390×844`.
- **Lưu ý kỹ thuật:** Không đưa nút chết/placeholder cho Bot ở task này — giữ UX 100% hoạt động; `T-13` sẽ gắn nút "Chơi ngay với Bot" vào vị trí Primary CTA.
- **Tiêu chí hoàn thành:**
  - Mở HomePage thấy nền 3D salon sống động (khi bật 3D) hoặc sân khấu 2D mượt (khi tắt 3D), bundle chính không kéo Three.js eagerly.
  - Mọi modal (Tạo sảnh, Tìm sảnh, Vào mã dán URL, Giao diện, Luật chơi, Hồ sơ) mở/đóng bằng nút và phím `Escape`, phím `Enter` hoạt động tốt.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-08 — Nâng Cấp Tạo Hình Nhân Vật `Seat3D` & Không Gian Ánh Sáng `SalonRoom3D`
- **Sprint:** 2 · **Ưu tiên:** P1.1 · **Phụ thuộc:** Không · **Phạm vi:** 3D (`src/components/table3d/`)
- **Mục tiêu:** Thay nhân vật 3D hình hộp thô bằng tuxedo 1930s bo tròn có phụ kiện riêng từng ghế, ngôn ngữ cơ thể theo trạng thái ván, Dealer Button 3D mạ vàng đặt trên mặt nỉ, thêm đèn thả Art Deco + bụi vàng lơ lửng, và dùng chung geometry/material để giữ 60 FPS ở bàn 16 người.
- **Files cần sửa:**
  - `src/components/table3d/Seat3D.tsx`
  - `src/components/table3d/SalonRoom3D.tsx`
  - `src/components/table3d/TableScene3D.tsx` (chỉnh nhẹ `fog` và truyền thêm prop `isLastFlipper` xuống `Seat3D`)
- **Chi tiết triển khai:**
  1. **Shared geometries & cached materials (`Seat3D.tsx`):**
     - Khai báo ở module scope các `BufferGeometry` dùng chung (`torsoGeo`, `shoulderGeo`, `lapelGeo`, `shirtGeo`, `neckGeo`, `headGeo`, `hairGeo`, `bowtieGeo`, `fedoraBrimGeo`, `fedoraCrownGeo`, `glassesRingGeo`, `dealerCoinGeo`, `chairBackGeo`, ...) và helper `getTuxMaterial(color, faded)` cache theo key để tái sử dụng cho mọi `Seat3D` (`dispose={null}` trên mọi `<mesh>` dùng shared geo/mat!).
  2. **Tạo hình 1930s mượt & phụ kiện theo `seatIndex` (`Seat3D.tsx`):**
     - Thân: trụ thuôn bo vai (`cylinderGeometry` + 2 cầu/capsule vai bo tròn), cổ áo vest chữ V (2 mảnh lapel hơi nghiêng), áo sơ mi trắng, cổ nối đầu, nơ bướm (ghế chẵn) hoặc cà vạt đỏ sẫm (ghế lẻ).
     - Phụ kiện theo `seatIndex % 4`:
       - `0`: Mũ Fedora 1930s có dải ruy-băng vàng.
       - `1`: Kính tròn gọng vàng (2 torus mảnh + cầu nối).
       - `2`: Hoa cài áo đỏ thẫm (lapel rose) + tóc chải ngôi.
       - `3`: Khăn túi ngực trắng + mũ bê-rê / tóc vuốt bóng.
     - **Dealer Button 3D (Diegetic UI):** Xóa vòng halo bay trên đầu Cái; đặt một đồng xu trụ dẹt mạ vàng (`cylinderGeometry`, bán kính `0.11`, cao `0.025`, viền vàng sáng) trực tiếp lên mặt nỉ gần `pose.plaquePos` (dịch sang trái nhẹ để không đụng chồng plaque) khi `player.isCai`.
  3. **Ngôn ngữ cơ thể theo trạng thái (`useFrame` với `dt = Math.min(delta, 0.05)`):**
     - `BETTING` hoặc (`DEALING && dealtIn && flippedCount < 3`): hơi cúi thân + đầu về phía lá bài (`targetLeanX = 0.14`).
     - `DEALING && dealtIn && flippedCount === 3`: ngả lưng nhẹ chờ đợi (`targetLeanX = -0.07`).
     - `REVEAL && outcome === 'win'`: gật đầu + nhịp vai ăn mừng vui vẻ.
     - `REVEAL && outcome === 'lose'`: cúi gằm đầu xuống (`targetLeanX = 0.24`).
     - Thêm vòng sáng vàng mảnh (diegetic ring trên mặt nỉ quanh vị trí bài) khi đối thủ là người duy nhất (hoặc trong nhóm) chưa lật xong 3/3 lá ở pha `DEALING` (`isLastFlipper`).
  4. **Chiều sâu `SalonRoom3D.tsx` + Bụi vàng:**
     - Chỉnh `fog` trong `TableScene3D.tsx` từ `['#1a0708', 6.5, 16]` thành `['#1c0809', 8.2, 19.5]` để lộ rõ cột gỗ, dây nhung đỏ và khán giả.
     - Thêm **đèn chùm / đèn thả Art Deco** phía trên trung tâm bàn (`y ≈ 3.15`, chụp đồng bậc thang + lõi phát sáng ấm).
     - Thêm component `GoldDust3D` trong `SalonRoom3D.tsx`: 1 `<points>` duy nhất (~90 hạt trong vùng ánh sáng cửa sổ Art Deco & trên bàn), `BufferGeometry` + `PointsMaterial` (radial dot `CanvasTexture`, `AdditiveBlending`, `depthWrite: false`), bay lơ lửng chậm trong `useFrame`, có cleanup `.dispose()` khi unmount.
     - Chuyển các geometry lặp trong `SpectatorFigure3D` lên module scope (`dispose={null}`).
- **Tiêu chí hoàn thành:**
  - Nhân vật 3D có dáng vai bo tròn, áo vest/lapel, phụ kiện đa dạng, Dealer Button nằm trên bàn nỉ.
  - Quan sát thấy rõ nhân vật cúi xuống khi nặn bài, ngả lưng khi lật xong, vui/buồn lúc `REVEAL`.
  - Bụi vàng nhẹ lơ lửng trong ánh đèn, không rò rỉ GPU memory khi bật/tắt 3D nhiều lần.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-09 — Dynamic Camera Director, Spotlight Người Thắng & Camera Micro-Shake
- **Sprint:** 2 · **Ưu tiên:** P1.1 · **Phụ thuộc:** `T-01`, `T-08` · **Phạm vi:** 3D (`src/components/table3d/TableScene3D.tsx`)
- **Mục tiêu:** Camera không còn đứng chết một chỗ: tự điều chỉnh nhẹ theo pha `BETTING` / `DEALING` / `REVEAL`, lia 1 nhịp + chiếu spotlight vàng vào người thắng khi nổ Ba Tiên / Cào 9 / ăn hũ, hỗ trợ micro-shake suy giảm mượt mà vẫn tôn trọng tuyệt đối quyền xoay chuột phải của người chơi.
- **Files cần sửa:**
  - `src/components/table3d/TableScene3D.tsx`
- **Chi tiết triển khai:**
  1. **Xác định `winnerFocus` trong `SceneContent`:**
     - Khi `reveal && round?.result`: tìm ghế thắng nổi bật nhất (ưu tiên `potWinner` ở Cào rùa, hoặc người có Ba Tiên / Cào 9 thắng lớn). Lấy tọa độ 3D `[x, 0.4, z]` (dùng `seat3DPose` nếu là đối thủ; `[0, 0.3, 0.8]` nếu là `me`).
  2. **Dynamic Camera Rig (`CameraRig3D`):**
     - Định nghĩa các preset POV mềm (khác biệt tinh tế, không gây chóng mặt):
       - `LOBBY`: pos `[0, 1.82, 3.28]`, target `[0, 0.34, -0.35]`
       - `BETTING`: pos `[0, 1.98, 3.38]`, target `[0, 0.22, -0.24]` (bao quát phỉnh cược)
       - `DEALING`: pos `[0, 1.78, 3.20]`, target `[0, 0.34, -0.36]` (tập trung tay bài & đối thủ)
       - `REVEAL`: nếu có `winnerFocus` + big win (`drama !== 'none'`), dịch nhẹ `target` 22% về phía `winnerFocus` trong `1.8s` đầu rồi dịu về góc chuẩn.
     - **Tôn trọng OrbitControls:** Giữ `userLockedRef = useRef(false)`:
       - Khi `OrbitControls.onStart` chạy → đặt `userLockedRef.current = true` (dừng auto-pan ngay lập tức!).
       - Chỉ đặt lại `userLockedRef.current = false` khi `resetToken` tăng (nhấn `↺ Góc nhìn` / phím `R`) hoặc sang `roundNumber` mới.
  3. **Winner Spotlight 3D:**
     - Thêm 1 `<spotLight>` chuyên dụng (chỉ bật intensity > 0 khi `reveal && winnerFocus && drama !== 'none'`), smooth fade intensity theo `useFrame`, chiếu thẳng xuống tọa độ `winnerFocus` (target `Object3D` cập nhật mượt).
  4. **Camera Micro-Shake (không gây drift):**
     - Thêm prop tùy chọn `shakeEvent?: { id: number; intensity: number } | null` vào `TableScene3D` (và tự kích thêm 1 nhịp shake nhẹ khi `drama` chuyển từ `'none'` sang `'gold-beams' | 'crimson-burst'`).
     - Áp dụng offset shake theo cơ chế trừ offset frame trước rồi cộng offset frame mới (hoặc lưu `lastShakeOffset` Vector3) với phong bì suy giảm `Math.exp(-t * 10) * Math.sin(t * 48) * intensity` trong `ANIM.cameraShakeMs` → đảm bảo sau khi hết shake, `camera.position` trở về **chính xác** vị trí gốc, không bị trôi lệch!
- **Tiêu chí hoàn thành:**
  - Camera chuyển nhẹ nhàng giữa các pha, xoay chuột phải bất kỳ lúc nào không bị giật giành quyền.
  - Khi nổ Ba Tiên / Cào 9 / thắng hũ, có micro-shake ngắn và spotlight vàng chiếu vào ghế người thắng.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-10 — Riffle-Shuffle Nhiều Tầng (`DeckShoe3D`), Trượt Plaque (`PlaqueStack3D`) & Gom Bài Về Tụ (`SweepingCards3D`)
- **Sprint:** 2 · **Ưu tiên:** P1.2 · **Phụ thuộc:** `T-01` · **Phạm vi:** 3D (`src/components/table3d/`, `src/config/animation.ts`)
- **Mục tiêu:** Nâng cấp xào bài 3D sống động, hướng mũi lá chia về từng ghế, trượt chồng plaque về người thắng lúc `REVEAL`, và gom bài cũ bay mượt về tụ thay vì biến mất phụp lúc qua ván mới.
- **Files cần tạo / sửa:**
  - **Sửa:** `src/config/animation.ts`
  - **Sửa:** `src/components/table3d/DeckShoe3D.tsx`
  - **Sửa:** `src/components/table3d/PlaqueStack3D.tsx`
  - **Tạo:** `src/components/table3d/SweepingCards3D.tsx`
  - **Sửa:** `src/components/table3d/TableScene3D.tsx`
  - **Sửa:** `src/components/table3d/Seat3D.tsx`
- **Chi tiết triển khai:**
  1. `src/config/animation.ts`:
     - Bổ sung vào `ANIM`:
       - `cardSweepMs: 380`
       - `plaqueSlideMs: 480`
       - `plaqueSlideDelayMs: 420`
       - `chipRollMs: 520`
       - `cameraShakeMs: 280`
       - `tableSlamCooldownMs: 3000`
  2. `src/components/table3d/DeckShoe3D.tsx`:
     - Nâng cấp `BETTING` shuffle (kéo dài `ANIM.shuffleMs`, 2 nhịp): tách làm 2 nửa → 6 tầng lá mỏng (`wafer` shared geometry) xen kẽ nhau lần lượt theo độ lệch pha → vỗ gọn tụ bài kèm 1 nhịp nhún nhẹ.
     - Nhận prop mới `dealTargets?: Array<[number, number, number]>` (tọa độ các ghế theo `dealOrder`): trong `DEALING`, `topRef` tính bước chia hiện tại (`step = Math.floor(elapsed / ANIM.dealStepMs) % dealTargets.length`) và xoay mũi + trượt nhẹ theo vector hướng tới đúng `dealTargets[step]`!
  3. `src/components/table3d/PlaqueStack3D.tsx`:
     - Thêm prop tùy chọn `slideTo?: [number, number, number] | null` và `slideDelayMs?: number`.
     - Khi `slideTo` khác `null`, sau `slideDelayMs`, nội suy vị trí `groupRef.current.position` theo ease-in-out cubic từ `position` → `slideTo` trong `ANIM.plaqueSlideMs` kèm 1 cung nhấc nhẹ `sin(t * Math.PI) * 0.14` và giảm scale nhẹ ở 15% cuối khi nhập vào chồng người thắng.
     - Trong `TableScene3D.tsx` / `Seat3D.tsx`:
       - Ở `CAO_CAI` + `REVEAL`: plaque của các con thua trượt về tọa độ Cái (`caiPlaquePos`, hoặc `[0.92, 0, 0.86]` nếu `me.isCai`).
       - Ở `CAO_RUA` + `REVEAL`: plaque hũ giữa bàn trượt về tọa độ `potWinner`.
  4. `src/components/table3d/SweepingCards3D.tsx` + nối trong `TableScene3D.tsx`:
     - Vì `Seat3D` unmount `Card3D` ngay khi chuyển `REVEAL → BETTING` / `LOBBY`, `TableScene3D` lưu ref snapshot danh sách tọa độ các lá bài đang mở trên bàn trong pha `REVEAL`.
     - Ngay khi `status` rời khỏi `REVEAL` sang `BETTING` hoặc `LOBBY`, đẩy snapshot đó vào state `sweepBatch` trong `ANIM.cardSweepMs + 60ms`, render `<SweepingCards3D cards={sweepBatch} deckPos={deckPos} cardBack={cardBack} />` làm tất cả lá bài bay nhanh gọn về `deckPos` rồi tự dọn sạch state!
- **Lưu ý kỹ thuật:** `SweepingCards3D` dùng shared `BoxGeometry` và shared back material (`dispose={null}`) để không tạo rác GPU mỗi vòng.
- **Tiêu chí hoàn thành:**
  - Bắt đầu ván mới thấy riffle-shuffle nhiều tầng đẹp mắt; lúc chia bài thấy lá trên đỉnh quay đúng hướng từng ghế.
  - Khi chốt `REVEAL`, chồng phỉnh trượt về phía người thắng; khi bấm "Chơi tiếp →", bài cũ gom mượt về tụ bài thay vì biến mất đột ngột.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-11 — 3D Specular Reveal Sheen, Stagger `ResultOverlay`, Rolling Chip Counter, Phím Tắt & Dọn Code Thừa
- **Sprint:** 2 · **Ưu tiên:** P1.2 · **Phụ thuộc:** `T-01`, `T-04`, `T-09`, `T-10` · **Phạm vi:** FE / 3D
- **Mục tiêu:** Thêm vệt lóe sáng chéo 3D khi lật bài, hiệu ứng stagger điện ảnh cho `ResultOverlay`, số dư chip cuộn mượt (không làm nháy `BalanceFlash`), gợi ý nhập môn ván đầu, phím tắt desktop an toàn với khung chat, và xóa dead code `useChatPopups`.
- **Files cần tạo / sửa / xóa:**
  - **Tạo:** `src/hooks/useTableHotkeys.ts`
  - **Sửa:** `src/components/table3d/textures.ts` (thêm cached `getSheenTexture()`)
  - **Sửa:** `src/components/table3d/Card3D.tsx`
  - **Sửa:** `src/components/table3d/PlayerHand3D.tsx`
  - **Sửa:** `src/components/ResultOverlay.tsx`
  - **Sửa:** `src/components/GameTable.tsx`
  - **Sửa:** `src/components/Chat.tsx` (xóa export `ChatPopups` không dùng)
  - **Xóa:** `src/components/useChatPopups.ts`
- **Chi tiết triển khai:**
  1. **3D Specular Reveal Sheen (`textures.ts`, `Card3D.tsx`, `PlayerHand3D.tsx`):**
     - `textures.ts`: thêm `getSheenTexture()` vẽ dải gradient chéo trắng-vàng mượt trên canvas 128×128 (cache singleton).
     - `Card3D.tsx` & `PlayerHand3D.tsx`: gắn 1 plane mỏng ngay phía trên mặt trước lá bài (`offset ~0.002`, `AdditiveBlending`, `transparent`, `depthWrite: false`). Ngay khi lá bài vừa vượt qua 90° sang mặt ngửa, quét offset UV / opacity trong `ANIM.sheenMs`; sáng vàng mạnh hơn nếu lá bài là `A/J/Q/K` hoặc `golden`.
     - Trong `PlayerHand3D` / `GameTable`: khi lá thứ 3 của mình vừa lật và tay đạt Ba Tiên hoặc Cào 9, phát `shakeEvent` nhẹ cho `TableScene3D`!
  2. **Stagger `ResultOverlay` & Rolling Delta (`ResultOverlay.tsx`):**
     - Áp dụng animation delay dẫn mắt rõ ràng:
       - Con dấu ribbon (`result-ribbon`): `0ms` (scale slam xuống)
       - Tiêu đề + 3 lá bài + điểm (`result-pts`): `+120ms`
       - Dòng `±chip`: `+220ms` kèm rolling counter chạy mượt từ `0 → delta` trong `ANIM.chipRollMs` (dùng `requestAnimationFrame`, gọi `playChipRollTick(step)` throttle mỗi `55ms`)
       - Cụm nút hành động (`Chơi tiếp →` / `Về sảnh`): `+380ms`
  3. **Rolling Chip Counter trên HUD (`GameTable.tsx`):**
     - **RẤT QUAN TRỌNG (tránh bug `BalanceFlash`):** Giữ nguyên `settledBalance = useDisplayedBalance(me, room, settleBeatMs)` truyền cho `<BalanceFlash balance={settledBalance} />` để flash `±delta` chỉ bật **1 lần duy nhất** đúng giá trị vòng!
     - Tạo helper `useRollingNumber(target: number, durationMs: number, playTicks?: boolean)` dùng riêng cho text `<GoldText>{formatChips(animatedBalance)}</GoldText>` để số chạy cuộn mượt mà không làm nháy `BalanceFlash`.
  4. **Gợi ý nhập môn ván đầu & Phím tắt (`src/hooks/useTableHotkeys.ts`, `GameTable.tsx`):**
     - Lưu flag `beikao.seenPeelHint` trong `localStorage`. Ở ván `DEALING` đầu tiên chưa lật lá nào, hiển thị 1 pill gợi ý nhẹ `"Mẹo: Kéo bài hoặc nhấn phím 1 · 2 · 3 để nặn bài"`, tự đánh dấu đã xem & ẩn ngay khi user lật thành công 1 lá.
     - `useTableHotkeys`:
       - **Guard bắt buộc:** Bỏ qua hoàn toàn nếu `e.metaKey || e.ctrlKey || e.altKey`, hoặc có modal đang mở (`showSettings || showTopup`), hoặc `document.activeElement` là `INPUT` / `TEXTAREA` / `SELECT` / `[contenteditable="true"]`.
       - `1` / `2` / `3`: gọi `flipCard(0 | 1 | 2)` khi `status === 'DEALING'` và lá đó chưa lật.
       - `Space`: gọi `e.preventDefault()`, sau đó:
         - `DEALING` (chưa lật hết): `flipAll()`
         - `LOBBY`: `isHost && canStart ? startRound() : (!isHost && me ? setReady(!me.ready) : null)`
         - `REVEAL`: `isHost && canStart ? nextRound() : null`
       - `r` / `R`: tăng `resetCamToken` khi `use3d`.
  5. **Dọn dead code:**
     - Xác nhận không còn file nào import `useChatPopups` hay `ChatPopups`; xóa `src/components/useChatPopups.ts` và bỏ hàm `ChatPopups` trong `src/components/Chat.tsx`.
- **Tiêu chí hoàn thành:**
  - Lật bài 3D có vệt sáng chéo bắt mắt; `ResultOverlay` hiện theo nhịp 4 bước rõ ràng; số dư HUD cuộn mượt và `BalanceFlash` chỉ nháy đúng 1 lần.
  - Gõ `"123 "` vào khung Chat KHÔNG vô tình lật bài hay mở ván mới; bên ngoài khung chat phím `1/2/3/Space/R` hoạt động chuẩn.
  - Không còn file `useChatPopups.ts` và build/lint sạch warning.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run lint && npm run test && npm run build`

---

## SPRINT 3 — P2: Bot AI & Nâng Cấp Gameplay / QoL

### [x] T-12 — Engine, Protocol & Authority Hỗ Trợ Server-Side Bot AI
- **Sprint:** 3 · **Ưu tiên:** P2.1 · **Phụ thuộc:** Không · **Phạm vi:** BE / Shared (`src/features/room/`, `src/network/`, `cloudflare/src/stats.ts`)
- **Mục tiêu:** Bổ sung mô hình Bot vào `RoomState` và `GameAuthority` với đầy đủ bất biến công bằng và bảo vệ dữ liệu D1 (không bao giờ đôn Bot làm Cái, không ghi Bot vào bảng `profiles`, tách stats PvP).
- **Files cần sửa:**
  - `src/features/room/types.ts`
  - `src/network/protocol/messages.ts`
  - `src/network/cf/protocol.ts`
  - `src/features/room/authority.ts`
  - `cloudflare/src/stats.ts`
  - `src/features/room/authority.test.ts`
- **Chi tiết triển khai:**
  1. `src/features/room/types.ts`:
     - Thêm `isBot?: boolean` vào `PlayerView`.
  2. `src/network/protocol/messages.ts`:
     - Thêm vào `intentionSchema`:
       - `z.object({ type: z.literal('ADD_BOT') })`
       - `z.object({ type: z.literal('REMOVE_BOT'), botId: z.string().min(1).optional() })`
  3. `src/network/cf/protocol.ts`:
     - Thêm `initialBots?: number` vào frame `HELLO` (host-only, create-time, clamp `0..3` ở server).
  4. `src/features/room/authority.ts`:
     - Định nghĩa danh sách tên Bot đậm chất Thượng Hải 1930s: `['Hứa Văn Cường', 'Đinh Lực', 'Phùng Trình Trình', 'Cao Tiến', 'Trần Đao Tử', 'Long Ngũ']`, hằng số `MAX_BOTS = 3`.
     - Implement `addBot(actorId: string)` (và hàm public `addBotInternal()` cho `createRoom` gọi khi có `initialBots`):
       - Kiểm tra `actor.isCai && status === 'LOBBY'`.
       - Kiểm tra số bot hiện tại `< MAX_BOTS` và `players.length < config.maxPlayers`.
       - Tạo ID `bot:${genId().slice(0, 6)}`, chọn tên chưa trùng, đẩy vào `state.players` với `{ id, name, balance: config.startingBalance, ready: true, isCai: false, connected: true, isBot: true }`.
     - Implement `removeBot(actorId: string, botId?: string)`:
       - Kiểm tra `actor.isCai && status === 'LOBBY'`.
       - Xóa đúng bot có `id === botId` (hoặc bot cuối cùng trong `players` nếu không truyền `botId`).
     - **BẢO VỆ QUAN TRỌNG:**
       - `promoteNewCai()`: đổi sang `const heir = this.state.players.find((q) => !q.isBot && q.connected) ?? this.state.players.find((q) => !q.isBot);` — **tuyệt đối không bao giờ đôn Bot lên làm Cái/Host!**
       - Thêm helper `hasHumanPlayers(): boolean { return this.state.players.some((p) => !p.isBot); }`.
       - Thêm `refillBots()`: trước `beginRound()`, với mỗi bot có `balance < config.minBet * 5`, tự nâng `bot.balance = Math.max(config.startingBalance, config.minBet * 10)` để bot không bao giờ phá sản làm kẹt ván (đặc biệt ở Cào rùa).
       - Bot đi qua đúng `submit(botId, intention)` cho `PLACE_BET` và `FLIP_CARD` — không có quyền đọc bài ẩn!
  5. `cloudflare/src/stats.ts`:
     - Export `hasBotParticipant(state: RoomState): boolean`: trả `true` nếu có bất kỳ bot nào trong `state.round?.dealOrder` hoặc `state.players.some(p => p.isBot)`.
     - Trong `roundResults()`: lọc bỏ mọi player có `p?.isBot` hoặc `id.startsWith('bot:')` để không bao giờ chèn dòng rác bot vào bảng `profiles` trên D1!
  6. `src/features/room/authority.test.ts`:
     - Viết unit test: `ADD_BOT`/`REMOVE_BOT` (kể cả giới hạn 3 bot, từ chối non-host/giữa ván), human cuối cùng rời phòng không promote bot làm Cái, `refillBots` tự nạp lại khi bot gần cạn, và `roundResults()` loại bỏ hoàn toàn bot.
- **Tiêu chí hoàn thành:**
  - Mọi test cũ + mới trong `authority.test.ts` pass 100%.
  - Không có bất kỳ lỗ hổng nào cho phép Bot lên làm Cái hay lọt vào D1 `profiles`.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test`

---

### [x] T-13 — `RoomDO` Bot Scheduler (Alarm Multiplex) & UI "Chơi Ngay Với Bot" / Quản Lý Bot Trong Lobby
- **Sprint:** 3 · **Ưu tiên:** P2.1 · **Phụ thuộc:** `T-07`, `T-12` · **Phạm vi:** Full-stack
- **Mục tiêu:** Cho `RoomDO` tự động điều khiển Bot đặt cược và lật từng lá bài có nhịp điệu tự nhiên bằng hệ thống alarm bền vững, đồng thời bổ sung nút **"🤖 Chơi ngay với Bot"** trên Main Menu và nút **`＋ Bot` / `－ Bot`** trong Lobby.
- **Files cần tạo / sửa:**
  - **Tạo:** `cloudflare/src/botRunner.ts`
  - **Sửa:** `cloudflare/src/roomDO.ts`
  - **Sửa:** `src/app/session/cloudflareSession.ts`
  - **Sửa:** `src/app/store/store.ts`
  - **Sửa:** `src/pages/HomePage.tsx`
  - **Sửa:** `src/components/GameTable.tsx`
  - **Sửa:** `src/components/table3d/Seat3D.tsx`
  - **Sửa:** `src/components/table/Seat.tsx`
- **Chi tiết triển khai:**
  1. `cloudflare/src/botRunner.ts` (**dùng `crypto.getRandomValues`, cấm `Math.random`**):
     - Export `interface BotAction { at: number; botId: string; roundNumber: number; intention: Intention }`.
     - Helper `randInt(min, max)` bằng `crypto.getRandomValues(new Uint32Array(1))`.
     - `planBotActionsForPhase(state: RoomState, nowMs: number): BotAction[]`:
       - Nếu `state.status === 'BETTING'` và `state.config.mode === 'CAO_CAI'`: với mỗi bot chưa có cược (`!round.bets[bot.id]`) và `bot.balance >= minBet`, chọn mức cược hợp lý (bội số `minBet`: 1×, 2×, 3×, 5× hoặc 10× tùy `maxBet` và `balance`, kẹp trong `[minBet, Math.min(maxBet, bot.balance)]`), hẹn `at = nowMs + randInt(900, 2200)`. *(Chế độ `CAO_RUA` KHÔNG tạo `PLACE_BET` vì ante đã tự thu!)*
       - Nếu `state.status === 'DEALING'`: với mỗi bot có mặt trong `round.flipped`, hẹn 3 hành động `FLIP_CARD` (cho index 0, 1, 2) cách nhau lần lượt `randInt(700, 1400)ms` (bắt đầu sau `dealSpanMs` khoảng `700ms`).
       - Sắp xếp tăng dần theo `at`.
  2. `cloudflare/src/roomDO.ts`:
     - Thêm `botQueue?: BotAction[]` vào `Persisted` (và trường `private botQueue: BotAction[] = []` trên `RoomDO`).
     - Trong `createRoom()`: nếu `f.initialBots` có giá trị, clamp `0..3` và gọi `addBotInternal()` bấy nhiêu lần.
     - Trong `onLeave(permanent)`: **đổi điều kiện cleanup** từ `players.length === 0` thành `!this.auth.hasHumanPlayers()` → khi người thật cuối cùng rời bàn, phòng đóng sạch ngay!
     - Trong `recordIfSettled()`: nếu `hasBotParticipant(this.auth.getState())` là `true` → **bỏ qua `recordRoundResult()`** để ván chơi thử với Bot không làm sai lệch bảng thành tích/stats D1 của người chơi!
     - Trong `runIntent()` và `alarm()`:
       - Sau khi chuyển sang `BETTING` hoặc `DEALING` (so sánh `prevStatus !== nextStatus`), tạo lại `this.botQueue = planBotActionsForPhase(state, Date.now())`.
       - Khi rời về `LOBBY` hoặc sang `REVEAL`, xóa `this.botQueue = []`.
     - Trong `alarm()`:
       - Trước/sau `tickDeadline(now)`, thực thi mọi action trong `this.botQueue` có `a.at <= now` và `a.roundNumber === currentRoundNumber` thông qua `await this.auth.submit(a.botId, a.intention)`, sau đó `recordIfSettled` + `afterMutation()`.
     - Trong `scheduleAlarm()`:
       - Nếu `this.botQueue.length > 0`, push `this.botQueue[0]!.at` vào mảng `times` trước khi `setAlarm(Math.min(...times))`!
  3. `src/app/session/cloudflareSession.ts` & `src/app/store/store.ts`:
     - Truyền `initialBots` qua `CloudflareSessionOptions` → `HELLO`.
     - Thêm action `addBot: () => void` và `removeBot: (botId?: string) => void` vào `useGame`.
  4. UI:
     - `HomePage.tsx`: Đưa nút **"🤖 Chơi ngay với Bot"** làm Primary CTA #1 của Main Menu (nếu người chơi chưa nhập tên, tự điền mặc định `"Khách VIP"` rồi gọi `createRoom(finalName, { isPublic: false, initialBots: 3, roomName: 'Bàn luyện tập Bot' })` → `navigate('/room')`).
     - `GameTable.tsx`: Trong `LOBBY` (chỉ `isHost`), hiển thị cụm nút gọn **"＋ Bot"** (disabled nếu đã đủ 3 bot hoặc đủ `maxPlayers`) và **"－ Bot"** (chỉ hiện khi có >= 1 bot).
     - `Seat3D.tsx` & `Seat.tsx`: Hiển thị tag nhỏ `BOT` cạnh tên đối thủ khi `player.isBot === true`.
- **Tiêu chí hoàn thành:**
  - Người chơi mới bấm **"Chơi ngay với Bot"** trên trang chủ → vào thẳng phòng có 3 bot sẵn sàng → bấm "Chia bài" là chơi được ngay trọn vòng `BETTING → DEALING → REVEAL` cả Cào cái lẫn Cào rùa.
  - Bot lật từng lá lần lượt có nhịp 0.7–1.4s giống người thật; bạn bè vẫn join mã phòng chơi chung với Bot được.
  - Người chơi thật rời phòng → phòng tự dọn sạch (không bị kẹt phòng ma chỉ còn Bot).
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-14 — Rebet / 2× (`BettingBar`), Tự Động Sẵn Sàng & Nạp Chip Trong Phòng An Toàn (`SYNC_WALLET`)
- **Sprint:** 3 · **Ưu tiên:** P2.2 · **Phụ thuộc:** `T-05` · **Phạm vi:** Full-stack
- **Mục tiêu:** Giảm thao tác lặp lại giữa các ván (Rebet, 2×, Auto-Ready) và cho phép người chơi cạn chip nạp thêm ngay tại bàn mà **không bị ghi đè mất chip** khi chốt ván tiếp theo.
- **Files cần sửa:**
  - `src/network/protocol/messages.ts`
  - `cloudflare/src/roomDO.ts`
  - `src/app/store/store.ts`
  - `src/utils/prefs.ts`
  - `src/components/WalletPanel.tsx`
  - `src/components/table/BettingBar.tsx`
  - `src/components/GameTable.tsx`
  - `src/features/room/authority.test.ts` (hoặc test cho helper rebet)
- **Chi tiết triển khai:**
  1. **Nạp chip trong phòng an toàn (`SYNC_WALLET`):**
     - `messages.ts`: thêm `z.object({ type: z.literal('SYNC_WALLET') })` vào `intentionSchema`.
     - `roomDO.ts` (`runIntent`): xử lý `intention.type === 'SYNC_WALLET'` TRƯỚC/riêng biệt với `authority.submit`:
       - Kiểm tra `status === 'LOBBY' || status === 'REVEAL'` (nếu đang `BETTING`/`DEALING`, trả lỗi `BAD_STATE: 'Chờ hết ván để đồng bộ chip'`).
       - Kiểm tra `playerId` đang ngồi trong `state.players`.
       - Gọi `const w = await fetchWallet(this.env.DB, playerId);` → nếu `w != null`, gọi `this.auth.setBalance(playerId, w.balance)` rồi `afterMutation()`.
     - `store.ts`: thêm `syncWallet: () => void command('wallet', { type: 'SYNC_WALLET' })`.
     - `WalletPanel.tsx`: tách modal nạp chip thành component export riêng `TopupModal({ open, onClose, onCredited })` (vẫn giữ cơ chế xác nhận YouTube playing + `setBgmDucked`, tái sử dụng ở cả `WalletPanel` lẫn `GameTable`!).
     - `GameTable.tsx`: khi `me && me.balance < room.config.minBet` ở `LOBBY` hoặc `REVEAL`, hiển thị banner gọn kèm nút **"＋ Nạp chip"** mở `<TopupModal>` ngay trong phòng; khi `onCredited` chạy → gọi `syncWallet()` ngay lập tức! *(Trong `BETTING` ở `BettingBar.tsx`, nếu hết chip, hiện thông báo `"Không đủ chip — bạn có thể nạp ngay khi hết ván"`.)*
  2. **Rebet & 2× (`BettingBar.tsx` + `store.ts`):**
     - Lưu `lastBet: number | null` trong `useGame` store (cập nhật mỗi khi `placeBet(amount)` chạy, reset `null` khi `leave()`).
     - Tạo pure helper `clampBet(value: number, minBet: number, maxBet: number, balance: number)` để tái sử dụng & unit test.
     - Trong `BettingBar.tsx`: thêm 2 nút gọn:
       - **`Cược lại (${moneyShort(rebetVal)})`**: chỉ hiện khi `lastBet != null && ceiling >= minBet`; 1 bấm đặt thẳng `placeBet(rebetVal)` + bay chip + `playChipStack()`.
       - **`2×`**: nhân đôi `amount` hiện tại (clamp vào `[minBet, ceiling]`), disable nếu `amount >= ceiling`.
  3. **Tự động sẵn sàng (`prefs.ts` + `GameTable.tsx`):**
     - Thêm `autoReady: boolean` (default `false`) và `setAutoReady` vào `usePrefs`.
     - Trong `LobbyControls` (chỉ khi `me && !me.isCai`): thêm checkbox/toggle gọn `"⚡ Tự sẵn sàng"`.
     - Trong `GameTable.tsx`: `useEffect` khi `autoReady && room.status === 'LOBBY' && me && !me.isCai && !me.ready && !pending.ready` (dùng ref chặn gọi lặp trong cùng `room.version`) tự động gọi `setReady(true)`.
- **Lưu ý kỹ thuật:** Tuyệt đối KHÔNG gọi `setBalance` trong `BETTING` hay `DEALING` để tránh khai thác nạp chip giữa ván.
- **Tiêu chí hoàn thành:**
  - Người hết chip bấm **"＋ Nạp chip"** ngay tại phòng → xem video xác nhận → số dư trong phòng (`me.balance`) tăng thêm `+2.000` ngay lập tức và **không bị mất** sau khi chốt ván tiếp theo.
  - Nút `Cược lại` và `2×` kẹp đúng trong `[minBet, min(maxBet, balance)]`.
  - Bật "Tự sẵn sàng" tự động sẵn sàng khi vào phòng / chuyển từ khán giả sang người chơi.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-15 — Preset Luật Nhanh & Chế Độ Phụ "Tiệc Thần Bài" (`partyMode`)
- **Sprint:** 3 · **Ưu tiên:** P2.2 · **Phụ thuộc:** `T-06` (`presets.ts`) · **Phạm vi:** Full-stack
- **Mục tiêu:** Đưa 3 preset luật lên `SettingsModal` cho chỉnh 1 chạm, và triển khai chế độ phụ **Tiệc Thần Bài** (server chọn ngẫu nhiên 1 modifier công bằng mỗi ván, ẩn cược phía server khi `BLIND_BETS`).
- **Files cần sửa:**
  - `src/features/room/types.ts`
  - `src/network/protocol/messages.ts`
  - `src/features/room/authority.ts`
  - `src/components/SettingsModal.tsx`
  - `src/components/home/CreateRoomModal.tsx`
  - `src/components/GameTable.tsx`
  - `src/components/table3d/Seat3D.tsx`
  - `src/components/table/Seat.tsx`
  - `src/features/room/authority.test.ts`
- **Chi tiết triển khai:**
  1. **Types & Schema (`types.ts`, `messages.ts`):**
     - `export type RoundModifier = 'NONE' | 'DOUBLE_CAO' | 'DOUBLE_BA_TIEN' | 'TURBO_BET' | 'BLIND_BETS' | 'SPEED_DEAL';`
     - Thêm `partyMode?: boolean` vào `RoomConfig` (`DEFAULT_CONFIG.partyMode = false`) và `UPDATE_CONFIG` schema.
     - Thêm `modifier?: RoundModifier` và `betPlacedIds?: string[]` vào `RoundView`.
  2. **Authority Logic (`authority.ts`):**
     - Trong `beginRound()`:
       - Nếu `config.partyMode`: chọn 1 modifier bằng CSPRNG `randomSeed(1)[0]! % pool.length` (KHÔNG dùng `pendingSeed` để giữ nguyên 100% `fairness.ts`!).
         - `CAO_CAI` pool: `['DOUBLE_CAO', 'DOUBLE_BA_TIEN', 'TURBO_BET', 'BLIND_BETS']`
         - `CAO_RUA` pool: `['TURBO_BET', 'SPEED_DEAL']` *(tránh chọn modifier thưởng Cào/Ván Kín vốn vô tác dụng ở Cào rùa)*
       - `TURBO_BET`: đặt `betSeconds = Math.min(config.bettingSeconds, 8)`.
       - Lưu `modifier` vào `this.state.round.modifier`.
     - Trong `closeBetting()`: nếu `round.modifier === 'SPEED_DEAL'`, đặt thời hạn `DEALING` là `20_000` thay vì `45_000`.
     - **Server-side masking cho `BLIND_BETS` (`getStateFor(playerId)`):**
       - Khi `this.state.status === 'BETTING' && this.state.round?.modifier === 'BLIND_BETS'`:
         - Tạo bản sao `round` trong đó `betPlacedIds = Object.keys(round.bets).filter(id => (round.bets[id] ?? 0) > 0)`, và `bets` chỉ giữ lại `[playerId]: round.bets[playerId]` (ẩn hoàn toàn số tiền cược của đối thủ ngay cả trong WebSocket payload!).
         - Sang `DEALING` và `REVEAL`, `bets` hiện đầy đủ bình thường.
     - Trong `settleRound()` (`CAO_CAI`):
       - `const effCaoPayout = round.modifier === 'DOUBLE_CAO' ? Math.max(config.caoPayout, 2) : config.caoPayout;`
       - `const effBaTienPayout = round.modifier === 'DOUBLE_BA_TIEN' ? Math.max(config.baTienPayout, 2) : config.baTienPayout;`
       - Truyền `{ baTienPayout: effBaTienPayout, caoPayout: effCaoPayout }` vào `settleCaoCai`.
  3. **UI (`SettingsModal.tsx`, `CreateRoomModal.tsx`, `GameTable.tsx`, `Seat3D.tsx`, `Seat.tsx`):**
     - `SettingsModal.tsx`: Thêm 3 nút preset nhanh từ `ROOM_PRESETS` ở đầu form + toggle **"🎭 Tiệc Thần Bài (luật phụ ngẫu nhiên mỗi ván)"**. Thêm toggle tương tự trong `CreateRoomModal.tsx`.
     - `GameTable.tsx`: Khi `round?.modifier && round.modifier !== 'NONE'`, hiển thị badge Art Deco nổi bật trên thanh sub-header giải thích ngắn luật phụ ván hiện tại (VD: `🔥 CÀO CHÍN ×2`, `👑 BA TIÊN ×2`, `⚡ SIÊU TỐC 8s`, `🎭 VÁN KÍN — ẨN CƯỢC`, `⏱ LẬT NHANH 20s`).
     - `Seat3D.tsx` & `Seat.tsx`: Trong `BETTING` + `BLIND_BETS`, nếu `round.betPlacedIds?.includes(player.id)`, hiển thị chồng plaque nhỏ kèm nhãn `"???"` thay vì con số thật.
  4. **Unit Tests (`authority.test.ts`):**
     - Test `BLIND_BETS` ẩn cược đối thủ trong `getStateFor(other)` nhưng vẫn trả cược của chính mình, và hiện đủ khi sang `DEALING`.
     - Test `DOUBLE_CAO` / `DOUBLE_BA_TIEN` tính tiền chính xác (nguyên, zero-sum).
     - Test `TURBO_BET` rút ngắn `endsAt <= 8s`.
- **Tiêu chí hoàn thành:**
  - Chọn preset trong `SettingsModal` cập nhật toàn bộ trường chỉ với 1 click.
  - Bật "Tiệc Thần Bài" tạo ra các ván biến hóa rõ ràng; kiểm tra Network/WS frame trong `BLIND_BETS` không lộ tiền cược đối thủ.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-16 — Tương Tác "Đập Bàn!" (`TABLE_SLAM`) & Quick Callouts Bong Bóng Thoại (`CALLOUT`)
- **Sprint:** 3 · **Ưu tiên:** P2.2 · **Phụ thuộc:** `T-03`, `T-04`, `T-09` · **Phạm vi:** Full-stack
- **Mục tiêu:** Thêm không khí *Thần Bài* điện ảnh với nút **"👊 Đập bàn!"** (rung camera + âm thanh gỗ trầm, chống spam 3s ở server & client) và các câu thoại nhanh hiển thị thành bong bóng thoại trên ghế `Seat3D` / `Seat`.
- **Files cần sửa:**
  - `src/network/protocol/messages.ts`
  - `src/features/room/types.ts`
  - `src/network/cf/protocol.ts`
  - `cloudflare/src/roomDO.ts`
  - `src/app/session/types.ts`
  - `src/app/session/cloudflareSession.ts`
  - `src/app/store/store.ts`
  - `src/components/Reactions.tsx`
  - `src/components/GameTable.tsx`
  - `src/components/table3d/TableScene3D.tsx`
  - `src/components/table3d/Seat3D.tsx`
  - `src/components/table/Seat.tsx`
- **Chi tiết triển khai:**
  1. **Palette & Ephemeral Types (`messages.ts`, `types.ts`, `protocol.ts`):**
     - `messages.ts`: export `CALLOUTS`:
       ```ts
       export const CALLOUTS = [
         { id: 'nan_le', text: 'Nặn lẹ đi!' },
         { id: 'than_bai', text: 'Thần Bài nhập!' },
         { id: 'kiem_bai', text: 'Kiểm bài!' },
         { id: 'toang', text: 'Toang rồi!' },
         { id: 'tu_tin', text: 'Tự tin lên!' },
         { id: 'an_du', text: 'Ăn đủ!' },
       ] as const;
       export type CalloutId = (typeof CALLOUTS)[number]['id'];
       ```
     - `types.ts`: export `TableSlamMsg { id: string; playerId: string; name: string; ts: number }` và `CalloutMsg { id: string; playerId: string; name: string; calloutId: CalloutId; text: string; ts: number }`.
     - `protocol.ts`: thêm `{ t: 'TABLE_SLAM' }` / `{ t: 'CALLOUT'; id: CalloutId }` vào `ClientFrame`, và `{ t: 'TABLE_SLAM'; slam: TableSlamMsg }` / `{ t: 'CALLOUT'; callout: CalloutMsg }` vào `ServerFrame`.
  2. **Server Relay & Rate Limit (`cloudflare/src/roomDO.ts`):**
     - Lưu 2 Map tạm trong isolate: `private lastSlamAt = new Map<string, number>()` và `private lastCalloutAt = new Map<string, number>()`.
     - `onTableSlam(ws)`: từ chối im lặng nếu chưa đủ `3000ms` kể từ lần đập trước của `playerId`; nếu hợp lệ → `sendAll({ t: 'TABLE_SLAM', slam })`. Không ghi DO storage hay D1!
     - `onCallout(ws, id)`: validate `id` thuộc `CALLOUTS` và cooldown `>= 2000ms` → `sendAll({ t: 'CALLOUT', callout })`.
  3. **Client Session & Store (`types.ts`, `cloudflareSession.ts`, `store.ts`):**
     - Mở rộng `Session` với `sendTableSlam(): void` và `sendCallout(id: CalloutId): void`; `SessionHooks` với `onTableSlam` và `onCallout`.
     - Store giữ `lastSlam: TableSlamMsg | null` và `callouts: Record<string, CalloutMsg>` (map theo `playerId`, tự xóa mục tương ứng sau `2800ms` bằng timer cleanup an toàn khi `leave()`).
  4. **UI (`Reactions.tsx`, `GameTable.tsx`, `TableScene3D.tsx`, `Seat3D.tsx`, `Seat.tsx`):**
     - Trong popover `ReactionBar` (`Reactions.tsx`): thêm nút nổi bật **"👊 Đập bàn!"** (có trạng thái cooldown đếm ngược 3s) và dãy chip câu thoại nhanh bên dưới lưới emoji.
     - Trong `GameTable.tsx`: lắng nghe `lastSlam?.id` mới → gọi `playTableSlam()`, kích `shakeEvent` truyền vào `TableScene3D` (chế độ 2D thêm class CSS shake ngắn 260ms cho `.felt`), và hiển thị toast/pill nhẹ `"👊 ${lastSlam.name} đập bàn!"`.
     - Trong `Seat3D.tsx` & `Seat.tsx`: nhận `callout?: CalloutMsg` của người chơi đó → hiển thị bong bóng thoại kiểu truyện tranh/Art Deco nổi bật ngay phía trên nameplate (trong `<Html>` của `Seat3D` và trên `.seat-info` ở 2D) trong `2.8s` + phát `playChatPop()` khi có callout mới.
- **Tiêu chí hoàn thành:**
  - Bấm **"👊 Đập bàn!"** làm cả bàn nghe tiếng đập gỗ + rung nhẹ màn hình; spam liên tục bị chặn trong 3s ở cả client lẫn server.
  - Chọn câu thoại nhanh hiển thị bong bóng thoại đúng ghế người gửi ở cả 3D và 2D.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

## SPRINT 4 — P3: Chuẩn Production Multiplayer, Điều Hành Phòng & Kiểm Thử

### [x] T-17 — WebSocket Heartbeat (`PING`/`PONG` Fast-Path) & Hiển Thị Độ Trễ RTT Trên HUD
- **Sprint:** 4 · **Ưu tiên:** P3.1 · **Phụ thuộc:** Không · **Phạm vi:** Full-stack
- **Mục tiêu:** Phát hiện rớt mạng ngầm (half-open TCP trên mobile/Wi-Fi) trong tối đa ~20s thay vì 60s, chủ động reconnect ngay, và hiển thị chất lượng mạng (`RTT ms`) gọn gàng trên HUD.
- **Files cần sửa:**
  - `src/network/cf/protocol.ts`
  - `cloudflare/src/roomDO.ts`
  - `src/app/session/types.ts`
  - `src/app/session/cloudflareSession.ts`
  - `src/app/store/store.ts`
  - `src/components/GameTable.tsx`
- **Chi tiết triển khai:**
  1. `src/network/cf/protocol.ts`:
     - Thêm `{ t: 'PING'; ts: number }` vào `ClientFrame` và `{ t: 'PONG'; ts: number }` vào `ServerFrame`.
  2. `cloudflare/src/roomDO.ts` (**BẮT BUỘC FAST-PATH NGOÀI `enqueue()`**):
     - Trong `server.addEventListener('message', (e) => { ... })`:
       - Kiểm tra nhanh JSON trước khi đẩy vào `this.enqueue(...)`: nếu `frame.t === 'PING'` (và `typeof frame.ts === 'number'`), gọi `this.send(server, { t: 'PONG', ts: frame.ts }); return;` NGAY LẬP TỨC không đi qua hàng đợi `enqueue()` (tránh RTT bị kéo vọt hoặc timeout oan khi D1 đang ghi!).
       - Các frame khác (`HELLO`, `INTENT`, `LEAVE`) giữ nguyên đi qua `this.enqueue(...)`.
  3. `src/app/session/types.ts` & `cloudflareSession.ts` & `store.ts`:
     - Thêm `onLatency?: (rttMs: number | null) => void` vào `SessionHooks` và `latencyMs: number | null` vào `useGame` store (reset `null` khi `leave()` / `reconnecting` / `error`).
     - Trong `CloudflareSession`:
       - Hằng số: `PING_INTERVAL_MS = 15_000`, `PONG_TIMEOUT_MS = 5_000`, `CLOSE_PING_TIMEOUT = 4000`.
       - Khi `markConnected()` chạy: khởi động `pingTimer` định kỳ mỗi `15s` gửi `{ t: 'PING', ts: Date.now() }` (cũng gửi 1 `PING` đầu tiên sau `1500ms` để HUD có số `ms` sớm) và bật `pongTimer` (`5s`).
       - Khi nhận `PONG`: clear `pongTimer`, tính `const rtt = Math.max(0, Math.round(Date.now() - frame.ts))`, gọi `this.hooks.onLatency?.(rtt)`.
       - Nếu `pongTimer` nổ (không có `PONG` sau `5s`): đóng socket cũ (`this.ws?.close(CLOSE_PING_TIMEOUT, 'ping timeout')`) để kích `onClose` → `reconnecting` ngay!
       - **Chống race socket cũ:** Trong `onClose(ws, e)`, kiểm tra `if (ws !== this.ws) return;` trước khi xử lý; clear sạch `pingTimer` và `pongTimer` trong `clearTimers()` và `onClose()`.
  4. `src/components/GameTable.tsx`:
     - Hiển thị badge mạng nhỏ gọn trên thanh sub-header (cạnh `🔊` / `🎬 3D`):
       - Chấm tròn màu: xanh lá (`status === 'connected' && rtt < 100`), vàng (`100 <= rtt < 250`), đỏ (`rtt >= 250` hoặc `status === 'reconnecting'`).
       - Text: `${latencyMs}ms` (hoặc `Đang nối…` khi `reconnecting`).
- **Tiêu chí hoàn thành:**
  - Sau khi vào bàn ~2s, HUD hiển thị đúng độ trễ `XXms` và cập nhật đều mỗi 15s.
  - Nếu mất kết nối (mô phỏng offline/drop), tối đa 5s sau lượt ping tiếp theo client tự đóng socket cũ và chuyển trạng thái `reconnecting`.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-18 — Quyền Điều Hành Phòng Chủ Phòng: `KICK_PLAYER` & `TRANSFER_CAI`
- **Sprint:** 4 · **Ưu tiên:** P3.2 · **Phụ thuộc:** `T-12` (`isBot`) · **Phạm vi:** Full-stack
- **Mục tiêu:** Cho phép Chủ phòng (trong `LOBBY`) kick người AFK/mất kết nối và chuyển quyền Cái thủ công cho người chơi thật đang kết nối khác để bạn bè luân phiên làm Cái dễ dàng.
- **Files cần sửa:**
  - `src/network/protocol/messages.ts`
  - `src/features/room/authority.ts`
  - `cloudflare/src/roomDO.ts`
  - `src/app/session/cloudflareSession.ts`
  - `src/app/store/store.ts`
  - `src/components/GameTable.tsx`
  - `src/features/room/authority.test.ts`
- **Chi tiết triển khai:**
  1. `src/network/protocol/messages.ts`:
     - Thêm vào `intentionSchema`:
       - `z.object({ type: z.literal('KICK_PLAYER'), targetId: z.string().min(1) })`
       - `z.object({ type: z.literal('TRANSFER_CAI'), targetId: z.string().min(1) })`
  2. `src/features/room/authority.ts`:
     - `kickPlayer(actor: PlayerView, targetId: string)`:
       - Kiểm tra `actor.isCai && this.state.status === 'LOBBY' && targetId !== actor.id` (từ chối bằng `NOT_ALLOWED` / `BAD_STATE` nếu sai).
       - Tìm trong `state.players` hoặc `state.spectators`; xóa khỏi danh sách.
       - Gửi `this.cb.sendTo(targetId, { v: 1, type: 'CLOSED', reason: 'Bạn đã bị chủ phòng mời khỏi bàn' })`.
       - Thêm chat hệ thống `🚪 ${target.name} đã bị mời khỏi bàn`.
       - Gọi `this.commit()`.
     - `transferCai(actor: PlayerView, targetId: string)`:
       - Kiểm tra `actor.isCai && this.state.status === 'LOBBY' && targetId !== actor.id`.
       - Tìm `target` trong `state.players`: bắt buộc `target != null && target.connected && !target.isBot` (nếu là bot hoặc offline → `reject(actor.id, 'NOT_ALLOWED', 'Chỉ có thể nhường Cái cho người chơi thật đang trực tuyến')`).
       - Cập nhật: `actor.isCai = false; actor.ready = true; target.isCai = true; target.ready = true; this.state.caiId = target.id; this.state.hostId = target.id;`.
       - Thêm chat hệ thống `👑 ${target.name} là Cái mới`.
       - Gọi `this.commit()`.
  3. **Chống tự reconnect sau khi bị Kick (`roomDO.ts` & `cloudflareSession.ts`):**
     - Trong `roomDO.ts` (`runIntent`): nếu `intention.type === 'KICK_PLAYER'` và `targetId` không còn trong `players`/`spectators` sau `submit()`, đóng mọi WebSocket của `targetId` bằng `ws.close(4003, 'kicked')`.
     - Trong `cloudflareSession.ts`: thêm `const CLOSE_KICKED = 4003;` vào nhánh lỗi fatal trong `onClose` (đặt `this.disposed = true`, clear timers, báo lỗi `'Bạn đã bị chủ phòng mời khỏi bàn'`, **không reconnect**).
  4. `src/app/store/store.ts` & `src/components/GameTable.tsx`:
     - Thêm `kickPlayer(targetId)` và `transferCai(targetId)` vào `useGame`.
     - Trong `GameTable.tsx` (chỉ hiện khi `isHost && lobby` và có ít nhất 1 người khác trên bàn): thêm nút **"👥 Quản lý bàn"** mở panel/modal danh sách người chơi hiện tại (hiển thị trạng thái Trực tuyến / Mất kết nối / Bot) với:
       - Nút **"👑 Nhường Cái"** (chỉ hiện cho người thật đang `connected`)
       - Nút **"✕ Kick"** (cho mọi người chơi khác; với Bot gọi `removeBot`)
  5. `src/features/room/authority.test.ts`:
     - Viết unit test đầy đủ cho `KICK_PLAYER` (hợp lệ, non-host, tự kick, giữa ván) và `TRANSFER_CAI` (hợp lệ, từ chối Bot, từ chối offline, từ chối giữa ván, đảm bảo `hostId === caiId`).
- **Tiêu chí hoàn thành:**
  - Người bị kick nhận thông báo rõ ràng, về màn hình lỗi/trang chủ và không tự động nhảy ngược lại vào bàn.
  - Nhường Cái chuyển ngay quyền `⚙`, `Chia bài`, `Quản lý bàn` sang Cái mới; không thể nhường Cái cho Bot.
- **Lệnh kiểm chứng:** `npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build`

---

### [x] T-19 — Phòng Khóa Mã PIN 4 Số Tùy Chọn
- **Sprint:** 4 · **Ưu tiên:** P3.2 · **Phụ thuộc:** `T-07`, `T-18` · **Phạm vi:** Full-stack + D1 Migration
- **Mục tiêu:** Cho phép tạo phòng khóa mã PIN 4 chữ số tùy chọn; bảo mật tuyệt đối mã PIN trong private storage của `RoomDO`, hiển thị ổ khóa trên `RoomBrowser`, giữ mượt reconnect khi F5, và mở prompt nhập PIN ngay tại `RoomPage` nếu thiếu/sai PIN.
- **Files cần tạo / sửa:**
  - **Tạo:** `cloudflare/migrations/0002_room_pin.sql`
  - **Sửa:** `cloudflare/src/d1.ts`
  - **Sửa:** `cloudflare/src/roomDO.ts`
  - **Sửa:** `src/network/protocol/messages.ts`
  - **Sửa:** `src/network/cf/protocol.ts`
  - **Sửa:** `src/network/cf/rooms.ts`
  - **Sửa:** `src/app/session/cloudflareSession.ts`
  - **Sửa:** `src/app/store/store.ts`
  - **Sửa:** `src/components/home/CreateRoomModal.tsx`
  - **Sửa:** `src/components/RoomBrowser.tsx`
  - **Sửa:** `src/pages/RoomPage.tsx`
- **Chi tiết triển khai:**
  1. **D1 Migration (`cloudflare/migrations/0002_room_pin.sql`):**
     ```sql
     ALTER TABLE room_directory ADD COLUMN has_pin INTEGER NOT NULL DEFAULT 0;
     ```
     - Cập nhật `DirectoryUpsert`, `DirectoryRow`, `upsertDirectory`, `listDirectory` trong `cloudflare/src/d1.ts` và `DirectoryRoom` trong `src/network/cf/rooms.ts` (`has_pin?: number`).
  2. **Protocol & Server Enforcement (`messages.ts`, `protocol.ts`, `roomDO.ts`):**
     - `messages.ts`: thêm `'PIN_REQUIRED' | 'WRONG_PIN'` vào `ServerErrorCode`.
     - `protocol.ts`: thêm `pin?: string` vào `ClientFrame` `HELLO`.
     - `roomDO.ts`:
       - Lưu `pin: string | null` vào `Persisted` (**KHÔNG bao giờ đưa vào `RoomState`**!).
       - Trong `createRoom`: nếu `f.pin` khớp `/^\d{4}$/`, lưu `this.pin = f.pin`, ngược lại `null`. Đưa `hasPin: this.pin !== null` vào `directoryKey` và `upsertDirectory`.
       - Trong `onHello` (nhánh phòng đã tồn tại):
         - Kiểm tra `const alreadySeated = this.auth.getState().players.some((p) => p.id === playerId);`
         - Nếu `this.pin !== null && !alreadySeated && f.pin !== this.pin`:
           - Gửi `SERVER ERROR` với code `f.pin ? 'WRONG_PIN' : 'PIN_REQUIRED'` và lý do tiếng Việt tương ứng (`'Sai mã PIN phòng'` / `'Phòng này yêu cầu mã PIN 4 số'`).
           - Đóng socket `ws.close(4005, 'pin required')` và `return` (không gọi `JOIN`).
  3. **Client Session, Store & UI (`cloudflareSession.ts`, `store.ts`, `CreateRoomModal.tsx`, `RoomBrowser.tsx`, `RoomPage.tsx`):**
     - `cloudflareSession.ts`: nhận `pin?: string` trong `CloudflareSessionOptions` → gửi trong `HELLO`. Coi `CLOSE_PIN_REQUIRED = 4005` là dừng reconnect (không báo `fatal` chung nếu `pinChallenge` được bật).
     - `store.ts`: thêm state `pinChallenge: { roomId: string; name: string; asSpectator: boolean; error: string | null } | null` và action `submitPin(pin: string)` (gọi lại `joinRoom` kèm `pin`). Khi nhận `ERROR` có `code === 'PIN_REQUIRED' || code === 'WRONG_PIN'`, đặt `pinChallenge` thay vì thoát lỗi chung.
     - `CreateRoomModal.tsx`: thêm ô nhập tùy chọn `"Mã PIN 4 số (để trống nếu không khóa)"` (`inputMode="numeric"`, `maxLength={4}`, lọc chỉ giữ chữ số).
     - `RoomBrowser.tsx`: hiện icon `🔒` trên thẻ phòng có `Boolean(r.has_pin)`.
     - `RoomPage.tsx`: khi `pinChallenge != null`, hiển thị thẻ Art Deco nhập 4 chữ số PIN + thông báo sai PIN (nếu có) + nút `Vào phòng` và `Về trang chủ`.
- **Tiêu chí hoàn thành:**
  - Tạo phòng có PIN 4 số → `RoomBrowser` hiện biểu tượng `🔒`; inspect WS `STATE` hoàn toàn không thấy mã PIN.
  - Người lạ vào bằng mã phòng hoặc danh sách được yêu cầu nhập PIN tại chỗ; nhập sai báo lỗi rõ; nhập đúng vào bàn ngay.
  - Người đã ngồi trong bàn nhấn F5 reload vẫn tự reconnect bình thường mà không bị hỏi lại PIN.
- **Lệnh kiểm chứng:**
  ```bash
  npx wrangler d1 migrations apply beikao --local
  npm run typecheck && npm run cf:typecheck && npm run lint && npm run test && npm run build
  ```

---

### [x] T-20 — Regression Tests, Ma Trận QA Đa Thiết Bị & Đồng Bộ Tài Liệu (`CLAUDE.md`, `TDD.md`)
- **Sprint:** 4 · **Ưu tiên:** P3.3 · **Phụ thuộc:** `T-01`..`T-19` · **Phạm vi:** QA / Docs
- **Mục tiêu:** Đảm bảo độ tin cậy ở mức production trước khi merge/deploy lên `main`, bổ sung các test hồi quy còn thiếu, kiểm thử ma trận đa thiết bị, và cập nhật tài liệu dự án khớp 100% với code mới.
- **Files cần sửa:**
  - `src/features/room/authority.test.ts` (và các file `*.test.ts` liên quan nếu còn thiếu case)
  - `CLAUDE.md`
  - `TDD.md` (phần §20 trở đi)
- **Chi tiết triển khai:**
  1. **Kiểm tra & bổ sung Unit Tests:**
     - Đảm bảo có test tự động cho mọi tính năng mới:
       - `spring.test.ts` (hội tụ, overshoot, clamp delta)
       - `sound.test.ts` (no-op an toàn, prefs âm thanh)
       - `authority.test.ts`: `ADD_BOT`, `REMOVE_BOT`, `refillBots`, `promoteNewCai` bỏ qua bot, `roundResults` lọc bot, `partyMode` modifiers (`DOUBLE_CAO`, `DOUBLE_BA_TIEN`, `TURBO_BET`, `BLIND_BETS` non-disclosure), `KICK_PLAYER`, `TRANSFER_CAI`, `clampBet`.
  2. **Chạy toàn bộ cổng kiểm chứng CI:**
     ```bash
     npx wrangler d1 migrations apply beikao --local
     npm run typecheck
     npm run cf:typecheck
     npm run lint
     npm run test
     npm run build
     ```
  3. **Checklist kiểm thử thủ công đa thiết bị (ghi nhận kết quả khi chạy `npm run cf:dev` + `npm run dev`):**
     - [ ] Desktop 16:9 & 4:3 (Chrome/Edge): pha `DEALING` thấy trọn 3 lá + tay tuxedo, 0 HUD đè, thấy trọn nameplate đối thủ đối diện + cửa sổ Art Deco.
     - [ ] Mobile dọc (`390×844`) & ngang (`844×390`): Main Menu gọn, vào bàn 3D & 2D fallback không tràn ngang.
     - [ ] 2 người, 4 người, và 8+ người (kết hợp Bot): kiểm tra FPS mượt, nameplate không đè nhau, không có lỗi console/WebGL warning.
     - [ ] Chơi thử 1 mình với Bot (Cào cái & Cào rùa) + 1 người khác join vào giữa buổi + người cuối cùng rời phòng.
     - [ ] Nạp chip ngay trong phòng khi hết chip → đánh tiếp 1 ván → F5 kiểm tra số dư không bị reset/mất.
     - [ ] Bật Tiệc Thần Bài, bấm Đập bàn (test cooldown), Quick Callouts, Ping/Pong RTT, Kick, Nhường Cái, và Phòng khóa PIN.
  4. **Đồng bộ tài liệu:**
     - Cập nhật `CLAUDE.md`: cập nhật số lượng test, mô tả kiến trúc 3D salon nâng cấp, `sound.ts`, Main Menu, Bot AI (`botRunner.ts`), `SYNC_WALLET`, Party Mode, Ping/Pong, Moderation, và migration `0002_room_pin.sql` (nhắc chạy `--remote` trước khi deploy).
     - Cập nhật `TDD.md` §20: bổ sung các intention mới, ephemeral frames (`PING`/`PONG`, `TABLE_SLAM`, `CALLOUT`), và D1 migration `0002`.
- **Tiêu chí hoàn thành:**
  - 100% test, typecheck (app + cf), lint, build xanh tuyệt đối.
  - Tài liệu `CLAUDE.md` và `TDD.md` phản ánh đúng thực tế codebase.
  - Ghi chú rõ lệnh áp dụng migration D1 remote (`npx wrangler d1 migrations apply beikao --remote`) cho bước deploy `main`.
